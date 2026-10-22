import { CerebroError, normalizeToCerebroErrorPayload } from '../diagnostics/CerebroError'
import { TSL_ERROR_CODES } from '../diagnostics/error-codes'
import type { DiagnosticsManager } from '../diagnostics/DiagnosticsManager'
import type { CerebroErrorPayload } from '../diagnostics/types'
import type { LifecycleParticipant } from '../lifecycle/types'
import type { CapabilityManager } from '../capabilities/CapabilityManager'
import type { MaterialManager } from '../materials/MaterialManager'
import type { ObjectManager } from '../scene/ObjectManager'
import type {
  TSLGraphBackend,
  TSLGraphDefinition,
  TSLGraphNodeDefinition,
  TSLGraphNodeSnapshot,
  TSLGraphRuntimeBindingContext,
  TSLGraphRuntimeBindingDefinition,
  TSLGraphRuntimeBindingSnapshot,
  TSLMaterialBindingDefinition,
  TSLMaterialBindingSnapshot,
  TSLProvider,
  TSLProviderActivationMetrics,
  TSLProviderActivationResult,
  TSLProviderActivationResultSnapshot,
  TSLProviderGraphContext,
  TSLGraphSnapshot,
  TSLGraphStatus,
  TSLObjectTransformSnapshot,
  TSLState,
} from './types'

type TSLObjectResolver = Pick<ObjectManager, 'findById' | 'findByName'>

type TSLMaterialBindingApplier = Pick<
  MaterialManager,
  | 'applyScopedColorById'
  | 'applyScopedColorByName'
  | 'setScopedWireframeById'
  | 'setScopedWireframeByName'
  | 'clearScopedById'
  | 'applyScopedMaterialById'
>

interface TSLBindingDependencies {
  objectResolver?: TSLObjectResolver
  materialManager?: TSLMaterialBindingApplier
}

interface InternalTSLBoundObjectEntry {
  objectId: string
  objectName: string | null
  resolvedObjectName: string | null
  transform: TSLObjectTransformSnapshot
}

interface InternalTSLGraphEntry {
  id: string
  label: string | null
  backend: TSLGraphBackend
  provider: TSLProvider | null
  nodes: TSLGraphNodeSnapshot[]
  materialBindings: TSLMaterialBindingDefinition[]
  runtimeBindings: TSLGraphRuntimeBindingDefinition[]
  coordinate: TSLGraphDefinition['coordinate']
  activate: TSLGraphDefinition['activate']
  deactivate: TSLGraphDefinition['deactivate']
  decoordinate: TSLGraphDefinition['decoordinate']
  status: TSLGraphStatus
  activationCount: number
  lastActivatedAt: number | null
  lastDeactivatedAt: number | null
  lastDurationMs: number | null
  lastErrorMessage: string | null
  boundObjects: InternalTSLBoundObjectEntry[]
  boundRuntimeBindings: TSLGraphRuntimeBindingSnapshot[]
  lastActivationResult: TSLProviderActivationResultSnapshot | null
}

interface TSLProviderActivationProgress {
  result: TSLProviderActivationResult | null
  materialOverrideCount: number
  appliedObjectCount: number
}

const NOOP_OBJECT_RESOLVER: TSLObjectResolver = {
  findById: () => null,
  findByName: () => null,
}

const NOOP_MATERIAL_MANAGER: TSLMaterialBindingApplier = {
  applyScopedMaterialById: () => false,
  applyScopedColorById: () => false,
  applyScopedColorByName: () => false,
  setScopedWireframeById: () => false,
  setScopedWireframeByName: () => false,
  clearScopedById: () => false,
}

const HEX_COLOR_STRING_PATTERN = /^#(?:[\da-f]{3}|[\da-f]{6})$/i

export class TSLManager implements LifecycleParticipant {
  private readonly graphs = new Map<string, InternalTSLGraphEntry>()
  private readonly activatingGraphIds = new Set<string>()
  private readonly boundObjectOwners = new Map<string, string>()
  private readonly objectResolver: TSLObjectResolver
  private readonly materialManager: TSLMaterialBindingApplier
  private disposed = false
  private disposal: Promise<void> | null = null
  private readonly deactivatingGraphs = new Map<InternalTSLGraphEntry, Promise<boolean>>()

  constructor(
    private readonly capabilityManager: Pick<CapabilityManager, 'state'>,
    private readonly diagnosticsManager: DiagnosticsManager,
    dependencies: TSLBindingDependencies = {}
  ) {
    this.objectResolver = dependencies.objectResolver ?? NOOP_OBJECT_RESOLVER
    this.materialManager = dependencies.materialManager ?? NOOP_MATERIAL_MANAGER
  }

  public get state(): Readonly<TSLState> {
    const activeBackend = this.capabilityManager.state.backend
    const graphs = [...this.graphs.values()].map((graph) => this.toGraphSnapshot(graph))

    return {
      activeBackend,
      tslSupported: activeBackend === 'webgpu',
      registeredGraphCount: graphs.length,
      activeGraphCount: graphs.filter((graph) => graph.status === 'active').length,
      totalBoundObjectCount: graphs.reduce(
        (count, graph) => count + graph.boundObjectCount,
        0
      ),
      activeRuntimeBindingCount: graphs.reduce(
        (count, graph) => count + graph.boundRuntimeBindingCount,
        0
      ),
      graphs,
    }
  }

