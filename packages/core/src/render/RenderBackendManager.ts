import type { CapabilityManager } from '../capabilities/CapabilityManager'
import type { EngineContext } from '../core/EngineContext'
import { CerebroError } from '../diagnostics/CerebroError'
import { RENDER_ERROR_CODES } from '../diagnostics/error-codes'
import type { LifecycleParticipant } from '../lifecycle/types'
import type { IRenderBackend, NativeRendererInstance } from './interfaces'
import type {
  RenderBackendKind,
  RenderBackendSelectionMode,
  RenderBackendSelectionReason,
  RenderBackendState,
  RenderBackendStrategy,
} from './types'
import { WebGLRenderBackend } from './WebGLRenderBackend'
import { WebGPURenderBackend } from './WebGPURenderBackend'

interface BackendSelectionResult {
  backend: RenderBackendKind
  selectionMode: RenderBackendSelectionMode
  selectionReason: RenderBackendSelectionReason
  fallbackApplied: boolean
  fallbackReason: string | null
}

/**
 * 负责根据能力探测结果选择并管理当前激活的渲染后端。
 */
export class RenderBackendManager implements LifecycleParticipant {
  private activeBackend: IRenderBackend | null = null
  private webglBackend: WebGLRenderBackend | null = null
  private webgpuBackend: WebGPURenderBackend | null = null

  constructor(
    private readonly context: EngineContext,
    private readonly capabilityManager: CapabilityManager
  ) {}

  public async init(): Promise<void> {
    if (this.activeBackend) {
      return
    }

    const selection = this.selectBackend()
    const backend = this.createBackend(selection.backend)

    await backend.init()
    this.activeBackend = backend

    const runtimeInfo = backend.getRuntimeInfo()
    this.capabilityManager.resolveBackend({
      backend: runtimeInfo.backend,
      features: runtimeInfo.features,
      capabilities: runtimeInfo.capabilities,
      selectionMode: selection.selectionMode,
      selectionReason: selection.selectionReason,
      fallbackApplied: selection.fallbackApplied,
      fallbackReason: selection.fallbackReason,
    })
    this.context.diagnosticsManager.setRendererState(
      this.capabilityManager.toRendererDiagnosticsState({
        backend: runtimeInfo.backend,
        features: runtimeInfo.features,
        capabilities: runtimeInfo.capabilities,
        selectionMode: selection.selectionMode,
        selectionReason: selection.selectionReason,
        fallbackApplied: selection.fallbackApplied,
        fallbackReason: selection.fallbackReason,
      })
    )
    this.recordSelectionEvent(selection, runtimeInfo.backend)
    this.context.diagnosticsManager.recordEvent({
      level: 'info',
      module: 'RenderBackendManager',
      event: 'rendererInitialized',
      message: `Renderer backend "${runtimeInfo.backend}" initialized successfully.`,
      phase: 'init',
      context: {
        requestedBackend: this.context.configManager.renderer.backend,
        resolvedBackend: runtimeInfo.backend,
        selectionMode: selection.selectionMode,
        selectionReason: selection.selectionReason,
        fallbackApplied: selection.fallbackApplied,
        fallbackReason: selection.fallbackReason,
        features: runtimeInfo.features,
      },
    })
  }

  public dispose(): void {
    if (!this.activeBackend) {
      return
    }

    const runtimeInfo = this.activeBackend.getRuntimeInfo()

    this.activeBackend.dispose()
    this.activeBackend = null
    this.capabilityManager.resolveBackend({
      backend: 'unknown',
      features: [],
      capabilities: runtimeInfo.capabilities,
    })
    this.context.diagnosticsManager.setRendererState(
      this.capabilityManager.toRendererDiagnosticsState({
        backend: 'unknown',
        features: [],
        capabilities: runtimeInfo.capabilities,
      })
    )
    this.context.diagnosticsManager.recordEvent({
      level: 'info',
      module: 'RenderBackendManager',
      event: 'rendererDisposed',
      message: 'Renderer backend disposed.',
      phase: 'dispose',
    })
  }

  public getActiveBackend(): IRenderBackend {
    if (!this.activeBackend) {
      throw new CerebroError({
        code: RENDER_ERROR_CODES.RENDERER_NOT_READY,
        level: 'error',
        message: 'Renderer backend is not initialized.',
        module: 'RenderBackendManager',
        phase: 'runtime',
        action: 'getActiveBackend',
        suggestion: 'Call renderer-dependent APIs only after engine initialization succeeds.',
      })
    }

    return this.activeBackend
  }

  public getRendererInstance(): NativeRendererInstance {
    return this.getActiveBackend().getRendererInstance()
  }

  public getWebGLBackend(): WebGLRenderBackend {
    if (!this.webglBackend) {
      throw new CerebroError({
        code: RENDER_ERROR_CODES.RENDERER_NOT_READY,
        level: 'error',
        message: 'WebGL renderer backend is not initialized.',
        module: 'RenderBackendManager',
        phase: 'runtime',
        action: 'getWebGLBackend',
        suggestion: 'Call WebGL-only APIs only after the renderer backend is initialized.',
      })
    }

    return this.webglBackend
  }

