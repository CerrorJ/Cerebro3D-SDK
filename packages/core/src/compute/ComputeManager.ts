import { CerebroError, normalizeToCerebroErrorPayload } from '../diagnostics/CerebroError'
import { COMPUTE_ERROR_CODES } from '../diagnostics/error-codes'
import type { DiagnosticsManager } from '../diagnostics/DiagnosticsManager'
import type { CerebroErrorPayload } from '../diagnostics/types'
import type { LifecycleParticipant } from '../lifecycle/types'
import type { CapabilityManager } from '../capabilities/CapabilityManager'
import type {
  ComputeProvider,
  ComputeProviderDispatchContext,
  ComputeProviderDispatchMetrics,
  ComputeProviderDispatchResult,
  ComputeProviderDispatchResultSnapshot,
  ComputeProviderResourceContext,
  ComputeProviderRuntimeViewContext,
  ComputeResourceAccess,
  ComputeResourceBindingLifecycleContext,
  ComputeResourceDefinition,
  ComputeResourceSnapshot,
  ComputeState,
  ComputeTaskBackend,
  ComputeTaskDispatchBindingDefinition,
  ComputeTaskDefinition,
  ComputeTaskDispatchDefinition,
  ComputeTaskDispatchSnapshot,
  ComputeTaskRuntimeBindingContext,
  ComputeTaskRuntimeBindingDefinition,
  ComputeTaskRuntimeBindingSnapshot,
  ComputeTaskResourceBindingDefinition,
  ComputeTaskResourceBindingSnapshot,
  ComputeTaskSnapshot,
  ComputeTaskStatus,
} from './types'

interface InternalComputeResourceEntry {
  id: string
  label: string | null
  kind: ComputeResourceDefinition['kind']
  size: number | null
  format: string | null
  bufferAlignment: number | null
  textureExtent: [number, number, number] | null
  acquire: ComputeResourceDefinition['acquire']
  release: ComputeResourceDefinition['release']
  lastAcquiredAt: number | null
  lastReleasedAt: number | null
  lastErrorMessage: string | null
}

interface InternalComputeTaskEntry {
  id: string
  label: string | null
  backend: ComputeTaskBackend
  provider: ComputeProvider | null
  dispatch: ComputeTaskDispatchDefinition | null
  dispatches: ComputeTaskDispatchDefinition[]
  resourceBindings: ComputeTaskResourceBindingDefinition[]
  runtimeBindings: ComputeTaskRuntimeBindingDefinition[]
  coordinate: ComputeTaskDefinition['coordinate']
  run: ComputeTaskDefinition['run']
  decoordinate: ComputeTaskDefinition['decoordinate']
  status: ComputeTaskStatus
  runCount: number
  lastStartedAt: number | null
  lastCompletedAt: number | null
  lastDurationMs: number | null
  lastErrorMessage: string | null
  boundRuntimeBindings: ComputeTaskRuntimeBindingSnapshot[]
  lastDispatchResult: ComputeProviderDispatchResultSnapshot | null
}

interface InternalActiveResourceClaim {
  taskId: string
  access: ComputeResourceAccess
}

interface ResolvedComputeTaskBinding {
  resource: InternalComputeResourceEntry
  snapshot: ComputeTaskResourceBindingSnapshot
}

interface ResolvedComputeTaskRuntimeBinding {
  binding: ComputeTaskRuntimeBindingDefinition
  snapshot: ComputeTaskRuntimeBindingSnapshot
}

interface CreatedComputeProviderRuntime {
  resources: ResolvedComputeTaskBinding[]
  runtimeViews: ResolvedComputeTaskRuntimeBinding[]
}

const SUPPORTED_STORAGE_TEXTURE_FORMATS = new Set([
  'r32uint',
  'r32sint',
  'r32float',
  'rg32uint',
  'rg32sint',
  'rg32float',
  'rgba8unorm',
  'rgba8snorm',
  'rgba8uint',
  'rgba8sint',
  'rgba16uint',
  'rgba16sint',
  'rgba16float',
  'rgba32uint',
  'rgba32sint',
  'rgba32float',
])

/**
 * ???? compute ?????
 * ????????????????? diagnostics??? GPU compute ???????
 */
export class ComputeManager implements LifecycleParticipant {
  private readonly resources = new Map<string, InternalComputeResourceEntry>()
  private readonly tasks = new Map<string, InternalComputeTaskEntry>()
  private readonly runningTaskIds = new Set<string>()
  private readonly activeResourceClaims = new Map<string, InternalActiveResourceClaim[]>()

  constructor(
    private readonly capabilityManager: Pick<CapabilityManager, 'state'>,
    private readonly diagnosticsManager: DiagnosticsManager
  ) {}

  public get state(): Readonly<ComputeState> {
    const activeBackend = this.capabilityManager.state.backend
    const resources = [...this.resources.values()].map((resource) =>
      this.toResourceSnapshot(resource)
    )
    const tasks = [...this.tasks.values()].map((task) => this.toTaskSnapshot(task))

    return {
      activeBackend,
      computeSupported: activeBackend === 'webgpu',
      registeredResourceCount: resources.length,
      registeredTaskCount: tasks.length,
      runningTaskCount: this.runningTaskIds.size,
      activeBindingCount: [...this.activeResourceClaims.values()].reduce(
        (count, claims) => count + claims.length,
        0
      ),
      activeRuntimeBindingCount: tasks.reduce(
        (count, task) => count + task.boundRuntimeBindingCount,
        0
      ),
      resources,
      tasks,
    }
  }

  public registerResource(definition: ComputeResourceDefinition): boolean {
    const id = definition.id.trim()

    if (id.length === 0 || this.resources.has(id)) {
      return false
    }

    const entry: InternalComputeResourceEntry = {
      id,
      label: definition.label?.trim() || null,
      kind: definition.kind,
      size: definition.size ?? null,
      format: definition.format?.trim() || null,
      bufferAlignment:
        definition.kind === 'storage-buffer' ? definition.bufferAlignment ?? null : null,
      textureExtent:
        definition.kind === 'storage-texture'
          ? definition.textureExtent ?? null
          : null,
      acquire: definition.acquire,
      release: definition.release,
      lastAcquiredAt: null,
      lastReleasedAt: null,
      lastErrorMessage: null,
    }

    this.resources.set(id, entry)
    this.diagnosticsManager.recordEvent({
      level: 'info',
      module: 'ComputeManager',
      event: 'computeResourceRegistered',
      message: `Compute resource "${id}" registered successfully.`,
      phase: 'runtime',
      context: {
        resourceId: id,
        resourceKind: entry.kind,
      },
    })

    return true
  }

  public registerTask(definition: ComputeTaskDefinition): boolean {
    const id = definition.id.trim()

    if (id.length === 0 || this.tasks.has(id)) {
      return false
    }

    const entry: InternalComputeTaskEntry = {
      id,
      label: definition.label?.trim() || null,
      backend: definition.backend ?? 'webgpu',
      provider: definition.provider ?? null,
      dispatch: definition.dispatch ?? null,
      dispatches: definition.dispatches ?? [],
      resourceBindings: definition.resourceBindings ?? [],
      runtimeBindings: definition.runtimeBindings ?? [],
      coordinate: definition.coordinate,
      run: definition.run,
      decoordinate: definition.decoordinate,
      status: 'idle',
      runCount: 0,
      lastStartedAt: null,
      lastCompletedAt: null,
      lastDurationMs: null,
      lastErrorMessage: null,
      boundRuntimeBindings: [],
      lastDispatchResult: null,
    }

    this.tasks.set(id, entry)
    this.diagnosticsManager.recordEvent({
      level: 'info',
      module: 'ComputeManager',
      event: 'computeTaskRegistered',
      message: `Compute task "${id}" registered successfully.`,
      phase: 'runtime',
      context: {
        taskId: id,
        backend: entry.backend,
        boundResourceCount: entry.resourceBindings.length,
        runtimeBindingCount: entry.runtimeBindings.length,
      },
    })

    return true
  }