  public registerGraph(definition: TSLGraphDefinition): boolean {
    if (this.disposed) return false
    const id = definition.id.trim()

    if (id.length === 0 || this.graphs.has(id)) {
      return false
    }

    const entry: InternalTSLGraphEntry = {
      id,
      label: definition.label?.trim() || null,
      backend: definition.backend ?? 'webgpu',
      provider: definition.provider ?? null,
      nodes: this.toGraphNodeSnapshots(id, definition.nodes ?? []),
      materialBindings: definition.materialBindings ?? [],
      runtimeBindings: definition.runtimeBindings ?? [],
      coordinate: definition.coordinate,
      activate: definition.activate,
      deactivate: definition.deactivate,
      decoordinate: definition.decoordinate,
      status: 'idle',
      activationCount: 0,
      lastActivatedAt: null,
      lastDeactivatedAt: null,
      lastDurationMs: null,
      lastErrorMessage: null,
      boundObjects: [],
      boundRuntimeBindings: [],
      lastActivationResult: null,
    }

    this.graphs.set(id, entry)
    this.diagnosticsManager.recordEvent({
      level: 'info',
      module: 'TSLManager',
      event: 'tslGraphRegistered',
      message: `TSL graph "${id}" registered successfully.`,
      phase: 'runtime',
      context: {
        graphId: id,
        backend: entry.backend,
        providerAttached: Boolean(entry.provider),
        graphNodeCount: entry.nodes.length,
        materialBindingCount: entry.materialBindings.length,
        runtimeBindingCount: entry.runtimeBindings.length,
      },
    })

    return true
  }

  public unregisterGraph(graphId: string): boolean {
    const entry = this.graphs.get(graphId)

    if (!entry || this.activatingGraphIds.has(graphId) || this.deactivatingGraphs.has(entry) || entry.status === 'active') {
      return false
    }

    this.graphs.delete(graphId)
    this.diagnosticsManager.recordEvent({
      level: 'info',
      module: 'TSLManager',
      event: 'tslGraphUnregistered',
      message: `TSL graph "${graphId}" unregistered successfully.`,
      phase: 'runtime',
      context: {
        graphId,
        backend: entry.backend,
      },
    })

    return true
  }

  public async activateGraph(graphId: string): Promise<void> {
    if (this.disposed) throw new Error('TSLManager has been disposed.')
    const entry = this.graphs.get(graphId)

    if (!entry) {
      this.throwStructuredError({
        code: TSL_ERROR_CODES.GRAPH_NOT_FOUND,
        level: 'error',
        message: `TSL graph "${graphId}" is not registered.`,
        module: 'TSLManager',
        phase: 'runtime',
        action: 'activateGraph',
        context: {
          graphId,
        },
      })
    }

    if (this.activatingGraphIds.has(graphId) || this.deactivatingGraphs.has(entry) || entry.status === 'active') {
      this.throwStructuredError({
        code: TSL_ERROR_CODES.GRAPH_ALREADY_ACTIVE,
        level: 'warn',
        message: `TSL graph "${graphId}" is already active or activating.`,
        module: 'TSLManager',
        phase: 'runtime',
        action: 'activateGraph',
        context: {
          graphId,
          backend: entry.backend,
        },
      })
    }

    const activeBackend = this.capabilityManager.state.backend

    if (activeBackend !== entry.backend) {
      const reason = `TSL graph "${graphId}" requires an active "${entry.backend}" backend, but current backend is "${activeBackend}".`
      this.diagnosticsManager.recordDegradation({
        module: 'TSLManager',
        target: 'tsl',
        kind: 'unsupported',
        backend: activeBackend,
        reason,
        phase: 'runtime',
        context: {
          graphId,
          requiredBackend: entry.backend,
          activeBackend,
        },
      })
      this.throwStructuredError({
        code: TSL_ERROR_CODES.BACKEND_UNSUPPORTED,
        level: 'error',
        message: reason,
        module: 'TSLManager',
        phase: 'runtime',
        action: 'activateGraph',
        context: {
          graphId,
          requiredBackend: entry.backend,
          activeBackend,
        },
        fallbackApplied: false,
      })
    }

    const activation = entry.activationCount + 1
    const startedAt = Date.now()
    let resolvedMaterialBindings: InternalTSLBoundObjectEntry[] = []
    let resolvedRuntimeBindings: TSLGraphRuntimeBindingSnapshot[] = []
    let activateAttempted = false
    this.activatingGraphIds.add(graphId)
    entry.status = 'activating'
    entry.lastActivatedAt = startedAt
    entry.lastDurationMs = null
    entry.lastErrorMessage = null
    entry.lastActivationResult = null

    try {
      resolvedMaterialBindings = this.resolveMaterialBindings(entry)
      resolvedRuntimeBindings = this.resolveRuntimeBindings(entry)
      entry.boundObjects = resolvedMaterialBindings
      entry.boundRuntimeBindings = resolvedRuntimeBindings

      this.diagnosticsManager.recordEvent({
        level: 'info',
        module: 'TSLManager',
        event: 'tslGraphActivationStarted',
        message: `TSL graph "${graphId}" activation started.`,
        phase: 'runtime',
        context: {
          graphId,
          backend: entry.backend,
          activation,
          boundObjectCount: resolvedMaterialBindings.length,
          runtimeBindingCount: resolvedRuntimeBindings.length,
        },
      })

      if (entry.coordinate) {
        await entry.coordinate(
          this.toRuntimeBindingContext(entry.backend, activation, resolvedRuntimeBindings)
        )
      }
      this.assertGraphLive(entry)
      const providerActivation = await this.compileProviderGraph(
        entry,
        activation,
        resolvedMaterialBindings,
        resolvedRuntimeBindings
      )
      this.assertGraphLive(entry)
      activateAttempted = true
      await entry.activate({
        backend: entry.backend,
        activation,
        materialBindings: resolvedMaterialBindings.map((binding) =>
          this.toBoundObjectSnapshot(binding)
        ),
        runtimeBindings: resolvedRuntimeBindings,
      })
      this.assertGraphLive(entry)
      this.applyMaterialBindings(entry, resolvedMaterialBindings)
      await this.applyProviderGraphToObjects(
        entry,
        activation,
        resolvedMaterialBindings,
        resolvedRuntimeBindings,
        providerActivation
      )
      this.assertGraphLive(entry)

      const completedAt = Date.now()
      entry.status = 'active'
      entry.activationCount = activation
      entry.lastDurationMs = completedAt - startedAt
      entry.lastActivationResult = this.toProviderActivationResultSnapshot(
        entry,
        activation,
        providerActivation,
        entry.lastDurationMs,
        resolvedMaterialBindings.length,
        entry.nodes.length,
        resolvedRuntimeBindings.length
      )

      this.diagnosticsManager.recordEvent({
        level: 'info',
        module: 'TSLManager',
        event: 'tslGraphActivated',
        message: `TSL graph "${graphId}" activated successfully.`,
        phase: 'runtime',
        context: {
          graphId,
          backend: entry.backend,
          activation,
          boundObjectCount: entry.boundObjects.length,
          runtimeBindingCount: entry.boundRuntimeBindings.length,
          durationMs: entry.lastDurationMs,
        },
      })
    } catch (error) {
      // Rollback is best effort across every stage; a cleanup hook must not
      // replace the activation failure or leave other bindings claimed.
      await this.cleanupGraphBindings(entry, activation, resolvedMaterialBindings, resolvedRuntimeBindings, activateAttempted)

      const completedAt = Date.now()
      entry.status = 'failed'
      entry.activationCount = activation
      entry.lastDurationMs = completedAt - startedAt
      entry.lastErrorMessage = error instanceof Error ? error.message : String(error)
      entry.boundObjects = []
      entry.boundRuntimeBindings = []
      entry.lastActivationResult = null

      const normalizedError = normalizeToCerebroErrorPayload(error, {
        code: TSL_ERROR_CODES.GRAPH_ACTIVATION_FAILED,
        level: 'error',
        message: `TSL graph "${graphId}" activation failed.`,
        module: 'TSLManager',
        phase: 'runtime',
        action: 'activateGraph',
        context: {
          graphId,
          backend: entry.backend,
          activation,
          boundObjectCount: resolvedMaterialBindings.length,
          runtimeBindingCount: resolvedRuntimeBindings.length,
        },
      })

      const { timestamp: _timestamp, ...payload } = normalizedError
      this.diagnosticsManager.recordError(payload)
      throw new CerebroError(payload)
    } finally {
      this.activatingGraphIds.delete(graphId)
    }
  }

