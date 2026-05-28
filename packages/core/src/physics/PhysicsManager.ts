import { CerebroError, normalizeToCerebroErrorPayload } from '../diagnostics/CerebroError'
import { PHYSICS_ERROR_CODES } from '../diagnostics/error-codes'
import type { DiagnosticsManager } from '../diagnostics/DiagnosticsManager'
import type { CerebroErrorPayload, DiagnosticDegradationRecord } from '../diagnostics/types'
import type { LifecycleParticipant } from '../lifecycle/types'
import type { CapabilityManager } from '../capabilities/CapabilityManager'
import type { RenderBackendState, RenderFeatureSupportState } from '../render/types'
import type {
  PhysicsBackendDefinition,
  PhysicsBackendLifecycleContext,
  PhysicsProvider,
  PhysicsProviderBodyContext,
  PhysicsProviderBodyState,
  PhysicsProviderStepResult,
  PhysicsProviderStepContext,
  PhysicsProviderWorldContext,
  PhysicsProviderStepMetrics,
  PhysicsBackendSnapshot,
  PhysicsBodyDefinition,
  PhysicsBodyActivationDefinition,
  PhysicsBodyActivationSnapshot,
  PhysicsBodyProviderStateSnapshot,
  PhysicsDebugLineSnapshot,
  PhysicsStepMetricsSnapshot,
  PhysicsBodyFilterDefinition,
  PhysicsBodyFilterSnapshot,
  PhysicsBodyMaterialDefinition,
  PhysicsBodyMaterialSnapshot,
  PhysicsContactEventSnapshot,
  PhysicsBodyRuntimeBindingContext,
  PhysicsBodyRuntimeBindingSnapshot,
  PhysicsBodyShapeDefinition,
  PhysicsBodyShapeSnapshot,
  PhysicsBodyTransformSnapshot,
  PhysicsBodySnapshot,
  PhysicsBodyType,
  PhysicsState,
  PhysicsWorldBackendBindingDefinition,
  PhysicsWorldBackendBindingSnapshot,
  PhysicsWorldDefinition,
  PhysicsWorldSimulationDefinition,
  PhysicsWorldSimulationSnapshot,
  PhysicsWorldSnapshot,
  PhysicsWorldStatus,
} from './types'

const DEFAULT_PHYSICS_WORLD_SIMULATION: PhysicsWorldSimulationSnapshot = {
  gravity: [0, -9.81, 0],
  fixedTimeStepSeconds: null,
  maxSubSteps: null,
}

interface InternalPhysicsBackendEntry {
  id: string
  label: string | null
  kind: PhysicsBackendDefinition['kind']
  provider: PhysicsProvider | null
  acquire: PhysicsBackendDefinition['acquire']
  release: PhysicsBackendDefinition['release']
  lastAcquiredAt: number | null
  lastReleasedAt: number | null
  lastErrorMessage: string | null
}

interface InternalPhysicsWorldEntry {
  id: string
  label: string | null
  simulation: PhysicsWorldSimulationDefinition | null
  backendBindings: PhysicsWorldBackendBindingDefinition[]
  start: PhysicsWorldDefinition['start']
  step: PhysicsWorldDefinition['step']
  stop: PhysicsWorldDefinition['stop']
  status: PhysicsWorldStatus
  startCount: number
  stepCount: number
  lastStartedAt: number | null
  lastStoppedAt: number | null
  lastSteppedAt: number | null
  lastDurationMs: number | null
  lastStepDeltaSeconds: number | null
  lastErrorMessage: string | null
  boundBackends: PhysicsWorldBackendBindingSnapshot[]
  boundRuntimeBindings: PhysicsBodyRuntimeBindingSnapshot[]
  recentContacts: PhysicsContactEventSnapshot[]
  recentDebugLines: PhysicsDebugLineSnapshot[]
  recentStepMetrics: PhysicsStepMetricsSnapshot | null
}

interface InternalPhysicsBodyEntry {
  id: string
  worldId: string
  objectId: string
  objectName: string | null
  bodyType: PhysicsBodyType
  mass: number | null
  shape: PhysicsBodyShapeDefinition | null
  material: PhysicsBodyMaterialDefinition | null
  filter: PhysicsBodyFilterDefinition | null
  activation: PhysicsBodyActivationDefinition | null
  coordinate: PhysicsBodyDefinition['coordinate']
  decoordinate: PhysicsBodyDefinition['decoordinate']
  boundRuntimeBinding: PhysicsBodyRuntimeBindingSnapshot | null
  providerState: PhysicsBodyProviderStateSnapshot | null
}

interface InternalActiveBackendClaim {
  worldId: string
}

interface ResolvedPhysicsBackendBinding {
  backend: InternalPhysicsBackendEntry
  snapshot: PhysicsWorldBackendBindingSnapshot
}

interface ResolvedPhysicsBodyRuntimeBinding {
  body: InternalPhysicsBodyEntry
  snapshot: PhysicsBodyRuntimeBindingSnapshot
}

interface PhysicsRuntimeObject {
  name: string
  position: { x: number; y: number; z: number }
  rotation: { x: number; y: number; z: number }
  scale: { x: number; y: number; z: number }
}

interface PhysicsRuntimeObjectResolver {
  findById(objectId: string): PhysicsRuntimeObject | null
  findByName(objectName: string): PhysicsRuntimeObject | null
}

interface PhysicsManagerOptions {
  featureEnabled?: boolean
  objectResolver?: PhysicsRuntimeObjectResolver
}

export class PhysicsManager implements LifecycleParticipant {
  private readonly backends = new Map<string, InternalPhysicsBackendEntry>()
  private readonly worlds = new Map<string, InternalPhysicsWorldEntry>()
  private readonly bodies = new Map<string, InternalPhysicsBodyEntry>()
  private readonly startingWorldIds = new Set<string>()
  private readonly steppingWorldIds = new Set<string>()
  private readonly activeBackendClaims = new Map<string, InternalActiveBackendClaim[]>()
  private readonly featureEnabled: boolean
  private readonly objectResolver: PhysicsRuntimeObjectResolver | null

  constructor(
    private readonly capabilityManager: Pick<CapabilityManager, 'state'>,
    private readonly diagnosticsManager: DiagnosticsManager,
    options: PhysicsManagerOptions = {}
  ) {
    this.featureEnabled = options.featureEnabled ?? true
    this.objectResolver = options.objectResolver ?? null
  }

  public get state(): Readonly<PhysicsState> {
    const activeBackend = this.capabilityManager.state.backend
    const support = createPhysicsSupportState(activeBackend, this.featureEnabled)
    const activeWorldEntry = this.findActiveWorldEntry()
    const backends = [...this.backends.values()].map((backend) =>
      this.toBackendSnapshot(backend)
    )
    const worlds = [...this.worlds.values()].map((world) => this.toWorldSnapshot(world))
    const bodies = [...this.bodies.values()].map((body) =>
      this.toBodySnapshot(body, activeWorldEntry?.id ?? null)
    )

    return {
      activeBackend,
      support,
      physicsSupported: support.mode === 'native',
      registeredBackendCount: backends.length,
      registeredWorldCount: worlds.length,
      registeredBodyCount: bodies.length,
      activeWorldId: activeWorldEntry?.id ?? null,
      activeBindingCount: [...this.activeBackendClaims.values()].reduce(
        (count, claims) => count + claims.length,
        0
      ),
      activeRuntimeBindingCount: worlds.reduce(
        (count, world) => count + world.boundRuntimeBindingCount,
        0
      ),
      backends,
      worlds,
      bodies,
    }
  }

  public registerBackend(definition: PhysicsBackendDefinition): boolean {
    const id = definition.id.trim()

    if (id.length === 0 || this.backends.has(id)) {
      return false
    }

    const entry: InternalPhysicsBackendEntry = {
      id,
      label: definition.label?.trim() || null,
      kind: definition.kind,
      provider: definition.provider ?? null,
      acquire: definition.acquire,
      release: definition.release,
      lastAcquiredAt: null,
      lastReleasedAt: null,
      lastErrorMessage: null,
    }

    this.backends.set(id, entry)
    this.diagnosticsManager.recordEvent({
      level: 'info',
      module: 'PhysicsManager',
      event: 'physicsBackendRegistered',
      message: `Physics backend "${id}" registered successfully.`,
      phase: 'runtime',
      context: {
        backendId: id,
        backendKind: entry.kind,
      },
    })

    return true
  }

  public registerWorld(definition: PhysicsWorldDefinition): boolean {
    const id = definition.id.trim()

    if (id.length === 0 || this.worlds.has(id)) {
      return false
    }

    const entry: InternalPhysicsWorldEntry = {
      id,
      label: definition.label?.trim() || null,
      simulation: definition.simulation ?? null,
      backendBindings: definition.backendBindings ?? [],
      start: definition.start,
      step: definition.step,
      stop: definition.stop,
      status: 'idle',
      startCount: 0,
      stepCount: 0,
      lastStartedAt: null,
      lastStoppedAt: null,
      lastSteppedAt: null,
      lastDurationMs: null,
      lastStepDeltaSeconds: null,
      lastErrorMessage: null,
      boundBackends: [],
      boundRuntimeBindings: [],
      recentContacts: [],
      recentDebugLines: [],
      recentStepMetrics: null,
    }

    this.worlds.set(id, entry)
    this.diagnosticsManager.recordEvent({
      level: 'info',
      module: 'PhysicsManager',
      event: 'physicsWorldRegistered',
      message: `Physics world "${id}" registered successfully.`,
      phase: 'runtime',
      context: {
        worldId: id,
        boundBackendCount: entry.backendBindings.length,
      },
    })

    return true
  }

  public unregisterBackend(backendId: string): boolean {
    const entry = this.backends.get(backendId)

    if (!entry || this.hasActiveBackendClaims(backendId)) {
      return false
    }

    this.backends.delete(backendId)
    this.diagnosticsManager.recordEvent({
      level: 'info',
      module: 'PhysicsManager',
      event: 'physicsBackendUnregistered',
      message: `Physics backend "${backendId}" unregistered successfully.`,
      phase: 'runtime',
      context: {
        backendId,
        backendKind: entry.kind,
      },
    })

    return true
  }

  public unregisterWorld(worldId: string): boolean {
    const entry = this.worlds.get(worldId)

    if (
      !entry ||
      this.startingWorldIds.has(worldId) ||
      this.steppingWorldIds.has(worldId) ||
      entry.status === 'active' ||
      this.hasBodiesForWorld(worldId)
    ) {
      return false
    }

    this.worlds.delete(worldId)
    this.diagnosticsManager.recordEvent({
      level: 'info',
      module: 'PhysicsManager',
      event: 'physicsWorldUnregistered',
      message: `Physics world "${worldId}" unregistered successfully.`,
      phase: 'runtime',
      context: {
        worldId,
        boundBackendCount: entry.backendBindings.length,
      },
    })

    return true
  }

  public registerBody(definition: PhysicsBodyDefinition): boolean {
    const id = definition.id.trim()
    const worldId = definition.worldId.trim()
    const objectId = definition.objectId.trim()

    if (
      id.length === 0 ||
      worldId.length === 0 ||
      objectId.length === 0 ||
      this.bodies.has(id) ||
      !this.worlds.has(worldId)
    ) {
      return false
    }

    const body: InternalPhysicsBodyEntry = {
      id,
      worldId,
      objectId,
      objectName: definition.objectName?.trim() || null,
      bodyType: definition.bodyType,
      mass: definition.mass ?? null,
      shape: definition.shape ?? null,
      material: definition.material ?? null,
      filter: definition.filter ?? null,
      activation: definition.activation ?? null,
      coordinate: definition.coordinate,
      decoordinate: definition.decoordinate,
      boundRuntimeBinding: null,
      providerState: null,
    }

    this.bodies.set(id, body)
    this.diagnosticsManager.recordEvent({
      level: 'info',
      module: 'PhysicsManager',
      event: 'physicsBodyRegistered',
      message: `Physics body "${id}" registered successfully.`,
      phase: 'runtime',
      context: {
        bodyId: id,
        worldId,
        objectId,
        bodyType: body.bodyType,
      },
    })

    return true
  }

