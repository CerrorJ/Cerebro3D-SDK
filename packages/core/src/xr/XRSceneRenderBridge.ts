import type { PerspectiveCamera, Scene, WebGLRenderer } from 'three'
import { CerebroError } from '../diagnostics/CerebroError'
import { XR_ERROR_CODES } from '../diagnostics/error-codes'
import type { DiagnosticsManager } from '../diagnostics/DiagnosticsManager'
import type { RenderLoopManager } from '../render/RenderLoopManager'
import type { RendererManager } from '../render/RendererManager'
import type { NativeWebXRSession } from './WebXRRuntimeProvider'
import type { XRReferenceSpaceType } from './types'
import { attachThreeXRSession } from './attachThreeXRSession'

export interface XRSceneRenderMetrics {
  renderFrameCount: number
  renderedViewCount: number
}

interface Presentation {
  renderer: WebGLRenderer
  session: NativeWebXRSession
  lease: ReturnType<RenderLoopManager['beginExternalLoop']>
  previousEnabled: boolean
  detached: boolean
  onEnd: () => void
  reject: (error: unknown) => void
  timeout: ReturnType<typeof setTimeout>
  ended: boolean
  setupFailed: boolean
  finalized: boolean
  attachment: Promise<void> | null
  setupSettled: boolean
}

/** Connect native XR projection targets and stereo cameras to the SDK scene. */
export class XRSceneRenderBridge {
  private presentation: Presentation | null = null
  private pendingAttachment: Promise<void> | null = null

  constructor(
    private readonly rendererManager: Pick<RendererManager, 'backendKind' | 'getWebGLRenderer'>,
    private readonly renderLoop: RenderLoopManager,
    private readonly scene: Scene,
    private readonly camera: PerspectiveCamera,
    private readonly diagnostics: DiagnosticsManager,
    private readonly restoreViewport: () => void,
    private readonly firstFrameTimeoutMs = 5000
  ) {}

  public assertSupported(): void {
    if (this.rendererManager.backendKind !== 'webgl') {
      throw new CerebroError({ code: XR_ERROR_CODES.XR_UNSUPPORTED, level: 'error', module: 'XRSceneRenderBridge',
        phase: 'runtime', action: 'attachXRSession',
        message: 'Native XR scene rendering requires the WebGL backend; Three.js does not support XR on its WebGPU backend.',
        suggestion: "Create the engine with renderer.backend = 'webgl'." })
    }
  }

  public async attach(session: NativeWebXRSession, onEnded: () => void, referenceSpaceType: XRReferenceSpaceType = 'local'): Promise<XRSceneRenderMetrics> {
    this.assertSupported()
    if (this.presentation || this.pendingAttachment) throw new Error('XR renderer attachment is already active or still settling.')
    const renderer = this.rendererManager.getWebGLRenderer()
    if (!renderer || !session?.addEventListener || !session.updateRenderState) throw new Error('XR scene rendering requires a native XRSession and a WebGL renderer.')
    const lease = this.renderLoop.beginExternalLoop()
    let resolve!: (metrics: XRSceneRenderMetrics) => void
    let reject!: (error: unknown) => void
    const firstFrame = new Promise<XRSceneRenderMetrics>((done, fail) => { resolve = done; reject = fail })
    // setSession can still be settling when native session end cancels startup.
    void firstFrame.catch(() => {})
    const presentation: Presentation = {
      renderer, session, lease, previousEnabled: renderer.xr.enabled, detached: false,
      onEnd: () => {}, reject,
      timeout: setTimeout(() => reject(new Error('XR scene rendering timed out before its first view frame.')), this.firstFrameTimeoutMs),
      ended: false, setupFailed: false, finalized: false, attachment: null, setupSettled: false,
    }
    this.presentation = presentation
    presentation.onEnd = () => {
      presentation.ended = true
      queueMicrotask(() => {
        try { this.detachPresentation(presentation) } catch (error) { this.recordCleanupFailure(error) }
        try { onEnded() } catch (error) { this.recordCleanupFailure(error) }
      })
    }
    try {
      session.addEventListener('end', presentation.onEnd)
      renderer.xr.enabled = true
      renderer.xr.setReferenceSpaceType(referenceSpaceType)
      // Install before setSession: Three's sessionstart handler then stops its
      // window RAF, leaving the native session as the sole frame owner.
      renderer.setAnimationLoop((time, frame) => {
        if (!frame || presentation.detached || !lease.isCurrent()) return
        let views = 0
        const rendered = lease.renderFrame(time, () => {
          const referenceSpace = renderer.xr.getReferenceSpace()
          const pose = referenceSpace ? frame.getViewerPose(referenceSpace) : null
          if (!pose || pose.views.length === 0) return
          renderer.render(this.scene, this.camera)
          views = Math.min(pose.views.length, renderer.xr.getCamera().cameras.length)
        })
        if (!rendered) {
          reject(new Error('XR scene render failed or was cancelled.'))
          try { onEnded() } catch (error) { this.recordCleanupFailure(error) }
          return
        }
        if (views > 0) {
          clearTimeout(presentation.timeout)
          resolve({ renderFrameCount: 1, renderedViewCount: views })
        }
      })
      const attachment = attachThreeXRSession(renderer, session, (error) => {
        this.recordCleanupFailure(error)
        lease.renderFrame(performance.now(), () => { throw error })
      })
      presentation.attachment = attachment
      this.pendingAttachment = attachment
      void attachment.then(
        () => {
          presentation.setupSettled = true
          if (this.pendingAttachment === attachment) this.pendingAttachment = null
          // A cancelled setup must never install a late animation callback.
          if (presentation.ended) {
            // Three cannot cancel setSession's native awaits. A session ending
            // during setup can leave its late continuation targeting dead XR
            // buffers. Terminate this renderer so context teardown releases it.
            lease.renderFrame(performance.now(), () => { throw new Error('Native XR session ended while Three.js renderer setup was pending; recreate the engine.') })
            try { this.finalizePresentation(presentation) } catch (error) { this.recordCleanupFailure(error) }
          }
        },
        () => {
          presentation.setupFailed = true
          presentation.setupSettled = true
          if (this.pendingAttachment === attachment) this.pendingAttachment = null
          if (presentation.detached) { try { this.finalizePresentation(presentation) } catch (error) { this.recordCleanupFailure(error) } }
        },
      )
      await Promise.race([attachment, firstFrame])
      if (presentation.detached || !lease.isCurrent()) throw new Error('XR renderer attachment was cancelled by disposal.')
      if (!renderer.xr.getBaseLayer()) throw new Error('Three.js did not create an XR projection or WebGL layer.')
      this.diagnostics.recordDegradation({ module: 'XRSceneRenderBridge', target: 'postprocessing', kind: 'degraded',
        backend: 'webgl', phase: 'runtime', reason: 'XR renders the SDK scene directly with per-eye cameras; the screen-space postprocessing composer is bypassed.' })
      return await firstFrame
    } catch (error) {
      if (!presentation.attachment) { presentation.setupFailed = true; presentation.setupSettled = true }
      if (presentation.setupFailed) {
        lease.renderFrame(performance.now(), () => { throw error })
      }
      try { this.detachPresentation(presentation) } catch { /* Preserve the setup/frame failure. */ }
      throw error
    }
  }