  private selectBackend(): BackendSelectionResult {
    const requestedBackend = this.context.configManager.renderer.backend
    const supportsWebGL = this.capabilityManager.supportsBackend('webgl')
    const supportsWebGPU = this.capabilityManager.supportsBackend('webgpu')

    if (requestedBackend === 'webgl') {
      if (!supportsWebGL) {
        this.throwBackendUnavailable(requestedBackend)
      }

      return {
        backend: 'webgl',
        selectionMode: 'explicit',
        selectionReason: 'explicit-webgl',
        fallbackApplied: false,
        fallbackReason: null,
      }
    }

    if (requestedBackend === 'webgpu') {
      if (!supportsWebGPU) {
        this.throwBackendUnavailable(
          requestedBackend,
          'WebGPU is not available in the current environment.'
        )
      }

      return {
        backend: 'webgpu',
        selectionMode: 'explicit',
        selectionReason: 'explicit-webgpu',
        fallbackApplied: false,
        fallbackReason: null,
      }
    }

    if (supportsWebGL) {
      return {
        backend: 'webgl',
        selectionMode: 'auto-default',
        selectionReason: 'auto-prefer-webgl-stable-default',
        fallbackApplied: false,
        fallbackReason: null,
      }
    }

    if (supportsWebGPU) {
      return {
        backend: 'webgpu',
        selectionMode: 'auto-fallback',
        selectionReason: 'auto-fallback-webgpu-when-webgl-unavailable',
        fallbackApplied: true,
        fallbackReason:
          'WebGL is not available in the current environment, so the auto strategy falls back to WebGPU.',
      }
    }

    this.throwBackendUnavailable(requestedBackend)
  }

  private createBackend(kind: RenderBackendKind): IRenderBackend {
    switch (kind) {
      case 'webgpu':
        if (!this.webgpuBackend) {
          this.webgpuBackend = new WebGPURenderBackend(this.context)
        }
        return this.webgpuBackend
      case 'webgl':
      default:
        if (!this.webglBackend) {
          this.webglBackend = new WebGLRenderBackend(this.context)
        }
        return this.webglBackend
    }
  }

  private recordSelectionEvent(
    selection: BackendSelectionResult,
    resolvedBackend: RenderBackendState
  ): void {
    if (selection.selectionMode === 'auto-default') {
      this.context.diagnosticsManager.recordEvent({
        level: 'info',
        module: 'RenderBackendManager',
        event: 'rendererAutoDefaultSelected',
        message:
          'Auto strategy selected WebGL as the current stable default backend.',
        phase: 'init',
        context: {
          requestedBackend: this.context.configManager.renderer.backend,
          resolvedBackend,
          selectionMode: selection.selectionMode,
          selectionReason: selection.selectionReason,
        },
      })
      return
    }

    if (selection.fallbackApplied) {
      this.context.diagnosticsManager.recordEvent({
        level: 'warn',
        module: 'RenderBackendManager',
        event: 'rendererFallbackApplied',
        message: selection.fallbackReason ?? 'Renderer fallback applied.',
        phase: 'init',
        context: {
          requestedBackend: this.context.configManager.renderer.backend,
          resolvedBackend,
          selectionMode: selection.selectionMode,
          selectionReason: selection.selectionReason,
          fallbackApplied: selection.fallbackApplied,
          fallbackReason: selection.fallbackReason,
        },
      })
      this.context.diagnosticsManager.recordDegradation({
        module: 'RenderBackendManager',
        target: 'renderer',
        kind: 'fallback',
        backend: resolvedBackend,
        reason: selection.fallbackReason ?? 'Renderer fallback applied.',
        phase: 'init',
        context: {
          requestedBackend: this.context.configManager.renderer.backend,
          resolvedBackend,
          selectionMode: selection.selectionMode,
          selectionReason: selection.selectionReason,
        },
      })
    }
  }

  private throwBackendUnavailable(
    requestedBackend: RenderBackendStrategy,
    reason?: string
  ): never {
    const error = new CerebroError({
      code: RENDER_ERROR_CODES.BACKEND_NOT_AVAILABLE,
      level: 'fatal',
      message: reason
        ? `Requested renderer backend "${requestedBackend}" is not available. ${reason}`
        : `Requested renderer backend "${requestedBackend}" is not available.`,
      module: 'RenderBackendManager',
      phase: 'init',
      action: 'selectBackend',
      context: {
        requestedBackend,
        capabilities: this.capabilityManager.state.summary,
      },
      suggestion:
        'Use renderer.backend = "auto", "webgl", or a browser environment that exposes WebGPU when requesting "webgpu" explicitly.',
    })

    this.context.diagnosticsManager.recordError(error.payload)
    throw error
  }
}