  public unregisterBody(bodyId: string): boolean {
    const body = this.bodies.get(bodyId)

    if (!body) {
      return false
    }

    const world = this.worlds.get(body.worldId)
    if (
      world &&
      (world.status === 'active' ||
        this.startingWorldIds.has(world.id) ||
        this.steppingWorldIds.has(world.id))
    ) {
      return false
    }

    this.bodies.delete(bodyId)
    this.diagnosticsManager.recordEvent({
      level: 'info',
      module: 'PhysicsManager',
      event: 'physicsBodyUnregistered',
      message: `Physics body "${bodyId}" unregistered successfully.`,
      phase: 'runtime',
      context: {
        bodyId,
        worldId: body.worldId,
        objectId: body.objectId,
      },
    })

    return true
  }

  public async startWorld(worldId: string): Promise<void> {
    const entry = this.worlds.get(worldId)

    if (!entry) {
      this.throwStructuredError({
        code: PHYSICS_ERROR_CODES.WORLD_NOT_FOUND,
        level: 'error',
        message: `Physics world "${worldId}" is not registered.`,
        module: 'PhysicsManager',
        phase: 'runtime',
        action: 'startWorld',
        context: {
          worldId,
        },
      })
    }

    if (this.startingWorldIds.has(worldId) || entry.status === 'active') {
      this.throwStructuredError({
        code: PHYSICS_ERROR_CODES.WORLD_ALREADY_ACTIVE,
        level: 'warn',
        message: `Physics world "${worldId}" is already active or starting.`,
        module: 'PhysicsManager',
        phase: 'runtime',
        action: 'startWorld',
        context: {
          worldId,
        },
      })
    }

    const activeWorldEntry = this.findActiveWorldEntry()
    if (activeWorldEntry && activeWorldEntry.id !== worldId) {
      this.throwStructuredError({
        code: PHYSICS_ERROR_CODES.ANOTHER_WORLD_ACTIVE,
        level: 'error',
        message: `Physics world "${activeWorldEntry.id}" is already active; stop it before starting "${worldId}".`,
        module: 'PhysicsManager',
        phase: 'runtime',
        action: 'startWorld',
        context: {
          worldId,
          activeWorldId: activeWorldEntry.id,
        },
      })
    }

    const activeBackend = this.capabilityManager.state.backend
    if (!this.featureEnabled) {
      const reason = 'PhysicsManager is disabled by config.features.physics.enabled.'
      this.recordDegradation('feature-disabled', activeBackend, reason, { worldId })
      this.throwStructuredError({
        code: PHYSICS_ERROR_CODES.FEATURE_DISABLED,
        level: 'error',
        message: reason,
        module: 'PhysicsManager',
        phase: 'runtime',
        action: 'startWorld',
        context: {
          worldId,
        },
        fallbackApplied: false,
      })
    }

    const startCount = entry.startCount + 1
    const startedAt = Date.now()
    const registeredBodyCount = this.getRegisteredBodyCountForWorld(worldId)
    this.assertValidWorldSimulationMetadata(
      entry,
      activeBackend,
      startCount,
      0,
      'startWorld'
    )
    const resolvedBindings = this.resolveWorldBindings(
      entry,
      activeBackend,
      startCount,
      registeredBodyCount
    )
    const resolvedRuntimeBindings = this.resolveWorldRuntimeBindings(
      entry,
      activeBackend,
      startCount,
      0,
      'startWorld'
    )
    this.assignWorldRuntimeBindings(entry, resolvedRuntimeBindings)
    const acquiredBindings: ResolvedPhysicsBackendBinding[] = []
    const coordinatedRuntimeBindings: ResolvedPhysicsBodyRuntimeBinding[] = []
    const providerBindings: ResolvedPhysicsBackendBinding[] = []
    this.startingWorldIds.add(worldId)
    entry.status = 'starting'
    entry.lastStartedAt = startedAt
    entry.lastDurationMs = null
    entry.lastErrorMessage = null
    entry.boundBackends = []
    entry.recentContacts = []
    entry.recentDebugLines = []
    entry.recentStepMetrics = null

    this.diagnosticsManager.recordEvent({
      level: 'info',
      module: 'PhysicsManager',
      event: 'physicsWorldStartRequested',
      message: `Physics world "${worldId}" start requested.`,
      phase: 'runtime',
      context: {
        worldId,
        startCount,
        activeBackend,
        registeredBodyCount,
        boundBackendCount: resolvedBindings.length,
        runtimeBindingCount: resolvedRuntimeBindings.length,
      },
    })

    try {
      await this.acquireResolvedBindings(
        worldId,
        activeBackend,
        startCount,
        registeredBodyCount,
        resolvedBindings
      )
      acquiredBindings.push(...resolvedBindings)
      await this.coordinateResolvedRuntimeBindings(
        worldId,
        activeBackend,
        startCount,
        0,
        resolvedRuntimeBindings,
        'startWorld'
      )
      coordinatedRuntimeBindings.push(...resolvedRuntimeBindings)
      await this.createProviderWorldsAndBodies(
        worldId,
        activeBackend,
        startCount,
        registeredBodyCount,
        resolvedBindings,
        resolvedRuntimeBindings
      )
      providerBindings.push(...resolvedBindings.filter((binding) => binding.backend.provider))

      await entry.start?.({
        activeBackend,
        worldId,
        startCount,
        registeredBodyCount,
        simulation: this.toWorldSimulationSnapshot(entry.simulation),
        backendBindings: resolvedBindings.map((binding) => binding.snapshot),
        bodies: this.getBodySnapshotsForWorld(worldId, worldId),
        runtimeBindings: entry.boundRuntimeBindings,
      })

      const completedAt = Date.now()
      entry.status = 'active'
      entry.startCount = startCount
      entry.lastDurationMs = completedAt - startedAt
      entry.boundBackends = resolvedBindings.map((binding) => binding.snapshot)

      this.diagnosticsManager.recordEvent({
        level: 'info',
        module: 'PhysicsManager',
        event: 'physicsWorldStarted',
        message: `Physics world "${worldId}" started successfully.`,
        phase: 'runtime',
        context: {
          worldId,
          startCount,
          activeBackend,
          registeredBodyCount,
          boundBackendCount: entry.boundBackends.length,
          runtimeBindingCount: entry.boundRuntimeBindings.length,
          durationMs: entry.lastDurationMs,
        },
      })
    } catch (error) {
      await this.destroyProviderWorldsAndBodies(
        worldId,
        activeBackend,
        startCount,
        registeredBodyCount,
        providerBindings,
        resolvedRuntimeBindings
      )
      await this.decoordinateResolvedRuntimeBindings(
        worldId,
        activeBackend,
        startCount,
        0,
        coordinatedRuntimeBindings
      )
      await this.releaseResolvedBindings(
        worldId,
        activeBackend,
        startCount,
        registeredBodyCount,
        acquiredBindings
      )

      const completedAt = Date.now()
      entry.status = 'failed'
      entry.startCount = startCount
      entry.lastDurationMs = completedAt - startedAt
      entry.lastErrorMessage = error instanceof Error ? error.message : String(error)
      entry.boundBackends = []
      entry.recentContacts = []
      entry.recentDebugLines = []
      entry.recentStepMetrics = null
      this.clearWorldRuntimeBindings(entry)

      const normalizedError = normalizeToCerebroErrorPayload(error, {
        code: PHYSICS_ERROR_CODES.WORLD_START_FAILED,
        level: 'error',
        message: `Physics world "${worldId}" failed to start.`,
        module: 'PhysicsManager',
        phase: 'runtime',
        action: 'startWorld',
        context: {
          worldId,
          startCount,
          activeBackend,
          registeredBodyCount,
          boundBackendCount: resolvedBindings.length,
          runtimeBindingCount: resolvedRuntimeBindings.length,
        },
      })

      const { timestamp: _timestamp, ...payload } = normalizedError
      this.diagnosticsManager.recordError(payload)
      throw new CerebroError(payload)
    } finally {
      this.startingWorldIds.delete(worldId)
    }
  }

  public async stopWorld(worldId: string): Promise<boolean> {
    const entry = this.worlds.get(worldId)

    if (!entry || this.startingWorldIds.has(worldId) || entry.status !== 'active') {
      return false
    }

    const activeBackend = this.capabilityManager.state.backend
    this.assertValidWorldSimulationMetadata(
      entry,
      activeBackend,
      entry.startCount,
      entry.stepCount,
      'stopWorld'
    )
    this.refreshWorldRuntimeBindings(entry, activeBackend, entry.startCount, entry.stepCount, 'stopWorld')
    const bodies = this.getBodySnapshotsForWorld(worldId, worldId)
    await entry.stop?.({
      activeBackend,
      worldId,
      startCount: entry.startCount,
      stepCount: entry.stepCount,
      simulation: this.toWorldSimulationSnapshot(entry.simulation),
      backendBindings: entry.boundBackends,
      bodies,
      runtimeBindings: entry.boundRuntimeBindings,
    })
    await this.destroyWorldBoundProviderRuntime(entry, activeBackend)
    await this.decoordinateWorldBoundRuntimeBindings(entry, activeBackend)
    await this.releaseWorldBoundBackends(entry, activeBackend)
    entry.status = 'idle'
    entry.lastStoppedAt = Date.now()
    entry.boundBackends = []
    entry.recentContacts = []
    entry.recentDebugLines = []
    entry.recentStepMetrics = null
    this.clearWorldRuntimeBindings(entry)

    this.diagnosticsManager.recordEvent({
      level: 'info',
      module: 'PhysicsManager',
      event: 'physicsWorldStopped',
      message: `Physics world "${worldId}" stopped successfully.`,
      phase: 'runtime',
      context: {
        worldId,
        stepCount: entry.stepCount,
        boundBackendCount: 0,
        runtimeBindingCount: 0,
      },
    })

    return true
  }

