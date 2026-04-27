import { CerebroError, normalizeToCerebroErrorPayload } from '../diagnostics/CerebroError'
import { WEBGPU_POSTFX_ERROR_CODES } from '../diagnostics/error-codes'
import type { DiagnosticsManager } from '../diagnostics/DiagnosticsManager'
import type { CerebroErrorPayload, DiagnosticDegradationRecord } from '../diagnostics/types'
import type { LifecycleParticipant } from '../lifecycle/types'
import type { CapabilityManager } from '../capabilities/CapabilityManager'
import type { RenderBackendState, RenderFeatureSupportState } from '../render/types'
import type {
  WebGPUPostFXBackend,
  WebGPUPostFXEffectDefinition,
  WebGPUPostFXEffectSnapshot,
  WebGPUPostFXEffectStatus,
  WebGPUPostFXState,
} from './types'

interface InternalWebGPUPostFXEffectEntry {
  id: string
  label: string | null
  backend: WebGPUPostFXBackend
  enable: WebGPUPostFXEffectDefinition['enable']
  disable: WebGPUPostFXEffectDefinition['disable']
  status: WebGPUPostFXEffectStatus
  enableCount: number
  lastEnabledAt: number | null
  lastDisabledAt: number | null
  lastDurationMs: number | null
  lastErrorMessage: string | null
}

interface WebGPUPostFXManagerOptions {
  featureEnabled?: boolean
}

export class WebGPUPostFXManager implements LifecycleParticipant {
  private readonly effects = new Map<string, InternalWebGPUPostFXEffectEntry>()
  private readonly enablingEffectIds = new Set<string>()
  private readonly featureEnabled: boolean

  constructor(
    private readonly capabilityManager: Pick<CapabilityManager, 'state'>,
    private readonly diagnosticsManager: DiagnosticsManager,
    options: WebGPUPostFXManagerOptions = {}
  ) {
    this.featureEnabled = options.featureEnabled ?? true
  }

  public get state(): Readonly<WebGPUPostFXState> {
    const activeBackend = this.capabilityManager.state.backend
    const support = createWebGPUPostFXSupportState(activeBackend, this.featureEnabled)
    const effects = [...this.effects.values()].map((effect) => this.toEffectSnapshot(effect))

    return {
      activeBackend,
      support,
      webgpuPostFXSupported: support.mode === 'native',
      registeredEffectCount: effects.length,
      enabledEffectCount: effects.filter((effect) => effect.status === 'enabled').length,
      effects,
    }
  }

  public registerEffect(definition: WebGPUPostFXEffectDefinition): boolean {
    const id = definition.id.trim()

    if (id.length === 0 || this.effects.has(id)) {
      return false
    }

    const entry: InternalWebGPUPostFXEffectEntry = {
      id,
      label: definition.label?.trim() || null,
      backend: definition.backend ?? 'webgpu',
      enable: definition.enable,
      disable: definition.disable,
      status: 'idle',
      enableCount: 0,
      lastEnabledAt: null,
      lastDisabledAt: null,
      lastDurationMs: null,
      lastErrorMessage: null,
    }

    this.effects.set(id, entry)
    this.diagnosticsManager.recordEvent({
      level: 'info',
      module: 'WebGPUPostFXManager',
      event: 'webgpuPostFxEffectRegistered',
      message: `WebGPU post-FX effect "${id}" registered successfully.`,
      phase: 'runtime',
      context: {
        effectId: id,
        backend: entry.backend,
      },
    })

    return true
  }

  public unregisterEffect(effectId: string): boolean {
    const entry = this.effects.get(effectId)

    if (!entry || this.enablingEffectIds.has(effectId) || entry.status === 'enabled') {
      return false
    }

    this.effects.delete(effectId)
    this.diagnosticsManager.recordEvent({
      level: 'info',
      module: 'WebGPUPostFXManager',
      event: 'webgpuPostFxEffectUnregistered',
      message: `WebGPU post-FX effect "${effectId}" unregistered successfully.`,
      phase: 'runtime',
      context: {
        effectId,
        backend: entry.backend,
      },
    })

    return true
  }