  public unregisterResource(resourceId: string): boolean {
    const entry = this.resources.get(resourceId)

    if (!entry || this.hasActiveResourceClaims(resourceId)) {
      return false
    }

    this.resources.delete(resourceId)
    this.diagnosticsManager.recordEvent({
      level: 'info',
      module: 'ComputeManager',
      event: 'computeResourceUnregistered',
      message: `Compute resource "${resourceId}" unregistered successfully.`,
      phase: 'runtime',
      context: {
        resourceId,
        resourceKind: entry.kind,
      },
    })

    return true
  }

  public unregisterTask(taskId: string): boolean {
    const entry = this.tasks.get(taskId)

    if (!entry || this.runningTaskIds.has(taskId)) {
      return false
    }

    this.tasks.delete(taskId)
    this.diagnosticsManager.recordEvent({
      level: 'info',
      module: 'ComputeManager',
      event: 'computeTaskUnregistered',
      message: `Compute task "${taskId}" unregistered successfully.`,
      phase: 'runtime',
      context: {
        taskId,
        backend: entry.backend,
      },
    })

    return true
  }

  public async runTask(taskId: string): Promise<void> {
    const entry = this.tasks.get(taskId)

    if (!entry) {
      this.throwStructuredError({
        code: COMPUTE_ERROR_CODES.TASK_NOT_FOUND,
        level: 'error',
        message: `Compute task "${taskId}" is not registered.`,
        module: 'ComputeManager',
        phase: 'runtime',
        action: 'runTask',
        context: {
          taskId,
        },
      })
    }

    if (this.runningTaskIds.has(taskId)) {
      this.throwStructuredError({
        code: COMPUTE_ERROR_CODES.TASK_ALREADY_RUNNING,
        level: 'warn',
        message: `Compute task "${taskId}" is already running.`,
        module: 'ComputeManager',
        phase: 'runtime',
        action: 'runTask',
        context: {
          taskId,
          backend: entry.backend,
        },
      })
    }

    const activeBackend = this.capabilityManager.state.backend

    if (activeBackend !== entry.backend) {
      const reason = `Compute task "${taskId}" requires an active "${entry.backend}" backend, but current backend is "${activeBackend}".`
      this.diagnosticsManager.recordDegradation({
        module: 'ComputeManager',
        target: 'compute',
        kind: 'unsupported',
        backend: activeBackend,
        reason,
        phase: 'runtime',
        context: {
          taskId,
          requiredBackend: entry.backend,
          activeBackend,
        },
      })
      this.throwStructuredError({
        code: COMPUTE_ERROR_CODES.BACKEND_UNSUPPORTED,
        level: 'error',
        message: reason,
        module: 'ComputeManager',
        phase: 'runtime',
        action: 'runTask',
        context: {
          taskId,
          requiredBackend: entry.backend,
          activeBackend,
        },
        fallbackApplied: false,
      })
    }

    const attempt = entry.runCount + 1
    const startedAt = Date.now()
    const resolvedBindings = this.resolveTaskBindings(entry, attempt)
    const resolvedRuntimeBindings = this.resolveTaskRuntimeBindings(
      entry,
      attempt,
      resolvedBindings
    )
    this.assertValidTaskDispatchMetadata(entry, attempt, resolvedRuntimeBindings)
    const acquiredBindings: ResolvedComputeTaskBinding[] = []
    const coordinatedRuntimeBindings: ResolvedComputeTaskRuntimeBinding[] = []
    let createdProviderRuntime: CreatedComputeProviderRuntime | null = null
    this.runningTaskIds.add(taskId)
    entry.status = 'running'
    entry.lastStartedAt = startedAt
    entry.lastCompletedAt = null
    entry.lastDurationMs = null
    entry.lastErrorMessage = null
    entry.lastDispatchResult = null
    entry.boundRuntimeBindings = resolvedRuntimeBindings.map((binding) => binding.snapshot)

    this.diagnosticsManager.recordEvent({
      level: 'info',
      module: 'ComputeManager',
      event: 'computeTaskStarted',
      message: `Compute task "${taskId}" started.`,
      phase: 'runtime',
      context: {
        taskId,
        backend: entry.backend,
        attempt,
        boundResourceCount: resolvedBindings.length,
        runtimeBindingCount: resolvedRuntimeBindings.length,
      },
    })

    try {
      await this.acquireResolvedBindings(taskId, entry.backend, attempt, resolvedBindings)
      acquiredBindings.push(...resolvedBindings)
      await this.coordinateResolvedRuntimeBindings(
        entry.backend,
        attempt,
        resolvedRuntimeBindings,
        entry
      )
      coordinatedRuntimeBindings.push(...resolvedRuntimeBindings)
      createdProviderRuntime = await this.createProviderRuntime(
        entry.backend,
        attempt,
        entry,
        resolvedBindings,
        resolvedRuntimeBindings
      )
      await this.dispatchProviderTask(
        entry.backend,
        attempt,
        entry,
        resolvedBindings,
        resolvedRuntimeBindings
      )

      await entry.run({
        backend: entry.backend,
        attempt,
        dispatch: this.toTaskDispatchSnapshot(entry.dispatch),
        dispatches: this.toTaskDispatchSnapshots(entry),
        resourceBindings: resolvedBindings.map((binding) => binding.snapshot),
        runtimeBindings: entry.boundRuntimeBindings,
      })

      if (createdProviderRuntime) {
        await this.destroyProviderRuntime(
          entry.backend,
          attempt,
          entry,
          resolvedBindings,
          resolvedRuntimeBindings,
          createdProviderRuntime
        )
        createdProviderRuntime = null
      }
      await this.decoordinateResolvedRuntimeBindings(
        entry.backend,
        attempt,
        coordinatedRuntimeBindings,
        entry
      )
      coordinatedRuntimeBindings.length = 0
      await this.releaseResolvedBindings(taskId, entry.backend, attempt, acquiredBindings)

      const completedAt = Date.now()
      entry.status = 'completed'
      entry.runCount = attempt
      entry.lastCompletedAt = completedAt
      entry.lastDurationMs = completedAt - startedAt
      entry.boundRuntimeBindings = []

      this.diagnosticsManager.recordEvent({
        level: 'info',
        module: 'ComputeManager',
        event: 'computeTaskCompleted',
        message: `Compute task "${taskId}" completed successfully.`,
        phase: 'runtime',
        context: {
          taskId,
          backend: entry.backend,
          attempt,
          boundResourceCount: resolvedBindings.length,
          runtimeBindingCount: resolvedRuntimeBindings.length,
          durationMs: entry.lastDurationMs,
        },
      })
    } catch (error) {
      if (createdProviderRuntime) {
        await this.destroyProviderRuntime(
          entry.backend,
          attempt,
          entry,
          resolvedBindings,
          resolvedRuntimeBindings,
          createdProviderRuntime
        )
      }
      await this.decoordinateResolvedRuntimeBindings(
        entry.backend,
        attempt,
        coordinatedRuntimeBindings,
        entry
      )
      await this.releaseResolvedBindings(taskId, entry.backend, attempt, acquiredBindings)

      const completedAt = Date.now()
      entry.status = 'failed'
      entry.runCount = attempt
      entry.lastCompletedAt = completedAt
      entry.lastDurationMs = completedAt - startedAt
      entry.lastErrorMessage = error instanceof Error ? error.message : String(error)
      entry.boundRuntimeBindings = []

      const normalizedError = normalizeToCerebroErrorPayload(error, {
        code: COMPUTE_ERROR_CODES.TASK_FAILED,
        level: 'error',
        message: `Compute task "${taskId}" failed.`,
        module: 'ComputeManager',
        phase: 'runtime',
        action: 'runTask',
        context: {
          taskId,
          backend: entry.backend,
          attempt,
          boundResourceCount: resolvedBindings.length,
          runtimeBindingCount: resolvedRuntimeBindings.length,
        },
      })

      const { timestamp: _timestamp, ...payload } = normalizedError
      this.diagnosticsManager.recordError(payload)
      throw new CerebroError(payload)
    } finally {
      this.runningTaskIds.delete(taskId)
    }
  }

