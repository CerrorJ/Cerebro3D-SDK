import { CerebroError, normalizeToCerebroErrorPayload } from '../diagnostics/CerebroError'
import { WEBGPU_POSTFX_ERROR_CODES } from '../diagnostics/error-codes'
import type { DiagnosticsManager } from '../diagnostics/DiagnosticsManager'
import type { CerebroErrorPayload, DiagnosticDegradationRecord } from '../diagnostics/types'
import type { LifecycleParticipant } from '../lifecycle/types'
import type { CapabilityManager } from '../capabilities/CapabilityManager'
import type { RenderBackendState, RenderFeatureSupportState } from '../render/types'
import type {
  PostProcessingManager,
} from '../postprocessing/PostProcessingManager'
import type {
  PostProcessingOutputColorSpace,
  PostProcessingOutputStyle,
  PostProcessingQualityProfile,
  PostProcessingResolutionStrategy,
  PostProcessingState,
  PostProcessingToneMapping,
} from '../postprocessing/types'
import type {
  WebGPUPostFXBackend,
  WebGPUPostFXEffectDefinition,
  WebGPUPostFXEffectPipelineBindingDefinition,
  WebGPUPostFXEffectPipelineBindingSnapshot,
  WebGPUPostFXEffectPostProcessingBindingDefinition,
  WebGPUPostFXEffectPostProcessingBindingSnapshot,
  WebGPUPostFXEffectSnapshot,
  WebGPUPostFXEffectStatus,
  WebGPUPostFXPipelineDefinition,
  WebGPUPostFXPipelineLifecycleContext,
  WebGPUPostFXPipelineProviderDescriptorDefinition,
  WebGPUPostFXPipelineProviderDescriptorSnapshot,
  WebGPUPostFXPipelineSnapshot,
  WebGPUPostFXProvider,
  WebGPUPostFXProviderApplyMetrics,
  WebGPUPostFXProviderApplyResult,
  WebGPUPostFXProviderApplyResultSnapshot,
  WebGPUPostFXProviderEffectContext,
  WebGPUPostFXProviderPipelineContext,
  WebGPUPostFXState,
} from './types'

interface InternalWebGPUPostFXPipelineEntry {
  id: string
  label: string | null
  kind: WebGPUPostFXPipelineDefinition['kind']
  stage: NonNullable<WebGPUPostFXPipelineDefinition['stage']>
  providerDescriptor: WebGPUPostFXPipelineProviderDescriptorSnapshot | null
  acquire: WebGPUPostFXPipelineDefinition['acquire']
  release: WebGPUPostFXPipelineDefinition['release']
  lastAcquiredAt: number | null
  lastReleasedAt: number | null
  lastErrorMessage: string | null
}

interface InternalWebGPUPostFXEffectEntry {
  id: string
  label: string | null
  backend: WebGPUPostFXBackend
  pipelineBindings: WebGPUPostFXEffectPipelineBindingDefinition[]
  postProcessingBindings: WebGPUPostFXEffectPostProcessingBindingDefinition[]
  provider: WebGPUPostFXProvider | null
  enable: WebGPUPostFXEffectDefinition['enable']
  disable: WebGPUPostFXEffectDefinition['disable']
  status: WebGPUPostFXEffectStatus
  enableCount: number
  lastEnabledAt: number | null
  lastDisabledAt: number | null
  lastDurationMs: number | null
  lastErrorMessage: string | null
  boundPipelines: WebGPUPostFXEffectPipelineBindingSnapshot[]
  boundPostProcessingBindings: WebGPUPostFXEffectPostProcessingBindingSnapshot[]
  lastApplyResult: WebGPUPostFXProviderApplyResultSnapshot | null
}

interface InternalActivePipelineClaim {
  effectId: string
}

interface ResolvedWebGPUPostFXPipelineBinding {
  pipeline: InternalWebGPUPostFXPipelineEntry
  snapshot: WebGPUPostFXEffectPipelineBindingSnapshot
}

interface ResolvedWebGPUPostFXPostProcessingBinding {
  snapshot: WebGPUPostFXEffectPostProcessingBindingSnapshot
}

interface ActivePostFXEffect {
  effect: InternalWebGPUPostFXEffectEntry
  enableCount: number
  startedAt: number
  pipelines: ResolvedWebGPUPostFXPipelineBinding[]
  postProcessing: ResolvedWebGPUPostFXPostProcessingBinding[]
  acquired: ResolvedWebGPUPostFXPipelineBinding[]
  coordinated: ResolvedWebGPUPostFXPostProcessingBinding[]
  created: WebGPUPostFXEffectPipelineBindingSnapshot[]
  providerAcquired: WebGPUPostFXEffectPipelineBindingSnapshot[]
  enableAttempted: boolean
  setupPending: boolean
  pendingPipelineId: string | null
  closed: boolean
  cancelled: CerebroError | null
  cancel(error: CerebroError): void
  cleanupPromise: Promise<unknown[]> | null
  cleanupComplete: boolean
  cleanupErrors: unknown[]
  disablePromise: Promise<boolean> | null
}

type PostProcessingCoordinator = Pick<
  PostProcessingManager,
  | 'state'
  | 'setEnabled'
  | 'applyQualityProfile'
  | 'setResolutionStrategy'
  | 'setResolutionScale'
  | 'applyOutputStyle'
  | 'setToneMapping'
  | 'setToneMappingExposure'
  | 'setOutputColorSpace'
>

interface WebGPUPostFXManagerOptions {
  featureEnabled?: boolean
  postProcessingCoordinator?: PostProcessingCoordinator
}

export class WebGPUPostFXManager implements LifecycleParticipant {
  private readonly pipelines = new Map<string, InternalWebGPUPostFXPipelineEntry>()
  private readonly effects = new Map<string, InternalWebGPUPostFXEffectEntry>()
  private readonly enablingEffectIds = new Set<string>()
  private readonly activePipelineClaims = new Map<string, InternalActivePipelineClaim[]>()
  private readonly featureEnabled: boolean
  private readonly postProcessingCoordinator: PostProcessingCoordinator | null
  private activePostProcessingOwnerEffectId: string | null = null
  private readonly activeEffects = new Map<string, ActivePostFXEffect>()
  private disposed = false
  private disposal: Promise<void> | null = null

  constructor(
    private readonly capabilityManager: Pick<CapabilityManager, 'state'>,
    private readonly diagnosticsManager: DiagnosticsManager,
    options: WebGPUPostFXManagerOptions = {}
  ) {
    this.featureEnabled = options.featureEnabled ?? true
    this.postProcessingCoordinator = options.postProcessingCoordinator ?? null
  }

  public get state(): Readonly<WebGPUPostFXState> {
    const activeBackend = this.capabilityManager.state.backend
    const support = createWebGPUPostFXSupportState(activeBackend, this.featureEnabled)
    const pipelines = [...this.pipelines.values()].map((pipeline) =>
      this.toPipelineSnapshot(pipeline)
    )
    const effects = [...this.effects.values()].map((effect) => this.toEffectSnapshot(effect))

    return {
      activeBackend,
      support,
      webgpuPostFXSupported: support.mode === 'native',
      registeredPipelineCount: pipelines.length,
      registeredEffectCount: effects.length,
      enabledEffectCount: effects.filter((effect) => effect.status === 'enabled').length,
      activeBindingCount: [...this.activePipelineClaims.values()].reduce(
        (count, claims) => count + claims.length,
        0
      ),
      activePostProcessingBindingCount: effects.reduce(
        (count, effect) => count + effect.boundPostProcessingCount,
        0
      ),
      pipelines,
      effects,
    }
  }