  public async deactivateGraph(graphId: string): Promise<boolean> {
    const entry = this.graphs.get(graphId)
    if (entry && this.deactivatingGraphs.has(entry)) return this.deactivatingGraphs.get(entry)!

    if (!entry || this.activatingGraphIds.has(graphId) || entry.status !== 'active') {
      return false
    }

    const operation = Promise.resolve().then(() => this.performDeactivate(entry))
    this.deactivatingGraphs.set(entry, operation)
    try { return await operation }
    finally { this.deactivatingGraphs.delete(entry) }
  }

  private async performDeactivate(entry: InternalTSLGraphEntry): Promise<boolean> {
    const graphId = entry.id
    entry.status = 'idle'
    const failures = await this.cleanupGraphBindings(entry, entry.activationCount, entry.boundObjects, entry.boundRuntimeBindings, true)
    entry.status = 'idle'
    entry.lastDeactivatedAt = Date.now()
    entry.boundObjects = []
    entry.boundRuntimeBindings = []
    if (failures.length) throw failures[0]

    this.diagnosticsManager.recordEvent({
      level: 'info',
      module: 'TSLManager',
      event: 'tslGraphDeactivated',
      message: `TSL graph "${graphId}" deactivated successfully.`,
      phase: 'runtime',
      context: {
        graphId,
        backend: entry.backend,
        boundObjectCount: 0,
        runtimeBindingCount: 0,
      },
    })

    return true
  }

  public async dispose(): Promise<void> {
    if (this.disposal) return this.disposal
    this.disposed = true
    this.disposal = Promise.resolve().then(async () => {
      const failures: unknown[] = []
      for (const [graphId, entry] of [...this.graphs.entries()]) {
        const deactivating = this.deactivatingGraphs.get(entry)
        if (deactivating) {
          try { await deactivating } catch (error) { failures.push(error) }
        } else if (entry.status === 'active') {
          entry.status = 'idle'
          failures.push(...await this.cleanupGraphBindings(entry, entry.activationCount, entry.boundObjects, entry.boundRuntimeBindings, true))
        } else if (entry.status === 'activating') {
          // An external factory/compile cannot be interrupted. Remove scene
          // effects now; the activation continuation owns its late rollback.
          await this.safeDisposeProviderGraph(entry, entry.activationCount + 1, entry.boundObjects, entry.boundRuntimeBindings)
          try { this.clearMaterialBindings(entry) } catch (error) { failures.push(error) }
          this.releaseResolvedBindings(entry.boundObjects, entry.boundRuntimeBindings)
        }
        entry.boundObjects = []
        entry.boundRuntimeBindings = []
        this.graphs.delete(graphId)
      }
      this.activatingGraphIds.clear()
      this.boundObjectOwners.clear()
      if (failures.length) throw failures[0]
    })
    return this.disposal
  }

  private assertGraphLive(entry: InternalTSLGraphEntry, stage = 'activation'): void {
    if (this.disposed || this.graphs.get(entry.id) !== entry) throw new Error(`TSL graph "${entry.id}" was disposed during ${stage}.`)
  }

  private async cleanupGraphBindings(
    entry: InternalTSLGraphEntry,
    activation: number,
    materialBindings: InternalTSLBoundObjectEntry[],
    runtimeBindings: TSLGraphRuntimeBindingSnapshot[],
    invokeDeactivate: boolean
  ): Promise<unknown[]> {
    const failures: unknown[] = []
    const stages = [
      async () => {
        if (invokeDeactivate) await entry.deactivate?.({
          backend: entry.backend, activation,
          materialBindings: materialBindings.map((binding) => this.toBoundObjectSnapshot(binding)), runtimeBindings,
        })
      },
      () => this.safeDisposeProviderGraph(entry, activation, materialBindings, runtimeBindings),
      () => this.clearMaterialBindings(entry, materialBindings),
      async () => {
        if (runtimeBindings.length) await entry.decoordinate?.(this.toRuntimeBindingContext(entry.backend, activation, runtimeBindings))
      },
      () => this.releaseResolvedBindings(materialBindings, runtimeBindings),
    ]
    for (const stage of stages) {
      try { await stage() } catch (error) { failures.push(error) }
    }
    return failures
  }