  public async detach(): Promise<void> {
    const presentation = this.presentation
    if (!presentation) return
    let failure: unknown
    try { this.detachPresentation(presentation) } catch (error) { failure = error }
    // Three's native awaits cannot be cancelled. Never make public startup or
    // disposal wait indefinitely for them. Invalidate the renderer instead;
    // EngineKernel's renderLoopFailed handler destroys its WebGL context. A
    // late continuation cannot install frame work or reuse that context.
    if (!presentation.setupSettled) {
      try {
        presentation.lease.renderFrame(performance.now(), () => { throw new Error('XR renderer setup was cancelled while native setup was pending; recreate the engine.') })
      } catch (error) { failure ??= error }
    }
    if (failure !== undefined) throw failure
  }

  public completeEnd(): void {
    const presentation = this.presentation
    if (presentation && !presentation.ended) {
      presentation.lease.renderFrame(performance.now(), () => { throw new Error('Native XR session cleanup did not deliver an end event; recreate the engine.') })
    }
  }

  private detachPresentation(presentation: Presentation): void {
    let failure: unknown
    if (!presentation.detached) {
      presentation.detached = true
      clearTimeout(presentation.timeout)
      presentation.reject(new Error('XR scene rendering ended or was disposed.'))
      try { presentation.renderer.setAnimationLoop(null) } catch (error) { failure = error }
    }
    // Three restores the framebuffer/pixel ratio in its native end handler.
    // Wait until that handler runs before scheduling ordinary screen frames.
    try {
      if ((presentation.ended && presentation.setupSettled) || presentation.setupFailed) this.finalizePresentation(presentation)
    } catch (error) { failure ??= error }
    if (failure !== undefined) throw failure
  }

  private finalizePresentation(presentation: Presentation): void {
    if (presentation.finalized) return
    presentation.finalized = true
    if (this.presentation === presentation) this.presentation = null
    const failures: unknown[] = []
    for (const cleanup of [
      () => presentation.session.removeEventListener('end', presentation.onEnd),
      () => presentation.renderer.setAnimationLoop(null),
      () => { presentation.renderer.xr.enabled = presentation.previousEnabled },
      () => { if (presentation.lease.isCurrent()) this.restoreViewport() },
      () => { if (presentation.lease.isCurrent()) presentation.lease.resume() },
    ]) {
      try { cleanup() } catch (error) { failures.push(error) }
    }
    if (failures.length) throw failures[0]
  }

  private recordCleanupFailure(error: unknown): void {
    this.diagnostics.recordError({ code: XR_ERROR_CODES.PROVIDER_CLEANUP_FAILED, module: 'XRSceneRenderBridge',
      level: 'error', phase: 'runtime', action: 'detachXRSession', message: 'XR scene renderer cleanup failed.', cause: error })
  }
}