  public async enableEffect(effectId: string): Promise<void> {
    const entry = this.effects.get(effectId)

    if (!entry) {
      this.throwStructuredError({
        code: WEBGPU_POSTFX_ERROR_CODES.EFFECT_NOT_FOUND,
        level: 'error',
        message: `WebGPU post-FX effect "${effectId}" is not registered.`,
        module: 'WebGPUPostFXManager',
        phase: 'runtime',
        action: 'enableEffect',
        context: {
          effectId,
        },
      })
    }

    if (this.enablingEffectIds.has(effectId) || entry.status === 'enabled') {
      this.throwStructuredError({
        code: WEBGPU_POSTFX_ERROR_CODES.EFFECT_ALREADY_ENABLED,
        level: 'warn',
        message: `WebGPU post-FX effect "${effectId}" is already enabled or enabling.`,
        module: 'WebGPUPostFXManager',
        phase: 'runtime',
        action: 'enableEffect',
        context: {
          effectId,
          backend: entry.backend,
        },
      })
    }

    const activeBackend = this.capabilityManager.state.backend

    if (!this.featureEnabled) {
      const reason = 'WebGPUPostFXManager is disabled by config.features.webgpuPostfx.enabled.'
      this.recordDegradation('feature-disabled', activeBackend, reason, {
        effectId,
        requiredBackend: entry.backend,
        activeBackend,
      })
      this.throwStructuredError({
        code: WEBGPU_POSTFX_ERROR_CODES.FEATURE_DISABLED,
        level: 'error',
        message: reason,
        module: 'WebGPUPostFXManager',
        phase: 'runtime',
        action: 'enableEffect',
        context: {
          effectId,
          requiredBackend: entry.backend,
          activeBackend,
        },
        fallbackApplied: false,
      })
    }

    if (activeBackend !== entry.backend) {
      const reason = `WebGPU post-FX effect "${effectId}" requires an active "${entry.backend}" backend, but current backend is "${activeBackend}".`
      this.recordDegradation('unsupported', activeBackend, reason, {
        effectId,
        requiredBackend: entry.backend,
        activeBackend,
      })
      this.throwStructuredError({
        code: WEBGPU_POSTFX_ERROR_CODES.BACKEND_UNSUPPORTED,
        level: 'error',
        message: reason,
        module: 'WebGPUPostFXManager',
        phase: 'runtime',
        action: 'enableEffect',
        context: {
          effectId,
          requiredBackend: entry.backend,
          activeBackend,
        },
        fallbackApplied: false,
      })
    }

    const enableCount = entry.enableCount + 1
    const startedAt = Date.now()
    this.enablingEffectIds.add(effectId)
    entry.status = 'enabling'
    entry.lastEnabledAt = startedAt
    entry.lastDurationMs = null
    entry.lastErrorMessage = null

    this.diagnosticsManager.recordEvent({
      level: 'info',
      module: 'WebGPUPostFXManager',
      event: 'webgpuPostFxEffectEnableStarted',
      message: `WebGPU post-FX effect "${effectId}" enable started.`,
      phase: 'runtime',
      context: {
        effectId,
        backend: entry.backend,
        enableCount,
      },
    })

    try {
      await entry.enable({
        backend: entry.backend,
        enableCount,
      })

      const completedAt = Date.now()
      entry.status = 'enabled'
      entry.enableCount = enableCount
      entry.lastDurationMs = completedAt - startedAt

      this.diagnosticsManager.recordEvent({
        level: 'info',
        module: 'WebGPUPostFXManager',
        event: 'webgpuPostFxEffectEnabled',
        message: `WebGPU post-FX effect "${effectId}" enabled successfully.`,
        phase: 'runtime',
        context: {
          effectId,
          backend: entry.backend,
          enableCount,
          durationMs: entry.lastDurationMs,
        },
      })
    } catch (error) {
      const completedAt = Date.now()
      entry.status = 'failed'
      entry.enableCount = enableCount
      entry.lastDurationMs = completedAt - startedAt
      entry.lastErrorMessage = error instanceof Error ? error.message : String(error)

      const normalizedError = normalizeToCerebroErrorPayload(error, {
        code: WEBGPU_POSTFX_ERROR_CODES.EFFECT_ENABLE_FAILED,
        level: 'error',
        message: `WebGPU post-FX effect "${effectId}" enable failed.`,
        module: 'WebGPUPostFXManager',
        phase: 'runtime',
        action: 'enableEffect',
        context: {
          effectId,
          backend: entry.backend,
          enableCount,
        },
      })

      const { timestamp: _timestamp, ...payload } = normalizedError
      this.diagnosticsManager.recordError(payload)
      throw new CerebroError(payload)
    } finally {
      this.enablingEffectIds.delete(effectId)
    }
  }