  private toGraphSnapshot(graph: InternalTSLGraphEntry): TSLGraphSnapshot {
    return {
      id: graph.id,
      label: graph.label,
      backend: graph.backend,
      providerAttached: Boolean(graph.provider),
      status: graph.status,
      activationCount: graph.activationCount,
      lastActivatedAt: graph.lastActivatedAt,
      lastDeactivatedAt: graph.lastDeactivatedAt,
      lastDurationMs: graph.lastDurationMs,
      lastErrorMessage: graph.lastErrorMessage,
      graphNodeCount: graph.nodes.length,
      graphNodes: graph.nodes.map((node) => ({ ...node })),
      boundObjectCount: graph.boundObjects.length,
      boundObjects: graph.boundObjects.map((boundObject) => this.toBoundObjectSnapshot(boundObject)),
      boundRuntimeBindingCount: graph.boundRuntimeBindings.length,
      boundRuntimeBindings: graph.boundRuntimeBindings,
      lastActivationResult: graph.lastActivationResult,
    }
  }

  private toBoundObjectSnapshot(
    boundObject: InternalTSLBoundObjectEntry
  ): TSLMaterialBindingSnapshot {
    return {
      objectId: boundObject.objectId,
      objectName: boundObject.objectName,
      resolvedObjectName: boundObject.resolvedObjectName,
      transform: boundObject.transform,
    }
  }

  private async compileProviderGraph(
    entry: InternalTSLGraphEntry,
    activation: number,
    materialBindings: InternalTSLBoundObjectEntry[],
    runtimeBindings: TSLGraphRuntimeBindingSnapshot[]
  ): Promise<TSLProviderActivationProgress | null> {
    if (!entry.provider) {
      return null
    }

    const context = this.toProviderGraphContext(
      entry,
      activation,
      materialBindings,
      runtimeBindings
    )

    const result = await entry.provider.compileGraph?.(context)
    this.assertGraphLive(entry)
    const progress: TSLProviderActivationProgress = {
      result: result ?? null,
      materialOverrideCount: 0,
      appliedObjectCount: 0,
    }

    for (let index = 0; index < context.materialBindings.length; index += 1) {
      await entry.provider.createMaterialOverride?.({
        ...context,
        materialBinding: context.materialBindings[index]!,
        materialBindingIndex: index,
      })
      this.assertGraphLive(entry)
      progress.materialOverrideCount += 1
    }

    return progress
  }

  private async applyProviderGraphToObjects(
    entry: InternalTSLGraphEntry,
    activation: number,
    materialBindings: InternalTSLBoundObjectEntry[],
    runtimeBindings: TSLGraphRuntimeBindingSnapshot[],
    progress: TSLProviderActivationProgress | null
  ): Promise<void> {
    if (!entry.provider?.applyGraphToObject && !entry.provider?.createNodeMaterialOverride) {
      return
    }

    const context = this.toProviderGraphContext(
      entry,
      activation,
      materialBindings,
      runtimeBindings
    )

    for (let index = 0; index < context.materialBindings.length; index += 1) {
      const bindingContext = {
        ...context,
        materialBinding: context.materialBindings[index]!,
        materialBindingIndex: index,
      }
      if (entry.provider.createNodeMaterialOverride) {
        const material = await entry.provider.createNodeMaterialOverride(bindingContext)
        this.assertGraphLive(entry, 'material creation')
        if (!material?.isNodeMaterial) throw new Error('TSL node-material providers must return a Three.js NodeMaterial.')
        if (!this.materialManager.applyScopedMaterialById(this.toGraphScope(entry.id), bindingContext.materialBinding.objectId, material)) {
          throw new Error(`TSL graph "${entry.id}" could not apply its node material.`)
        }
      }
      await entry.provider.applyGraphToObject?.(bindingContext)
      this.assertGraphLive(entry)
      if (progress) {
        progress.appliedObjectCount += 1
      }
    }
  }

  private toProviderActivationResultSnapshot(
    entry: InternalTSLGraphEntry,
    activation: number,
    progress: TSLProviderActivationProgress | null,
    durationMs: number,
    materialBindingCount: number,
    graphNodeCount: number,
    runtimeBindingCount: number
  ): TSLProviderActivationResultSnapshot | null {
    if (!entry.provider || !progress) {
      return null
    }

    const result =
      progress.result ??
      ({
        status: progress.appliedObjectCount > 0 ? 'applied' : 'compiled',
        label: entry.label ?? entry.id,
        metrics: null,
      } satisfies TSLProviderActivationResult)

    const snapshot = this.toRawProviderActivationResultSnapshot(entry, activation, result)

    return {
      ...snapshot,
      status:
        snapshot.status === 'compiled' && progress.appliedObjectCount > 0
          ? 'applied'
          : snapshot.status,
      metrics: {
        graphNodeCount: snapshot.metrics.graphNodeCount ?? graphNodeCount,
        materialBindingCount:
          snapshot.metrics.materialBindingCount ?? materialBindingCount,
        runtimeBindingCount:
          snapshot.metrics.runtimeBindingCount ?? runtimeBindingCount,
        materialOverrideCount:
          snapshot.metrics.materialOverrideCount ?? progress.materialOverrideCount,
        appliedObjectCount:
          snapshot.metrics.appliedObjectCount ?? progress.appliedObjectCount,
        durationMs: snapshot.metrics.durationMs ?? durationMs,
      },
    }
  }

