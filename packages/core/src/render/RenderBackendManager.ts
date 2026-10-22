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
  recoveredInitFailureBackend: RenderBackendKind | null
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

    const selection = await this.resolveBackendSelection()
    const runtimeInfo = this.getActiveBackend().getRuntimeInfo()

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

  private async resolveBackendSelection(): Promise<BackendSelectionResult> {
    const primarySelection = this.selectBackend()

    try {
      await this.activateBackend(primarySelection.backend)
      return primarySelection
    } catch (error) {
      const fallbackSelection = this.buildInitFailureFallbackSelection(
        primarySelection,
        error
      )

      if (!fallbackSelection) {
        throw error
      }

      await this.activateBackend(fallbackSelection.backend)
      this.markRecoveredBackendInitializationFailure(
        primarySelection.backend,
        fallbackSelection.backend,
        fallbackSelection.fallbackReason
      )
      return fallbackSelection
    }
  }

  private async activateBackend(kind: RenderBackendKind): Promise<void> {
    const backend = this.createBackend(kind)

    try {
      await backend.init()
      this.activeBackend = backend
    } catch (error) {
      this.safeDisposeBackend(backend)
      throw error
    }
  }

  public dispose(): void {
    if (!this.activeBackend) {
      return
    }

    const backend = this.activeBackend
    const runtimeInfo = backend.getRuntimeInfo()
    this.activeBackend = null
    this.webglBackend = null
    this.webgpuBackend = null
    try {
      backend.dispose()
    } finally {
      this.capabilityManager.clearManagedFeatureSupportStates()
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
    }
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
        recoveredInitFailureBackend: null,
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
        recoveredInitFailureBackend: null,
      }
    }

    if (supportsWebGL) {
      return {
        backend: 'webgl',
        selectionMode: 'auto-default',
        selectionReason: 'auto-prefer-webgl-stable-default',
        fallbackApplied: false,
        fallbackReason: null,
        recoveredInitFailureBackend: null,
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
        recoveredInitFailureBackend: null,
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

  private buildInitFailureFallbackSelection(
    selection: BackendSelectionResult,
    error: unknown
  ): BackendSelectionResult | null {
    if (this.context.configManager.renderer.backend !== 'auto') {
      return null
    }

    const fallbackBackend = this.getAlternateSupportedBackend(selection.backend)

    if (!fallbackBackend) {
      return null
    }

    if (selection.backend === 'webgl' && fallbackBackend === 'webgpu') {
      return {
        backend: 'webgpu',
        selectionMode: 'auto-fallback',
        selectionReason: 'auto-fallback-webgpu-when-webgl-init-failed',
        fallbackApplied: true,
        fallbackReason: this.buildBackendInitFailureFallbackReason(
          'webgl',
          'webgpu',
          error
        ),
        recoveredInitFailureBackend: 'webgl',
      }
    }

    if (selection.backend === 'webgpu' && fallbackBackend === 'webgl') {
      return {
        backend: 'webgl',
        selectionMode: 'auto-fallback',
        selectionReason: 'auto-fallback-webgl-when-webgpu-init-failed',
        fallbackApplied: true,
        fallbackReason: this.buildBackendInitFailureFallbackReason(
          'webgpu',
          'webgl',
          error
        ),
        recoveredInitFailureBackend: 'webgpu',
      }
    }

    return null
  }

  private getAlternateSupportedBackend(
    backend: RenderBackendKind
  ): RenderBackendKind | null {
    const alternateBackend = backend === 'webgl' ? 'webgpu' : 'webgl'

    return this.capabilityManager.supportsBackend(alternateBackend)
      ? alternateBackend
      : null
  }

  private markRecoveredBackendInitializationFailure(
    failedBackend: RenderBackendKind,
    fallbackBackend: RenderBackendKind,
    recoveryReason: string | null
  ): void {
    this.context.diagnosticsManager.markMostRecentErrorRecovered({
      code: RENDER_ERROR_CODES.RENDERER_CREATE_FAILED,
      module: failedBackend === 'webgl' ? 'WebGLRenderBackend' : 'WebGPURenderBackend',
      action: 'init',
      recoveredBy: 'RenderBackendManager',
      recoveryReason: recoveryReason ?? 'Renderer initialization failure was recovered by fallback.',
      fallbackApplied: true,
      fallbackTarget: fallbackBackend,
    })
  }

  private recordSelectionEvent(
    selection: BackendSelectionResult,
    resolvedBackend: RenderBackendState
  ): void {
    const recoveredInitFailure = selection.recoveredInitFailureBackend !== null
    const fallbackContext = {
      requestedBackend: this.context.configManager.renderer.backend,
      resolvedBackend,
      selectionMode: selection.selectionMode,
      selectionReason: selection.selectionReason,
      fallbackApplied: selection.fallbackApplied,
      fallbackReason: selection.fallbackReason,
      recoveredInitFailure,
      failedBackend: selection.recoveredInitFailureBackend,
      fallbackBackend: resolvedBackend,
    }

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
        context: fallbackContext,
      })
      this.context.diagnosticsManager.recordDegradation({
        module: 'RenderBackendManager',
        target: 'renderer',
        kind: 'fallback',
        backend: resolvedBackend,
        reason: selection.fallbackReason ?? 'Renderer fallback applied.',
        phase: 'init',
        context: fallbackContext,
      })
    }

    if (selection.recoveredInitFailureBackend) {
      this.context.diagnosticsManager.recordEvent({
        level: 'info',
        module: 'RenderBackendManager',
        event: 'rendererInitFailureRecovered',
        message:
          selection.fallbackReason ??
          `Renderer initialization failure on "${selection.recoveredInitFailureBackend}" was recovered by fallback.`,
        phase: 'init',
        context: {
          requestedBackend: this.context.configManager.renderer.backend,
          failedBackend: selection.recoveredInitFailureBackend,
          fallbackBackend: resolvedBackend,
          resolvedBackend,
          selectionMode: selection.selectionMode,
          selectionReason: selection.selectionReason,
          fallbackApplied: selection.fallbackApplied,
          fallbackReason: selection.fallbackReason,
        },
      })
    }
  }

  private buildBackendInitFailureFallbackReason(
    failedBackend: RenderBackendKind,
    fallbackBackend: RenderBackendKind,
    error: unknown
  ): string {
    const errorMessage =
      error instanceof Error && error.message.trim().length > 0
        ? ` Error: ${error.message}`
        : ''

    return `The ${failedBackend.toUpperCase()} backend failed during initialization, so the auto strategy falls back to ${fallbackBackend.toUpperCase()}.${errorMessage}`
  }

  private safeDisposeBackend(backend: IRenderBackend): void {
    try {
      backend.dispose()
    } catch {
      // 初始化失败才是主错误，清理异常不能覆盖真正的失败原因。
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