  public async disableEffect(effectId: string): Promise<boolean> {
    const entry = this.effects.get(effectId)

    if (!entry || this.enablingEffectIds.has(effectId) || entry.status !== 'enabled') {
      return false
    }

    await entry.disable?.()
    entry.status = 'idle'
    entry.lastDisabledAt = Date.now()

    this.diagnosticsManager.recordEvent({
      level: 'info',
      module: 'WebGPUPostFXManager',
      event: 'webgpuPostFxEffectDisabled',
      message: `WebGPU post-FX effect "${effectId}" disabled successfully.`,
      phase: 'runtime',
      context: {
        effectId,
        backend: entry.backend,
      },
    })

    return true
  }

  public async dispose(): Promise<void> {
    for (const [effectId, entry] of this.effects.entries()) {
      if (entry.status === 'enabled') {
        await entry.disable?.()
      }

      this.effects.delete(effectId)
    }

    this.enablingEffectIds.clear()
  }

  private toEffectSnapshot(
    effect: InternalWebGPUPostFXEffectEntry
  ): WebGPUPostFXEffectSnapshot {
    return {
      id: effect.id,
      label: effect.label,
      backend: effect.backend,
      status: effect.status,
      enableCount: effect.enableCount,
      lastEnabledAt: effect.lastEnabledAt,
      lastDisabledAt: effect.lastDisabledAt,
      lastDurationMs: effect.lastDurationMs,
      lastErrorMessage: effect.lastErrorMessage,
    }
  }

  private recordDegradation(
    kind: DiagnosticDegradationRecord['kind'],
    backend: RenderBackendState,
    reason: string,
    context: Record<string, unknown>
  ): void {
    const event =
      kind === 'feature-disabled'
        ? 'webgpuPostFxFeatureDisabled'
        : 'webgpuPostFxCapabilityUnavailable'

    this.diagnosticsManager.recordEvent({
      level: 'info',
      module: 'WebGPUPostFXManager',
      event,
      message: reason,
      phase: 'runtime',
      context,
    })
    this.diagnosticsManager.recordDegradation({
      module: 'WebGPUPostFXManager',
      target: 'webgpu-postfx',
      kind,
      backend,
      reason,
      phase: 'runtime',
      context,
    })
  }

  private throwStructuredError(
    payload: Omit<CerebroErrorPayload, 'timestamp'>
  ): never {
    this.diagnosticsManager.recordError(payload)
    throw new CerebroError(payload)
  }
}

function createWebGPUPostFXSupportState(
  activeBackend: RenderBackendState,
  featureEnabled: boolean
): RenderFeatureSupportState {
  if (!featureEnabled) {
    return {
      activeBackend,
      mode: 'unsupported',
      reason: 'WebGPUPostFXManager is disabled by config.features.webgpuPostfx.enabled.',
    }
  }

  if (activeBackend === 'webgpu') {
    return {
      activeBackend,
      mode: 'native',
      reason: null,
    }
  }

  if (activeBackend === 'unknown') {
    return {
      activeBackend,
      mode: 'unsupported',
      reason:
        'WebGPUPostFXManager is waiting for a resolved renderer backend before WebGPU post-FX effects can be enabled.',
    }
  }

  return {
    activeBackend,
    mode: 'unsupported',
    reason:
      'WebGPUPostFXManager requires an active "webgpu" backend before WebGPU post-FX effects can be enabled.',
  }
}