  public registerPipeline(definition: WebGPUPostFXPipelineDefinition): boolean {
    const id = definition.id.trim()

    if (this.disposed || id.length === 0 || this.pipelines.has(id)) {
      return false
    }

    const entry: InternalWebGPUPostFXPipelineEntry = {
      id,
      label: definition.label?.trim() || null,
      kind: definition.kind,
      stage: definition.stage ?? 'main',
      providerDescriptor: this.toPipelineProviderDescriptorSnapshot(
        definition.kind,
        definition.providerDescriptor
      ),
      acquire: definition.acquire,
      release: definition.release,
      lastAcquiredAt: null,
      lastReleasedAt: null,
      lastErrorMessage: null,
    }

    this.pipelines.set(id, entry)
    this.diagnosticsManager.recordEvent({
      level: 'info',
      module: 'WebGPUPostFXManager',
      event: 'webgpuPostFxPipelineRegistered',
      message: `WebGPU post-FX pipeline "${id}" registered successfully.`,
      phase: 'runtime',
      context: {
        pipelineId: id,
        pipelineKind: entry.kind,
        stage: entry.stage,
      },
    })

    return true
  }

  public registerEffect(definition: WebGPUPostFXEffectDefinition): boolean {
    const id = definition.id.trim()

    if (this.disposed || id.length === 0 || this.effects.has(id)) {
      return false
    }

    const entry: InternalWebGPUPostFXEffectEntry = {
      id,
      label: definition.label?.trim() || null,
      backend: definition.backend ?? 'webgpu',
      pipelineBindings: definition.pipelineBindings ?? [],
      postProcessingBindings: definition.postProcessingBindings ?? [],
      provider: definition.provider ?? null,
      enable: definition.enable,
      disable: definition.disable,
      status: 'idle',
      enableCount: 0,
      lastEnabledAt: null,
      lastDisabledAt: null,
      lastDurationMs: null,
      lastErrorMessage: null,
      boundPipelines: [],
      boundPostProcessingBindings: [],
      lastApplyResult: null,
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
        boundPipelineCount: entry.pipelineBindings.length,
        postProcessingBindingCount: entry.postProcessingBindings.length,
      },
    })

    return true
  }

  public unregisterPipeline(pipelineId: string): boolean {
    const entry = this.pipelines.get(pipelineId)

    if (!entry || this.hasActivePipelineClaims(pipelineId)) {
      return false
    }

    this.pipelines.delete(pipelineId)
    this.diagnosticsManager.recordEvent({
      level: 'info',
      module: 'WebGPUPostFXManager',
      event: 'webgpuPostFxPipelineUnregistered',
      message: `WebGPU post-FX pipeline "${pipelineId}" unregistered successfully.`,
      phase: 'runtime',
      context: {
        pipelineId,
        pipelineKind: entry.kind,
        stage: entry.stage,
      },
    })

    return true
  }

  public unregisterEffect(effectId: string): boolean {
    const entry = this.effects.get(effectId)

    if (!entry || this.activeEffects.has(effectId) || this.enablingEffectIds.has(effectId)) {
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
        postProcessingBindingCount: entry.postProcessingBindings.length,
      },
    })

    return true
  }

  public async enableEffect(effectId: string): Promise<void> {
    if (this.disposed) {
      this.throwStructuredError({
        code: WEBGPU_POSTFX_ERROR_CODES.EFFECT_ENABLE_FAILED, level: 'error',
        module: 'WebGPUPostFXManager', phase: 'runtime', action: 'enableEffect',
        message: 'WebGPU post-FX manager is disposed.', context: { effectId, disposed: true },
      })
    }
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

    if (this.activeEffects.has(effectId) || this.enablingEffectIds.has(effectId)) {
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
    const resolvedBindings = this.resolveEffectBindings(entry, enableCount)
    const resolvedPostProcessingBindings = this.resolveEffectPostProcessingBindings(
      entry,
      enableCount
    )
    entry.boundPostProcessingBindings = resolvedPostProcessingBindings.map(
      (binding) => binding.snapshot
    )
    if (entry.boundPostProcessingBindings.length > 0) {
      this.activePostProcessingOwnerEffectId = effectId
    }
    let cancel!: (error: CerebroError) => void
    const cancellation = new Promise<never>((_resolve, reject) => { cancel = reject })
    const runtime: ActivePostFXEffect = {
      effect: entry, enableCount, startedAt, pipelines: resolvedBindings,
      postProcessing: resolvedPostProcessingBindings, acquired: [], coordinated: [],
      created: [], providerAcquired: [], enableAttempted: false, setupPending: false,
      pendingPipelineId: null, closed: false, cancelled: null, cancel,
      cleanupPromise: null, cleanupComplete: false, cleanupErrors: [], disablePromise: null,
    }
    this.activeEffects.set(effectId, runtime)
    for (const binding of resolvedBindings) {
      this.addActivePipelineClaim(binding.snapshot.pipelineId, { effectId })
    }
    this.enablingEffectIds.add(effectId)
    entry.status = 'enabling'
    entry.lastEnabledAt = startedAt
    entry.lastDurationMs = null
    entry.lastErrorMessage = null
    entry.boundPipelines = []
    entry.lastApplyResult = null
    this.diagnosticsManager.recordEvent({
      level: 'info', module: 'WebGPUPostFXManager', event: 'webgpuPostFxEffectEnableStarted',
      phase: 'runtime', message: `WebGPU post-FX effect "${effectId}" enable started.`,
      context: { effectId, backend: entry.backend, enableCount,
        boundPipelineCount: resolvedBindings.length,
        postProcessingBindingCount: resolvedPostProcessingBindings.length },
    })
    // Install the ledger before invoking any user/provider code, including reentrant hooks.
    const worker = this.enableRuntime(runtime)
    return Promise.race([worker, cancellation])
  }

  public disableEffect(effectId: string): Promise<boolean> {
    const runtime = this.activeEffects.get(effectId)
    if (runtime?.disablePromise) return runtime.disablePromise
    if (!runtime || runtime.effect.status !== 'enabled' || runtime.closed) return Promise.resolve(false)
    runtime.closed = true
    runtime.effect.status = 'idle'
    runtime.disablePromise = Promise.resolve().then(async () => {
      const errors = await this.cleanupRuntime(runtime)
      if (errors.length) throw this.cleanupError(`WebGPU post-FX effect "${effectId}" disable failed.`, errors)
      this.diagnosticsManager.recordEvent({
        level: 'info', module: 'WebGPUPostFXManager', event: 'webgpuPostFxEffectDisabled',
        phase: 'runtime', message: `WebGPU post-FX effect "${effectId}" disabled successfully.`,
        context: { effectId, backend: runtime.effect.backend, postProcessingBindingCount: 0 },
      })
      return true
    })
    return runtime.disablePromise
  }

  public dispose(): Promise<void> {
    if (this.disposal) return this.disposal
    this.disposed = true
    const runtimes = [...this.activeEffects.values()]
    for (const runtime of runtimes) {
      runtime.closed = true
      const error = new CerebroError({
        code: WEBGPU_POSTFX_ERROR_CODES.EFFECT_ENABLE_FAILED, level: 'warn',
        module: 'WebGPUPostFXManager', phase: 'dispose', action: 'enableEffect',
        message: `WebGPU post-FX effect "${runtime.effect.id}" was cancelled by disposal.`,
        context: { effectId: runtime.effect.id, enableCount: runtime.enableCount, cancelled: true },
      })
      runtime.cancelled = error
      runtime.cancel(error)
      if (runtime.setupPending) this.diagnosticsManager.recordEvent({
        level: 'warn', module: 'WebGPUPostFXManager', event: 'webgpuPostFxCleanupDeferred',
        phase: 'dispose', message: 'External post-FX setup is pending; late completion retains rollback ownership.',
        context: { effectId: runtime.effect.id, enableCount: runtime.enableCount },
      })
    }
    this.effects.clear()
    this.pipelines.clear()
    this.enablingEffectIds.clear()
    this.activePipelineClaims.clear()
    this.activePostProcessingOwnerEffectId = null
    this.activeEffects.clear()
    this.disposal = Promise.resolve().then(async () => {
      const errors: unknown[] = []
      for (const runtime of runtimes) {
        // A pending acquisition may still use its dependencies. Its worker rolls
        // back after settlement; arbitrary external promises cannot be interrupted.
        errors.push(...await this.cleanupRuntime(runtime, runtime.setupPending))
      }
      if (errors.length) throw this.cleanupError('WebGPU post-FX manager cleanup failed.', errors)
    })
    return this.disposal
  }

  private async enableRuntime(runtime: ActivePostFXEffect): Promise<void> {
    const { effect, enableCount, startedAt } = runtime
    const pipelineBindings = runtime.pipelines.map((binding) => binding.snapshot)
    const postProcessingBindings = runtime.postProcessing.map((binding) => binding.snapshot)
    try {
      this.assertRuntimeOpen(runtime)
      for (const binding of runtime.pipelines) {
        this.assertRuntimeOpen(runtime)
        // Register the inverse before the hook: a rejected hook can partially acquire.
        runtime.acquired.push(binding)
        try {
          await this.setupRuntime(runtime, () => binding.pipeline.acquire?.(
            this.toPipelineLifecycleContext(effect.id, effect.backend, enableCount, binding.snapshot)), binding.snapshot.pipelineId)
          binding.pipeline.lastAcquiredAt = Date.now()
          binding.pipeline.lastErrorMessage = null
        } catch (error) {
          binding.pipeline.lastErrorMessage = error instanceof Error ? error.message : String(error)
          if (runtime.cancelled || error instanceof CerebroError) throw error
          this.throwStructuredError({
            code: WEBGPU_POSTFX_ERROR_CODES.EFFECT_BINDING_FAILED, level: 'error',
            module: 'WebGPUPostFXManager', phase: 'runtime', action: 'enableEffect', cause: error,
            message: `WebGPU post-FX effect "${effect.id}" failed while acquiring a bound pipeline.`,
            context: { effectId: effect.id, backend: effect.backend, enableCount, pipelineId: binding.snapshot.pipelineId },
          })
        }
      }
      for (const binding of runtime.postProcessing) {
        this.assertRuntimeOpen(runtime)
        const coordinator = this.postProcessingCoordinator!
        runtime.coordinated.push(binding)
        let currentValue: WebGPUPostFXEffectPostProcessingBindingSnapshot['value'] | undefined
        try {
          this.applyPostProcessingBinding(coordinator, binding.snapshot)
          this.assertRuntimeOpen(runtime)
          currentValue = this.getPostProcessingBindingValue(coordinator.state, binding.snapshot.kind)
          if (currentValue !== binding.snapshot.value) throw new Error('Post-processing binding was not applied.')
        } catch (error) {
          if (runtime.cancelled || error instanceof CerebroError) throw error
          this.throwStructuredError({
            code: WEBGPU_POSTFX_ERROR_CODES.POSTPROCESSING_COORDINATION_FAILED, level: 'error',
            module: 'WebGPUPostFXManager', phase: 'runtime', action: 'enableEffect', cause: error,
            message: `WebGPU post-FX effect "${effect.id}" failed while coordinating post-processing binding "${binding.snapshot.id}".`,
            context: { effectId: effect.id, backend: effect.backend, enableCount,
              bindingId: binding.snapshot.id, bindingKind: binding.snapshot.kind,
              expectedValue: binding.snapshot.value,
              actualValue: currentValue },
          })
        }
      }
      for (const pipeline of pipelineBindings) {
        const context = this.toProviderPipelineContext(effect, enableCount, pipeline, pipelineBindings, postProcessingBindings)
        if (effect.provider) {
          this.assertRuntimeOpen(runtime)
          runtime.created.push(pipeline)
          await this.setupRuntime(runtime, () => effect.provider?.createPipeline?.(context), pipeline.pipelineId)
          this.assertRuntimeOpen(runtime)
          runtime.providerAcquired.push(pipeline)
          await this.setupRuntime(runtime, () => effect.provider?.acquirePipeline?.(context), pipeline.pipelineId)
        }
      }
      this.assertRuntimeOpen(runtime)
      runtime.enableAttempted = true
      await this.setupRuntime(runtime, () => effect.enable({
        backend: effect.backend, enableCount, pipelineBindings, postProcessingBindings,
      }))
      const result = await this.setupRuntime(runtime, () => effect.provider?.applyEffect?.(
        this.toProviderEffectContext(effect, enableCount, pipelineBindings, postProcessingBindings)))
      this.assertRuntimeOpen(runtime)
      const duration = Date.now() - startedAt
      const snapshot = result === undefined ? null : this.toProviderApplyResultSnapshot(
        effect, enableCount, result, duration, pipelineBindings.length, postProcessingBindings.length)
      this.assertRuntimeOpen(runtime)
      effect.status = 'enabled'
      effect.enableCount = enableCount
      effect.lastDurationMs = duration
      effect.boundPipelines = pipelineBindings
      effect.boundPostProcessingBindings = postProcessingBindings
      effect.lastApplyResult = snapshot
      this.diagnosticsManager.recordEvent({
        level: 'info', module: 'WebGPUPostFXManager', event: 'webgpuPostFxEffectEnabled', phase: 'runtime',
        message: `WebGPU post-FX effect "${effect.id}" enabled successfully.`,
        context: { effectId: effect.id, backend: effect.backend, enableCount,
          boundPipelineCount: pipelineBindings.length, postProcessingBindingCount: postProcessingBindings.length, durationMs: duration },
      })
    } catch (error) {
      runtime.closed = true
      const errors = await this.cleanupRuntime(runtime)
      if (runtime.cancelled) {
        if (errors.length) this.cleanupError(`Late post-FX cleanup for "${effect.id}" failed.`, errors)
        throw runtime.cancelled
      }
      effect.status = 'failed'
      effect.enableCount = enableCount
      effect.lastDurationMs = Date.now() - startedAt
      effect.lastErrorMessage = error instanceof Error ? error.message : String(error)
      const normalized = normalizeToCerebroErrorPayload(error, {
        code: WEBGPU_POSTFX_ERROR_CODES.EFFECT_ENABLE_FAILED, level: 'error',
        module: 'WebGPUPostFXManager', phase: 'runtime', action: 'enableEffect',
        message: `WebGPU post-FX effect "${effect.id}" enable failed.`,
        context: { effectId: effect.id, backend: effect.backend, enableCount,
          boundPipelineCount: pipelineBindings.length, postProcessingBindingCount: postProcessingBindings.length },
      })
      const { timestamp: _timestamp, ...payload } = normalized
      if (errors.length) payload.context = { ...payload.context, cleanupErrors: errors }
      this.diagnosticsManager.recordError(payload)
      throw new CerebroError(payload)
    } finally {
      this.enablingEffectIds.delete(effect.id)
    }
  }

  private assertRuntimeOpen(runtime: ActivePostFXEffect): void {
    if (runtime.cancelled) throw runtime.cancelled
    if (runtime.closed || this.disposed) throw new Error('WebGPU post-FX execution is closed.')
  }

  private async setupRuntime<T>(runtime: ActivePostFXEffect, hook: () => T | Promise<T>, pipelineId: string | null = null): Promise<T> {
    this.assertRuntimeOpen(runtime)
    runtime.setupPending = true
    runtime.pendingPipelineId = pipelineId
    try {
      const result = await hook()
      this.assertRuntimeOpen(runtime)
      return result
    } finally {
      runtime.setupPending = false
      runtime.pendingPipelineId = null
    }
  }

  private cleanupRuntime(runtime: ActivePostFXEffect, partial = false): Promise<unknown[]> {
    if (runtime.cleanupComplete) return Promise.resolve(runtime.cleanupErrors)
    if (runtime.cleanupPromise) {
      const pending = runtime.cleanupPromise
      return partial ? pending : pending.then(() => this.cleanupRuntime(runtime))
    }
    // Pending per-pipeline setup retains only that pipeline's dependencies.
    // Effect enable/apply receives all bindings, so all are prerequisites until it settles.
    const pendingPipelineId = runtime.pendingPipelineId
    if (partial && pendingPipelineId === null) return Promise.resolve(runtime.cleanupErrors)
    runtime.cleanupPromise = Promise.resolve().then(async () => {
      const errors = runtime.cleanupErrors
      const { effect, enableCount } = runtime
      const pipelineBindings = runtime.pipelines.map((binding) => binding.snapshot)
      const postProcessingBindings = runtime.postProcessing.map((binding) => binding.snapshot)
      const attempt = async (hook: () => unknown) => {
        try { await hook() } catch (error) { errors.push(error) }
      }
      const take = <T>(items: T[], getId: (item: T) => string): T[] => {
        const eligible = (item: T) => !partial || getId(item) !== pendingPipelineId
        const selected = items.filter(eligible)
        items.splice(0, items.length, ...items.filter((item) => !eligible(item)))
        return selected.reverse()
      }
      if (!partial && runtime.enableAttempted) {
        runtime.enableAttempted = false
        await attempt(() => effect.disable?.({
          backend: effect.backend, enableCount, pipelineBindings, postProcessingBindings,
        }))
      }
      for (const pipeline of take(runtime.providerAcquired, (binding) => binding.pipelineId)) await attempt(async () => {
        try {
          await effect.provider?.releasePipeline?.(this.toProviderPipelineContext(
            effect, enableCount, pipeline, pipelineBindings, postProcessingBindings))
        } catch (error) {
          this.recordProviderCleanupFailure(effect, enableCount, pipeline, 'releasePipeline', error)
          throw error
        }
      })
      for (const pipeline of take(runtime.created, (binding) => binding.pipelineId)) await attempt(async () => {
        try {
          await effect.provider?.disposePipeline?.(this.toProviderPipelineContext(
            effect, enableCount, pipeline, pipelineBindings, postProcessingBindings))
        } catch (error) {
          this.recordProviderCleanupFailure(effect, enableCount, pipeline, 'disposePipeline', error)
          throw error
        }
      })
      for (const binding of (partial ? [] : runtime.coordinated.splice(0).reverse())) await attempt(() => {
        if (this.postProcessingCoordinator) this.applyPostProcessingBinding(this.postProcessingCoordinator, {
          ...binding.snapshot, value: binding.snapshot.previousValue,
        })
      })
      if (!partial && this.activePostProcessingOwnerEffectId === effect.id) this.activePostProcessingOwnerEffectId = null
      for (const binding of take(runtime.acquired, (binding) => binding.snapshot.pipelineId)) {
        await attempt(async () => {
          await binding.pipeline.release?.(this.toPipelineLifecycleContext(effect.id, effect.backend, enableCount, binding.snapshot))
          binding.pipeline.lastReleasedAt = Date.now()
        })
      }
      if (partial) return errors
      for (const binding of runtime.pipelines) this.removeActivePipelineClaim(binding.snapshot.pipelineId, effect.id)
      effect.boundPipelines = []
      effect.boundPostProcessingBindings = []
      // Keep the detached historical result observable after disable. It owns
      // no runtime resources and is reset when the next enable starts.
      effect.lastDisabledAt = Date.now()
      if (effect.status !== 'failed') effect.status = errors.length ? 'failed' : 'idle'
      if (errors.length) effect.lastErrorMessage = errors.map((error) => error instanceof Error ? error.message : String(error)).join('; ')
      if (this.activeEffects.get(effect.id) === runtime) this.activeEffects.delete(effect.id)
      runtime.cleanupComplete = true
      return errors
    }).finally(() => { runtime.cleanupPromise = null })
    return runtime.cleanupPromise
  }

  private cleanupError(message: string, errors: unknown[]): CerebroError {
    const error = new CerebroError({
      code: WEBGPU_POSTFX_ERROR_CODES.PROVIDER_CLEANUP_FAILED, level: 'error',
      module: 'WebGPUPostFXManager', phase: 'dispose', action: 'cleanup',
      message, cause: errors, context: { cleanupErrors: errors },
    })
    this.diagnosticsManager.recordError(error.payload)
    return error
  }

  private toPipelineSnapshot(
    pipeline: InternalWebGPUPostFXPipelineEntry
  ): WebGPUPostFXPipelineSnapshot {
    const claims = this.activePipelineClaims.get(pipeline.id) ?? []

    return {
      id: pipeline.id,
      label: pipeline.label,
      kind: pipeline.kind,
      stage: pipeline.stage,
      providerDescriptor: pipeline.providerDescriptor,
      activeBindingCount: claims.length,
      ownerEffectIds: claims.map((claim) => claim.effectId),
      lastAcquiredAt: pipeline.lastAcquiredAt,
      lastReleasedAt: pipeline.lastReleasedAt,
      lastErrorMessage: pipeline.lastErrorMessage,
    }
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
      providerAttached: effect.provider !== null,
      boundPipelineCount: effect.boundPipelines.length,
      boundPipelines:
        effect.boundPipelines.length > 0
          ? effect.boundPipelines
          : effect.pipelineBindings.map((binding) => this.toEffectBindingSnapshot(binding)),
      boundPostProcessingCount: effect.boundPostProcessingBindings.length,
      boundPostProcessingBindings:
        effect.boundPostProcessingBindings.length > 0
          ? effect.boundPostProcessingBindings
          : effect.postProcessingBindings.map((binding) =>
              this.toEffectPostProcessingBindingSnapshot(binding)
            ),
      lastApplyResult: effect.lastApplyResult,
    }
  }

  private toEffectBindingSnapshot(
    binding: WebGPUPostFXEffectPipelineBindingDefinition
  ): WebGPUPostFXEffectPipelineBindingSnapshot {
    const pipelineId = binding.pipelineId.trim()
    const pipeline = this.pipelines.get(pipelineId)

    return {
      pipelineId,
      pipelineLabel: pipeline?.label ?? null,
      pipelineKind: pipeline?.kind ?? null,
      stage: binding.stage ?? pipeline?.stage ?? 'main',
      alias: binding.alias?.trim() || null,
      providerDescriptor: pipeline?.providerDescriptor ?? null,
    }
  }

  private toEffectPostProcessingBindingSnapshot(
    binding: WebGPUPostFXEffectPostProcessingBindingDefinition
  ): WebGPUPostFXEffectPostProcessingBindingSnapshot {
    return {
      id: binding.id.trim(),
      kind: binding.kind,
      alias: binding.alias?.trim() || null,
      value: binding.value,
      previousValue: binding.value,
    }
  }

  private toPipelineProviderDescriptorSnapshot(
    kind: WebGPUPostFXPipelineDefinition['kind'],
    descriptor: WebGPUPostFXPipelineProviderDescriptorDefinition | null | undefined
  ): WebGPUPostFXPipelineProviderDescriptorSnapshot | null {
    if (!descriptor) {
      return null
    }

    const shaderCode =
      typeof descriptor.shaderCode === 'string'
        ? descriptor.shaderCode.trim() || null
        : null

    return {
      label:
        typeof descriptor.label === 'string'
          ? descriptor.label.trim() || null
          : null,
      shaderCode,
      entryPoint:
        typeof descriptor.entryPoint === 'string'
          ? descriptor.entryPoint.trim() || (shaderCode ? 'main' : null)
          : shaderCode
            ? 'main'
            : null,
      workgroups: descriptor.workgroups
        ? [
            descriptor.workgroups[0],
            descriptor.workgroups[1],
            descriptor.workgroups[2],
          ]
        : kind === 'compute' && shaderCode
          ? [1, 1, 1]
          : null,
      colorFormat:
        typeof descriptor.colorFormat === 'string'
          ? descriptor.colorFormat.trim() || null
          : null,
      depthFormat:
        typeof descriptor.depthFormat === 'string'
          ? descriptor.depthFormat.trim() || null
          : null,
      blendMode: descriptor.blendMode ?? null,
    }
  }

  private resolveEffectBindings(
    effect: InternalWebGPUPostFXEffectEntry,
    enableCount: number
  ): ResolvedWebGPUPostFXPipelineBinding[] {
    const pipelineIds = new Set<string>()
    const bindingAliases = new Set<string>()

    return effect.pipelineBindings.map((binding) => {
      const pipelineId = binding.pipelineId.trim()

      if (pipelineId.length === 0) {
        this.throwStructuredError({
          code: WEBGPU_POSTFX_ERROR_CODES.EFFECT_BINDING_FAILED,
          level: 'error',
          message: `WebGPU post-FX effect "${effect.id}" contains an empty pipeline binding.`,
          module: 'WebGPUPostFXManager',
          phase: 'runtime',
          action: 'enableEffect',
          context: {
            effectId: effect.id,
            backend: effect.backend,
            enableCount,
          },
        })
      }

      const pipeline = this.pipelines.get(pipelineId)

      if (!pipeline) {
        this.throwStructuredError({
          code: WEBGPU_POSTFX_ERROR_CODES.PIPELINE_NOT_FOUND,
          level: 'error',
          message: `WebGPU post-FX effect "${effect.id}" references an unknown pipeline "${pipelineId}".`,
          module: 'WebGPUPostFXManager',
          phase: 'runtime',
          action: 'enableEffect',
          context: {
            effectId: effect.id,
            backend: effect.backend,
            enableCount,
            pipelineId,
          },
        })
      }

      if (pipelineIds.has(pipelineId)) {
        this.throwStructuredError({
          code: WEBGPU_POSTFX_ERROR_CODES.EFFECT_BINDING_FAILED,
          level: 'error',
          message: `WebGPU post-FX effect "${effect.id}" contains a duplicated pipeline binding target "${pipelineId}".`,
          module: 'WebGPUPostFXManager',
          phase: 'runtime',
          action: 'enableEffect',
          context: {
            effectId: effect.id,
            backend: effect.backend,
            enableCount,
            pipelineId,
          },
        })
      }

      pipelineIds.add(pipelineId)

      if (binding.stage && binding.stage !== pipeline.stage) {
        this.throwStructuredError({
          code: WEBGPU_POSTFX_ERROR_CODES.EFFECT_BINDING_FAILED,
          level: 'error',
          message: `WebGPU post-FX effect "${effect.id}" contains a pipeline binding stage mismatch for pipeline "${pipelineId}".`,
          module: 'WebGPUPostFXManager',
          phase: 'runtime',
          action: 'enableEffect',
          context: {
            effectId: effect.id,
            backend: effect.backend,
            enableCount,
            pipelineId,
            bindingStage: binding.stage,
            pipelineStage: pipeline.stage,
          },
        })
      }

      if (!this.isPipelineKindStageCompatible(pipeline.kind, pipeline.stage)) {
        this.throwStructuredError({
          code: WEBGPU_POSTFX_ERROR_CODES.EFFECT_BINDING_FAILED,
          level: 'error',
          message: `WebGPU post-FX effect "${effect.id}" contains an incompatible pipeline kind/stage contract for pipeline "${pipelineId}".`,
          module: 'WebGPUPostFXManager',
          phase: 'runtime',
          action: 'enableEffect',
          context: {
            effectId: effect.id,
            backend: effect.backend,
            enableCount,
            pipelineId,
            pipelineKind: pipeline.kind,
            pipelineStage: pipeline.stage,
          },
        })
      }

      this.assertValidPipelineProviderDescriptor(effect, enableCount, pipeline)

      if (this.hasPipelineConflict(pipelineId)) {
        this.throwStructuredError({
          code: WEBGPU_POSTFX_ERROR_CODES.EFFECT_BINDING_FAILED,
          level: 'error',
          message: `WebGPU post-FX effect "${effect.id}" cannot bind pipeline "${pipelineId}" because it is already claimed by another enabled effect.`,
          module: 'WebGPUPostFXManager',
          phase: 'runtime',
          action: 'enableEffect',
          context: {
            effectId: effect.id,
            backend: effect.backend,
            enableCount,
            pipelineId,
            ownerEffectIds: (this.activePipelineClaims.get(pipelineId) ?? []).map(
              (claim) => claim.effectId
            ),
          },
        })
      }

      const bindingAlias = binding.alias?.trim() || null

      if (bindingAlias && bindingAliases.has(bindingAlias)) {
        this.throwStructuredError({
          code: WEBGPU_POSTFX_ERROR_CODES.EFFECT_BINDING_FAILED,
          level: 'error',
          message: `WebGPU post-FX effect "${effect.id}" contains a duplicated pipeline binding alias "${bindingAlias}".`,
          module: 'WebGPUPostFXManager',
          phase: 'runtime',
          action: 'enableEffect',
          context: {
            effectId: effect.id,
            backend: effect.backend,
            enableCount,
            pipelineId,
            alias: bindingAlias,
          },
        })
      }

      if (bindingAlias) {
        bindingAliases.add(bindingAlias)
      }

      return {
        pipeline,
        snapshot: {
          ...this.toEffectBindingSnapshot(binding),
          alias: bindingAlias,
        },
      }
    })
  }

  private resolveEffectPostProcessingBindings(
    effect: InternalWebGPUPostFXEffectEntry,
    enableCount: number
  ): ResolvedWebGPUPostFXPostProcessingBinding[] {
    if (effect.postProcessingBindings.length === 0) {
      return []
    }

    if (!this.postProcessingCoordinator) {
      this.throwStructuredError({
        code: WEBGPU_POSTFX_ERROR_CODES.POSTPROCESSING_BINDING_FAILED,
        level: 'error',
        message: `WebGPU post-FX effect "${effect.id}" requires a PostProcessingManager coordination target, but none is available.`,
        module: 'WebGPUPostFXManager',
        phase: 'runtime',
        action: 'enableEffect',
        context: {
          effectId: effect.id,
          backend: effect.backend,
          enableCount,
        },
      })
    }

    if (
      this.activePostProcessingOwnerEffectId &&
      this.activePostProcessingOwnerEffectId !== effect.id
    ) {
      this.throwStructuredError({
        code: WEBGPU_POSTFX_ERROR_CODES.POSTPROCESSING_BINDING_FAILED,
        level: 'error',
        message: `WebGPU post-FX effect "${effect.id}" cannot coordinate post-processing bindings while "${this.activePostProcessingOwnerEffectId}" already owns the shared post-processing coordination surface.`,
        module: 'WebGPUPostFXManager',
        phase: 'runtime',
        action: 'enableEffect',
        context: {
          effectId: effect.id,
          backend: effect.backend,
          enableCount,
          ownerEffectId: this.activePostProcessingOwnerEffectId,
        },
      })
    }

    const currentState = this.postProcessingCoordinator.state
    const bindingIds = new Set<string>()
    const bindingKinds = new Set<WebGPUPostFXEffectPostProcessingBindingDefinition['kind']>()
    const bindingAliases = new Set<string>()

    return effect.postProcessingBindings.map((binding) => {
      const bindingId = binding.id.trim()

      if (bindingId.length === 0) {
        this.throwStructuredError({
          code: WEBGPU_POSTFX_ERROR_CODES.POSTPROCESSING_BINDING_FAILED,
          level: 'error',
          message: `WebGPU post-FX effect "${effect.id}" contains an empty post-processing binding id.`,
          module: 'WebGPUPostFXManager',
          phase: 'runtime',
          action: 'enableEffect',
          context: {
            effectId: effect.id,
            backend: effect.backend,
            enableCount,
          },
        })
      }

      if (bindingIds.has(bindingId)) {
        this.throwStructuredError({
          code: WEBGPU_POSTFX_ERROR_CODES.POSTPROCESSING_BINDING_FAILED,
          level: 'error',
          message: `WebGPU post-FX effect "${effect.id}" contains a duplicated post-processing binding id "${bindingId}".`,
          module: 'WebGPUPostFXManager',
          phase: 'runtime',
          action: 'enableEffect',
          context: {
            effectId: effect.id,
            backend: effect.backend,
            enableCount,
            bindingId,
          },
        })
      }

      bindingIds.add(bindingId)

      if (bindingKinds.has(binding.kind)) {
        this.throwStructuredError({
          code: WEBGPU_POSTFX_ERROR_CODES.POSTPROCESSING_BINDING_FAILED,
          level: 'error',
          message: `WebGPU post-FX effect "${effect.id}" contains a duplicated post-processing binding kind "${binding.kind}".`,
          module: 'WebGPUPostFXManager',
          phase: 'runtime',
          action: 'enableEffect',
          context: {
            effectId: effect.id,
            backend: effect.backend,
            enableCount,
            bindingId,
            bindingKind: binding.kind,
          },
        })
      }

      bindingKinds.add(binding.kind)
      const bindingAlias = binding.alias?.trim() || null

      if (bindingAlias && bindingAliases.has(bindingAlias)) {
        this.throwStructuredError({
          code: WEBGPU_POSTFX_ERROR_CODES.POSTPROCESSING_BINDING_FAILED,
          level: 'error',
          message: `WebGPU post-FX effect "${effect.id}" contains a duplicated post-processing binding alias "${bindingAlias}".`,
          module: 'WebGPUPostFXManager',
          phase: 'runtime',
          action: 'enableEffect',
          context: {
            effectId: effect.id,
            backend: effect.backend,
            enableCount,
            bindingId,
            alias: bindingAlias,
          },
        })
      }

      this.assertValidPostProcessingBindingValue(effect.id, effect.backend, enableCount, binding)

      if (bindingAlias) {
        bindingAliases.add(bindingAlias)
      }

      return {
        snapshot: {
          id: bindingId,
          kind: binding.kind,
          alias: bindingAlias,
          value: binding.value,
          previousValue: this.getPostProcessingBindingValue(currentState, binding.kind),
        },
      }
    })
  }

  private hasPipelineConflict(pipelineId: string): boolean {
    return (this.activePipelineClaims.get(pipelineId) ?? []).length > 0
  }

  private hasActivePipelineClaims(pipelineId: string): boolean {
    return (this.activePipelineClaims.get(pipelineId) ?? []).length > 0
  }

  private isPipelineKindStageCompatible(
    kind: InternalWebGPUPostFXPipelineEntry['kind'],
    stage: InternalWebGPUPostFXPipelineEntry['stage']
  ): boolean {
    if (kind === 'compute') {
      return stage === 'setup' || stage === 'main'
    }

    return stage === 'main' || stage === 'composite'
  }

  private assertValidPipelineProviderDescriptor(
    effect: InternalWebGPUPostFXEffectEntry,
    enableCount: number,
    pipeline: InternalWebGPUPostFXPipelineEntry
  ): void {
    const descriptor = pipeline.providerDescriptor

    if (!descriptor) {
      return
    }

    const fail = (reason: string, extraContext: Record<string, unknown> = {}): never => {
      this.throwStructuredError({
        code: WEBGPU_POSTFX_ERROR_CODES.PIPELINE_DESCRIPTOR_FAILED,
        level: 'error',
        message: reason,
        module: 'WebGPUPostFXManager',
        phase: 'runtime',
        action: 'enableEffect',
        context: {
          effectId: effect.id,
          backend: effect.backend,
          enableCount,
          pipelineId: pipeline.id,
          pipelineKind: pipeline.kind,
          pipelineStage: pipeline.stage,
          ...extraContext,
        },
      })
    }

    if (
      descriptor.blendMode !== null &&
      descriptor.blendMode !== 'replace' &&
      descriptor.blendMode !== 'alpha' &&
      descriptor.blendMode !== 'additive'
    ) {
      fail(
        `WebGPU post-FX pipeline "${pipeline.id}" contains an invalid provider descriptor blend mode.`,
        {
          blendMode: descriptor.blendMode,
        }
      )
    }

    if (
      descriptor.workgroups !== null &&
      (descriptor.workgroups.length !== 3 ||
        descriptor.workgroups.some(
          (value) =>
            !Number.isInteger(value) || !Number.isFinite(value) || value <= 0
        ))
    ) {
      fail(
        `WebGPU post-FX pipeline "${pipeline.id}" requires positive integer provider descriptor workgroups.`,
        {
          workgroups: descriptor.workgroups,
        }
      )
    }

    if (pipeline.kind === 'render' && descriptor.workgroups !== null) {
      fail(
        `WebGPU post-FX render pipeline "${pipeline.id}" cannot declare compute workgroups in provider descriptor.`,
        {
          workgroups: descriptor.workgroups,
        }
      )
    }

    if (descriptor.entryPoint !== null && descriptor.shaderCode === null) {
      fail(
        `WebGPU post-FX pipeline "${pipeline.id}" cannot declare a provider descriptor entry point without shader code.`,
        {
          entryPoint: descriptor.entryPoint,
        }
      )
    }

    if (pipeline.kind === 'compute' && descriptor.shaderCode !== null) {
      if (descriptor.entryPoint === null) {
        fail(
          `WebGPU post-FX compute pipeline "${pipeline.id}" requires a provider descriptor entry point when shader code is declared.`
        )
      }

      if (descriptor.workgroups === null) {
        fail(
          `WebGPU post-FX compute pipeline "${pipeline.id}" requires provider descriptor workgroups when shader code is declared.`
        )
      }
    }
  }

  private addActivePipelineClaim(
    pipelineId: string,
    claim: InternalActivePipelineClaim
  ): void {
    const claims = this.activePipelineClaims.get(pipelineId) ?? []
    claims.push(claim)
    this.activePipelineClaims.set(pipelineId, claims)
  }

  private removeActivePipelineClaim(pipelineId: string, effectId: string): void {
    const claims = this.activePipelineClaims.get(pipelineId) ?? []
    const nextClaims = claims.filter((claim) => claim.effectId !== effectId)

    if (nextClaims.length === 0) {
      this.activePipelineClaims.delete(pipelineId)
      return
    }

    this.activePipelineClaims.set(pipelineId, nextClaims)
  }

  private toPipelineLifecycleContext(
    effectId: string,
    backend: WebGPUPostFXBackend,
    enableCount: number,
    binding: WebGPUPostFXEffectPipelineBindingSnapshot
  ): WebGPUPostFXPipelineLifecycleContext {
    return {
      backend,
      effectId,
      enableCount,
      pipelineId: binding.pipelineId,
      stage: binding.stage,
      alias: binding.alias,
    }
  }

  private toProviderEffectContext(
    effect: InternalWebGPUPostFXEffectEntry,
    enableCount: number,
    pipelineBindings: WebGPUPostFXEffectPipelineBindingSnapshot[],
    postProcessingBindings: WebGPUPostFXEffectPostProcessingBindingSnapshot[]
  ): WebGPUPostFXProviderEffectContext {
    return {
      backend: effect.backend,
      effectId: effect.id,
      effectLabel: effect.label,
      enableCount,
      pipelineBindings,
      postProcessingBindings,
    }
  }

  private toProviderPipelineContext(
    effect: InternalWebGPUPostFXEffectEntry,
    enableCount: number,
    pipeline: WebGPUPostFXEffectPipelineBindingSnapshot,
    pipelineBindings: WebGPUPostFXEffectPipelineBindingSnapshot[],
    postProcessingBindings: WebGPUPostFXEffectPostProcessingBindingSnapshot[]
  ): WebGPUPostFXProviderPipelineContext {
    return {
      ...this.toProviderEffectContext(
        effect,
        enableCount,
        pipelineBindings,
        postProcessingBindings
      ),
      pipeline,
    }
  }

  private toProviderApplyResultSnapshot(
    effect: InternalWebGPUPostFXEffectEntry,
    enableCount: number,
    result: WebGPUPostFXProviderApplyResult,
    durationMs: number,
    pipelineCount: number,
    postProcessingBindingCount: number
  ): WebGPUPostFXProviderApplyResultSnapshot {
    if (result === null || typeof result !== 'object' || Array.isArray(result)) {
      this.throwStructuredError({
        code: WEBGPU_POSTFX_ERROR_CODES.EFFECT_ENABLE_FAILED,
        level: 'error',
        message: `WebGPU post-FX provider apply result for effect "${effect.id}" requires an object when provided.`,
        module: 'WebGPUPostFXManager',
        phase: 'runtime',
        action: 'enableEffect',
        context: {
          effectId: effect.id,
          backend: effect.backend,
          enableCount,
        },
      })
    }

    const status = result.status ?? 'applied'

    if (!['applied', 'deferred', 'skipped'].includes(status)) {
      this.throwStructuredError({
        code: WEBGPU_POSTFX_ERROR_CODES.EFFECT_ENABLE_FAILED,
        level: 'error',
        message: `WebGPU post-FX provider apply result for effect "${effect.id}" contains an invalid status.`,
        module: 'WebGPUPostFXManager',
        phase: 'runtime',
        action: 'enableEffect',
        context: {
          effectId: effect.id,
          backend: effect.backend,
          enableCount,
          status,
        },
      })
    }

    const metrics = this.toProviderApplyMetricsSnapshot(
      effect,
      enableCount,
      result.metrics
    )

    return {
      status,
      label: result.label?.trim() || null,
      metrics: {
        pipelineCount: metrics.pipelineCount ?? pipelineCount,
        postProcessingBindingCount:
          metrics.postProcessingBindingCount ?? postProcessingBindingCount,
        computePipelineCount: metrics.computePipelineCount,
        renderPipelineCount: metrics.renderPipelineCount,
        createdPipelineCount: metrics.createdPipelineCount,
        reusedPipelineCount: metrics.reusedPipelineCount,
        submittedCommandBufferCount: metrics.submittedCommandBufferCount,
        gpuErrorCount: metrics.gpuErrorCount,
        durationMs: metrics.durationMs ?? durationMs,
      },
      messages: this.toProviderApplyMessages(effect, enableCount, result.messages),
      enableCount,
      backend: effect.backend,
    }
  }

  private toProviderApplyMetricsSnapshot(
    effect: InternalWebGPUPostFXEffectEntry,
    enableCount: number,
    metrics: WebGPUPostFXProviderApplyMetrics | null | undefined
  ): WebGPUPostFXProviderApplyResultSnapshot['metrics'] {
    if (metrics === undefined || metrics === null) {
      return {
        pipelineCount: null,
        postProcessingBindingCount: null,
        computePipelineCount: null,
        renderPipelineCount: null,
        createdPipelineCount: null,
        reusedPipelineCount: null,
        submittedCommandBufferCount: null,
        gpuErrorCount: null,
        durationMs: null,
      }
    }

    if (typeof metrics !== 'object' || Array.isArray(metrics)) {
      this.throwStructuredError({
        code: WEBGPU_POSTFX_ERROR_CODES.EFFECT_ENABLE_FAILED,
        level: 'error',
        message: `WebGPU post-FX provider apply result for effect "${effect.id}" requires metrics to be an object when provided.`,
        module: 'WebGPUPostFXManager',
        phase: 'runtime',
        action: 'enableEffect',
        context: {
          effectId: effect.id,
          backend: effect.backend,
          enableCount,
        },
      })
    }

    return {
      pipelineCount: this.toProviderApplyMetricValue(
        effect,
        enableCount,
        metrics,
        'pipelineCount',
        false
      ),
      postProcessingBindingCount: this.toProviderApplyMetricValue(
        effect,
        enableCount,
        metrics,
        'postProcessingBindingCount',
        false
      ),
      computePipelineCount: this.toProviderApplyMetricValue(
        effect,
        enableCount,
        metrics,
        'computePipelineCount',
        false
      ),
      renderPipelineCount: this.toProviderApplyMetricValue(
        effect,
        enableCount,
        metrics,
        'renderPipelineCount',
        false
      ),
      createdPipelineCount: this.toProviderApplyMetricValue(
        effect,
        enableCount,
        metrics,
        'createdPipelineCount',
        false
      ),
      reusedPipelineCount: this.toProviderApplyMetricValue(
        effect,
        enableCount,
        metrics,
        'reusedPipelineCount',
        false
      ),
      submittedCommandBufferCount: this.toProviderApplyMetricValue(
        effect,
        enableCount,
        metrics,
        'submittedCommandBufferCount',
        false
      ),
      gpuErrorCount: this.toProviderApplyMetricValue(
        effect,
        enableCount,
        metrics,
        'gpuErrorCount',
        false
      ),
      durationMs: this.toProviderApplyMetricValue(
        effect,
        enableCount,
        metrics,
        'durationMs',
        true
      ),
    }
  }

  private toProviderApplyMetricValue(
    effect: InternalWebGPUPostFXEffectEntry,
    enableCount: number,
    metrics: WebGPUPostFXProviderApplyMetrics,
    field: keyof WebGPUPostFXProviderApplyMetrics,
    allowFloat: boolean
  ): number | null {
    const value = metrics[field]

    if (value === undefined || value === null) {
      return null
    }

    if (
      typeof value !== 'number' ||
      !Number.isFinite(value) ||
      value < 0 ||
      (!allowFloat && !Number.isInteger(value))
    ) {
      this.throwStructuredError({
        code: WEBGPU_POSTFX_ERROR_CODES.EFFECT_ENABLE_FAILED,
        level: 'error',
        message: `WebGPU post-FX provider apply result for effect "${effect.id}" contains an invalid metric "${field}".`,
        module: 'WebGPUPostFXManager',
        phase: 'runtime',
        action: 'enableEffect',
        context: {
          effectId: effect.id,
          backend: effect.backend,
          enableCount,
          field,
          value,
        },
      })
    }

    return value
  }

  private toProviderApplyMessages(
    effect: InternalWebGPUPostFXEffectEntry,
    enableCount: number,
    messages: string[] | null | undefined
  ): string[] {
    if (messages === undefined || messages === null) {
      return []
    }

    if (
      !Array.isArray(messages) ||
      messages.some((message) => typeof message !== 'string')
    ) {
      this.throwStructuredError({
        code: WEBGPU_POSTFX_ERROR_CODES.EFFECT_ENABLE_FAILED,
        level: 'error',
        message: `WebGPU post-FX provider apply result for effect "${effect.id}" requires messages to be a string array when provided.`,
        module: 'WebGPUPostFXManager',
        phase: 'runtime',
        action: 'enableEffect',
        context: {
          effectId: effect.id,
          backend: effect.backend,
          enableCount,
        },
      })
    }

    return messages.map((message) => message.trim()).filter((message) => message.length > 0)
  }

  private assertValidPostProcessingBindingValue(
    effectId: string,
    backend: WebGPUPostFXBackend,
    enableCount: number,
    binding: WebGPUPostFXEffectPostProcessingBindingDefinition
  ): void {
    const fail = (reason: string): never => {
      this.throwStructuredError({
        code: WEBGPU_POSTFX_ERROR_CODES.POSTPROCESSING_BINDING_FAILED,
        level: 'error',
        message: reason,
        module: 'WebGPUPostFXManager',
        phase: 'runtime',
        action: 'enableEffect',
        context: {
          effectId,
          backend,
          enableCount,
          bindingId: binding.id.trim(),
          bindingKind: binding.kind,
          value: binding.value,
        },
      })
    }

    switch (binding.kind) {
      case 'enabled':
        if (typeof binding.value !== 'boolean') {
          fail(
            `WebGPU post-FX effect "${effectId}" requires a boolean post-processing value for binding "${binding.id.trim()}".`
          )
        }
        return
      case 'quality-profile':
        if (
          binding.value !== 'performance' &&
          binding.value !== 'balanced' &&
          binding.value !== 'quality'
        ) {
          fail(
            `WebGPU post-FX effect "${effectId}" contains an invalid quality-profile binding value for "${binding.id.trim()}".`
          )
        }
        return
      case 'resolution-strategy':
        if (
          binding.value !== 'manual' &&
          binding.value !== 'auto-performance' &&
          binding.value !== 'auto-balanced' &&
          binding.value !== 'auto-quality'
        ) {
          fail(
            `WebGPU post-FX effect "${effectId}" contains an invalid resolution-strategy binding value for "${binding.id.trim()}".`
          )
        }
        return
      case 'resolution-scale':
        if (
          typeof binding.value !== 'number' ||
          !Number.isFinite(binding.value) ||
          binding.value < 0.5 ||
          binding.value > 1.5
        ) {
          fail(
            `WebGPU post-FX effect "${effectId}" requires a finite resolution-scale between 0.5 and 1.5 for binding "${binding.id.trim()}".`
          )
        }
        return
      case 'output-style':
        if (
          binding.value !== 'neutral' &&
          binding.value !== 'vivid' &&
          binding.value !== 'filmic'
        ) {
          fail(
            `WebGPU post-FX effect "${effectId}" contains an invalid output-style binding value for "${binding.id.trim()}".`
          )
        }
        return
      case 'tone-mapping':
        if (
          binding.value !== 'none' &&
          binding.value !== 'linear' &&
          binding.value !== 'aces'
        ) {
          fail(
            `WebGPU post-FX effect "${effectId}" contains an invalid tone-mapping binding value for "${binding.id.trim()}".`
          )
        }
        return
      case 'tone-mapping-exposure':
        if (
          typeof binding.value !== 'number' ||
          !Number.isFinite(binding.value) ||
          binding.value < 0 ||
          binding.value > 5
        ) {
          fail(
            `WebGPU post-FX effect "${effectId}" requires a finite tone-mapping-exposure between 0 and 5 for binding "${binding.id.trim()}".`
          )
        }
        return
      case 'output-color-space':
        if (binding.value !== 'srgb' && binding.value !== 'linear-srgb') {
          fail(
            `WebGPU post-FX effect "${effectId}" contains an invalid output-color-space binding value for "${binding.id.trim()}".`
          )
        }
        return
      default:
        fail(
          `WebGPU post-FX effect "${effectId}" contains an unknown post-processing binding kind for "${binding.id.trim()}".`
        )
    }
  }

  private getPostProcessingBindingValue(
    state: Readonly<PostProcessingState>,
    kind: WebGPUPostFXEffectPostProcessingBindingDefinition['kind']
  ):
    | boolean
    | number
    | PostProcessingQualityProfile
    | PostProcessingResolutionStrategy
    | PostProcessingOutputStyle
    | PostProcessingToneMapping
    | PostProcessingOutputColorSpace
    | null {
    switch (kind) {
      case 'enabled':
        return state.enabled
      case 'quality-profile':
        return state.qualityProfile
      case 'resolution-strategy':
        return state.resolutionStrategy
      case 'resolution-scale':
        return state.resolutionScale
      case 'output-style':
        return state.outputStyle
      case 'tone-mapping':
        return state.toneMapping
      case 'tone-mapping-exposure':
        return state.toneMappingExposure
      case 'output-color-space':
        return state.outputColorSpace
    }
  }

  private applyPostProcessingBinding(
    coordinator: PostProcessingCoordinator,
    binding: WebGPUPostFXEffectPostProcessingBindingSnapshot
  ): void {
    switch (binding.kind) {
      case 'enabled':
        coordinator.setEnabled(binding.value as boolean)
        return
      case 'quality-profile':
        coordinator.applyQualityProfile(binding.value as PostProcessingQualityProfile)
        return
      case 'resolution-strategy':
        coordinator.setResolutionStrategy(binding.value as PostProcessingResolutionStrategy)
        return
      case 'resolution-scale':
        coordinator.setResolutionScale(binding.value as number)
        return
      case 'output-style':
        coordinator.applyOutputStyle(binding.value as PostProcessingOutputStyle)
        return
      case 'tone-mapping':
        coordinator.setToneMapping(binding.value as PostProcessingToneMapping)
        return
      case 'tone-mapping-exposure':
        coordinator.setToneMappingExposure(binding.value as number)
        return
      case 'output-color-space':
        coordinator.setOutputColorSpace(binding.value as PostProcessingOutputColorSpace)
        return
    }
  }

  private recordDegradation(
    kind: DiagnosticDegradationRecord['kind'],
    backend: RenderBackendState,
    reason: string,
    context: Record<string, unknown>
  ): void {
    // PostFX 的不可用状态既要进入事件流，也要进入 degradation，方便自动化区分“失败”和“按设计降级”。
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

  private recordProviderCleanupFailure(
    effect: InternalWebGPUPostFXEffectEntry,
    enableCount: number,
    pipeline: WebGPUPostFXEffectPipelineBindingSnapshot,
    action: 'releasePipeline' | 'disposePipeline',
    error: unknown
  ): void {
    this.diagnosticsManager.recordError({
      code: WEBGPU_POSTFX_ERROR_CODES.PROVIDER_CLEANUP_FAILED,
      level: 'error',
      message: `WebGPU post-FX effect "${effect.id}" provider cleanup failed while running ${action}.`,
      module: 'WebGPUPostFXManager',
      phase: 'runtime',
      action,
      cause: error,
      context: {
        effectId: effect.id,
        backend: effect.backend,
        enableCount,
        pipelineId: pipeline.pipelineId,
        pipelineStage: pipeline.stage,
        alias: pipeline.alias,
      },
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

  if (activeBackend !== 'webgpu') {
    return {
      activeBackend,
      mode: 'unsupported',
      reason:
        'WebGPUPostFXManager requires an active "webgpu" backend before WebGPU post-FX effects can be enabled.',
    }
  }

  return {
    activeBackend,
    mode: 'native',
    reason: null,
  }
}