  public async stepWorld(worldId: string, deltaSeconds: number): Promise<void> {
    const entry = this.worlds.get(worldId)

    if (!entry) {
      this.throwStructuredError({
        code: PHYSICS_ERROR_CODES.WORLD_NOT_FOUND,
        level: 'error',
        message: `Physics world "${worldId}" is not registered.`,
        module: 'PhysicsManager',
        phase: 'runtime',
        action: 'stepWorld',
        context: {
          worldId,
          deltaSeconds,
        },
      })
    }

    if (entry.status !== 'active' || this.startingWorldIds.has(worldId)) {
      this.throwStructuredError({
        code: PHYSICS_ERROR_CODES.WORLD_NOT_ACTIVE,
        level: 'error',
        message: `Physics world "${worldId}" must be active before stepping.`,
        module: 'PhysicsManager',
        phase: 'runtime',
        action: 'stepWorld',
        context: {
          worldId,
          status: entry.status,
          deltaSeconds,
        },
      })
    }

    if (!(deltaSeconds > 0)) {
      this.throwStructuredError({
        code: PHYSICS_ERROR_CODES.INVALID_STEP_DELTA,
        level: 'error',
        message: `Physics world "${worldId}" requires a positive step delta, but received "${deltaSeconds}".`,
        module: 'PhysicsManager',
        phase: 'runtime',
        action: 'stepWorld',
        context: {
          worldId,
          deltaSeconds,
        },
      })
    }

    const activeBackend = this.capabilityManager.state.backend
    const stepCount = entry.stepCount + 1
    const startedAt = Date.now()
    const bodyCount = this.getRegisteredBodyCountForWorld(worldId)
    this.assertValidWorldSimulationMetadata(
      entry,
      activeBackend,
      entry.startCount,
      stepCount,
      'stepWorld'
    )
    let runtimeBindings = this.refreshWorldRuntimeBindings(
      entry,
      activeBackend,
      entry.startCount,
      stepCount,
      'stepWorld'
    )
    this.steppingWorldIds.add(worldId)
    entry.lastDurationMs = null
    entry.lastErrorMessage = null

    this.diagnosticsManager.recordEvent({
      level: 'info',
      module: 'PhysicsManager',
      event: 'physicsWorldStepRequested',
      message: `Physics world "${worldId}" step requested.`,
      phase: 'runtime',
      context: {
        worldId,
        stepCount,
        deltaSeconds,
        bodyCount,
        activeBackend,
        boundBackendCount: entry.boundBackends.length,
        runtimeBindingCount: runtimeBindings.length,
      },
    })

    try {
      await this.stepWorldBoundProviders(
        entry,
        activeBackend,
        stepCount,
        deltaSeconds,
        runtimeBindings
      )
      runtimeBindings = this.refreshWorldRuntimeBindings(
        entry,
        activeBackend,
        entry.startCount,
        stepCount,
        'stepWorld'
      )
      const bodies = this.getBodySnapshotsForWorld(worldId, worldId)
      await entry.step?.({
        activeBackend,
        worldId,
        stepCount,
        deltaSeconds,
        bodyCount,
        simulation: this.toWorldSimulationSnapshot(entry.simulation),
        backendBindings: entry.boundBackends,
        bodies,
        runtimeBindings,
      })

      const completedAt = Date.now()
      entry.stepCount = stepCount
      entry.lastSteppedAt = completedAt
      entry.lastDurationMs = completedAt - startedAt
      entry.lastStepDeltaSeconds = deltaSeconds

      this.diagnosticsManager.recordEvent({
        level: 'info',
        module: 'PhysicsManager',
        event: 'physicsWorldStepped',
        message: `Physics world "${worldId}" stepped successfully.`,
        phase: 'runtime',
        context: {
          worldId,
          stepCount,
          deltaSeconds,
          bodyCount,
          activeBackend,
          boundBackendCount: entry.boundBackends.length,
          runtimeBindingCount: entry.boundRuntimeBindings.length,
          durationMs: entry.lastDurationMs,
        },
      })
    } catch (error) {
      const completedAt = Date.now()
      entry.lastSteppedAt = completedAt
      entry.lastDurationMs = completedAt - startedAt
      entry.lastStepDeltaSeconds = deltaSeconds
      entry.lastErrorMessage = error instanceof Error ? error.message : String(error)

      const normalizedError = normalizeToCerebroErrorPayload(error, {
        code: PHYSICS_ERROR_CODES.WORLD_STEP_FAILED,
        level: 'error',
        message: `Physics world "${worldId}" failed to step.`,
        module: 'PhysicsManager',
        phase: 'runtime',
        action: 'stepWorld',
        context: {
          worldId,
          stepCount,
          deltaSeconds,
          bodyCount,
          activeBackend,
          boundBackendCount: entry.boundBackends.length,
          runtimeBindingCount: runtimeBindings.length,
        },
      })

      const { timestamp: _timestamp, ...payload } = normalizedError
      this.diagnosticsManager.recordError(payload)
      throw new CerebroError(payload)
    } finally {
      this.steppingWorldIds.delete(worldId)
    }
  }

  public async dispose(): Promise<void> {
    for (const [worldId, world] of this.worlds.entries()) {
      if (world.status === 'active') {
        const activeBackend = this.capabilityManager.state.backend
        this.refreshWorldRuntimeBindings(
          world,
          activeBackend,
          world.startCount,
          world.stepCount,
          'stopWorld'
        )
        await world.stop?.({
          activeBackend,
          worldId,
          startCount: world.startCount,
          stepCount: world.stepCount,
          simulation: this.toWorldSimulationSnapshot(world.simulation),
          backendBindings: world.boundBackends,
          bodies: this.getBodySnapshotsForWorld(worldId, worldId),
          runtimeBindings: world.boundRuntimeBindings,
        })
        await this.destroyWorldBoundProviderRuntime(world, activeBackend)
        await this.decoordinateWorldBoundRuntimeBindings(world, activeBackend)
        await this.releaseWorldBoundBackends(world, activeBackend)
      }

      this.clearWorldRuntimeBindings(world)

      this.worlds.delete(worldId)
    }

    this.bodies.clear()
    this.startingWorldIds.clear()
    this.steppingWorldIds.clear()
    this.activeBackendClaims.clear()
    this.backends.clear()
  }

  private toBackendSnapshot(backend: InternalPhysicsBackendEntry): PhysicsBackendSnapshot {
    const claims = this.activeBackendClaims.get(backend.id) ?? []

    return {
      id: backend.id,
      label: backend.label,
      kind: backend.kind,
      providerAttached: backend.provider !== null,
      activeBindingCount: claims.length,
      ownerWorldIds: claims.map((claim) => claim.worldId),
      lastAcquiredAt: backend.lastAcquiredAt,
      lastReleasedAt: backend.lastReleasedAt,
      lastErrorMessage: backend.lastErrorMessage,
    }
  }

  private toWorldSnapshot(world: InternalPhysicsWorldEntry): PhysicsWorldSnapshot {
    return {
      id: world.id,
      label: world.label,
      status: world.status,
      startCount: world.startCount,
      stepCount: world.stepCount,
      registeredBodyCount: this.getRegisteredBodyCountForWorld(world.id),
      activeBodyCount:
        world.status === 'active' ? this.getRegisteredBodyCountForWorld(world.id) : 0,
      simulation: this.toWorldSimulationSnapshot(world.simulation),
      lastStartedAt: world.lastStartedAt,
      lastStoppedAt: world.lastStoppedAt,
      lastSteppedAt: world.lastSteppedAt,
      lastDurationMs: world.lastDurationMs,
      lastStepDeltaSeconds: world.lastStepDeltaSeconds,
      lastErrorMessage: world.lastErrorMessage,
      boundBackendCount: world.boundBackends.length,
      boundBackends:
        world.boundBackends.length > 0
          ? world.boundBackends
          : world.backendBindings.map((binding) => this.toBackendBindingSnapshot(binding)),
      boundRuntimeBindingCount: world.boundRuntimeBindings.length,
      boundRuntimeBindings: world.boundRuntimeBindings,
      recentContacts: world.recentContacts,
      recentDebugLines: world.recentDebugLines,
      recentStepMetrics: world.recentStepMetrics,
    }
  }

  private toBodySnapshot(
    body: InternalPhysicsBodyEntry,
    activeWorldId: string | null
  ): PhysicsBodySnapshot {
    const activation = this.toBodyActivationSnapshot(body.activation)

    return {
      id: body.id,
      worldId: body.worldId,
      objectId: body.objectId,
      objectName: body.objectName,
      bodyType: body.bodyType,
      mass: body.mass,
      shape: this.toBodyShapeSnapshot(body.shape),
      material: this.toBodyMaterialSnapshot(body.material),
      filter: this.toBodyFilterSnapshot(body.filter),
      ...(activation ? { activation } : {}),
      ...(body.providerState ? { providerState: body.providerState } : {}),
      active: activeWorldId === body.worldId,
      runtimeBindingActive: body.boundRuntimeBinding !== null,
      resolvedObjectName: body.boundRuntimeBinding?.resolvedObjectName ?? null,
      transform: body.boundRuntimeBinding?.transform ?? null,
    }
  }

  private toBackendBindingSnapshot(
    binding: PhysicsWorldBackendBindingDefinition
  ): PhysicsWorldBackendBindingSnapshot {
    const backendId = binding.backendId.trim()
    const backend = this.backends.get(backendId)

    return {
      backendId,
      backendLabel: backend?.label ?? null,
      backendKind: backend?.kind ?? null,
      alias: binding.alias?.trim() || null,
      required: binding.required !== false,
    }
  }

  private resolveWorldBindings(
    world: InternalPhysicsWorldEntry,
    activeBackend: RenderBackendState,
    startCount: number,
    registeredBodyCount: number
  ): ResolvedPhysicsBackendBinding[] {
    const backendIds = new Set<string>()
    const backendAliases = new Set<string>()

    return world.backendBindings.map((binding) => {
      const backendId = binding.backendId.trim()

      if (backendId.length === 0) {
        this.throwStructuredError({
          code: PHYSICS_ERROR_CODES.WORLD_BINDING_FAILED,
          level: 'error',
          message: `Physics world "${world.id}" contains an empty backend binding.`,
          module: 'PhysicsManager',
          phase: 'runtime',
          action: 'startWorld',
          context: {
            worldId: world.id,
            startCount,
            activeBackend,
            registeredBodyCount,
          },
        })
      }

      const backend = this.backends.get(backendId)

      if (!backend) {
        this.throwStructuredError({
          code: PHYSICS_ERROR_CODES.BACKEND_NOT_FOUND,
          level: 'error',
          message: `Physics world "${world.id}" references an unknown backend "${backendId}".`,
          module: 'PhysicsManager',
          phase: 'runtime',
          action: 'startWorld',
          context: {
            worldId: world.id,
            startCount,
            activeBackend,
            registeredBodyCount,
            backendId,
          },
        })
      }

      if (backendIds.has(backendId)) {
        this.throwStructuredError({
          code: PHYSICS_ERROR_CODES.WORLD_BINDING_FAILED,
          level: 'error',
          message: `Physics world "${world.id}" contains a duplicated backend binding target "${backendId}".`,
          module: 'PhysicsManager',
          phase: 'runtime',
          action: 'startWorld',
          context: {
            worldId: world.id,
            startCount,
            activeBackend,
            registeredBodyCount,
            backendId,
          },
        })
      }

      backendIds.add(backendId)

      const backendAlias = binding.alias?.trim() || null

      if (backendAlias && backendAliases.has(backendAlias)) {
        this.throwStructuredError({
          code: PHYSICS_ERROR_CODES.WORLD_BINDING_FAILED,
          level: 'error',
          message: `Physics world "${world.id}" contains a duplicated backend binding alias "${backendAlias}".`,
          module: 'PhysicsManager',
          phase: 'runtime',
          action: 'startWorld',
          context: {
            worldId: world.id,
            startCount,
            activeBackend,
            registeredBodyCount,
            backendId,
            alias: backendAlias,
          },
        })
      }

      if (backendAlias) {
        backendAliases.add(backendAlias)
      }

      return {
        backend,
        snapshot: {
          ...this.toBackendBindingSnapshot(binding),
          alias: backendAlias,
        },
      }
    })
  }

  private assertValidWorldSimulationMetadata(
    world: InternalPhysicsWorldEntry,
    activeBackend: RenderBackendState,
    startCount: number,
    stepCount: number,
    action: 'startWorld' | 'stepWorld' | 'stopWorld'
  ): void {
    const simulation = world.simulation

    if (!simulation) {
      return
    }

    const fail = (message: string): never => {
      this.throwStructuredError({
        code: PHYSICS_ERROR_CODES.WORLD_BINDING_FAILED,
        level: 'error',
        message,
        module: 'PhysicsManager',
        phase: 'runtime',
        action,
        context: {
          worldId: world.id,
          simulation,
          startCount,
          stepCount,
          activeBackend,
        },
      })
    }

    if (
      simulation.gravity !== undefined &&
      (!Array.isArray(simulation.gravity) ||
        simulation.gravity.length !== 3 ||
        simulation.gravity.some((value) => !Number.isFinite(value)))
    ) {
      fail(
        `Physics world "${world.id}" requires gravity to contain exactly three finite numbers.`
      )
    }

    if (
      simulation.fixedTimeStepSeconds !== undefined &&
      simulation.fixedTimeStepSeconds !== null &&
      (!Number.isFinite(simulation.fixedTimeStepSeconds) ||
        simulation.fixedTimeStepSeconds <= 0)
    ) {
      fail(
        `Physics world "${world.id}" requires fixedTimeStepSeconds to be a finite positive number when provided.`
      )
    }

    if (
      simulation.maxSubSteps !== undefined &&
      simulation.maxSubSteps !== null &&
      (!Number.isInteger(simulation.maxSubSteps) || simulation.maxSubSteps <= 0)
    ) {
      fail(
        `Physics world "${world.id}" requires maxSubSteps to be a positive integer when provided.`
      )
    }
  }