  private toRawProviderActivationResultSnapshot(
    entry: InternalTSLGraphEntry,
    activation: number,
    result: TSLProviderActivationResult
  ): TSLProviderActivationResultSnapshot {
    if (result === null || typeof result !== 'object' || Array.isArray(result)) {
      this.throwStructuredError({
        code: TSL_ERROR_CODES.GRAPH_ACTIVATION_FAILED,
        level: 'error',
        message: `TSL provider activation result for graph "${entry.id}" requires an object when provided.`,
        module: 'TSLManager',
        phase: 'runtime',
        action: 'activateGraph',
        context: {
          graphId: entry.id,
          backend: entry.backend,
          activation,
        },
      })
    }

    const status = result.status ?? 'compiled'

    if (!['compiled', 'applied', 'skipped'].includes(status)) {
      this.throwStructuredError({
        code: TSL_ERROR_CODES.GRAPH_ACTIVATION_FAILED,
        level: 'error',
        message: `TSL provider activation result for graph "${entry.id}" contains an invalid status.`,
        module: 'TSLManager',
        phase: 'runtime',
        action: 'activateGraph',
        context: {
          graphId: entry.id,
          backend: entry.backend,
          activation,
          status,
        },
      })
    }

    return {
      status,
      label: result.label?.trim() || null,
      metrics: this.toProviderActivationMetricsSnapshot(entry, activation, result.metrics),
      messages: this.toProviderActivationMessages(entry, activation, result.messages),
      activation,
      backend: entry.backend,
    }
  }

  private toProviderActivationMetricsSnapshot(
    entry: InternalTSLGraphEntry,
    activation: number,
    metrics: TSLProviderActivationMetrics | null | undefined
  ): TSLProviderActivationResultSnapshot['metrics'] {
    if (metrics === undefined || metrics === null) {
      return {
        materialBindingCount: null,
        runtimeBindingCount: null,
        materialOverrideCount: null,
        graphNodeCount: null,
        appliedObjectCount: null,
        durationMs: null,
      }
    }

    if (typeof metrics !== 'object' || Array.isArray(metrics)) {
      this.throwStructuredError({
        code: TSL_ERROR_CODES.GRAPH_ACTIVATION_FAILED,
        level: 'error',
        message: `TSL provider activation result for graph "${entry.id}" requires metrics to be an object when provided.`,
        module: 'TSLManager',
        phase: 'runtime',
        action: 'activateGraph',
        context: {
          graphId: entry.id,
          backend: entry.backend,
          activation,
        },
      })
    }

    return {
      graphNodeCount: this.toProviderActivationMetricValue(
        entry,
        activation,
        metrics,
        'graphNodeCount',
        false
      ),
      materialBindingCount: this.toProviderActivationMetricValue(
        entry,
        activation,
        metrics,
        'materialBindingCount',
        false
      ),
      runtimeBindingCount: this.toProviderActivationMetricValue(
        entry,
        activation,
        metrics,
        'runtimeBindingCount',
        false
      ),
      materialOverrideCount: this.toProviderActivationMetricValue(
        entry,
        activation,
        metrics,
        'materialOverrideCount',
        false
      ),
      appliedObjectCount: this.toProviderActivationMetricValue(
        entry,
        activation,
        metrics,
        'appliedObjectCount',
        false
      ),
      durationMs: this.toProviderActivationMetricValue(
        entry,
        activation,
        metrics,
        'durationMs',
        true
      ),
    }
  }