  public dispose(): void {
    this.activeResourceClaims.clear()
    this.runningTaskIds.clear()
    this.tasks.clear()
    this.resources.clear()
  }

  private toResourceSnapshot(
    resource: InternalComputeResourceEntry
  ): ComputeResourceSnapshot {
    const claims = this.activeResourceClaims.get(resource.id) ?? []

    return {
      id: resource.id,
      label: resource.label,
      kind: resource.kind,
      size: resource.size,
      format: resource.format,
      bufferAlignment: resource.bufferAlignment,
      textureExtent: resource.textureExtent,
      activeBindingCount: claims.length,
      ownerTaskIds: claims.map((claim) => claim.taskId),
      lastAcquiredAt: resource.lastAcquiredAt,
      lastReleasedAt: resource.lastReleasedAt,
      lastErrorMessage: resource.lastErrorMessage,
    }
  }

  private toTaskSnapshot(task: InternalComputeTaskEntry): ComputeTaskSnapshot {
    return {
      id: task.id,
      label: task.label,
      backend: task.backend,
      providerAttached: task.provider !== null,
      status: task.status,
      runCount: task.runCount,
      lastStartedAt: task.lastStartedAt,
      lastCompletedAt: task.lastCompletedAt,
      lastDurationMs: task.lastDurationMs,
      lastErrorMessage: task.lastErrorMessage,
      dispatch: this.toTaskDispatchSnapshot(task.dispatch),
      dispatches: this.toTaskDispatchSnapshots(task),
      boundResourceCount: task.resourceBindings.length,
      boundResources: task.resourceBindings.map((binding) =>
        this.toTaskBindingSnapshot(binding)
      ),
      boundRuntimeBindingCount: task.boundRuntimeBindings.length,
      boundRuntimeBindings:
        task.boundRuntimeBindings.length > 0
          ? task.boundRuntimeBindings
          : task.runtimeBindings.map((binding) =>
              this.toTaskRuntimeBindingSnapshot(binding)
            ),
      lastDispatchResult: task.lastDispatchResult,
    }
  }

  private toTaskBindingSnapshot(
    binding: ComputeTaskResourceBindingDefinition
  ): ComputeTaskResourceBindingSnapshot {
    const resourceId = binding.resourceId.trim()
    const resource = this.resources.get(resourceId)

    return {
      resourceId,
      resourceLabel: resource?.label ?? null,
      resourceKind: resource?.kind ?? null,
      access: binding.access ?? 'read-write',
      alias: binding.alias?.trim() || null,
      size: resource?.size ?? null,
      format: resource?.format ?? null,
      bufferAlignment: resource?.bufferAlignment ?? null,
      textureExtent: resource?.textureExtent ?? null,
    }
  }

  private toTaskRuntimeBindingSnapshot(
    binding: ComputeTaskRuntimeBindingDefinition
  ): ComputeTaskRuntimeBindingSnapshot {
    const resourceBinding =
      this.resolveTaskRuntimeBindingResourceBinding(binding) ?? null
    const resourceId =
      resourceBinding?.snapshot.resourceId.trim() ?? binding.resourceId?.trim() ?? ''
    const resource = resourceId.length > 0 ? this.resources.get(resourceId) : null

    return {
      id: binding.id.trim(),
      kind: binding.kind,
      resourceId,
      resourceLabel: resource?.label ?? null,
      resourceKind: resource?.kind ?? null,
      access: resourceBinding?.snapshot.access ?? 'read-write',
      resourceAlias: resourceBinding?.snapshot.alias ?? null,
      alias: binding.alias?.trim() || null,
      byteOffset: binding.byteOffset ?? null,
      byteLength: binding.byteLength ?? null,
      origin: binding.origin ?? null,
      size: binding.size ?? null,
      format: resource?.format ?? null,
      bufferAlignment: resource?.bufferAlignment ?? null,
      textureExtent: resource?.textureExtent ?? null,
    }
  }

  private toTaskDispatchSnapshot(
    dispatch: ComputeTaskDispatchDefinition | null
  ): ComputeTaskDispatchSnapshot | null {
    if (!dispatch) {
      return null
    }

    return {
      label: dispatch.label?.trim() || null,
      shaderCode: dispatch.shaderCode,
      entryPoint: dispatch.entryPoint?.trim() || 'main',
      workgroups: dispatch.workgroups ? [...dispatch.workgroups] : [1, 1, 1],
      bindings: (dispatch.bindings ?? []).map((binding) => ({
        runtimeBindingId: binding.runtimeBindingId.trim(),
        group: binding.group ?? 0,
        binding: binding.binding,
        visibility: binding.visibility ?? null,
      })),
    }
  }

  private toTaskDispatchSnapshots(
    task: Pick<InternalComputeTaskEntry, 'dispatch' | 'dispatches'>
  ): ComputeTaskDispatchSnapshot[] {
    const dispatches =
      task.dispatches.length > 0
        ? task.dispatches
        : task.dispatch
          ? [task.dispatch]
          : []

    return dispatches.map((dispatch) => this.toTaskDispatchSnapshot(dispatch)!)
  }