  private hasBodiesForWorld(worldId: string): boolean {
    return [...this.bodies.values()].some((body) => body.worldId === worldId)
  }

  private hasActiveBackendClaims(backendId: string): boolean {
    return (this.activeBackendClaims.get(backendId) ?? []).length > 0
  }

  private getRegisteredBodyCountForWorld(worldId: string): number {
    return [...this.bodies.values()].filter((body) => body.worldId === worldId).length
  }

  private getBodySnapshotsForWorld(
    worldId: string,
    activeWorldId: string | null
  ): PhysicsBodySnapshot[] {
    return [...this.bodies.values()]
      .filter((body) => body.worldId === worldId)
      .map((body) => this.toBodySnapshot(body, activeWorldId))
  }

  private resolveWorldRuntimeBindings(
    world: InternalPhysicsWorldEntry,
    activeBackend: RenderBackendState,
    startCount: number,
    stepCount: number,
    action: 'startWorld' | 'stepWorld' | 'stopWorld'
  ): ResolvedPhysicsBodyRuntimeBinding[] {
    // 物理 body 绑定只保存场景对象的受控快照，不把 three 对象或 Rapier runtime 直接暴露给 facade。
    const bodies = [...this.bodies.values()].filter((body) => body.worldId === world.id)
    const resolvedObjects = new Set<object>()

    if (bodies.length === 0) {
      return []
    }

    const objectResolver = this.objectResolver
    if (!objectResolver) {
      this.throwStructuredError({
        code: PHYSICS_ERROR_CODES.BODY_BINDING_FAILED,
        level: 'error',
        message: `Physics world "${world.id}" requires a scene object resolver for body runtime bindings, but none is available.`,
        module: 'PhysicsManager',
        phase: 'runtime',
        action,
        context: {
          worldId: world.id,
          startCount,
          stepCount,
          activeBackend,
          bodyCount: bodies.length,
        },
      })
    }

    return bodies.map((body) => {
      this.assertValidBodyRuntimeMetadata(
        body,
        world.id,
        activeBackend,
        startCount,
        stepCount,
        action
      )

      const object =
        objectResolver.findById(body.objectId) ??
        (body.objectName ? objectResolver.findByName(body.objectName) : null)

      if (!object) {
        this.throwStructuredError({
          code: PHYSICS_ERROR_CODES.BODY_BINDING_FAILED,
          level: 'error',
          message: `Physics body "${body.id}" in world "${world.id}" does not resolve to a scene object.`,
          module: 'PhysicsManager',
          phase: 'runtime',
          action,
          context: {
            worldId: world.id,
            bodyId: body.id,
            objectId: body.objectId,
            objectName: body.objectName,
            startCount,
            stepCount,
            activeBackend,
          },
        })
      }

      const resolvedObjectName = object.name || null
      const transform = this.toBodyTransformSnapshot(object)
      this.assertValidBodyRuntimeTransform(
        body,
        world.id,
        activeBackend,
        startCount,
        stepCount,
        action,
        transform
      )

      if (resolvedObjects.has(object)) {
        this.throwStructuredError({
          code: PHYSICS_ERROR_CODES.BODY_BINDING_FAILED,
          level: 'error',
          message: `Physics world "${world.id}" contains duplicated body runtime binding targets for object "${body.objectId}".`,
          module: 'PhysicsManager',
          phase: 'runtime',
          action,
          context: {
            worldId: world.id,
            bodyId: body.id,
            objectId: body.objectId,
            objectName: body.objectName,
            resolvedObjectName,
            startCount,
            stepCount,
            activeBackend,
          },
        })
      }

      resolvedObjects.add(object)
      const activation = this.toBodyActivationSnapshot(body.activation)

      return {
        body,
        snapshot: {
          bodyId: body.id,
          objectId: body.objectId,
          objectName: body.objectName,
          resolvedObjectName,
          bodyType: body.bodyType,
          mass: body.mass,
          shape: this.toBodyShapeSnapshot(body.shape),
          material: this.toBodyMaterialSnapshot(body.material),
          filter: this.toBodyFilterSnapshot(body.filter),
          ...(activation ? { activation } : {}),
          transform,
        },
      }
    })
  }

  private assertValidBodyRuntimeMetadata(
    body: InternalPhysicsBodyEntry,
    worldId: string,
    activeBackend: RenderBackendState,
    startCount: number,
    stepCount: number,
    action: 'startWorld' | 'stepWorld' | 'stopWorld'
  ): void {
    const fail = (message: string): never => {
      this.throwStructuredError({
        code: PHYSICS_ERROR_CODES.BODY_BINDING_FAILED,
        level: 'error',
        message,
        module: 'PhysicsManager',
        phase: 'runtime',
        action,
        context: {
          worldId,
          bodyId: body.id,
          objectId: body.objectId,
          objectName: body.objectName,
          bodyType: body.bodyType,
          mass: body.mass,
          shape: body.shape,
          material: body.material,
          filter: body.filter,
          activation: body.activation,
          startCount,
          stepCount,
          activeBackend,
        },
      })
    }

    if (body.mass !== null) {
      if (!Number.isFinite(body.mass) || body.mass < 0) {
        fail(
          `Physics body "${body.id}" in world "${worldId}" requires a finite non-negative mass value when mass metadata is provided.`
        )
      }
    }

    if (body.bodyType === 'dynamic') {
      if (!(typeof body.mass === 'number' && Number.isFinite(body.mass) && body.mass > 0)) {
        fail(
          `Physics body "${body.id}" in world "${worldId}" requires a positive mass because it is declared as dynamic.`
        )
      }
    } else if (body.mass !== null && body.mass > 0) {
      fail(
        `Physics body "${body.id}" in world "${worldId}" cannot declare a positive mass because it is not dynamic.`
      )
    }

    this.assertValidBodyShapeMetadata(body, worldId, activeBackend, startCount, stepCount, action)
    this.assertValidBodyMaterialMetadata(
      body,
      worldId,
      activeBackend,
      startCount,
      stepCount,
      action
    )
    this.assertValidBodyFilterMetadata(
      body,
      worldId,
      activeBackend,
      startCount,
      stepCount,
      action
    )
    this.assertValidBodyActivationMetadata(
      body,
      worldId,
      activeBackend,
      startCount,
      stepCount,
      action
    )
  }

  private assertValidBodyShapeMetadata(
    body: InternalPhysicsBodyEntry,
    worldId: string,
    activeBackend: RenderBackendState,
    startCount: number,
    stepCount: number,
    action: 'startWorld' | 'stepWorld' | 'stopWorld'
  ): void {
    const shape = body.shape

    if (!shape) {
      return
    }

    const fail = (message: string): never => {
      this.throwStructuredError({
        code: PHYSICS_ERROR_CODES.BODY_BINDING_FAILED,
        level: 'error',
        message,
        module: 'PhysicsManager',
        phase: 'runtime',
        action,
        context: {
          worldId,
          bodyId: body.id,
          objectId: body.objectId,
          objectName: body.objectName,
          bodyType: body.bodyType,
          mass: body.mass,
          shape,
          material: body.material,
          filter: body.filter,
          startCount,
          stepCount,
          activeBackend,
        },
      })
    }

    if (shape.kind === 'box') {
      if (
        !Array.isArray(shape.size) ||
        shape.size.length !== 3 ||
        shape.size.some((value) => !Number.isFinite(value) || value <= 0)
      ) {
        fail(
          `Physics body "${body.id}" in world "${worldId}" requires a box shape with finite positive size values.`
        )
      }
      return
    }

    if (shape.kind === 'sphere') {
      if (!Number.isFinite(shape.radius) || shape.radius <= 0) {
        fail(
          `Physics body "${body.id}" in world "${worldId}" requires a sphere shape with a finite positive radius.`
        )
      }
      return
    }

    if (shape.kind === 'capsule') {
      if (
        !Number.isFinite(shape.radius) ||
        shape.radius <= 0 ||
        !Number.isFinite(shape.height) ||
        shape.height <= 0
      ) {
        fail(
          `Physics body "${body.id}" in world "${worldId}" requires a capsule shape with finite positive radius and height.`
        )
      }
    }
  }

  private assertValidBodyMaterialMetadata(
    body: InternalPhysicsBodyEntry,
    worldId: string,
    activeBackend: RenderBackendState,
    startCount: number,
    stepCount: number,
    action: 'startWorld' | 'stepWorld' | 'stopWorld'
  ): void {
    const material = body.material

    if (!material) {
      return
    }

    const fail = (message: string): never => {
      this.throwStructuredError({
        code: PHYSICS_ERROR_CODES.BODY_BINDING_FAILED,
        level: 'error',
        message,
        module: 'PhysicsManager',
        phase: 'runtime',
        action,
        context: {
          worldId,
          bodyId: body.id,
          objectId: body.objectId,
          objectName: body.objectName,
          bodyType: body.bodyType,
          mass: body.mass,
          shape: body.shape,
          material,
          filter: body.filter,
          startCount,
          stepCount,
          activeBackend,
        },
      })
    }

    if (
      material.friction !== undefined &&
      material.friction !== null &&
      (!Number.isFinite(material.friction) || material.friction < 0)
    ) {
      fail(
        `Physics body "${body.id}" in world "${worldId}" requires friction to be a finite non-negative number when provided.`
      )
    }

    if (
      material.restitution !== undefined &&
      material.restitution !== null &&
      (!Number.isFinite(material.restitution) ||
        material.restitution < 0 ||
        material.restitution > 1)
    ) {
      fail(
        `Physics body "${body.id}" in world "${worldId}" requires restitution to be a finite value between 0 and 1 when provided.`
      )
    }

    if (
      material.density !== undefined &&
      material.density !== null &&
      (!Number.isFinite(material.density) || material.density <= 0)
    ) {
      fail(
        `Physics body "${body.id}" in world "${worldId}" requires density to be a finite positive number when provided.`
      )
    }
  }

  private assertValidBodyFilterMetadata(
    body: InternalPhysicsBodyEntry,
    worldId: string,
    activeBackend: RenderBackendState,
    startCount: number,
    stepCount: number,
    action: 'startWorld' | 'stepWorld' | 'stopWorld'
  ): void {
    const filter = body.filter

    if (!filter) {
      return
    }

    const fail = (message: string): never => {
      this.throwStructuredError({
        code: PHYSICS_ERROR_CODES.BODY_BINDING_FAILED,
        level: 'error',
        message,
        module: 'PhysicsManager',
        phase: 'runtime',
        action,
        context: {
          worldId,
          bodyId: body.id,
          objectId: body.objectId,
          objectName: body.objectName,
          bodyType: body.bodyType,
          mass: body.mass,
          shape: body.shape,
          material: body.material,
          filter,
          startCount,
          stepCount,
          activeBackend,
        },
      })
    }

    if (typeof filter !== 'object' || Array.isArray(filter)) {
      fail(
        `Physics body "${body.id}" in world "${worldId}" requires filter metadata to be an object when provided.`
      )
    }

    this.assertValidBodyFilterGroups(
      body,
      worldId,
      filter,
      'collisionMemberships',
      fail
    )
    this.assertValidBodyFilterGroups(
      body,
      worldId,
      filter,
      'collisionFilters',
      fail
    )
    this.assertValidBodyFilterGroups(body, worldId, filter, 'solverMemberships', fail)
    this.assertValidBodyFilterGroups(body, worldId, filter, 'solverFilters', fail)
  }