  private toProviderActivationMetricValue(
    entry: InternalTSLGraphEntry,
    activation: number,
    metrics: TSLProviderActivationMetrics,
    field: keyof TSLProviderActivationMetrics,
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
        code: TSL_ERROR_CODES.GRAPH_ACTIVATION_FAILED,
        level: 'error',
        message: `TSL provider activation result for graph "${entry.id}" contains an invalid metric "${field}".`,
        module: 'TSLManager',
        phase: 'runtime',
        action: 'activateGraph',
        context: {
          graphId: entry.id,
          backend: entry.backend,
          activation,
          field,
          value,
        },
      })
    }

    return value
  }

  private toProviderActivationMessages(
    entry: InternalTSLGraphEntry,
    activation: number,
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
        code: TSL_ERROR_CODES.GRAPH_ACTIVATION_FAILED,
        level: 'error',
        message: `TSL provider activation result for graph "${entry.id}" requires messages to be a string array when provided.`,
        module: 'TSLManager',
        phase: 'runtime',
        action: 'activateGraph',
        context: {
          graphId: entry.id,
          backend: entry.backend,
          activation,
        },
      })
    }

    return messages.map((message) => message.trim()).filter((message) => message.length > 0)
  }

  private async disposeProviderGraph(
    entry: InternalTSLGraphEntry,
    activation: number,
    materialBindings: InternalTSLBoundObjectEntry[],
    runtimeBindings: TSLGraphRuntimeBindingSnapshot[]
  ): Promise<void> {
    if (!entry.provider?.disposeGraph) {
      return
    }

    await entry.provider.disposeGraph(
      this.toProviderGraphContext(entry, activation, materialBindings, runtimeBindings)
    )
  }

  private async safeDisposeProviderGraph(
    entry: InternalTSLGraphEntry,
    activation: number,
    materialBindings: InternalTSLBoundObjectEntry[],
    runtimeBindings: TSLGraphRuntimeBindingSnapshot[]
  ): Promise<void> {
    try {
      await this.disposeProviderGraph(entry, activation, materialBindings, runtimeBindings)
    } catch (error) {
      this.diagnosticsManager.recordError({
        code: TSL_ERROR_CODES.PROVIDER_CLEANUP_FAILED,
        level: 'error',
        message: `TSL graph "${entry.id}" provider cleanup failed.`,
        module: 'TSLManager',
        phase: 'runtime',
        action: 'disposeProviderGraph',
        cause: error,
        context: {
          graphId: entry.id,
          backend: entry.backend,
          activation,
          boundObjectCount: materialBindings.length,
          runtimeBindingCount: runtimeBindings.length,
        },
      })
    }
  }

  private toProviderGraphContext(
    entry: InternalTSLGraphEntry,
    activation: number,
    materialBindings: InternalTSLBoundObjectEntry[],
    runtimeBindings: TSLGraphRuntimeBindingSnapshot[]
  ): TSLProviderGraphContext {
    return {
      backend: entry.backend,
      graphId: entry.id,
      graphLabel: entry.label,
      activation,
      graphNodes: entry.nodes.map((node) => ({ ...node })),
      materialBindings: materialBindings.map((binding) =>
        this.toBoundObjectSnapshot(binding)
      ),
      runtimeBindings: runtimeBindings.map((binding) => ({
        ...binding,
        transform: {
          position: [...binding.transform.position],
          rotation: [...binding.transform.rotation],
          scale: [...binding.transform.scale],
        },
      })),
    }
  }

  private applyMaterialBindings(
    entry: InternalTSLGraphEntry,
    resolvedBindings: InternalTSLBoundObjectEntry[]
  ): void {
    if (entry.materialBindings.length === 0) {
      entry.boundObjects = resolvedBindings
      return
    }

    const scope = this.toGraphScope(entry.id)
    const appliedBindings: InternalTSLBoundObjectEntry[] = []

    try {
      for (let index = 0; index < entry.materialBindings.length; index += 1) {
        const binding = entry.materialBindings[index]!
        const resolvedBinding = resolvedBindings[index]!
        if (entry.provider?.createNodeMaterialOverride && binding.color === undefined && binding.wireframe === undefined) {
          appliedBindings.push(resolvedBinding)
          continue
        }
        const boundObject = this.applySingleMaterialBinding(
          scope,
          entry.id,
          binding,
          resolvedBinding
        )
        appliedBindings.push(boundObject)
      }

      entry.boundObjects = appliedBindings
    } catch (error) {
      appliedBindings.forEach((boundObject) => {
        this.materialManager.clearScopedById(scope, boundObject.objectId)
      })
      entry.boundObjects = []
      throw error
    }
  }

  private applySingleMaterialBinding(
    scope: `tsl:graph:${string}`,
    graphId: string,
    binding: TSLMaterialBindingDefinition,
    resolvedBinding: InternalTSLBoundObjectEntry
  ): InternalTSLBoundObjectEntry {
    const colorOverride = this.resolveMaterialBindingColorOverride(
      graphId,
      binding,
      resolvedBinding
    )
    this.assertValidMaterialBindingWireframeOverride(graphId, binding, resolvedBinding)

    if (binding.color === undefined && binding.wireframe === undefined) {
      throw new CerebroError({
        code: TSL_ERROR_CODES.GRAPH_BINDING_FAILED,
        level: 'error',
        message: `TSL graph "${graphId}" contains a material binding without supported override semantics.`,
        module: 'TSLManager',
        phase: 'runtime',
        action: 'applyMaterialBindings',
        context: {
          graphId,
          objectId: resolvedBinding.objectId,
          objectName: resolvedBinding.resolvedObjectName,
        },
      })
    }

    let applied = false

    if (colorOverride !== undefined) {
      applied = this.materialManager.applyScopedColorById(
        scope,
        resolvedBinding.objectId,
        colorOverride
      )
    }

    if (binding.wireframe !== undefined) {
      const wireframeApplied = this.materialManager.setScopedWireframeById(
        scope,
        resolvedBinding.objectId,
        binding.wireframe
      )
      applied = wireframeApplied || applied
    }

    if (!applied) {
      throw new CerebroError({
        code: TSL_ERROR_CODES.GRAPH_BINDING_FAILED,
        level: 'error',
        message: `TSL graph "${graphId}" failed to bind a material target because the object was not found or has no material-bearing descendants.`,
        module: 'TSLManager',
        phase: 'runtime',
        action: 'applyMaterialBindings',
        context: {
          graphId,
          objectId: resolvedBinding.objectId,
          objectName: resolvedBinding.resolvedObjectName,
        },
      })
    }

    return resolvedBinding
  }

  private resolveMaterialBindingColorOverride(
    graphId: string,
    binding: TSLMaterialBindingDefinition,
    resolvedBinding: InternalTSLBoundObjectEntry
  ): string | number | undefined {
    if (binding.color === undefined) {
      return undefined
    }

    if (typeof binding.color === 'string') {
      const color = binding.color.trim()

      if (color.length === 0) {
        throw new CerebroError({
          code: TSL_ERROR_CODES.GRAPH_BINDING_FAILED,
          level: 'error',
          message: `TSL graph "${graphId}" contains a material binding with an empty color override.`,
          module: 'TSLManager',
          phase: 'runtime',
          action: 'applyMaterialBindings',
          context: {
            graphId,
            objectId: resolvedBinding.objectId,
            objectName: resolvedBinding.resolvedObjectName,
            color: binding.color,
          },
        })
      }

      if (!HEX_COLOR_STRING_PATTERN.test(color)) {
        throw new CerebroError({
          code: TSL_ERROR_CODES.GRAPH_BINDING_FAILED,
          level: 'error',
          message: `TSL graph "${graphId}" contains a material binding with an invalid color override.`,
          module: 'TSLManager',
          phase: 'runtime',
          action: 'applyMaterialBindings',
          context: {
            graphId,
            objectId: resolvedBinding.objectId,
            objectName: resolvedBinding.resolvedObjectName,
            color: binding.color,
            expectedFormat: '#rgb | #rrggbb',
          },
        })
      }

      return color
    }

    if (typeof binding.color !== 'number' || !Number.isFinite(binding.color)) {
      throw new CerebroError({
        code: TSL_ERROR_CODES.GRAPH_BINDING_FAILED,
        level: 'error',
        message: `TSL graph "${graphId}" contains a material binding with an invalid color override.`,
        module: 'TSLManager',
        phase: 'runtime',
        action: 'applyMaterialBindings',
        context: {
          graphId,
          objectId: resolvedBinding.objectId,
          objectName: resolvedBinding.resolvedObjectName,
          color: binding.color,
        },
      })
    }

    return binding.color
  }

  private assertValidMaterialBindingWireframeOverride(
    graphId: string,
    binding: TSLMaterialBindingDefinition,
    resolvedBinding: InternalTSLBoundObjectEntry
  ): void {
    if (binding.wireframe !== undefined && typeof binding.wireframe !== 'boolean') {
      throw new CerebroError({
        code: TSL_ERROR_CODES.GRAPH_BINDING_FAILED,
        level: 'error',
        message: `TSL graph "${graphId}" contains a material binding with an invalid wireframe override.`,
        module: 'TSLManager',
        phase: 'runtime',
        action: 'applyMaterialBindings',
        context: {
          graphId,
          objectId: resolvedBinding.objectId,
          objectName: resolvedBinding.resolvedObjectName,
          wireframe: binding.wireframe,
        },
      })
    }
  }

  private clearMaterialBindings(entry: InternalTSLGraphEntry, bindings = entry.boundObjects): void {
    const scope = this.toGraphScope(entry.id)
    const failures: unknown[] = []
    for (const boundObject of bindings) {
      try { this.materialManager.clearScopedById(scope, boundObject.objectId) } catch (error) { failures.push(error) }
    }
    if (failures.length) throw failures[0]
  }

  private resolveMaterialBindings(entry: InternalTSLGraphEntry): InternalTSLBoundObjectEntry[] {
    const resolvedBindings: InternalTSLBoundObjectEntry[] = []
    const resolvedObjectIds = new Set<string>()

    try {
      for (const binding of entry.materialBindings) {
        const resolvedBinding = this.resolveBindingTarget(
          entry.id,
          binding.objectId?.trim() || null,
          binding.objectName?.trim() || null,
          'resolveMaterialBindings'
        )

        if (resolvedObjectIds.has(resolvedBinding.objectId)) {
          throw new CerebroError({
            code: TSL_ERROR_CODES.GRAPH_BINDING_FAILED,
            level: 'error',
            message: `TSL graph "${entry.id}" contains duplicated material binding targets for object "${resolvedBinding.objectId}".`,
            module: 'TSLManager',
            phase: 'runtime',
            action: 'resolveMaterialBindings',
            context: {
              graphId: entry.id,
              objectId: resolvedBinding.objectId,
              objectName: resolvedBinding.objectName,
              resolvedObjectName: resolvedBinding.resolvedObjectName,
            },
          })
        }

        resolvedObjectIds.add(resolvedBinding.objectId)
        resolvedBindings.push(resolvedBinding)
      }

      return resolvedBindings
    } catch (error) {
      this.releaseResolvedBindings(resolvedBindings, [])
      throw error
    }
  }

  private resolveRuntimeBindings(
    entry: InternalTSLGraphEntry
  ): TSLGraphRuntimeBindingSnapshot[] {
    const resolvedBindings: TSLGraphRuntimeBindingSnapshot[] = []
    const bindingIds = new Set<string>()
    const bindingAliases = new Set<string>()
    const resolvedObjectIds = new Set<string>()

    try {
      // TSL runtime binding 在激活前完成唯一性和目标解析，避免 provider 层拿到半合法图状态。
      for (const binding of entry.runtimeBindings) {
        const bindingId = binding.id.trim()

        if (bindingId.length === 0) {
          throw new CerebroError({
            code: TSL_ERROR_CODES.RUNTIME_BINDING_FAILED,
            level: 'error',
            message: `TSL graph "${entry.id}" contains an empty runtime binding id.`,
            module: 'TSLManager',
            phase: 'runtime',
            action: 'resolveRuntimeBindings',
            context: {
              graphId: entry.id,
            },
          })
        }

        if (bindingIds.has(bindingId)) {
          throw new CerebroError({
            code: TSL_ERROR_CODES.RUNTIME_BINDING_FAILED,
            level: 'error',
            message: `TSL graph "${entry.id}" contains a duplicated runtime binding id "${bindingId}".`,
            module: 'TSLManager',
            phase: 'runtime',
            action: 'resolveRuntimeBindings',
            context: {
              graphId: entry.id,
              bindingId,
            },
          })
        }

        bindingIds.add(bindingId)
        const resolvedTarget = this.resolveBindingTarget(
          entry.id,
          binding.objectId?.trim() || null,
          binding.objectName?.trim() || null,
          'resolveRuntimeBindings'
        )
        const bindingAlias = binding.alias?.trim() || null

        if (bindingAlias && bindingAliases.has(bindingAlias)) {
          throw new CerebroError({
            code: TSL_ERROR_CODES.RUNTIME_BINDING_FAILED,
            level: 'error',
            message: `TSL graph "${entry.id}" contains a duplicated runtime binding alias "${bindingAlias}".`,
            module: 'TSLManager',
            phase: 'runtime',
            action: 'resolveRuntimeBindings',
            context: {
              graphId: entry.id,
              bindingId,
              alias: bindingAlias,
            },
          })
        }

        if (resolvedObjectIds.has(resolvedTarget.objectId)) {
          throw new CerebroError({
            code: TSL_ERROR_CODES.RUNTIME_BINDING_FAILED,
            level: 'error',
            message: `TSL graph "${entry.id}" contains duplicated runtime binding targets for object "${resolvedTarget.objectId}".`,
            module: 'TSLManager',
            phase: 'runtime',
            action: 'resolveRuntimeBindings',
            context: {
              graphId: entry.id,
              bindingId,
              objectId: resolvedTarget.objectId,
              objectName: resolvedTarget.objectName,
              resolvedObjectName: resolvedTarget.resolvedObjectName,
            },
          })
        }

        if (bindingAlias) {
          bindingAliases.add(bindingAlias)
        }
        resolvedObjectIds.add(resolvedTarget.objectId)

        resolvedBindings.push({
          id: bindingId,
          objectId: resolvedTarget.objectId,
          objectName: resolvedTarget.objectName,
          resolvedObjectName: resolvedTarget.resolvedObjectName,
          alias: bindingAlias,
          transform: resolvedTarget.transform,
        })
      }

      return resolvedBindings
    } catch (error) {
      this.releaseResolvedBindings([], resolvedBindings)
      throw error
    }
  }

  private resolveBindingTarget(
    graphId: string,
    targetObjectId: string | null,
    targetObjectName: string | null,
    action: 'resolveMaterialBindings' | 'resolveRuntimeBindings'
  ): InternalTSLBoundObjectEntry {
    if (!targetObjectId && !targetObjectName) {
      throw new CerebroError({
        code:
          action === 'resolveRuntimeBindings'
            ? TSL_ERROR_CODES.RUNTIME_BINDING_FAILED
            : TSL_ERROR_CODES.GRAPH_BINDING_FAILED,
        level: 'error',
        message:
          action === 'resolveRuntimeBindings'
            ? `TSL graph "${graphId}" contains a runtime binding without objectId or objectName.`
            : `TSL graph "${graphId}" contains a material binding without objectId or objectName.`,
        module: 'TSLManager',
        phase: 'runtime',
        action,
        context: {
          graphId,
        },
      })
    }

    const resolvedObject = targetObjectId
      ? this.objectResolver.findById(targetObjectId)
      : this.objectResolver.findByName(targetObjectName!)

    if (!resolvedObject) {
      throw new CerebroError({
        code:
          action === 'resolveRuntimeBindings'
            ? TSL_ERROR_CODES.RUNTIME_BINDING_FAILED
            : TSL_ERROR_CODES.GRAPH_BINDING_FAILED,
        level: 'error',
        message:
          action === 'resolveRuntimeBindings'
            ? `TSL graph "${graphId}" failed to resolve a runtime binding target.`
            : `TSL graph "${graphId}" failed to resolve a material binding target.`,
        module: 'TSLManager',
        phase: 'runtime',
        action,
        context: {
          graphId,
          objectId: targetObjectId,
          objectName: targetObjectName,
        },
      })
    }

    const resolvedObjectId = resolvedObject.uuid
    const resolvedObjectName = resolvedObject.name.length > 0 ? resolvedObject.name : null
    const ownerConflictId = this.boundObjectOwners.get(resolvedObjectId) ?? null

    if (ownerConflictId && ownerConflictId !== graphId) {
      throw new CerebroError({
        code:
          action === 'resolveRuntimeBindings'
            ? TSL_ERROR_CODES.RUNTIME_BINDING_FAILED
            : TSL_ERROR_CODES.GRAPH_BINDING_FAILED,
        level: 'error',
        message: `TSL graph "${graphId}" cannot bind object "${resolvedObjectId}" because it is already owned by graph "${ownerConflictId}".`,
        module: 'TSLManager',
        phase: 'runtime',
        action,
        context: {
          graphId,
          objectId: resolvedObjectId,
          objectName: resolvedObjectName,
          ownerGraphId: ownerConflictId,
        },
      })
    }

    this.boundObjectOwners.set(resolvedObjectId, graphId)

    return {
      objectId: resolvedObjectId,
      objectName: targetObjectName,
      resolvedObjectName,
      transform: this.toObjectTransformSnapshot(resolvedObject),
    }
  }

  private releaseResolvedBindings(
    materialBindings: InternalTSLBoundObjectEntry[],
    runtimeBindings: TSLGraphRuntimeBindingSnapshot[]
  ): void {
    const objectIds = new Set<string>()
    materialBindings.forEach((binding) => objectIds.add(binding.objectId))
    runtimeBindings.forEach((binding) => objectIds.add(binding.objectId))
    objectIds.forEach((objectId) => {
      this.boundObjectOwners.delete(objectId)
    })
  }

  private toRuntimeBindingContext(
    backend: TSLGraphBackend,
    activation: number,
    runtimeBindings: TSLGraphRuntimeBindingSnapshot[]
  ): TSLGraphRuntimeBindingContext {
    return {
      backend,
      activation,
      runtimeBindings,
    }
  }

  private toGraphNodeSnapshots(
    graphId: string,
    nodes: TSLGraphNodeDefinition[]
  ): TSLGraphNodeSnapshot[] {
    const snapshots: TSLGraphNodeSnapshot[] = []
    const nodeIds = new Set<string>()

    for (const node of nodes) {
      const id = node.id.trim()

      if (id.length === 0) {
        this.throwStructuredError({
          code: TSL_ERROR_CODES.GRAPH_BINDING_FAILED,
          level: 'error',
          message: `TSL graph "${graphId}" contains an empty graph node id.`,
          module: 'TSLManager',
          phase: 'runtime',
          action: 'registerGraph',
          context: {
            graphId,
          },
        })
      }

      if (nodeIds.has(id)) {
        this.throwStructuredError({
          code: TSL_ERROR_CODES.GRAPH_BINDING_FAILED,
          level: 'error',
          message: `TSL graph "${graphId}" contains a duplicated graph node id "${id}".`,
          module: 'TSLManager',
          phase: 'runtime',
          action: 'registerGraph',
          context: {
            graphId,
            nodeId: id,
          },
        })
      }

      nodeIds.add(id)
      snapshots.push({
        id,
        label: node.label?.trim() || null,
        kind: node.kind,
      })
    }

    return snapshots
  }

  private toObjectTransformSnapshot(object: {
    position: { x: number; y: number; z: number }
    rotation: { x: number; y: number; z: number }
    scale: { x: number; y: number; z: number }
  }): TSLObjectTransformSnapshot {
    return {
      position: [object.position.x, object.position.y, object.position.z],
      rotation: [object.rotation.x, object.rotation.y, object.rotation.z],
      scale: [object.scale.x, object.scale.y, object.scale.z],
    }
  }

  private toGraphScope(graphId: string): `tsl:graph:${string}` {
    return `tsl:graph:${graphId}`
  }

  private throwStructuredError(
    payload: Omit<CerebroErrorPayload, 'timestamp'>
  ): never {
    this.diagnosticsManager.recordError(payload)
    throw new CerebroError(payload)
  }
}