  private resolveTaskBindings(
    task: InternalComputeTaskEntry,
    attempt: number
  ): ResolvedComputeTaskBinding[] {
    const boundResourceIds = new Set<string>()
    const boundAliases = new Set<string>()

    return task.resourceBindings.map((binding) => {
      const resourceId = binding.resourceId.trim()

      if (resourceId.length === 0) {
        this.throwStructuredError({
          code: COMPUTE_ERROR_CODES.TASK_BINDING_FAILED,
          level: 'error',
          message: `Compute task "${task.id}" contains an empty resource binding.`,
          module: 'ComputeManager',
          phase: 'runtime',
          action: 'runTask',
          context: {
            taskId: task.id,
            backend: task.backend,
            attempt,
          },
        })
      }

      if (boundResourceIds.has(resourceId)) {
        this.throwStructuredError({
          code: COMPUTE_ERROR_CODES.TASK_BINDING_FAILED,
          level: 'error',
          message: `Compute task "${task.id}" contains a duplicated resource binding for "${resourceId}".`,
          module: 'ComputeManager',
          phase: 'runtime',
          action: 'runTask',
          context: {
            taskId: task.id,
            backend: task.backend,
            attempt,
            resourceId,
          },
        })
      }

      const resource = this.resources.get(resourceId)

      if (!resource) {
        this.throwStructuredError({
          code: COMPUTE_ERROR_CODES.RESOURCE_NOT_FOUND,
          level: 'error',
          message: `Compute task "${task.id}" references an unknown resource "${resourceId}".`,
          module: 'ComputeManager',
          phase: 'runtime',
          action: 'runTask',
          context: {
            taskId: task.id,
            backend: task.backend,
            attempt,
            resourceId,
          },
        })
      }

      const snapshot = this.toTaskBindingSnapshot(binding)
      const alias = snapshot.alias

      if (alias && boundAliases.has(alias)) {
        this.throwStructuredError({
          code: COMPUTE_ERROR_CODES.TASK_BINDING_FAILED,
          level: 'error',
          message: `Compute task "${task.id}" contains a duplicated resource alias "${alias}".`,
          module: 'ComputeManager',
          phase: 'runtime',
          action: 'runTask',
          context: {
            taskId: task.id,
            backend: task.backend,
            attempt,
            resourceId,
            alias,
          },
        })
      }

      if (this.hasResourceConflict(resourceId, snapshot.access)) {
        this.throwStructuredError({
          code: COMPUTE_ERROR_CODES.TASK_BINDING_FAILED,
          level: 'error',
          message: `Compute task "${task.id}" cannot bind resource "${resourceId}" because it is already claimed by another running task.`,
          module: 'ComputeManager',
          phase: 'runtime',
          action: 'runTask',
          context: {
            taskId: task.id,
            backend: task.backend,
            attempt,
            resourceId,
            access: snapshot.access,
            ownerTaskIds: (this.activeResourceClaims.get(resourceId) ?? []).map(
              (claim) => claim.taskId
            ),
          },
        })
      }

      boundResourceIds.add(resourceId)

      if (alias) {
        boundAliases.add(alias)
      }

      return {
        resource,
        snapshot,
      }
    })
  }

  private assertValidTaskDispatchMetadata(
    task: InternalComputeTaskEntry,
    attempt: number,
    runtimeBindings: ResolvedComputeTaskRuntimeBinding[]
  ): void {
    const dispatches =
      task.dispatches.length > 0
        ? task.dispatches
        : task.dispatch
          ? [task.dispatch]
          : []

    if (dispatches.length === 0) {
      return
    }

    if (task.dispatch !== null && task.dispatches.length > 0) {
      this.throwStructuredError({
        code: COMPUTE_ERROR_CODES.TASK_BINDING_FAILED,
        level: 'error',
        message: `Compute task "${task.id}" cannot mix dispatch and dispatches metadata.`,
        module: 'ComputeManager',
        phase: 'runtime',
        action: 'runTask',
        context: {
          taskId: task.id,
          backend: task.backend,
          attempt,
        },
      })
    }

    dispatches.forEach((dispatch, dispatchIndex) => {
      const fail = (message: string): never => {
        this.throwStructuredError({
          code: COMPUTE_ERROR_CODES.TASK_BINDING_FAILED,
          level: 'error',
          message,
          module: 'ComputeManager',
          phase: 'runtime',
          action: 'runTask',
          context: {
            taskId: task.id,
            backend: task.backend,
            attempt,
            dispatch,
            dispatchIndex,
          },
        })
      }

    if (typeof dispatch.shaderCode !== 'string' || dispatch.shaderCode.trim().length === 0) {
      fail(
        `Compute task "${task.id}" requires non-empty shaderCode when dispatch metadata is provided.`
      )
    }

    if (
      dispatch.entryPoint !== undefined &&
      dispatch.entryPoint !== null &&
      dispatch.entryPoint.trim().length === 0
    ) {
      fail(
        `Compute task "${task.id}" requires a non-empty entryPoint when provided.`
      )
    }

    if (
      dispatch.workgroups !== undefined &&
      dispatch.workgroups !== null &&
      (!Array.isArray(dispatch.workgroups) ||
        dispatch.workgroups.length !== 3 ||
        dispatch.workgroups.some((value) => !this.isPositiveInteger(value)))
    ) {
      fail(
        `Compute task "${task.id}" requires workgroups to contain exactly three positive integers when provided.`
      )
    }

      this.assertValidTaskDispatchBindings(task, runtimeBindings, dispatch, fail)
    })
  }

  private assertValidTaskDispatchBindings(
    task: InternalComputeTaskEntry,
    runtimeBindings: ResolvedComputeTaskRuntimeBinding[],
    dispatch: ComputeTaskDispatchDefinition,
    fail: (message: string) => never
  ): void {
    const bindings = dispatch.bindings

    if (bindings === undefined || bindings === null) {
      return
    }

    if (!Array.isArray(bindings)) {
      fail(`Compute task "${task.id}" requires dispatch bindings to be an array when provided.`)
    }

    const runtimeBindingIds = new Set(runtimeBindings.map((binding) => binding.snapshot.id))
    const seenRuntimeBindingIds = new Set<string>()
    const seenBindingSlots = new Set<string>()

    for (const binding of bindings) {
      this.assertValidTaskDispatchBinding(
        task,
        binding,
        runtimeBindingIds,
        seenRuntimeBindingIds,
        seenBindingSlots,
        fail
      )
    }
  }

  private assertValidTaskDispatchBinding(
    task: InternalComputeTaskEntry,
    binding: ComputeTaskDispatchBindingDefinition,
    runtimeBindingIds: Set<string>,
    seenRuntimeBindingIds: Set<string>,
    seenBindingSlots: Set<string>,
    fail: (message: string) => never
  ): void {
    const runtimeBindingId = binding.runtimeBindingId?.trim()

    if (!runtimeBindingId || !runtimeBindingIds.has(runtimeBindingId)) {
      fail(
        `Compute task "${task.id}" dispatch binding references an unknown runtime binding "${runtimeBindingId || 'unknown'}".`
      )
    }

    if (seenRuntimeBindingIds.has(runtimeBindingId)) {
      fail(
        `Compute task "${task.id}" contains a duplicated dispatch runtime binding reference "${runtimeBindingId}".`
      )
    }

    if (!this.isNonNegativeInteger(binding.binding)) {
      fail(
        `Compute task "${task.id}" requires dispatch binding slots to be non-negative integers.`
      )
    }

    const group = binding.group ?? 0

    if (!this.isNonNegativeInteger(group)) {
      fail(
        `Compute task "${task.id}" requires dispatch binding groups to be non-negative integers when provided.`
      )
    }

    const bindingSlotKey = `${group}:${binding.binding}`

    if (seenBindingSlots.has(bindingSlotKey)) {
      fail(
        `Compute task "${task.id}" contains a duplicated dispatch binding slot "${binding.binding}" in group "${group}".`
      )
    }

    if (
      binding.visibility !== undefined &&
      binding.visibility !== null &&
      !this.isPositiveInteger(binding.visibility)
    ) {
      fail(
        `Compute task "${task.id}" requires dispatch binding visibility to be a positive integer when provided.`
      )
    }

    seenRuntimeBindingIds.add(runtimeBindingId)
    seenBindingSlots.add(bindingSlotKey)
  }