  private assertValidBodyFilterGroups(
    body: InternalPhysicsBodyEntry,
    worldId: string,
    filter: PhysicsBodyFilterDefinition,
    field: keyof PhysicsBodyFilterDefinition,
    fail: (message: string) => never
  ): void {
    const groups = filter[field]

    if (groups === undefined || groups === null) {
      return
    }

    const hasDuplicate = Array.isArray(groups) && new Set(groups).size !== groups.length

    if (
      !Array.isArray(groups) ||
      groups.length === 0 ||
      groups.some((group) => !Number.isInteger(group) || group < 0 || group > 15) ||
      hasDuplicate
    ) {
      fail(
        `Physics body "${body.id}" in world "${worldId}" requires ${field} to contain unique integer group ids between 0 and 15 when provided.`
      )
    }
  }

  private assertValidBodyActivationMetadata(
    body: InternalPhysicsBodyEntry,
    worldId: string,
    activeBackend: RenderBackendState,
    startCount: number,
    stepCount: number,
    action: 'startWorld' | 'stepWorld' | 'stopWorld'
  ): void {
    const activation = body.activation

    if (!activation) {
      return
    }

    const fail = (message: string): never => {
      this.throwStructuredError({
        code: PHYSICS_ERROR_CODES.BODY_BINDING_FAILED,
        level: 'error',
        message,
        module: 'PhysicsManager',
        phase: 'runtime',
        action,
        context: {
          worldId,
          bodyId: body.id,
          objectId: body.objectId,
          objectName: body.objectName,
          bodyType: body.bodyType,
          mass: body.mass,
          shape: body.shape,
          material: body.material,
          filter: body.filter,
          activation,
          startCount,
          stepCount,
          activeBackend,
        },
      })
    }

    if (typeof activation !== 'object' || Array.isArray(activation)) {
      fail(
        `Physics body "${body.id}" in world "${worldId}" requires activation metadata to be an object when provided.`
      )
    }

    this.assertValidBodyActivationFlag(body, worldId, activation, 'canSleep', fail)
    this.assertValidBodyActivationFlag(body, worldId, activation, 'startAsleep', fail)
    this.assertValidBodyActivationFlag(body, worldId, activation, 'ccdEnabled', fail)
  }

  private assertValidBodyActivationFlag(
    body: InternalPhysicsBodyEntry,
    worldId: string,
    activation: PhysicsBodyActivationDefinition,
    field: keyof PhysicsBodyActivationDefinition,
    fail: (message: string) => never
  ): void {
    const value = activation[field]

    if (value === undefined || value === null) {
      return
    }

    if (typeof value !== 'boolean') {
      fail(
        `Physics body "${body.id}" in world "${worldId}" requires ${field} to be a boolean when provided.`
      )
    }
  }

  private assertValidBodyRuntimeTransform(
    body: InternalPhysicsBodyEntry,
    worldId: string,
    activeBackend: RenderBackendState,
    startCount: number,
    stepCount: number,
    action: 'startWorld' | 'stepWorld' | 'stopWorld',
    transform: PhysicsBodyTransformSnapshot
  ): void {
    const values = [
      ...transform.position,
      ...transform.rotation,
      ...transform.scale,
    ]
    const hasNonFiniteValue = values.some((value) => !Number.isFinite(value))
    const hasInvalidScale = transform.scale.some((value) => value <= 0)

    if (!hasNonFiniteValue && !hasInvalidScale) {
      return
    }

    this.throwStructuredError({
      code: PHYSICS_ERROR_CODES.BODY_BINDING_FAILED,
      level: 'error',
      message: `Physics body "${body.id}" in world "${worldId}" requires a finite transform with positive scale values.`,
      module: 'PhysicsManager',
      phase: 'runtime',
      action,
      context: {
        worldId,
        bodyId: body.id,
        objectId: body.objectId,
        objectName: body.objectName,
        bodyType: body.bodyType,
        mass: body.mass,
        startCount,
        stepCount,
        activeBackend,
        transform,
      },
    })
  }

  private refreshWorldRuntimeBindings(
    world: InternalPhysicsWorldEntry,
    activeBackend: RenderBackendState,
    startCount: number,
    stepCount: number,
    action: 'startWorld' | 'stepWorld' | 'stopWorld'
  ): PhysicsBodyRuntimeBindingSnapshot[] {
    const bindings = this.resolveWorldRuntimeBindings(
      world,
      activeBackend,
      startCount,
      stepCount,
      action
    )
    this.assignWorldRuntimeBindings(world, bindings)
    return world.boundRuntimeBindings
  }

  private findActiveWorldEntry(): InternalPhysicsWorldEntry | null {
    for (const world of this.worlds.values()) {
      if (world.status === 'active') {
        return world
      }
    }

    return null
  }

  private assignWorldRuntimeBindings(
    world: InternalPhysicsWorldEntry,
    bindings: ResolvedPhysicsBodyRuntimeBinding[]
  ): void {
    const snapshots = bindings.map((binding) => binding.snapshot)
    world.boundRuntimeBindings = snapshots

    for (const body of this.bodies.values()) {
      if (body.worldId === world.id) {
        body.boundRuntimeBinding = null
      }
    }

    for (const binding of bindings) {
      binding.body.boundRuntimeBinding = binding.snapshot
    }
  }

  private clearWorldRuntimeBindings(world: InternalPhysicsWorldEntry): void {
    world.boundRuntimeBindings = []

    for (const body of this.bodies.values()) {
      if (body.worldId === world.id) {
        body.boundRuntimeBinding = null
        body.providerState = null
      }
    }
  }

  private async acquireResolvedBindings(
    worldId: string,
    activeBackend: RenderBackendState,
    startCount: number,
    registeredBodyCount: number,
    bindings: ResolvedPhysicsBackendBinding[]
  ): Promise<void> {
    const acquiredBindings: ResolvedPhysicsBackendBinding[] = []

    try {
      for (const binding of bindings) {
        this.addActiveBackendClaim(binding.snapshot.backendId, { worldId })
        await binding.backend.acquire?.(
          this.toBackendLifecycleContext(
            worldId,
            activeBackend,
            startCount,
            registeredBodyCount,
            binding.snapshot
          )
        )
        binding.backend.lastAcquiredAt = Date.now()
        binding.backend.lastErrorMessage = null
        acquiredBindings.push(binding)
      }
    } catch (error) {
      const failedBinding = bindings[acquiredBindings.length]

      if (failedBinding) {
        this.removeActiveBackendClaim(failedBinding.snapshot.backendId, worldId)
        failedBinding.backend.lastErrorMessage =
          error instanceof Error ? error.message : String(error)
      }

      await this.releaseResolvedBindings(
        worldId,
        activeBackend,
        startCount,
        registeredBodyCount,
        acquiredBindings
      )

      if (error instanceof CerebroError) {
        throw error
      }

      this.throwStructuredError({
        code: PHYSICS_ERROR_CODES.WORLD_BINDING_FAILED,
        level: 'error',
        message: `Physics world "${worldId}" failed while acquiring a bound backend.`,
        module: 'PhysicsManager',
        phase: 'runtime',
        action: 'startWorld',
        cause: error,
        context: {
          worldId,
          startCount,
          activeBackend,
          registeredBodyCount,
          backendId: failedBinding?.snapshot.backendId ?? null,
        },
      })
    }
  }

  private async releaseResolvedBindings(
    worldId: string,
    activeBackend: RenderBackendState,
    startCount: number,
    registeredBodyCount: number,
    bindings: ResolvedPhysicsBackendBinding[]
  ): Promise<void> {
    for (const binding of [...bindings].reverse()) {
      this.removeActiveBackendClaim(binding.snapshot.backendId, worldId)
      await binding.backend.release?.(
        this.toBackendLifecycleContext(
          worldId,
          activeBackend,
          startCount,
          registeredBodyCount,
          binding.snapshot
        )
      )
      binding.backend.lastReleasedAt = Date.now()
    }
  }

  private async releaseWorldBoundBackends(
    world: InternalPhysicsWorldEntry,
    activeBackend: RenderBackendState
  ): Promise<void> {
    const bindings = world.boundBackends
      .map((binding) => {
        const backend = this.backends.get(binding.backendId)

        if (!backend) {
          return null
        }

        return {
          backend,
          snapshot: binding,
        }
      })
      .filter(
        (
          binding
        ): binding is {
          backend: InternalPhysicsBackendEntry
          snapshot: PhysicsWorldBackendBindingSnapshot
        } => binding !== null
      )

    await this.releaseResolvedBindings(
      world.id,
      activeBackend,
      world.startCount,
      this.getRegisteredBodyCountForWorld(world.id),
      bindings
    )
  }

  private async createProviderWorldsAndBodies(
    worldId: string,
    activeBackend: RenderBackendState,
    startCount: number,
    registeredBodyCount: number,
    backends: ResolvedPhysicsBackendBinding[],
    runtimeBindings: ResolvedPhysicsBodyRuntimeBinding[]
  ): Promise<void> {
    const createdBackends: ResolvedPhysicsBackendBinding[] = []

    try {
      for (const backend of backends) {
        if (!backend.backend.provider) {
          continue
        }

        await backend.backend.provider.createWorld?.(
          this.toProviderWorldContext(
            worldId,
            activeBackend,
            startCount,
            registeredBodyCount,
            backend.snapshot,
            runtimeBindings.map((binding) => binding.snapshot)
          )
        )
        createdBackends.push(backend)

        for (const runtimeBinding of runtimeBindings) {
          const context = this.toProviderBodyContext(
            worldId,
            activeBackend,
            startCount,
            backend.snapshot,
            runtimeBinding.snapshot
          )
          await backend.backend.provider.createBody?.(context)
          await backend.backend.provider.syncBodyFromObject?.(context)
        }
      }
    } catch (error) {
      await this.destroyProviderWorldsAndBodies(
        worldId,
        activeBackend,
        startCount,
        registeredBodyCount,
        createdBackends,
        runtimeBindings
      )
      throw error
    }
  }

  private async destroyWorldBoundProviderRuntime(
    world: InternalPhysicsWorldEntry,
    activeBackend: RenderBackendState
  ): Promise<void> {
    const bindings = world.boundBackends
      .map((binding) => {
        const backend = this.backends.get(binding.backendId)

        if (!backend || !backend.provider) {
          return null
        }

        return {
          backend,
          snapshot: binding,
        }
      })
      .filter(
        (
          binding
        ): binding is {
          backend: InternalPhysicsBackendEntry
          snapshot: PhysicsWorldBackendBindingSnapshot
        } => binding !== null
      )

    await this.destroyProviderWorldsAndBodies(
      world.id,
      activeBackend,
      world.startCount,
      this.getRegisteredBodyCountForWorld(world.id),
      bindings,
      world.boundRuntimeBindings
        .map((binding) => {
          const body = this.bodies.get(binding.bodyId)

          if (!body) {
            return null
          }

          return {
            body,
            snapshot: binding,
          }
        })
        .filter(
          (
            binding
          ): binding is {
            body: InternalPhysicsBodyEntry
            snapshot: PhysicsBodyRuntimeBindingSnapshot
          } => binding !== null
        )
    )
  }