  private resolveTaskRuntimeBindings(
    task: InternalComputeTaskEntry,
    attempt: number,
    resourceBindings: ResolvedComputeTaskBinding[]
  ): ResolvedComputeTaskRuntimeBinding[] {
    // runtime binding 是 facade 与 provider 之间的隔离层：这里先把 alias、资源引用和边界元数据收束成只读快照。
    const bindingsByResourceId = new Map<string, ResolvedComputeTaskBinding>()
    const bindingsByAlias = new Map<string, ResolvedComputeTaskBinding>()
    const bindingIds = new Set<string>()
    const runtimeBindingAliases = new Set<string>()

    for (const binding of resourceBindings) {
      bindingsByResourceId.set(binding.snapshot.resourceId, binding)

      if (binding.snapshot.alias) {
        bindingsByAlias.set(binding.snapshot.alias, binding)
      }
    }

    return task.runtimeBindings.map((binding) => {
      const bindingId = binding.id.trim()

      if (bindingId.length === 0) {
        this.throwStructuredError({
          code: COMPUTE_ERROR_CODES.RUNTIME_BINDING_FAILED,
          level: 'error',
          message: `Compute task "${task.id}" contains an empty runtime binding id.`,
          module: 'ComputeManager',
          phase: 'runtime',
          action: 'runTask',
          context: {
            taskId: task.id,
            backend: task.backend,
            attempt,
          },
        })
      }

      if (bindingIds.has(bindingId)) {
        this.throwStructuredError({
          code: COMPUTE_ERROR_CODES.RUNTIME_BINDING_FAILED,
          level: 'error',
          message: `Compute task "${task.id}" contains a duplicated runtime binding id "${bindingId}".`,
          module: 'ComputeManager',
          phase: 'runtime',
          action: 'runTask',
          context: {
            taskId: task.id,
            backend: task.backend,
            attempt,
            bindingId,
          },
        })
      }
      bindingIds.add(bindingId)

      const bindingAlias = binding.alias?.trim() || null

      if (bindingAlias && runtimeBindingAliases.has(bindingAlias)) {
        this.throwStructuredError({
          code: COMPUTE_ERROR_CODES.RUNTIME_BINDING_FAILED,
          level: 'error',
          message: `Compute task "${task.id}" contains a duplicated runtime binding alias "${bindingAlias}".`,
          module: 'ComputeManager',
          phase: 'runtime',
          action: 'runTask',
          context: {
            taskId: task.id,
            backend: task.backend,
            attempt,
            bindingId,
            alias: bindingAlias,
          },
        })
      }

      const resourceBinding =
        this.resolveTaskRuntimeBindingResourceBinding(binding, bindingsByResourceId, bindingsByAlias)

      if (!resourceBinding) {
        this.throwStructuredError({
          code: COMPUTE_ERROR_CODES.RUNTIME_BINDING_FAILED,
          level: 'error',
          message: `Compute task "${task.id}" runtime binding "${bindingId}" does not reference a bound resource.`,
          module: 'ComputeManager',
          phase: 'runtime',
          action: 'runTask',
          context: {
            taskId: task.id,
            backend: task.backend,
            attempt,
            bindingId,
            resourceId: binding.resourceId?.trim() || null,
            resourceAlias: binding.resourceAlias?.trim() || null,
          },
        })
      }

      if (bindingAlias) {
        runtimeBindingAliases.add(bindingAlias)
      }

      return {
        binding,
        snapshot: this.toResolvedTaskRuntimeBindingSnapshot(binding, resourceBinding, task, attempt),
      }
    })
  }

  private hasResourceConflict(
    resourceId: string,
    access: ComputeResourceAccess
  ): boolean {
    const claims = this.activeResourceClaims.get(resourceId) ?? []

    if (claims.length === 0) {
      return false
    }

    if (access === 'read') {
      return claims.some((claim) => claim.access !== 'read')
    }

    return true
  }

  private resolveTaskRuntimeBindingResourceBinding(
    binding: ComputeTaskRuntimeBindingDefinition,
    bindingsByResourceId?: Map<string, ResolvedComputeTaskBinding>,
    bindingsByAlias?: Map<string, ResolvedComputeTaskBinding>
  ): ResolvedComputeTaskBinding | null {
    const resourceAlias = binding.resourceAlias?.trim() || null
    if (resourceAlias) {
      return bindingsByAlias?.get(resourceAlias) ?? null
    }

    const resourceId = binding.resourceId?.trim() || null
    if (resourceId) {
      return bindingsByResourceId?.get(resourceId) ?? null
    }

    return null
  }

  private toResolvedTaskRuntimeBindingSnapshot(
    binding: ComputeTaskRuntimeBindingDefinition,
    resourceBinding: ResolvedComputeTaskBinding,
    task: InternalComputeTaskEntry,
    attempt: number
  ): ComputeTaskRuntimeBindingSnapshot {
    if (binding.kind === 'buffer-range') {
      if (resourceBinding.snapshot.resourceKind !== 'storage-buffer') {
        this.throwStructuredError({
          code: COMPUTE_ERROR_CODES.RUNTIME_BINDING_FAILED,
          level: 'error',
          message: `Compute runtime binding "${binding.id.trim()}" expects a storage-buffer resource.`,
          module: 'ComputeManager',
          phase: 'runtime',
          action: 'runTask',
          context: {
            taskId: task.id,
            backend: task.backend,
            attempt,
            bindingId: binding.id.trim(),
            resourceId: resourceBinding.snapshot.resourceId,
            resourceKind: resourceBinding.snapshot.resourceKind,
          },
        })
      }

      const byteOffset = binding.byteOffset ?? 0
      const byteLength =
        binding.byteLength ??
        (resourceBinding.snapshot.size === null
          ? null
          : resourceBinding.snapshot.size - byteOffset)
      const resourceSize = resourceBinding.snapshot.size
      const bufferAlignment = resourceBinding.snapshot.bufferAlignment

      if (
        bufferAlignment !== null &&
        (!this.isPositiveInteger(bufferAlignment) || bufferAlignment <= 1)
      ) {
        this.throwStructuredError({
          code: COMPUTE_ERROR_CODES.RUNTIME_BINDING_FAILED,
          level: 'error',
          message: `Compute runtime binding "${binding.id.trim()}" requires a valid storage-buffer alignment metadata value.`,
          module: 'ComputeManager',
          phase: 'runtime',
          action: 'runTask',
          context: {
            taskId: task.id,
            backend: task.backend,
            attempt,
            bindingId: binding.id.trim(),
            resourceId: resourceBinding.snapshot.resourceId,
            bufferAlignment,
          },
        })
      }

      if (
        !this.isNonNegativeInteger(byteOffset) ||
        (byteLength !== null && !this.isPositiveInteger(byteLength)) ||
        (bufferAlignment !== null &&
          (byteOffset % bufferAlignment !== 0 ||
            (byteLength !== null && byteLength % bufferAlignment !== 0))) ||
        (resourceSize !== null &&
          (!this.isNonNegativeInteger(resourceSize) ||
            byteOffset > resourceSize ||
            (byteLength !== null && byteOffset + byteLength > resourceSize)))
      ) {
        this.throwStructuredError({
          code: COMPUTE_ERROR_CODES.RUNTIME_BINDING_FAILED,
          level: 'error',
          message: `Compute runtime binding "${binding.id.trim()}" contains an invalid buffer range.`,
          module: 'ComputeManager',
          phase: 'runtime',
          action: 'runTask',
          context: {
            taskId: task.id,
            backend: task.backend,
            attempt,
            bindingId: binding.id.trim(),
            resourceId: resourceBinding.snapshot.resourceId,
            resourceSize,
            bufferAlignment,
            byteOffset,
            byteLength,
          },
        })
      }

      return {
        id: binding.id.trim(),
        kind: binding.kind,
        resourceId: resourceBinding.snapshot.resourceId,
        resourceLabel: resourceBinding.snapshot.resourceLabel,
        resourceKind: resourceBinding.snapshot.resourceKind,
        access: resourceBinding.snapshot.access,
        resourceAlias: resourceBinding.snapshot.alias,
        alias: binding.alias?.trim() || null,
        byteOffset,
        byteLength,
        origin: null,
        size: null,
        format: resourceBinding.snapshot.format,
        bufferAlignment: resourceBinding.snapshot.bufferAlignment,
        textureExtent: resourceBinding.snapshot.textureExtent,
      }
    }

    if (resourceBinding.snapshot.resourceKind !== 'storage-texture') {
      this.throwStructuredError({
        code: COMPUTE_ERROR_CODES.RUNTIME_BINDING_FAILED,
        level: 'error',
        message: `Compute runtime binding "${binding.id.trim()}" expects a storage-texture resource.`,
        module: 'ComputeManager',
        phase: 'runtime',
        action: 'runTask',
        context: {
          taskId: task.id,
          backend: task.backend,
          attempt,
          bindingId: binding.id.trim(),
          resourceId: resourceBinding.snapshot.resourceId,
          resourceKind: resourceBinding.snapshot.resourceKind,
        },
      })
    }

    if (!resourceBinding.snapshot.format) {
      this.throwStructuredError({
        code: COMPUTE_ERROR_CODES.RUNTIME_BINDING_FAILED,
        level: 'error',
        message: `Compute runtime binding "${binding.id.trim()}" requires storage-texture format metadata.`,
        module: 'ComputeManager',
        phase: 'runtime',
        action: 'runTask',
        context: {
          taskId: task.id,
          backend: task.backend,
          attempt,
          bindingId: binding.id.trim(),
          resourceId: resourceBinding.snapshot.resourceId,
          resourceKind: resourceBinding.snapshot.resourceKind,
        },
      })
    }

    if (!SUPPORTED_STORAGE_TEXTURE_FORMATS.has(resourceBinding.snapshot.format)) {
      this.throwStructuredError({
        code: COMPUTE_ERROR_CODES.RUNTIME_BINDING_FAILED,
        level: 'error',
        message: `Compute runtime binding "${binding.id.trim()}" references an unsupported storage-texture format metadata value.`,
        module: 'ComputeManager',
        phase: 'runtime',
        action: 'runTask',
        context: {
          taskId: task.id,
          backend: task.backend,
          attempt,
          bindingId: binding.id.trim(),
          resourceId: resourceBinding.snapshot.resourceId,
          format: resourceBinding.snapshot.format,
        },
      })
    }

    const textureExtent = resourceBinding.snapshot.textureExtent

    if (!textureExtent || textureExtent.some((value) => !this.isPositiveInteger(value))) {
      this.throwStructuredError({
        code: COMPUTE_ERROR_CODES.RUNTIME_BINDING_FAILED,
        level: 'error',
        message: `Compute runtime binding "${binding.id.trim()}" requires a valid storage-texture extent.`,
        module: 'ComputeManager',
        phase: 'runtime',
        action: 'runTask',
        context: {
          taskId: task.id,
          backend: task.backend,
          attempt,
          bindingId: binding.id.trim(),
          resourceId: resourceBinding.snapshot.resourceId,
          textureExtent,
        },
      })
    }

    const origin = binding.origin ?? [0, 0, 0]
    const size = binding.size ?? [1, 1, 1]
    const [extentX, extentY, extentZ] = textureExtent
    const hasInvalidOrigin = origin.some(
      (value) => !this.isNonNegativeInteger(value)
    )
    const hasInvalidSize = size.some((value) => !this.isPositiveInteger(value))
    const exceedsTextureExtent =
      origin[0] + size[0] > extentX ||
      origin[1] + size[1] > extentY ||
      origin[2] + size[2] > extentZ

    if (hasInvalidOrigin || hasInvalidSize || exceedsTextureExtent) {
      this.throwStructuredError({
        code: COMPUTE_ERROR_CODES.RUNTIME_BINDING_FAILED,
        level: 'error',
        message: `Compute runtime binding "${binding.id.trim()}" contains an invalid texture region.`,
        module: 'ComputeManager',
        phase: 'runtime',
        action: 'runTask',
        context: {
          taskId: task.id,
          backend: task.backend,
          attempt,
          bindingId: binding.id.trim(),
          origin,
          size,
          textureExtent,
        },
      })
    }

    return {
      id: binding.id.trim(),
      kind: binding.kind,
      resourceId: resourceBinding.snapshot.resourceId,
      resourceLabel: resourceBinding.snapshot.resourceLabel,
      resourceKind: resourceBinding.snapshot.resourceKind,
      access: resourceBinding.snapshot.access,
      resourceAlias: resourceBinding.snapshot.alias,
      alias: binding.alias?.trim() || null,
      byteOffset: null,
      byteLength: null,
      origin,
      size,
      format: resourceBinding.snapshot.format,
      bufferAlignment: resourceBinding.snapshot.bufferAlignment,
      textureExtent,
    }
  }

  private hasActiveResourceClaims(resourceId: string): boolean {
    return (this.activeResourceClaims.get(resourceId) ?? []).length > 0
  }

  private async createProviderRuntime(
    backend: ComputeTaskBackend,
    attempt: number,
    task: InternalComputeTaskEntry,
    resources: ResolvedComputeTaskBinding[],
    runtimeViews: ResolvedComputeTaskRuntimeBinding[]
  ): Promise<CreatedComputeProviderRuntime | null> {
    const provider = task.provider

    if (!provider) {
      return null
    }

    const createdRuntime: CreatedComputeProviderRuntime = {
      resources: [],
      runtimeViews: [],
    }

    try {
      // provider 资源按“资源先于 runtime view”创建，失败时才能按已创建记录反向清理。
      for (const resource of resources) {
        await provider.createResource?.(
          this.toProviderResourceContext(backend, attempt, task.id, resource.snapshot)
        )
        createdRuntime.resources.push(resource)
      }

      for (const runtimeView of runtimeViews) {
        await provider.createRuntimeView?.(
          this.toProviderRuntimeViewContext(
            backend,
            attempt,
            task.id,
            resources.map((resource) => resource.snapshot),
            runtimeViews.map((binding) => binding.snapshot),
            runtimeView.snapshot
          )
        )
        createdRuntime.runtimeViews.push(runtimeView)
      }

      return createdRuntime
    } catch (error) {
      await this.destroyProviderRuntime(
        backend,
        attempt,
        task,
        resources,
        runtimeViews,
        createdRuntime
      )
      throw error
    }
  }

  private async dispatchProviderTask(
    backend: ComputeTaskBackend,
    attempt: number,
    task: InternalComputeTaskEntry,
    resources: ResolvedComputeTaskBinding[],
    runtimeViews: ResolvedComputeTaskRuntimeBinding[]
  ): Promise<void> {
    const result = await task.provider?.dispatchTask?.(
      this.toProviderDispatchContext(
        backend,
        attempt,
        task.id,
        this.toTaskDispatchSnapshot(task.dispatch),
        this.toTaskDispatchSnapshots(task),
        resources.map((resource) => resource.snapshot),
        runtimeViews.map((binding) => binding.snapshot)
      )
    )

    if (result !== undefined) {
      task.lastDispatchResult = this.toProviderDispatchResultSnapshot(
        backend,
        attempt,
        task,
        result
      )
    }
  }