  private async destroyProviderWorldsAndBodies(
    worldId: string,
    activeBackend: RenderBackendState,
    startCount: number,
    registeredBodyCount: number,
    backends: ResolvedPhysicsBackendBinding[],
    runtimeBindings: ResolvedPhysicsBodyRuntimeBinding[]
  ): Promise<void> {
    for (const backend of [...backends].reverse()) {
      if (!backend.backend.provider) {
        continue
      }

      for (const runtimeBinding of [...runtimeBindings].reverse()) {
        await backend.backend.provider.disposeBody?.(
          this.toProviderBodyContext(
            worldId,
            activeBackend,
            startCount,
            backend.snapshot,
            runtimeBinding.snapshot
          )
        )
      }

      await backend.backend.provider.destroyWorld?.(
        this.toProviderWorldContext(
          worldId,
          activeBackend,
          startCount,
          registeredBodyCount,
          backend.snapshot,
          runtimeBindings.map((binding) => binding.snapshot)
        )
      )
    }
  }

  private async stepWorldBoundProviders(
    world: InternalPhysicsWorldEntry,
    activeBackend: RenderBackendState,
    stepCount: number,
    deltaSeconds: number,
    runtimeBindings: PhysicsBodyRuntimeBindingSnapshot[]
  ): Promise<void> {
    for (const binding of world.boundBackends) {
      const backend = this.backends.get(binding.backendId)

      if (!backend?.provider) {
        continue
      }

      for (const runtimeBinding of runtimeBindings) {
        await backend.provider.syncBodyFromObject?.(
          this.toProviderBodyContext(
            world.id,
            activeBackend,
            world.startCount,
            binding,
            runtimeBinding
          )
        )
      }

      const result = await backend.provider.step?.(
        this.toProviderStepContext(
          world.id,
          activeBackend,
          world.startCount,
          stepCount,
          deltaSeconds,
          binding,
          runtimeBindings
        )
      )

      if (result) {
        this.applyProviderStepResult(
          world,
          activeBackend,
          stepCount,
          deltaSeconds,
          binding,
          result
        )
      }
    }
  }

  private applyProviderStepResult(
    world: InternalPhysicsWorldEntry,
    activeBackend: RenderBackendState,
    stepCount: number,
    deltaSeconds: number,
    backend: PhysicsWorldBackendBindingSnapshot,
    result: PhysicsProviderStepResult
  ): void {
    this.applyProviderBodyTransformUpdates(
      world,
      activeBackend,
      stepCount,
      deltaSeconds,
      backend,
      result
    )
    this.applyProviderBodyStates(
      world,
      activeBackend,
      stepCount,
      deltaSeconds,
      backend,
      result
    )
    this.applyProviderContactEvents(
      world,
      activeBackend,
      stepCount,
      deltaSeconds,
      backend,
      result
    )
    this.applyProviderDebugLines(
      world,
      activeBackend,
      stepCount,
      deltaSeconds,
      backend,
      result
    )
    this.applyProviderStepMetrics(
      world,
      activeBackend,
      stepCount,
      deltaSeconds,
      backend,
      result
    )
  }

  private applyProviderBodyTransformUpdates(
    world: InternalPhysicsWorldEntry,
    activeBackend: RenderBackendState,
    stepCount: number,
    deltaSeconds: number,
    backend: PhysicsWorldBackendBindingSnapshot,
    result: PhysicsProviderStepResult
  ): void {
    if (!result.bodyTransforms) {
      return
    }

    if (!Array.isArray(result.bodyTransforms)) {
      this.throwInvalidProviderStepResult(
        world,
        activeBackend,
        stepCount,
        deltaSeconds,
        backend,
        `Physics provider step result for backend "${backend.backendId}" requires bodyTransforms to be an array when provided.`
      )
    }

    const updatedBodyIds = new Set<string>()

    for (const update of result.bodyTransforms) {
      const bodyId = update.bodyId?.trim()
      const body = bodyId ? this.bodies.get(bodyId) : null

      if (!body || body.worldId !== world.id) {
        this.throwStructuredError({
          code: PHYSICS_ERROR_CODES.BODY_BINDING_FAILED,
          level: 'error',
          message: `Physics provider step result for backend "${backend.backendId}" references an unknown body "${bodyId ?? 'unknown'}".`,
          module: 'PhysicsManager',
          phase: 'runtime',
          action: 'stepWorld',
          context: {
            worldId: world.id,
            backendId: backend.backendId,
            bodyId: bodyId ?? null,
            stepCount,
            deltaSeconds,
            activeBackend,
          },
        })
      }

      if (updatedBodyIds.has(bodyId)) {
        this.throwStructuredError({
          code: PHYSICS_ERROR_CODES.BODY_BINDING_FAILED,
          level: 'error',
          message: `Physics provider step result for backend "${backend.backendId}" contains a duplicated body transform update for "${bodyId}".`,
          module: 'PhysicsManager',
          phase: 'runtime',
          action: 'stepWorld',
          context: {
            worldId: world.id,
            backendId: backend.backendId,
            bodyId,
            stepCount,
            deltaSeconds,
            activeBackend,
          },
        })
      }

      updatedBodyIds.add(bodyId)

      const runtimeBinding = world.boundRuntimeBindings.find(
        (binding) => binding.bodyId === bodyId
      )
      const objectResolver = this.objectResolver
      const object =
        objectResolver?.findById(body.objectId) ??
        (body.objectName ? objectResolver?.findByName(body.objectName) : null)

      if (!runtimeBinding || !object) {
        this.throwStructuredError({
          code: PHYSICS_ERROR_CODES.BODY_BINDING_FAILED,
          level: 'error',
          message: `Physics provider step result for backend "${backend.backendId}" cannot resolve runtime object for body "${bodyId}".`,
          module: 'PhysicsManager',
          phase: 'runtime',
          action: 'stepWorld',
          context: {
            worldId: world.id,
            backendId: backend.backendId,
            bodyId,
            objectId: body.objectId,
            objectName: body.objectName,
            stepCount,
            deltaSeconds,
            activeBackend,
          },
        })
      }

      const transform = this.toClonedBodyTransformSnapshot(update.transform)
      this.assertValidBodyRuntimeTransform(
        body,
        world.id,
        activeBackend,
        world.startCount,
        stepCount,
        'stepWorld',
        transform
      )
      this.applyBodyTransformToRuntimeObject(object, transform)
    }
  }

  private applyProviderBodyStates(
    world: InternalPhysicsWorldEntry,
    activeBackend: RenderBackendState,
    stepCount: number,
    deltaSeconds: number,
    backend: PhysicsWorldBackendBindingSnapshot,
    result: PhysicsProviderStepResult
  ): void {
    if (!result.bodyStates) {
      return
    }

    if (!Array.isArray(result.bodyStates)) {
      this.throwInvalidProviderStepResult(
        world,
        activeBackend,
        stepCount,
        deltaSeconds,
        backend,
        `Physics provider step result for backend "${backend.backendId}" requires bodyStates to be an array when provided.`
      )
    }

    const updatedBodyIds = new Set<string>()

    for (const update of result.bodyStates) {
      const bodyId = update.bodyId?.trim()
      const body = bodyId ? this.bodies.get(bodyId) : null
      const runtimeBinding = world.boundRuntimeBindings.find(
        (binding) => binding.bodyId === bodyId
      )

      if (!body || body.worldId !== world.id || !runtimeBinding) {
        this.throwInvalidProviderStepResult(
          world,
          activeBackend,
          stepCount,
          deltaSeconds,
          backend,
          `Physics provider step result for backend "${backend.backendId}" references an unknown body state target.`
        )
      }

      if (updatedBodyIds.has(bodyId)) {
        this.throwInvalidProviderStepResult(
          world,
          activeBackend,
          stepCount,
          deltaSeconds,
          backend,
          `Physics provider step result for backend "${backend.backendId}" contains a duplicated body state update for "${bodyId}".`
        )
      }

      updatedBodyIds.add(bodyId)
      body.providerState = {
        sleeping: this.toProviderBodyStateBoolean(
          world,
          activeBackend,
          stepCount,
          deltaSeconds,
          backend,
          update.sleeping,
          'sleeping'
        ),
        moving: this.toProviderBodyStateBoolean(
          world,
          activeBackend,
          stepCount,
          deltaSeconds,
          backend,
          update.moving,
          'moving'
        ),
        ccdEnabled: this.toProviderBodyStateBoolean(
          world,
          activeBackend,
          stepCount,
          deltaSeconds,
          backend,
          update.ccdEnabled,
          'ccdEnabled'
        ),
        linearVelocity: this.toProviderBodyStateVector(
          world,
          activeBackend,
          stepCount,
          deltaSeconds,
          backend,
          update.linearVelocity,
          'linearVelocity'
        ),
        angularVelocity: this.toProviderBodyStateVector(
          world,
          activeBackend,
          stepCount,
          deltaSeconds,
          backend,
          update.angularVelocity,
          'angularVelocity'
        ),
        material: this.toProviderBodyStateMaterial(
          world,
          activeBackend,
          stepCount,
          deltaSeconds,
          backend,
          update.material
        ),
        filter: this.toProviderBodyStateFilter(
          world,
          activeBackend,
          stepCount,
          deltaSeconds,
          backend,
          update.filter
        ),
        backendId: backend.backendId,
        stepCount,
      }
    }
  }

  private toProviderBodyStateMaterial(
    world: InternalPhysicsWorldEntry,
    activeBackend: RenderBackendState,
    stepCount: number,
    deltaSeconds: number,
    backend: PhysicsWorldBackendBindingSnapshot,
    material: PhysicsProviderBodyState['material']
  ): PhysicsBodyMaterialSnapshot | null {
    if (material === undefined || material === null) {
      return null
    }

    const friction = material.friction ?? null
    const restitution = material.restitution ?? null
    const density = material.density ?? null

    if (
      !isNullableFiniteNumber(friction) ||
      !isNullableFiniteNumber(restitution) ||
      !isNullableFiniteNumber(density)
    ) {
      this.throwInvalidProviderStepResult(
        world,
        activeBackend,
        stepCount,
        deltaSeconds,
        backend,
        `Physics provider step result for backend "${backend.backendId}" contains an invalid body state material snapshot.`
      )
    }

    return {
      friction,
      restitution,
      density,
    }
  }

  private toProviderBodyStateFilter(
    world: InternalPhysicsWorldEntry,
    activeBackend: RenderBackendState,
    stepCount: number,
    deltaSeconds: number,
    backend: PhysicsWorldBackendBindingSnapshot,
    filter: PhysicsProviderBodyState['filter']
  ): PhysicsBodyFilterSnapshot | null {
    if (filter === undefined || filter === null) {
      return null
    }

    return {
      collisionMemberships: this.toProviderBodyStateFilterGroups(
        world,
        activeBackend,
        stepCount,
        deltaSeconds,
        backend,
        filter.collisionMemberships,
        'collisionMemberships'
      ),
      collisionFilters: this.toProviderBodyStateFilterGroups(
        world,
        activeBackend,
        stepCount,
        deltaSeconds,
        backend,
        filter.collisionFilters,
        'collisionFilters'
      ),
      solverMemberships: this.toProviderBodyStateFilterGroups(
        world,
        activeBackend,
        stepCount,
        deltaSeconds,
        backend,
        filter.solverMemberships,
        'solverMemberships'
      ),
      solverFilters: this.toProviderBodyStateFilterGroups(
        world,
        activeBackend,
        stepCount,
        deltaSeconds,
        backend,
        filter.solverFilters,
        'solverFilters'
      ),
    }
  }