  private async destroyProviderRuntime(
    backend: ComputeTaskBackend,
    attempt: number,
    task: InternalComputeTaskEntry,
    resources: ResolvedComputeTaskBinding[],
    runtimeViews: ResolvedComputeTaskRuntimeBinding[],
    createdRuntime: CreatedComputeProviderRuntime
  ): Promise<void> {
    const provider = task.provider

    if (!provider) {
      return
    }

    for (const runtimeView of [...createdRuntime.runtimeViews].reverse()) {
      await provider.disposeRuntimeView?.(
        this.toProviderRuntimeViewContext(
          backend,
          attempt,
          task.id,
          resources.map((resource) => resource.snapshot),
          runtimeViews.map((binding) => binding.snapshot),
          runtimeView.snapshot
        )
      )
    }

    for (const resource of [...createdRuntime.resources].reverse()) {
      await provider.destroyResource?.(
        this.toProviderResourceContext(backend, attempt, task.id, resource.snapshot)
      )
    }
  }

  private async acquireResolvedBindings(
    taskId: string,
    backend: ComputeTaskBackend,
    attempt: number,
    bindings: ResolvedComputeTaskBinding[]
  ): Promise<void> {
    const acquiredBindings: ResolvedComputeTaskBinding[] = []

    try {
      for (const binding of bindings) {
        this.addActiveResourceClaim(binding.snapshot.resourceId, {
          taskId,
          access: binding.snapshot.access,
        })

        await binding.resource.acquire?.(
          this.toResourceLifecycleContext(taskId, backend, attempt, binding.snapshot)
        )
        binding.resource.lastAcquiredAt = Date.now()
        binding.resource.lastErrorMessage = null
        acquiredBindings.push(binding)
      }
    } catch (error) {
      const failedBinding = bindings[acquiredBindings.length]

      if (failedBinding) {
        this.removeActiveResourceClaim(
          failedBinding.snapshot.resourceId,
          taskId,
          failedBinding.snapshot.access
        )
        failedBinding.resource.lastErrorMessage =
          error instanceof Error ? error.message : String(error)
      }

      await this.releaseResolvedBindings(taskId, backend, attempt, acquiredBindings)

      if (error instanceof CerebroError) {
        throw error
      }

      this.throwStructuredError({
        code: COMPUTE_ERROR_CODES.TASK_BINDING_FAILED,
        level: 'error',
        message: `Compute task "${taskId}" failed while acquiring a bound resource.`,
        module: 'ComputeManager',
        phase: 'runtime',
        action: 'runTask',
        cause: error,
        context: {
          taskId,
          backend,
          attempt,
          resourceId: failedBinding?.snapshot.resourceId ?? null,
        },
      })
    }
  }

  private async releaseResolvedBindings(
    taskId: string,
    backend: ComputeTaskBackend,
    attempt: number,
    bindings: ResolvedComputeTaskBinding[]
  ): Promise<void> {
    for (const binding of [...bindings].reverse()) {
      this.removeActiveResourceClaim(
        binding.snapshot.resourceId,
        taskId,
        binding.snapshot.access
      )
      await binding.resource.release?.(
        this.toResourceLifecycleContext(taskId, backend, attempt, binding.snapshot)
      )
      binding.resource.lastReleasedAt = Date.now()
    }
  }

  private async coordinateResolvedRuntimeBindings(
    backend: ComputeTaskBackend,
    attempt: number,
    bindings: ResolvedComputeTaskRuntimeBinding[],
    task: InternalComputeTaskEntry
  ): Promise<void> {
    if (!task.coordinate || bindings.length === 0) {
      return
    }

    try {
      await task.coordinate(
        this.toRuntimeBindingContext(backend, attempt, bindings.map((binding) => binding.snapshot))
      )
    } catch (error) {
      if (error instanceof CerebroError) {
        throw error
      }

      this.throwStructuredError({
        code: COMPUTE_ERROR_CODES.RUNTIME_COORDINATION_FAILED,
        level: 'error',
        message: `Compute task "${task.id}" failed while coordinating runtime bindings.`,
        module: 'ComputeManager',
        phase: 'runtime',
        action: 'runTask',
        cause: error,
        context: {
          taskId: task.id,
          backend,
          attempt,
          runtimeBindingCount: bindings.length,
        },
      })
    }
  }

  private async decoordinateResolvedRuntimeBindings(
    backend: ComputeTaskBackend,
    attempt: number,
    bindings: ResolvedComputeTaskRuntimeBinding[],
    task: InternalComputeTaskEntry
  ): Promise<void> {
    if (!task.decoordinate || bindings.length === 0) {
      return
    }

    await task.decoordinate(
      this.toRuntimeBindingContext(backend, attempt, bindings.map((binding) => binding.snapshot))
    )
  }

  private addActiveResourceClaim(
    resourceId: string,
    claim: InternalActiveResourceClaim
  ): void {
    const claims = this.activeResourceClaims.get(resourceId) ?? []
    claims.push(claim)
    this.activeResourceClaims.set(resourceId, claims)
  }

  private removeActiveResourceClaim(
    resourceId: string,
    taskId: string,
    access: ComputeResourceAccess
  ): void {
    const claims = this.activeResourceClaims.get(resourceId) ?? []
    const nextClaims = claims.filter(
      (claim) => !(claim.taskId === taskId && claim.access === access)
    )

    if (nextClaims.length === 0) {
      this.activeResourceClaims.delete(resourceId)
      return
    }

    this.activeResourceClaims.set(resourceId, nextClaims)
  }

  private toResourceLifecycleContext(
    taskId: string,
    backend: ComputeTaskBackend,
    attempt: number,
    binding: ComputeTaskResourceBindingSnapshot
  ): ComputeResourceBindingLifecycleContext {
    return {
      backend,
      taskId,
      attempt,
      resourceId: binding.resourceId,
      access: binding.access,
      alias: binding.alias,
    }
  }

  private toProviderResourceContext(
    backend: ComputeTaskBackend,
    attempt: number,
    taskId: string,
    resource: ComputeTaskResourceBindingSnapshot
  ): ComputeProviderResourceContext {
    return {
      backend,
      taskId,
      attempt,
      resource,
    }
  }

  private toProviderRuntimeViewContext(
    backend: ComputeTaskBackend,
    attempt: number,
    taskId: string,
    resourceBindings: ComputeTaskResourceBindingSnapshot[],
    runtimeBindings: ComputeTaskRuntimeBindingSnapshot[],
    runtimeBinding: ComputeTaskRuntimeBindingSnapshot
  ): ComputeProviderRuntimeViewContext {
    return {
      backend,
      taskId,
      attempt,
      resourceBindings,
      runtimeBindings,
      runtimeBinding,
    }
  }

  private toProviderDispatchContext(
    backend: ComputeTaskBackend,
    attempt: number,
    taskId: string,
    dispatch: ComputeTaskDispatchSnapshot | null,
    dispatches: ComputeTaskDispatchSnapshot[],
    resourceBindings: ComputeTaskResourceBindingSnapshot[],
    runtimeBindings: ComputeTaskRuntimeBindingSnapshot[]
  ): ComputeProviderDispatchContext {
    return {
      backend,
      taskId,
      attempt,
      dispatch,
      dispatches,
      resourceBindings,
      runtimeBindings,
    }
  }