  private toProviderBodyStateFilterGroups(
    world: InternalPhysicsWorldEntry,
    activeBackend: RenderBackendState,
    stepCount: number,
    deltaSeconds: number,
    backend: PhysicsWorldBackendBindingSnapshot,
    groups: number[] | null | undefined,
    field: string
  ): number[] | null {
    if (groups === undefined || groups === null) {
      return null
    }

    if (
      !Array.isArray(groups) ||
      groups.some((group) => !Number.isInteger(group) || group < 0 || group > 15)
    ) {
      this.throwInvalidProviderStepResult(
        world,
        activeBackend,
        stepCount,
        deltaSeconds,
        backend,
        `Physics provider step result for backend "${backend.backendId}" contains an invalid body state filter ${field} snapshot.`
      )
    }

    return [...groups]
  }

  private toProviderBodyStateBoolean(
    world: InternalPhysicsWorldEntry,
    activeBackend: RenderBackendState,
    stepCount: number,
    deltaSeconds: number,
    backend: PhysicsWorldBackendBindingSnapshot,
    value: boolean | null | undefined,
    field: string
  ): boolean | null {
    if (value === undefined || value === null) {
      return null
    }

    if (typeof value !== 'boolean') {
      this.throwInvalidProviderStepResult(
        world,
        activeBackend,
        stepCount,
        deltaSeconds,
        backend,
        `Physics provider step result for backend "${backend.backendId}" contains an invalid body state ${field} value.`
      )
    }

    return value
  }

  private toProviderBodyStateVector(
    world: InternalPhysicsWorldEntry,
    activeBackend: RenderBackendState,
    stepCount: number,
    deltaSeconds: number,
    backend: PhysicsWorldBackendBindingSnapshot,
    value: [number, number, number] | null | undefined,
    field: string
  ): [number, number, number] | null {
    if (value === undefined || value === null) {
      return null
    }

    if (
      !Array.isArray(value) ||
      value.length !== 3 ||
      value.some((component) => !Number.isFinite(component))
    ) {
      this.throwInvalidProviderStepResult(
        world,
        activeBackend,
        stepCount,
        deltaSeconds,
        backend,
        `Physics provider step result for backend "${backend.backendId}" contains an invalid body state ${field} vector.`
      )
    }

    return [value[0], value[1], value[2]]
  }

  private applyProviderContactEvents(
    world: InternalPhysicsWorldEntry,
    activeBackend: RenderBackendState,
    stepCount: number,
    deltaSeconds: number,
    backend: PhysicsWorldBackendBindingSnapshot,
    result: PhysicsProviderStepResult
  ): void {
    if (!result.contacts) {
      world.recentContacts = []
      return
    }

    if (!Array.isArray(result.contacts)) {
      this.throwInvalidProviderStepResult(
        world,
        activeBackend,
        stepCount,
        deltaSeconds,
        backend,
        `Physics provider step result for backend "${backend.backendId}" requires contacts to be an array when provided.`
      )
    }

    const contactKeys = new Set<string>()
    const recentContacts: PhysicsContactEventSnapshot[] = []

    for (const contact of result.contacts) {
      const bodyAId = contact.bodyAId?.trim()
      const bodyBId = contact.bodyBId?.trim()
      const phase = contact.phase ?? 'persisted'

      if (bodyAId === bodyBId) {
        this.throwInvalidProviderStepResult(
          world,
          activeBackend,
          stepCount,
          deltaSeconds,
          backend,
          `Physics provider step result for backend "${backend.backendId}" contains a contact event with duplicated body ids.`
        )
      }

      if (!['started', 'persisted', 'ended'].includes(phase)) {
        this.throwInvalidProviderStepResult(
          world,
          activeBackend,
          stepCount,
          deltaSeconds,
          backend,
          `Physics provider step result for backend "${backend.backendId}" contains an invalid contact phase.`
        )
      }

      const bodyA = bodyAId ? this.bodies.get(bodyAId) : null
      const bodyB = bodyBId ? this.bodies.get(bodyBId) : null
      const bindingA = world.boundRuntimeBindings.find(
        (binding) => binding.bodyId === bodyAId
      )
      const bindingB = world.boundRuntimeBindings.find(
        (binding) => binding.bodyId === bodyBId
      )

      if (
        !bodyA ||
        !bodyB ||
        !bindingA ||
        !bindingB ||
        bodyA.worldId !== world.id ||
        bodyB.worldId !== world.id
      ) {
        this.throwInvalidProviderStepResult(
          world,
          activeBackend,
          stepCount,
          deltaSeconds,
          backend,
          `Physics provider step result for backend "${backend.backendId}" references an unknown contact body.`
        )
      }

      const sortedBodyIds = [bodyAId, bodyBId].sort()
      const contactKey = `${sortedBodyIds[0]}:${sortedBodyIds[1]}:${phase}`

      if (contactKeys.has(contactKey)) {
        this.throwInvalidProviderStepResult(
          world,
          activeBackend,
          stepCount,
          deltaSeconds,
          backend,
          `Physics provider step result for backend "${backend.backendId}" contains a duplicated contact event.`
        )
      }

      contactKeys.add(contactKey)
      recentContacts.push({
        bodyAId,
        bodyBId,
        objectAId: bindingA.objectId,
        objectBId: bindingB.objectId,
        objectAName: bindingA.resolvedObjectName,
        objectBName: bindingB.resolvedObjectName,
        phase,
        backendId: backend.backendId,
        stepCount,
      })
    }

    world.recentContacts = recentContacts
  }

  private applyProviderDebugLines(
    world: InternalPhysicsWorldEntry,
    activeBackend: RenderBackendState,
    stepCount: number,
    deltaSeconds: number,
    backend: PhysicsWorldBackendBindingSnapshot,
    result: PhysicsProviderStepResult
  ): void {
    if (!result.debugLines) {
      world.recentDebugLines = []
      return
    }

    if (!Array.isArray(result.debugLines)) {
      this.throwInvalidProviderStepResult(
        world,
        activeBackend,
        stepCount,
        deltaSeconds,
        backend,
        `Physics provider step result for backend "${backend.backendId}" requires debugLines to be an array when provided.`
      )
    }

    world.recentDebugLines = result.debugLines.map((line) => {
      const from = this.toProviderDebugPoint(
        world,
        activeBackend,
        stepCount,
        deltaSeconds,
        backend,
        line.from,
        'from'
      )
      const to = this.toProviderDebugPoint(
        world,
        activeBackend,
        stepCount,
        deltaSeconds,
        backend,
        line.to,
        'to'
      )
      const color = this.toProviderDebugColor(
        world,
        activeBackend,
        stepCount,
        deltaSeconds,
        backend,
        line.color
      )

      return {
        from,
        to,
        color,
        backendId: backend.backendId,
        stepCount,
      }
    })
  }

  private toProviderDebugPoint(
    world: InternalPhysicsWorldEntry,
    activeBackend: RenderBackendState,
    stepCount: number,
    deltaSeconds: number,
    backend: PhysicsWorldBackendBindingSnapshot,
    point: [number, number, number],
    field: 'from' | 'to'
  ): [number, number, number] {
    if (
      !Array.isArray(point) ||
      point.length !== 3 ||
      point.some((value) => !Number.isFinite(value))
    ) {
      this.throwInvalidProviderStepResult(
        world,
        activeBackend,
        stepCount,
        deltaSeconds,
        backend,
        `Physics provider step result for backend "${backend.backendId}" contains an invalid debug line ${field} point.`
      )
    }

    return [point[0], point[1], point[2]]
  }

  private toProviderDebugColor(
    world: InternalPhysicsWorldEntry,
    activeBackend: RenderBackendState,
    stepCount: number,
    deltaSeconds: number,
    backend: PhysicsWorldBackendBindingSnapshot,
    color: [number, number, number, number] | null | undefined
  ): [number, number, number, number] | null {
    if (color === undefined || color === null) {
      return null
    }

    if (
      !Array.isArray(color) ||
      color.length !== 4 ||
      color.some((value) => !Number.isFinite(value) || value < 0 || value > 1)
    ) {
      this.throwInvalidProviderStepResult(
        world,
        activeBackend,
        stepCount,
        deltaSeconds,
        backend,
        `Physics provider step result for backend "${backend.backendId}" contains an invalid debug line color.`
      )
    }

    return [color[0], color[1], color[2], color[3]]
  }

  private applyProviderStepMetrics(
    world: InternalPhysicsWorldEntry,
    activeBackend: RenderBackendState,
    stepCount: number,
    deltaSeconds: number,
    backend: PhysicsWorldBackendBindingSnapshot,
    result: PhysicsProviderStepResult
  ): void {
    if (result.stepMetrics === undefined || result.stepMetrics === null) {
      world.recentStepMetrics = null
      return
    }

    if (typeof result.stepMetrics !== 'object' || Array.isArray(result.stepMetrics)) {
      this.throwInvalidProviderStepResult(
        world,
        activeBackend,
        stepCount,
        deltaSeconds,
        backend,
        `Physics provider step result for backend "${backend.backendId}" requires stepMetrics to be an object when provided.`
      )
    }

    world.recentStepMetrics = {
      totalMs: this.toProviderStepMetricValue(
        world,
        activeBackend,
        stepCount,
        deltaSeconds,
        backend,
        result.stepMetrics,
        'totalMs'
      ),
      collisionDetectionMs: this.toProviderStepMetricValue(
        world,
        activeBackend,
        stepCount,
        deltaSeconds,
        backend,
        result.stepMetrics,
        'collisionDetectionMs'
      ),
      broadPhaseMs: this.toProviderStepMetricValue(
        world,
        activeBackend,
        stepCount,
        deltaSeconds,
        backend,
        result.stepMetrics,
        'broadPhaseMs'
      ),
      narrowPhaseMs: this.toProviderStepMetricValue(
        world,
        activeBackend,
        stepCount,
        deltaSeconds,
        backend,
        result.stepMetrics,
        'narrowPhaseMs'
      ),
      solverMs: this.toProviderStepMetricValue(
        world,
        activeBackend,
        stepCount,
        deltaSeconds,
        backend,
        result.stepMetrics,
        'solverMs'
      ),
      ccdMs: this.toProviderStepMetricValue(
        world,
        activeBackend,
        stepCount,
        deltaSeconds,
        backend,
        result.stepMetrics,
        'ccdMs'
      ),
      islandConstructionMs: this.toProviderStepMetricValue(
        world,
        activeBackend,
        stepCount,
        deltaSeconds,
        backend,
        result.stepMetrics,
        'islandConstructionMs'
      ),
      userChangesMs: this.toProviderStepMetricValue(
        world,
        activeBackend,
        stepCount,
        deltaSeconds,
        backend,
        result.stepMetrics,
        'userChangesMs'
      ),
      backendId: backend.backendId,
      stepCount,
    }
  }

  private toProviderStepMetricValue(
    world: InternalPhysicsWorldEntry,
    activeBackend: RenderBackendState,
    stepCount: number,
    deltaSeconds: number,
    backend: PhysicsWorldBackendBindingSnapshot,
    metrics: PhysicsProviderStepMetrics,
    field: keyof PhysicsProviderStepMetrics
  ): number | null {
    const value = metrics[field]

    if (value === undefined || value === null) {
      return null
    }

    if (!Number.isFinite(value) || value < 0) {
      this.throwInvalidProviderStepResult(
        world,
        activeBackend,
        stepCount,
        deltaSeconds,
        backend,
        `Physics provider step result for backend "${backend.backendId}" contains an invalid step metric ${field}.`
      )
    }

    return value
  }

  private throwInvalidProviderStepResult(
    world: InternalPhysicsWorldEntry,
    activeBackend: RenderBackendState,
    stepCount: number,
    deltaSeconds: number,
    backend: PhysicsWorldBackendBindingSnapshot,
    message: string
  ): never {
    this.throwStructuredError({
      code: PHYSICS_ERROR_CODES.BODY_BINDING_FAILED,
      level: 'error',
      message,
      module: 'PhysicsManager',
      phase: 'runtime',
      action: 'stepWorld',
      context: {
        worldId: world.id,
        backendId: backend.backendId,
        stepCount,
        deltaSeconds,
        activeBackend,
      },
    })
  }