  private toProviderDispatchResultSnapshot(
    backend: ComputeTaskBackend,
    attempt: number,
    task: InternalComputeTaskEntry,
    result: ComputeProviderDispatchResult
  ): ComputeProviderDispatchResultSnapshot {
    if (result === null || typeof result !== 'object' || Array.isArray(result)) {
      this.throwStructuredError({
        code: COMPUTE_ERROR_CODES.TASK_FAILED,
        level: 'error',
        message: `Compute provider dispatch result for task "${task.id}" requires an object when provided.`,
        module: 'ComputeManager',
        phase: 'runtime',
        action: 'runTask',
        context: {
          taskId: task.id,
          backend,
          attempt,
        },
      })
    }

    const status = result.status ?? 'completed'

    if (!['completed', 'deferred', 'skipped'].includes(status)) {
      this.throwStructuredError({
        code: COMPUTE_ERROR_CODES.TASK_FAILED,
        level: 'error',
        message: `Compute provider dispatch result for task "${task.id}" contains an invalid status.`,
        module: 'ComputeManager',
        phase: 'runtime',
        action: 'runTask',
        context: {
          taskId: task.id,
          backend,
          attempt,
          status,
        },
      })
    }

    return {
      status,
      label: result.label?.trim() || null,
      metrics: this.toProviderDispatchMetricsSnapshot(backend, attempt, task, result.metrics),
      messages: this.toProviderDispatchMessages(backend, attempt, task, result.messages),
      attempt,
      backend,
    }
  }

  private toProviderDispatchMetricsSnapshot(
    backend: ComputeTaskBackend,
    attempt: number,
    task: InternalComputeTaskEntry,
    metrics: ComputeProviderDispatchMetrics | null | undefined
  ): ComputeProviderDispatchResultSnapshot['metrics'] {
    if (metrics === undefined || metrics === null) {
      return {
        resourceCount: null,
        runtimeBindingCount: null,
        dispatchCount: null,
        bindGroupCount: null,
        createdPipelineCount: null,
        reusedPipelineCount: null,
        createdBindGroupLayoutCount: null,
        reusedBindGroupLayoutCount: null,
        createdBindGroupCount: null,
        reusedBindGroupCount: null,
        gpuErrorCount: null,
        workgroupCount: null,
        submittedCommandBufferCount: null,
        durationMs: null,
      }
    }

    if (typeof metrics !== 'object' || Array.isArray(metrics)) {
      this.throwStructuredError({
        code: COMPUTE_ERROR_CODES.TASK_FAILED,
        level: 'error',
        message: `Compute provider dispatch result for task "${task.id}" requires metrics to be an object when provided.`,
        module: 'ComputeManager',
        phase: 'runtime',
        action: 'runTask',
        context: {
          taskId: task.id,
          backend,
          attempt,
        },
      })
    }

    return {
      resourceCount: this.toProviderDispatchMetricValue(
        backend,
        attempt,
        task,
        metrics,
        'resourceCount',
        false
      ),
      runtimeBindingCount: this.toProviderDispatchMetricValue(
        backend,
        attempt,
        task,
        metrics,
        'runtimeBindingCount',
        false
      ),
      dispatchCount: this.toProviderDispatchMetricValue(
        backend,
        attempt,
        task,
        metrics,
        'dispatchCount',
        false
      ),
      bindGroupCount: this.toProviderDispatchMetricValue(
        backend,
        attempt,
        task,
        metrics,
        'bindGroupCount',
        false
      ),
      createdPipelineCount: this.toProviderDispatchMetricValue(
        backend,
        attempt,
        task,
        metrics,
        'createdPipelineCount',
        false
      ),
      reusedPipelineCount: this.toProviderDispatchMetricValue(
        backend,
        attempt,
        task,
        metrics,
        'reusedPipelineCount',
        false
      ),
      createdBindGroupLayoutCount: this.toProviderDispatchMetricValue(
        backend,
        attempt,
        task,
        metrics,
        'createdBindGroupLayoutCount',
        false
      ),
      reusedBindGroupLayoutCount: this.toProviderDispatchMetricValue(
        backend,
        attempt,
        task,
        metrics,
        'reusedBindGroupLayoutCount',
        false
      ),
      createdBindGroupCount: this.toProviderDispatchMetricValue(
        backend,
        attempt,
        task,
        metrics,
        'createdBindGroupCount',
        false
      ),
      reusedBindGroupCount: this.toProviderDispatchMetricValue(
        backend,
        attempt,
        task,
        metrics,
        'reusedBindGroupCount',
        false
      ),
      gpuErrorCount: this.toProviderDispatchMetricValue(
        backend,
        attempt,
        task,
        metrics,
        'gpuErrorCount',
        false
      ),
      workgroupCount: this.toProviderDispatchWorkgroupCount(
        backend,
        attempt,
        task,
        metrics.workgroupCount
      ),
      submittedCommandBufferCount: this.toProviderDispatchMetricValue(
        backend,
        attempt,
        task,
        metrics,
        'submittedCommandBufferCount',
        false
      ),
      durationMs: this.toProviderDispatchMetricValue(
        backend,
        attempt,
        task,
        metrics,
        'durationMs',
        true
      ),
    }
  }

  private toProviderDispatchMetricValue(
    backend: ComputeTaskBackend,
    attempt: number,
    task: InternalComputeTaskEntry,
    metrics: ComputeProviderDispatchMetrics,
    field: keyof ComputeProviderDispatchMetrics,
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
        code: COMPUTE_ERROR_CODES.TASK_FAILED,
        level: 'error',
        message: `Compute provider dispatch result for task "${task.id}" contains an invalid metric "${field}".`,
        module: 'ComputeManager',
        phase: 'runtime',
        action: 'runTask',
        context: {
          taskId: task.id,
          backend,
          attempt,
          field,
          value,
        },
      })
    }

    return value
  }

  private toProviderDispatchWorkgroupCount(
    backend: ComputeTaskBackend,
    attempt: number,
    task: InternalComputeTaskEntry,
    workgroups: ComputeProviderDispatchMetrics['workgroupCount']
  ): [number, number, number] | null {
    if (workgroups === undefined || workgroups === null) {
      return null
    }

    if (
      !Array.isArray(workgroups) ||
      workgroups.length !== 3 ||
      workgroups.some((value) => !this.isPositiveInteger(value))
    ) {
      this.throwStructuredError({
        code: COMPUTE_ERROR_CODES.TASK_FAILED,
        level: 'error',
        message: `Compute provider dispatch result for task "${task.id}" contains an invalid workgroupCount metric.`,
        module: 'ComputeManager',
        phase: 'runtime',
        action: 'runTask',
        context: {
          taskId: task.id,
          backend,
          attempt,
          workgroups,
        },
      })
    }

    return [workgroups[0], workgroups[1], workgroups[2]]
  }

  private toProviderDispatchMessages(
    backend: ComputeTaskBackend,
    attempt: number,
    task: InternalComputeTaskEntry,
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
        code: COMPUTE_ERROR_CODES.TASK_FAILED,
        level: 'error',
        message: `Compute provider dispatch result for task "${task.id}" requires messages to be a string array when provided.`,
        module: 'ComputeManager',
        phase: 'runtime',
        action: 'runTask',
        context: {
          taskId: task.id,
          backend,
          attempt,
        },
      })
    }

    return messages.map((message) => message.trim()).filter((message) => message.length > 0)
  }

  private toRuntimeBindingContext(
    backend: ComputeTaskBackend,
    attempt: number,
    runtimeBindings: ComputeTaskRuntimeBindingSnapshot[]
  ): ComputeTaskRuntimeBindingContext {
    return {
      backend,
      attempt,
      runtimeBindings,
    }
  }

  private isNonNegativeInteger(value: number): boolean {
    return Number.isFinite(value) && Number.isInteger(value) && value >= 0
  }

  private isPositiveInteger(value: number): boolean {
    return Number.isFinite(value) && Number.isInteger(value) && value > 0
  }

  private throwStructuredError(
    payload: Omit<CerebroErrorPayload, 'timestamp'>
  ): never {
    this.diagnosticsManager.recordError(payload)
    throw new CerebroError(payload)
  }
}