  private async coordinateResolvedRuntimeBindings(
    worldId: string,
    activeBackend: RenderBackendState,
    startCount: number,
    stepCount: number,
    bindings: ResolvedPhysicsBodyRuntimeBinding[],
    action: 'startWorld' | 'stepWorld' | 'stopWorld'
  ): Promise<void> {
    const coordinatedBindings: ResolvedPhysicsBodyRuntimeBinding[] = []

    try {
      for (const binding of bindings) {
        await binding.body.coordinate?.(
          this.toBodyRuntimeBindingContext(
            worldId,
            activeBackend,
            startCount,
            stepCount,
            binding.snapshot
          )
        )
        coordinatedBindings.push(binding)
      }
    } catch (error) {
      await this.decoordinateResolvedRuntimeBindings(
        worldId,
        activeBackend,
        startCount,
        stepCount,
        coordinatedBindings
      )

      if (error instanceof CerebroError) {
        throw error
      }

      const failedBinding = bindings[coordinatedBindings.length]
      this.throwStructuredError({
        code: PHYSICS_ERROR_CODES.BODY_COORDINATION_FAILED,
        level: 'error',
        message: `Physics world "${worldId}" failed while coordinating runtime body "${failedBinding?.snapshot.bodyId ?? 'unknown'}".`,
        module: 'PhysicsManager',
        phase: 'runtime',
        action,
        cause: error,
        context: {
          worldId,
          bodyId: failedBinding?.snapshot.bodyId ?? null,
          objectId: failedBinding?.snapshot.objectId ?? null,
          startCount,
          stepCount,
          activeBackend,
        },
      })
    }
  }

  private async decoordinateResolvedRuntimeBindings(
    worldId: string,
    activeBackend: RenderBackendState,
    startCount: number,
    stepCount: number,
    bindings: ResolvedPhysicsBodyRuntimeBinding[]
  ): Promise<void> {
    for (const binding of [...bindings].reverse()) {
      await binding.body.decoordinate?.(
        this.toBodyRuntimeBindingContext(
          worldId,
          activeBackend,
          startCount,
          stepCount,
          binding.snapshot
        )
      )
    }
  }

  private async decoordinateWorldBoundRuntimeBindings(
    world: InternalPhysicsWorldEntry,
    activeBackend: RenderBackendState
  ): Promise<void> {
    const bindings = world.boundRuntimeBindings
      .map((binding) => {
        const body = this.bodies.get(binding.bodyId)

        if (!body) {
          return null
        }

        return {
          body,
          snapshot: binding,
        }
      })
      .filter(
        (
          binding
        ): binding is {
          body: InternalPhysicsBodyEntry
          snapshot: PhysicsBodyRuntimeBindingSnapshot
        } => binding !== null
      )

    await this.decoordinateResolvedRuntimeBindings(
      world.id,
      activeBackend,
      world.startCount,
      world.stepCount,
      bindings
    )
  }

  private addActiveBackendClaim(
    backendId: string,
    claim: InternalActiveBackendClaim
  ): void {
    const claims = this.activeBackendClaims.get(backendId) ?? []
    claims.push(claim)
    this.activeBackendClaims.set(backendId, claims)
  }

  private removeActiveBackendClaim(backendId: string, worldId: string): void {
    const claims = this.activeBackendClaims.get(backendId) ?? []
    const nextClaims = claims.filter((claim) => claim.worldId !== worldId)

    if (nextClaims.length === 0) {
      this.activeBackendClaims.delete(backendId)
      return
    }

    this.activeBackendClaims.set(backendId, nextClaims)
  }

  private toBackendLifecycleContext(
    worldId: string,
    activeBackend: RenderBackendState,
    startCount: number,
    registeredBodyCount: number,
    binding: PhysicsWorldBackendBindingSnapshot
  ): PhysicsBackendLifecycleContext {
    return {
      activeBackend,
      worldId,
      startCount,
      backendId: binding.backendId,
      alias: binding.alias,
      required: binding.required,
      registeredBodyCount,
    }
  }

  private toBodyRuntimeBindingContext(
    worldId: string,
    activeBackend: RenderBackendState,
    startCount: number,
    stepCount: number,
    binding: PhysicsBodyRuntimeBindingSnapshot
  ): PhysicsBodyRuntimeBindingContext {
    const activation = binding.activation ?? null

    return {
      activeBackend,
      worldId,
      startCount,
      stepCount,
      bodyId: binding.bodyId,
      objectId: binding.objectId,
      objectName: binding.objectName,
      resolvedObjectName: binding.resolvedObjectName,
      bodyType: binding.bodyType,
      mass: binding.mass,
      shape: binding.shape,
      material: binding.material,
      filter: binding.filter,
      ...(activation ? { activation } : {}),
      transform: binding.transform,
    }
  }

  private toProviderWorldContext(
    worldId: string,
    activeBackend: RenderBackendState,
    startCount: number,
    registeredBodyCount: number,
    backend: PhysicsWorldBackendBindingSnapshot,
    runtimeBindings: PhysicsBodyRuntimeBindingSnapshot[]
  ): PhysicsProviderWorldContext {
    return {
      activeBackend,
      worldId,
      startCount,
      backend,
      simulation: this.getWorldSimulationSnapshot(worldId),
      registeredBodyCount,
      runtimeBindings,
    }
  }

  private toProviderBodyContext(
    worldId: string,
    activeBackend: RenderBackendState,
    startCount: number,
    backend: PhysicsWorldBackendBindingSnapshot,
    body: PhysicsBodyRuntimeBindingSnapshot
  ): PhysicsProviderBodyContext {
    return {
      activeBackend,
      worldId,
      startCount,
      backend,
      body,
    }
  }

  private toProviderStepContext(
    worldId: string,
    activeBackend: RenderBackendState,
    startCount: number,
    stepCount: number,
    deltaSeconds: number,
    backend: PhysicsWorldBackendBindingSnapshot,
    runtimeBindings: PhysicsBodyRuntimeBindingSnapshot[]
  ): PhysicsProviderStepContext {
    return {
      activeBackend,
      worldId,
      startCount,
      stepCount,
      deltaSeconds,
      backend,
      simulation: this.getWorldSimulationSnapshot(worldId),
      runtimeBindings,
    }
  }

  private getWorldSimulationSnapshot(worldId: string): PhysicsWorldSimulationSnapshot {
    return this.toWorldSimulationSnapshot(this.worlds.get(worldId)?.simulation ?? null)
  }

  private toWorldSimulationSnapshot(
    simulation: PhysicsWorldSimulationDefinition | null
  ): PhysicsWorldSimulationSnapshot {
    return {
      gravity: [
        simulation?.gravity?.[0] ?? DEFAULT_PHYSICS_WORLD_SIMULATION.gravity[0],
        simulation?.gravity?.[1] ?? DEFAULT_PHYSICS_WORLD_SIMULATION.gravity[1],
        simulation?.gravity?.[2] ?? DEFAULT_PHYSICS_WORLD_SIMULATION.gravity[2],
      ],
      fixedTimeStepSeconds:
        simulation?.fixedTimeStepSeconds ?? DEFAULT_PHYSICS_WORLD_SIMULATION.fixedTimeStepSeconds,
      maxSubSteps: simulation?.maxSubSteps ?? DEFAULT_PHYSICS_WORLD_SIMULATION.maxSubSteps,
    }
  }

  private toBodyShapeSnapshot(
    shape: PhysicsBodyShapeDefinition | null
  ): PhysicsBodyShapeSnapshot | null {
    if (!shape) {
      return null
    }

    if (shape.kind === 'box') {
      return {
        kind: 'box',
        size: [...shape.size],
      }
    }

    if (shape.kind === 'sphere') {
      return {
        kind: 'sphere',
        radius: shape.radius,
      }
    }

    return {
      kind: 'capsule',
      radius: shape.radius,
      height: shape.height,
    }
  }

  private toBodyMaterialSnapshot(
    material: PhysicsBodyMaterialDefinition | null
  ): PhysicsBodyMaterialSnapshot | null {
    if (!material) {
      return null
    }

    return {
      friction: material.friction ?? null,
      restitution: material.restitution ?? null,
      density: material.density ?? null,
    }
  }

  private toBodyFilterSnapshot(
    filter: PhysicsBodyFilterDefinition | null
  ): PhysicsBodyFilterSnapshot | null {
    if (!filter) {
      return null
    }

    return {
      collisionMemberships: toBodyFilterGroupSnapshot(filter.collisionMemberships),
      collisionFilters: toBodyFilterGroupSnapshot(filter.collisionFilters),
      solverMemberships: toBodyFilterGroupSnapshot(filter.solverMemberships),
      solverFilters: toBodyFilterGroupSnapshot(filter.solverFilters),
    }
  }

  private toBodyActivationSnapshot(
    activation: PhysicsBodyActivationDefinition | null
  ): PhysicsBodyActivationSnapshot | null {
    if (!activation) {
      return null
    }

    return {
      canSleep: activation.canSleep ?? null,
      startAsleep: activation.startAsleep ?? null,
      ccdEnabled: activation.ccdEnabled ?? null,
    }
  }

  private toClonedBodyTransformSnapshot(
    transform: PhysicsBodyTransformSnapshot
  ): PhysicsBodyTransformSnapshot {
    return {
      position: [...transform.position],
      rotation: [...transform.rotation],
      scale: [...transform.scale],
    }
  }

  private applyBodyTransformToRuntimeObject(
    object: PhysicsRuntimeObject,
    transform: PhysicsBodyTransformSnapshot
  ): void {
    object.position.x = transform.position[0]
    object.position.y = transform.position[1]
    object.position.z = transform.position[2]
    object.rotation.x = transform.rotation[0]
    object.rotation.y = transform.rotation[1]
    object.rotation.z = transform.rotation[2]
    object.scale.x = transform.scale[0]
    object.scale.y = transform.scale[1]
    object.scale.z = transform.scale[2]
  }

  private toBodyTransformSnapshot(object: {
    position: { x: number; y: number; z: number }
    rotation: { x: number; y: number; z: number }
    scale: { x: number; y: number; z: number }
  }): PhysicsBodyTransformSnapshot {
    return {
      position: [object.position.x, object.position.y, object.position.z],
      rotation: [object.rotation.x, object.rotation.y, object.rotation.z],
      scale: [object.scale.x, object.scale.y, object.scale.z],
    }
  }

  private recordDegradation(
    kind: DiagnosticDegradationRecord['kind'],
    backend: RenderBackendState,
    reason: string,
    context: Record<string, unknown>
  ): void {
    const event =
      kind === 'feature-disabled' ? 'physicsFeatureDisabled' : 'physicsCapabilityUnavailable'

    this.diagnosticsManager.recordEvent({
      level: 'info',
      module: 'PhysicsManager',
      event,
      message: reason,
      phase: 'runtime',
      context,
    })
    this.diagnosticsManager.recordDegradation({
      module: 'PhysicsManager',
      target: 'physics',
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

function toBodyFilterGroupSnapshot(groups: number[] | null | undefined): number[] | null {
  return Array.isArray(groups) ? [...groups] : null
}

function isNullableFiniteNumber(value: number | null): boolean {
  return value === null || Number.isFinite(value)
}

function createPhysicsSupportState(
  activeBackend: RenderBackendState,
  featureEnabled: boolean
): RenderFeatureSupportState {
  if (!featureEnabled) {
    return {
      activeBackend,
      mode: 'unsupported',
      reason: 'PhysicsManager is disabled by config.features.physics.enabled.',
    }
  }

  return {
    activeBackend,
    mode: 'native',
    reason: null,
  }
}
