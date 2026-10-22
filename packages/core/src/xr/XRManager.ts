import { CerebroError, normalizeToCerebroErrorPayload } from '../diagnostics/CerebroError'
import { XR_ERROR_CODES } from '../diagnostics/error-codes'
import type { DiagnosticsManager } from '../diagnostics/DiagnosticsManager'
import type { CerebroErrorPayload, DiagnosticDegradationRecord } from '../diagnostics/types'
import type { LifecycleParticipant } from '../lifecycle/types'
import type { CapabilityManager } from '../capabilities/CapabilityManager'
import type { RenderBackendState, RenderFeatureSupportState } from '../render/types'
import type { XRSceneRenderBridge } from './XRSceneRenderBridge'
import type {
  XRCapabilityDefinition,
  XRCapabilityLifecycleContext,
  XRCapabilityRuntimeBindingContext,
  XRCapabilitySnapshot,
  XRSessionDefinition,
  XRSessionCapabilityBindingDefinition,
  XRSessionCapabilityBindingSnapshot,
  XRSessionRuntimeBindingDefinition,
  XRSessionRuntimeBindingSnapshot,
  XRSessionSnapshot,
  XRSessionStatus,
  XRRuntimeProvider,
  XRProviderStartMetrics,
  XRProviderStartResult,
  XRProviderStartResultSnapshot,
  XRProviderRuntimeBindingContext,
  XRProviderSessionContext,
  XRState,
} from './types'

interface InternalXRCapabilityEntry {
  id: string
  label: string | null
  kind: XRCapabilityDefinition['kind']
  acquire: XRCapabilityDefinition['acquire']
  release: XRCapabilityDefinition['release']
  coordinate: XRCapabilityDefinition['coordinate']
  decoordinate: XRCapabilityDefinition['decoordinate']
  lastAcquiredAt: number | null
  lastReleasedAt: number | null
  lastErrorMessage: string | null
}

interface InternalXRSessionEntry {
  id: string
  label: string | null
  mode: XRSessionDefinition['mode']
  capabilityBindings: XRSessionCapabilityBindingDefinition[]
  runtimeBindings: XRSessionRuntimeBindingDefinition[]
  provider: XRRuntimeProvider | null
  start: XRSessionDefinition['start']
  stop: XRSessionDefinition['stop']
  status: XRSessionStatus
  startCount: number
  lastStartedAt: number | null
  lastStoppedAt: number | null
  lastDurationMs: number | null
  lastErrorMessage: string | null
  boundCapabilities: XRSessionCapabilityBindingSnapshot[]
  boundRuntimeBindings: XRSessionRuntimeBindingSnapshot[]
  lastStartResult: XRProviderStartResultSnapshot | null
  providerRequestStarted: boolean
}

interface InternalActiveCapabilityClaim {
  sessionId: string
}

interface ResolvedXRCapabilityBinding {
  capability: InternalXRCapabilityEntry
  snapshot: XRSessionCapabilityBindingSnapshot
}

interface ResolvedXRRuntimeBinding {
  capability: InternalXRCapabilityEntry
  capabilityBinding: XRSessionCapabilityBindingSnapshot
  snapshot: XRSessionRuntimeBindingSnapshot
}

interface XRManagerOptions {
  featureEnabled?: boolean
  xrApiAvailable?: boolean
  sceneRenderer?: Pick<XRSceneRenderBridge, 'assertSupported' | 'attach' | 'detach'> & Partial<Pick<XRSceneRenderBridge, 'completeEnd'>>
}

export class XRManager implements LifecycleParticipant {
  private readonly capabilities = new Map<string, InternalXRCapabilityEntry>()
  private readonly sessions = new Map<string, InternalXRSessionEntry>()
  private readonly startingSessionIds = new Set<string>()
  private readonly activeCapabilityClaims = new Map<string, InternalActiveCapabilityClaim[]>()
  private readonly featureEnabled: boolean
  private readonly xrApiAvailable: boolean
  private generation = 0
  private disposed = false
  private readonly stoppingSessions = new Map<string, Promise<boolean>>()
  private readonly sceneRenderer: XRManagerOptions['sceneRenderer']

  constructor(
    private readonly capabilityManager: Pick<CapabilityManager, 'state'>,
    private readonly diagnosticsManager: DiagnosticsManager,
    options: XRManagerOptions = {}
  ) {
    this.featureEnabled = options.featureEnabled ?? true
    this.xrApiAvailable = options.xrApiAvailable ?? detectWebXRAvailability()
    this.sceneRenderer = options.sceneRenderer
  }

  public get state(): Readonly<XRState> {
    const activeBackend = this.capabilityManager.state.backend
    const support = createXRSupportState(activeBackend, this.featureEnabled, this.xrApiAvailable)
    if (this.sceneRenderer && activeBackend === 'webgpu' && support.mode === 'native') {
      support.mode = 'unsupported'
      support.reason = 'Native XR scene rendering requires the WebGL backend; Three.js WebGPU XR is unsupported.'
    }
    const capabilities = [...this.capabilities.values()].map((capability) =>
      this.toCapabilitySnapshot(capability)
    )
    const sessions = [...this.sessions.values()].map((session) => this.toSessionSnapshot(session))
    const activeSession = sessions.find((session) => session.status === 'active') ?? null

    return {
      activeBackend,
      support,
      xrApiAvailable: this.xrApiAvailable,
      xrSupported: support.mode === 'native',
      registeredCapabilityCount: capabilities.length,
      registeredSessionCount: sessions.length,
      activeSessionId: activeSession?.id ?? null,
      activeSessionMode: activeSession?.mode ?? null,
      activeBindingCount: [...this.activeCapabilityClaims.values()].reduce(
        (count, claims) => count + claims.length,
        0
      ),
      activeRuntimeBindingCount: sessions.reduce(
        (count, session) => count + session.boundRuntimeBindingCount,
        0
      ),
      capabilities,
      sessions,
    }
  }

  public registerCapability(definition: XRCapabilityDefinition): boolean {
    const id = definition.id.trim()

    if (this.disposed || id.length === 0 || this.capabilities.has(id)) {
      return false
    }

    const entry: InternalXRCapabilityEntry = {
      id,
      label: definition.label?.trim() || null,
      kind: definition.kind,
      acquire: definition.acquire,
      release: definition.release,
      coordinate: definition.coordinate,
      decoordinate: definition.decoordinate,
      lastAcquiredAt: null,
      lastReleasedAt: null,
      lastErrorMessage: null,
    }

    this.capabilities.set(id, entry)
    this.diagnosticsManager.recordEvent({
      level: 'info',
      module: 'XRManager',
      event: 'xrCapabilityRegistered',
      message: `XR capability "${id}" registered successfully.`,
      phase: 'runtime',
      context: {
        capabilityId: id,
        capabilityKind: entry.kind,
      },
    })

    return true
  }

  public registerSession(definition: XRSessionDefinition): boolean {
    const id = definition.id.trim()

    if (this.disposed || id.length === 0 || this.sessions.has(id)) {
      return false
    }

    const entry: InternalXRSessionEntry = {
      id,
      label: definition.label?.trim() || null,
      mode: definition.mode,
      capabilityBindings: definition.capabilityBindings ?? [],
      runtimeBindings: definition.runtimeBindings ?? [],
      provider: definition.provider ?? null,
      start: definition.start,
      stop: definition.stop,
      status: 'idle',
      startCount: 0,
      lastStartedAt: null,
      lastStoppedAt: null,
      lastDurationMs: null,
      lastErrorMessage: null,
      boundCapabilities: [],
      boundRuntimeBindings: [],
      lastStartResult: null,
      providerRequestStarted: false,
    }

    this.sessions.set(id, entry)
    this.diagnosticsManager.recordEvent({
      level: 'info',
      module: 'XRManager',
      event: 'xrSessionRegistered',
      message: `XR session "${id}" registered successfully.`,
      phase: 'runtime',
      context: {
        sessionId: id,
        mode: entry.mode,
        boundCapabilityCount: entry.capabilityBindings.length,
        runtimeBindingCount: entry.runtimeBindings.length,
      },
    })

    return true
  }

  public unregisterCapability(capabilityId: string): boolean {
    const entry = this.capabilities.get(capabilityId)

    if (!entry || this.hasActiveCapabilityClaims(capabilityId)) {
      return false
    }

    this.capabilities.delete(capabilityId)
    this.diagnosticsManager.recordEvent({
      level: 'info',
      module: 'XRManager',
      event: 'xrCapabilityUnregistered',
      message: `XR capability "${capabilityId}" unregistered successfully.`,
      phase: 'runtime',
      context: {
        capabilityId,
        capabilityKind: entry.kind,
      },
    })

    return true
  }

  public unregisterSession(sessionId: string): boolean {
    const entry = this.sessions.get(sessionId)

    if (!entry || this.startingSessionIds.has(sessionId) || entry.status === 'active') {
      return false
    }

    this.sessions.delete(sessionId)
    this.diagnosticsManager.recordEvent({
      level: 'info',
      module: 'XRManager',
      event: 'xrSessionUnregistered',
      message: `XR session "${sessionId}" unregistered successfully.`,
      phase: 'runtime',
      context: {
        sessionId,
        mode: entry.mode,
        boundCapabilityCount: entry.capabilityBindings.length,
        runtimeBindingCount: entry.runtimeBindings.length,
      },
    })

    return true
  }

  public async startSession(sessionId: string): Promise<void> {
    const entry = this.sessions.get(sessionId)

    if (!entry) {
      this.throwStructuredError({
        code: XR_ERROR_CODES.SESSION_NOT_FOUND,
        level: 'error',
        message: `XR session "${sessionId}" is not registered.`,
        module: 'XRManager',
        phase: 'runtime',
        action: 'startSession',
        context: {
          sessionId,
        },
      })
    }

    if (this.startingSessionIds.has(sessionId) || entry.status === 'active') {
      this.throwStructuredError({
        code: XR_ERROR_CODES.SESSION_ALREADY_ACTIVE,
        level: 'warn',
        message: `XR session "${sessionId}" is already active or starting.`,
        module: 'XRManager',
        phase: 'runtime',
        action: 'startSession',
        context: {
          sessionId,
          mode: entry.mode,
        },
      })
    }

    const activeEntry = this.findActiveSessionEntry()
    if (activeEntry && activeEntry.id !== sessionId) {
      this.throwStructuredError({
        code: XR_ERROR_CODES.ANOTHER_SESSION_ACTIVE,
        level: 'error',
        message: `XR session "${activeEntry.id}" is already active; stop it before starting "${sessionId}".`,
        module: 'XRManager',
        phase: 'runtime',
        action: 'startSession',
        context: {
          sessionId,
          activeSessionId: activeEntry.id,
          activeSessionMode: activeEntry.mode,
        },
      })
    }

    const activeBackend = this.capabilityManager.state.backend

    if (!this.featureEnabled) {
      const reason = 'XRManager is disabled by config.features.xr.enabled.'
      this.recordDegradation('feature-disabled', activeBackend, reason, {
        sessionId,
        mode: entry.mode,
      })
      this.throwStructuredError({
        code: XR_ERROR_CODES.FEATURE_DISABLED,
        level: 'error',
        message: reason,
        module: 'XRManager',
        phase: 'runtime',
        action: 'startSession',
        context: {
          sessionId,
          mode: entry.mode,
        },
        fallbackApplied: false,
      })
    }

    if (!this.xrApiAvailable) {
      const reason =
        'XRManager cannot start WebXR sessions because the WebXR API is not available in the current runtime.'
      this.recordDegradation('unsupported', activeBackend, reason, {
        sessionId,
        mode: entry.mode,
      })
      this.throwStructuredError({
        code: XR_ERROR_CODES.XR_UNSUPPORTED,
        level: 'error',
        message: reason,
        module: 'XRManager',
        phase: 'runtime',
        action: 'startSession',
        context: {
          sessionId,
          mode: entry.mode,
        },
        fallbackApplied: false,
      })
    }

    const startCount = entry.startCount + 1
    const generation = this.generation
    let nativeSessionEnded = false
    const assertCurrent = () => {
      if (nativeSessionEnded) throw new Error(`XR session "${sessionId}" ended while starting.`)
      if (this.disposed || this.generation !== generation || this.sessions.get(sessionId) !== entry) {
        throw new Error(`XR session "${sessionId}" was disposed while starting.`)
      }
      if (providerSessionRequested && entry.provider?.getNativeSession && !entry.provider.getNativeSession(
        this.toProviderSessionContext(entry, activeBackend, startCount, [], []))) {
        throw new Error(`XR session "${sessionId}" ended while starting.`)
      }
    }
    const startedAt = Date.now()
    const resolvedBindings = this.resolveSessionBindings(entry, activeBackend, startCount)
    const resolvedRuntimeBindings = this.resolveSessionRuntimeBindings(
      entry,
      activeBackend,
      startCount,
      resolvedBindings
    )
    const acquiredBindings: ResolvedXRCapabilityBinding[] = []
    const coordinatedRuntimeBindings: ResolvedXRRuntimeBinding[] = []
    const providerResolvedRuntimeBindings: XRSessionRuntimeBindingSnapshot[] = []
    let providerSessionRequested = false
    this.startingSessionIds.add(sessionId)
    entry.status = 'starting'
    entry.lastStartedAt = startedAt
    entry.lastDurationMs = null
    entry.lastErrorMessage = null
    entry.boundCapabilities = []
    entry.boundRuntimeBindings = []
    entry.lastStartResult = null

    this.diagnosticsManager.recordEvent({
      level: 'info',
      module: 'XRManager',
      event: 'xrSessionStartRequested',
      message: `XR session "${sessionId}" start requested.`,
      phase: 'runtime',
      context: {
        sessionId,
        mode: entry.mode,
        startCount,
        activeBackend,
        boundCapabilityCount: resolvedBindings.length,
        runtimeBindingCount: resolvedRuntimeBindings.length,
      },
    })

    try {
      await this.acquireResolvedBindings(
        sessionId,
        entry.mode,
        activeBackend,
        startCount,
        resolvedBindings
      )
      acquiredBindings.push(...resolvedBindings)
      assertCurrent()
      await this.coordinateResolvedRuntimeBindings(
        sessionId,
        entry.mode,
        activeBackend,
        startCount,
        resolvedRuntimeBindings
      )
      coordinatedRuntimeBindings.push(...resolvedRuntimeBindings)
      assertCurrent()
      entry.boundRuntimeBindings = resolvedRuntimeBindings.map((binding) => binding.snapshot)

      const capabilityBindingSnapshots = resolvedBindings.map((binding) => binding.snapshot)
      const runtimeBindingSnapshots = resolvedRuntimeBindings.map((binding) => binding.snapshot)
      if (entry.provider?.getNativeSession) this.sceneRenderer?.assertSupported()
      providerSessionRequested = entry.provider !== null
      entry.providerRequestStarted = providerSessionRequested
      let providerStartResult = await entry.provider?.requestSession?.(
        this.toProviderSessionContext(
          entry,
          activeBackend,
          startCount,
          capabilityBindingSnapshots,
          runtimeBindingSnapshots
        )
      )
      assertCurrent()
      if (entry.provider?.getNativeSession && this.sceneRenderer) {
        const nativeSession = entry.provider.getNativeSession(this.toProviderSessionContext(entry, activeBackend, startCount, capabilityBindingSnapshots, runtimeBindingSnapshots))
        if (!nativeSession) throw new Error('XR provider did not expose an active native session for scene rendering.')
        const metrics = await this.sceneRenderer.attach(nativeSession, () => {
          nativeSessionEnded = true
          if (this.disposed) return
          void this.stopSession(sessionId).catch((error) => this.recordProviderCleanupFailure(entry, activeBackend, startCount, error, { action: 'nativeSessionEnded' }))
        }, runtimeBindingSnapshots.find((binding) => binding.referenceSpaceType)?.referenceSpaceType ?? 'local')
        assertCurrent()
        providerStartResult = { ...providerStartResult, metrics: { ...providerStartResult?.metrics, ...metrics } }
      }
      await this.resolveProviderRuntimeBindings(
        entry,
        activeBackend,
        startCount,
        capabilityBindingSnapshots,
        runtimeBindingSnapshots,
        providerResolvedRuntimeBindings
      )
      assertCurrent()

      await entry.start({
        activeBackend,
        mode: entry.mode,
        startCount,
        capabilityBindings: capabilityBindingSnapshots,
        runtimeBindings: entry.boundRuntimeBindings,
      })
      assertCurrent()

      const completedAt = Date.now()
      entry.status = 'active'
      entry.startCount = startCount
      entry.lastDurationMs = completedAt - startedAt
      entry.boundCapabilities = resolvedBindings.map((binding) => binding.snapshot)
      entry.boundRuntimeBindings = resolvedRuntimeBindings.map((binding) => binding.snapshot)
      entry.lastStartResult =
        providerStartResult !== undefined
          ? this.toProviderStartResultSnapshot(
              entry,
              activeBackend,
              startCount,
              providerStartResult,
              entry.lastDurationMs,
              entry.boundCapabilities,
              entry.boundRuntimeBindings,
              providerResolvedRuntimeBindings
            )
          : null

      this.diagnosticsManager.recordEvent({
        level: 'info',
        module: 'XRManager',
        event: 'xrSessionStarted',
        message: `XR session "${sessionId}" started successfully.`,
        phase: 'runtime',
        context: {
          sessionId,
          mode: entry.mode,
          startCount,
          activeBackend,
          boundCapabilityCount: entry.boundCapabilities.length,
          runtimeBindingCount: entry.boundRuntimeBindings.length,
          durationMs: entry.lastDurationMs,
        },
      })
    } catch (error) {
      try { if (entry.provider?.getNativeSession) await this.sceneRenderer?.detach() } catch { /* Preserve the start failure. */ }
      await this.safeCleanupProviderSession(
        entry,
        activeBackend,
        startCount,
        resolvedBindings.map((binding) => binding.snapshot),
        resolvedRuntimeBindings.map((binding) => binding.snapshot),
        providerResolvedRuntimeBindings,
        providerSessionRequested
      )
      if (entry.provider?.getNativeSession) this.sceneRenderer?.completeEnd?.()
      try { await this.decoordinateResolvedRuntimeBindings(
        sessionId,
        entry.mode,
        activeBackend,
        startCount,
        coordinatedRuntimeBindings
      ) } catch { /* Preserve the start failure after best-effort rollback. */ }
      try { await this.releaseResolvedBindings(
        sessionId,
        entry.mode,
        activeBackend,
        startCount,
        acquiredBindings
      ) } catch { /* Preserve the start failure after best-effort rollback. */ }

      const completedAt = Date.now()
      entry.status = 'failed'
      entry.startCount = startCount
      entry.lastDurationMs = completedAt - startedAt
      entry.lastErrorMessage = error instanceof Error ? error.message : String(error)
      entry.boundCapabilities = []
      entry.boundRuntimeBindings = []
      entry.lastStartResult = null

      const normalizedError = normalizeToCerebroErrorPayload(error, {
        code: XR_ERROR_CODES.SESSION_START_FAILED,
        level: 'error',
        message: `XR session "${sessionId}" failed to start.`,
        module: 'XRManager',
        phase: 'runtime',
        action: 'startSession',
        context: {
          sessionId,
          mode: entry.mode,
          startCount,
          activeBackend,
          boundCapabilityCount: resolvedBindings.length,
          runtimeBindingCount: resolvedRuntimeBindings.length,
        },
      })

      const { timestamp: _timestamp, ...payload } = normalizedError
      this.diagnosticsManager.recordError(payload)
      throw new CerebroError(payload)
    } finally {
      entry.providerRequestStarted = false
      this.startingSessionIds.delete(sessionId)
    }
  }

  public stopSession(sessionId: string): Promise<boolean> {
    const existing = this.stoppingSessions.get(sessionId)
    if (existing) return existing
    if (this.disposed) return Promise.resolve(false)
    const task = Promise.resolve().then(() => this.performStopSession(sessionId))
      .finally(() => { if (this.stoppingSessions.get(sessionId) === task) this.stoppingSessions.delete(sessionId) })
    this.stoppingSessions.set(sessionId, task)
    return task
  }

  private async performStopSession(sessionId: string): Promise<boolean> {
    const entry = this.sessions.get(sessionId)

    if (!entry || this.startingSessionIds.has(sessionId) || entry.status !== 'active') {
      return false
    }

    const activeBackend = this.capabilityManager.state.backend
    const failures = await this.cleanupActiveSession(entry, activeBackend)
    entry.status = 'idle'
    entry.lastStoppedAt = Date.now()
    entry.boundCapabilities = []
    entry.boundRuntimeBindings = []
    if (failures.length) throw failures[0]

    this.diagnosticsManager.recordEvent({
      level: 'info',
      module: 'XRManager',
      event: 'xrSessionStopped',
      message: `XR session "${sessionId}" stopped successfully.`,
      phase: 'runtime',
      context: {
        sessionId,
        mode: entry.mode,
        boundCapabilityCount: 0,
        runtimeBindingCount: 0,
      },
    })

    return true
  }

  public async dispose(): Promise<void> {
    this.disposed = true
    this.generation++
    const failures: unknown[] = []
    for (const [sessionId, entry] of [...this.sessions.entries()]) {
      const stopping = this.stoppingSessions.get(sessionId)
      if (stopping) {
        try { await stopping } catch (error) { failures.push(error) }
      } else if (entry.status === 'active') {
        const activeBackend = this.capabilityManager.state.backend
        failures.push(...await this.cleanupActiveSession(entry, activeBackend))
      } else if (entry.status === 'starting' && entry.providerRequestStarted) {
        // Cancel a permission request without waiting for the user to dismiss
        // it. The start task will release its locally acquired claims later.
        try { if (entry.provider?.getNativeSession) await this.sceneRenderer?.detach() } catch (error) { failures.push(error) }
        await this.safeCleanupProviderSession(entry, this.capabilityManager.state.backend, entry.startCount + 1,
          entry.boundCapabilities, entry.boundRuntimeBindings, [], entry.provider !== null)
        if (entry.provider?.getNativeSession) this.sceneRenderer?.completeEnd?.()
      }

      this.sessions.delete(sessionId)
    }

    this.startingSessionIds.clear()
    this.activeCapabilityClaims.clear()
    this.capabilities.clear()
    if (failures.length) throw failures[0]
  }

  private async cleanupActiveSession(entry: InternalXRSessionEntry, activeBackend: RenderBackendState): Promise<unknown[]> {
    const failures: unknown[] = []
    const stages = [
      () => entry.stop?.({ activeBackend, mode: entry.mode, startCount: entry.startCount,
        capabilityBindings: entry.boundCapabilities, runtimeBindings: entry.boundRuntimeBindings }),
      () => { if (entry.provider?.getNativeSession) return this.sceneRenderer?.detach() },
      () => this.safeCleanupProviderSession(entry, activeBackend, entry.startCount, entry.boundCapabilities,
        entry.boundRuntimeBindings, entry.boundRuntimeBindings, entry.provider !== null),
      () => { if (entry.provider?.getNativeSession) this.sceneRenderer?.completeEnd?.() },
      () => this.decoordinateSessionRuntimeBindings(entry, activeBackend),
      () => this.releaseSessionBoundCapabilities(entry, activeBackend),
    ]
    for (const stage of stages) {
      try { await stage() } catch (error) { failures.push(error) }
    }
    return failures
  }

  private toCapabilitySnapshot(
    capability: InternalXRCapabilityEntry
  ): XRCapabilitySnapshot {
    const claims = this.activeCapabilityClaims.get(capability.id) ?? []

    return {
      id: capability.id,
      label: capability.label,
      kind: capability.kind,
      activeBindingCount: claims.length,
      ownerSessionIds: claims.map((claim) => claim.sessionId),
      lastAcquiredAt: capability.lastAcquiredAt,
      lastReleasedAt: capability.lastReleasedAt,
      lastErrorMessage: capability.lastErrorMessage,
    }
  }

  private toSessionSnapshot(session: InternalXRSessionEntry): XRSessionSnapshot {
    return {
      id: session.id,
      label: session.label,
      mode: session.mode,
      status: session.status,
      startCount: session.startCount,
      lastStartedAt: session.lastStartedAt,
      lastStoppedAt: session.lastStoppedAt,
      lastDurationMs: session.lastDurationMs,
      lastErrorMessage: session.lastErrorMessage,
      providerAttached: session.provider !== null,
      boundCapabilityCount: session.boundCapabilities.length,
      boundCapabilities:
        session.boundCapabilities.length > 0
          ? session.boundCapabilities
          : session.capabilityBindings.map((binding) => this.toCapabilityBindingSnapshot(binding)),
      boundRuntimeBindingCount: session.boundRuntimeBindings.length,
      boundRuntimeBindings:
        session.boundRuntimeBindings.length > 0
          ? session.boundRuntimeBindings
          : session.runtimeBindings.map((binding) =>
              this.toRuntimeBindingSnapshot(session, binding)
            ),
      lastStartResult: session.lastStartResult,
    }
  }

  private toCapabilityBindingSnapshot(
    binding: XRSessionCapabilityBindingDefinition
  ): XRSessionCapabilityBindingSnapshot {
    const capabilityId = binding.capabilityId.trim()
    const capability = this.capabilities.get(capabilityId)

    return {
      capabilityId,
      capabilityLabel: capability?.label ?? null,
      capabilityKind: capability?.kind ?? null,
      alias: binding.alias?.trim() || null,
      required: binding.required !== false,
    }
  }

  private toRuntimeBindingSnapshot(
    session: InternalXRSessionEntry,
    binding: XRSessionRuntimeBindingDefinition
  ): XRSessionRuntimeBindingSnapshot {
    const capabilityBinding = this.resolveRuntimeBindingCapabilitySnapshot(session, binding)

    return {
      id: binding.id.trim(),
      kind: binding.kind,
      capabilityId: capabilityBinding?.capabilityId ?? binding.capabilityId?.trim() ?? '',
      capabilityLabel: capabilityBinding?.capabilityLabel ?? null,
      capabilityKind: capabilityBinding?.capabilityKind ?? null,
      capabilityAlias: capabilityBinding?.alias ?? null,
      alias: binding.alias?.trim() || null,
      required: binding.required !== false,
      referenceSpaceType: binding.referenceSpaceType ?? null,
      handedness: binding.handedness ?? null,
      targetRayMode: binding.targetRayMode ?? null,
      profile: binding.profile?.trim() || null,
      entityTypes: binding.entityTypes ? [...binding.entityTypes] : [],
      referenceSpaceBindingId: binding.referenceSpaceBindingId?.trim() || null,
    }
  }

  private resolveSessionBindings(
    session: InternalXRSessionEntry,
    activeBackend: RenderBackendState,
    startCount: number
  ): ResolvedXRCapabilityBinding[] {
    return session.capabilityBindings.map((binding) => {
      const capabilityId = binding.capabilityId.trim()

      if (capabilityId.length === 0) {
        this.throwStructuredError({
          code: XR_ERROR_CODES.SESSION_BINDING_FAILED,
          level: 'error',
          message: `XR session "${session.id}" contains an empty capability binding.`,
          module: 'XRManager',
          phase: 'runtime',
          action: 'startSession',
          context: {
            sessionId: session.id,
            mode: session.mode,
            startCount,
            activeBackend,
          },
        })
      }

      const capability = this.capabilities.get(capabilityId)

      if (!capability) {
        this.throwStructuredError({
          code: XR_ERROR_CODES.CAPABILITY_NOT_FOUND,
          level: 'error',
          message: `XR session "${session.id}" references an unknown capability "${capabilityId}".`,
          module: 'XRManager',
          phase: 'runtime',
          action: 'startSession',
          context: {
            sessionId: session.id,
            mode: session.mode,
            startCount,
            activeBackend,
            capabilityId,
          },
        })
      }

      return {
        capability,
        snapshot: this.toCapabilityBindingSnapshot(binding),
      }
    })
  }

  private resolveSessionRuntimeBindings(
    session: InternalXRSessionEntry,
    activeBackend: RenderBackendState,
    startCount: number,
    capabilityBindings: ResolvedXRCapabilityBinding[]
  ): ResolvedXRRuntimeBinding[] {
    const bindingsById = new Map<string, ResolvedXRRuntimeBinding>()
    const resolvedBindings = session.runtimeBindings.map((binding) => {
      const bindingId = binding.id.trim()

      if (bindingId.length === 0) {
        this.throwStructuredError({
          code: XR_ERROR_CODES.RUNTIME_BINDING_FAILED,
          level: 'error',
          message: `XR session "${session.id}" contains an empty runtime binding id.`,
          module: 'XRManager',
          phase: 'runtime',
          action: 'startSession',
          context: {
            sessionId: session.id,
            mode: session.mode,
            startCount,
            activeBackend,
          },
        })
      }

      if (bindingsById.has(bindingId)) {
        this.throwStructuredError({
          code: XR_ERROR_CODES.RUNTIME_BINDING_FAILED,
          level: 'error',
          message: `XR session "${session.id}" contains a duplicated runtime binding id "${bindingId}".`,
          module: 'XRManager',
          phase: 'runtime',
          action: 'startSession',
          context: {
            sessionId: session.id,
            mode: session.mode,
            startCount,
            activeBackend,
            bindingId,
          },
        })
      }

      const capabilityBinding = this.resolveRuntimeBindingCapabilityBinding(
        session,
        binding,
        capabilityBindings,
        activeBackend,
        startCount
      )

      if (capabilityBinding.capability.kind !== binding.kind) {
        this.throwStructuredError({
          code: XR_ERROR_CODES.RUNTIME_BINDING_FAILED,
          level: 'error',
          message: `XR runtime binding "${bindingId}" expects capability kind "${binding.kind}", but "${capabilityBinding.capability.id}" is "${capabilityBinding.capability.kind}".`,
          module: 'XRManager',
          phase: 'runtime',
          action: 'startSession',
          context: {
            sessionId: session.id,
            mode: session.mode,
            startCount,
            activeBackend,
            bindingId,
            capabilityId: capabilityBinding.capability.id,
            expectedKind: binding.kind,
            actualKind: capabilityBinding.capability.kind,
          },
        })
      }

      const resolvedBinding = {
        capability: capabilityBinding.capability,
        capabilityBinding: capabilityBinding.snapshot,
        snapshot: this.toResolvedRuntimeBindingSnapshot(binding, capabilityBinding.snapshot),
      }

      bindingsById.set(bindingId, resolvedBinding)
      return resolvedBinding
    })

    for (const binding of resolvedBindings) {
      const referenceSpaceBindingId = binding.snapshot.referenceSpaceBindingId

      if (!referenceSpaceBindingId) {
        continue
      }

      const referencedBinding = bindingsById.get(referenceSpaceBindingId)
      if (!referencedBinding || referencedBinding.snapshot.kind !== 'reference-space') {
        this.throwStructuredError({
          code: XR_ERROR_CODES.RUNTIME_BINDING_FAILED,
          level: 'error',
          message: `XR runtime binding "${binding.snapshot.id}" references an unknown reference-space binding "${referenceSpaceBindingId}".`,
          module: 'XRManager',
          phase: 'runtime',
          action: 'startSession',
          context: {
            sessionId: session.id,
            mode: session.mode,
            startCount,
            activeBackend,
            bindingId: binding.snapshot.id,
            referenceSpaceBindingId,
          },
        })
      }
    }

    return resolvedBindings
  }

  private findActiveSessionEntry(): InternalXRSessionEntry | null {
    for (const session of this.sessions.values()) {
      if (session.status === 'active' || session.status === 'starting') {
        return session
      }
    }

    return null
  }

  private hasActiveCapabilityClaims(capabilityId: string): boolean {
    return (this.activeCapabilityClaims.get(capabilityId) ?? []).length > 0
  }

  private async acquireResolvedBindings(
    sessionId: string,
    sessionMode: XRSessionDefinition['mode'],
    activeBackend: RenderBackendState,
    startCount: number,
    bindings: ResolvedXRCapabilityBinding[]
  ): Promise<void> {
    const acquiredBindings: ResolvedXRCapabilityBinding[] = []

    try {
      for (const binding of bindings) {
        this.addActiveCapabilityClaim(binding.snapshot.capabilityId, { sessionId })
        await binding.capability.acquire?.(
          this.toCapabilityLifecycleContext(
            sessionId,
            sessionMode,
            activeBackend,
            startCount,
            binding.snapshot
          )
        )
        binding.capability.lastAcquiredAt = Date.now()
        binding.capability.lastErrorMessage = null
        acquiredBindings.push(binding)
      }
    } catch (error) {
      const failedBinding = bindings[acquiredBindings.length]

      if (failedBinding) {
        this.removeActiveCapabilityClaim(failedBinding.snapshot.capabilityId, sessionId)
        failedBinding.capability.lastErrorMessage =
          error instanceof Error ? error.message : String(error)
      }

      try { await this.releaseResolvedBindings(
        sessionId,
        sessionMode,
        activeBackend,
        startCount,
        acquiredBindings
      ) } catch { /* Keep the acquire failure as the primary error. */ }

      if (error instanceof CerebroError) {
        throw error
      }

      this.throwStructuredError({
        code: XR_ERROR_CODES.SESSION_BINDING_FAILED,
        level: 'error',
        message: `XR session "${sessionId}" failed while acquiring a bound capability.`,
        module: 'XRManager',
        phase: 'runtime',
        action: 'startSession',
        cause: error,
        context: {
          sessionId,
          mode: sessionMode,
          startCount,
          activeBackend,
          capabilityId: failedBinding?.snapshot.capabilityId ?? null,
        },
      })
    }
  }

  private async coordinateResolvedRuntimeBindings(
    sessionId: string,
    sessionMode: XRSessionDefinition['mode'],
    activeBackend: RenderBackendState,
    startCount: number,
    bindings: ResolvedXRRuntimeBinding[]
  ): Promise<void> {
    const coordinatedBindings: ResolvedXRRuntimeBinding[] = []

    try {
      // XR 能力绑定按声明顺序协调；一旦中途失败，只回滚已经完成协调的部分。
      for (const binding of bindings) {
        await binding.capability.coordinate?.(
          this.toRuntimeBindingLifecycleContext(
            sessionId,
            sessionMode,
            activeBackend,
            startCount,
            binding.capabilityBinding,
            binding.snapshot
          )
        )
        coordinatedBindings.push(binding)
      }
    } catch (error) {
      try { await this.decoordinateResolvedRuntimeBindings(
        sessionId,
        sessionMode,
        activeBackend,
        startCount,
        coordinatedBindings
      ) } catch { /* Keep the coordinate failure as the primary error. */ }

      if (error instanceof CerebroError) {
        throw error
      }

      const failedBinding = bindings[coordinatedBindings.length]
      this.throwStructuredError({
        code: XR_ERROR_CODES.RUNTIME_COORDINATION_FAILED,
        level: 'error',
        message: `XR session "${sessionId}" failed while coordinating runtime binding "${failedBinding?.snapshot.id ?? 'unknown'}".`,
        module: 'XRManager',
        phase: 'runtime',
        action: 'startSession',
        cause: error,
        context: {
          sessionId,
          mode: sessionMode,
          startCount,
          activeBackend,
          bindingId: failedBinding?.snapshot.id ?? null,
          capabilityId: failedBinding?.snapshot.capabilityId ?? null,
          bindingKind: failedBinding?.snapshot.kind ?? null,
        },
      })
    }
  }

  private async decoordinateResolvedRuntimeBindings(
    sessionId: string,
    sessionMode: XRSessionDefinition['mode'],
    activeBackend: RenderBackendState,
    startCount: number,
    bindings: ResolvedXRRuntimeBinding[]
  ): Promise<void> {
    const failures: unknown[] = []
    for (const binding of [...bindings].reverse()) {
      try { await binding.capability.decoordinate?.(
        this.toRuntimeBindingLifecycleContext(
          sessionId,
          sessionMode,
          activeBackend,
          startCount,
          binding.capabilityBinding,
          binding.snapshot
        )
      ) } catch (error) { failures.push(error) }
    }
    if (failures.length) throw failures[0]
  }

  private async releaseResolvedBindings(
    sessionId: string,
    sessionMode: XRSessionDefinition['mode'],
    activeBackend: RenderBackendState,
    startCount: number,
    bindings: ResolvedXRCapabilityBinding[]
  ): Promise<void> {
    const failures: unknown[] = []
    for (const binding of [...bindings].reverse()) {
      this.removeActiveCapabilityClaim(binding.snapshot.capabilityId, sessionId)
      try { await binding.capability.release?.(
        this.toCapabilityLifecycleContext(
          sessionId,
          sessionMode,
          activeBackend,
          startCount,
          binding.snapshot
        )
      ) } catch (error) { failures.push(error) }
      binding.capability.lastReleasedAt = Date.now()
    }
    if (failures.length) throw failures[0]
  }

  private async resolveProviderRuntimeBindings(
    session: InternalXRSessionEntry,
    activeBackend: RenderBackendState,
    startCount: number,
    capabilityBindings: XRSessionCapabilityBindingSnapshot[],
    runtimeBindings: XRSessionRuntimeBindingSnapshot[],
    resolvedBindings: XRSessionRuntimeBindingSnapshot[]
  ): Promise<void> {
    const provider = session.provider

    if (!provider) {
      return
    }

    for (const runtimeBinding of runtimeBindings) {
      const context = this.toProviderRuntimeBindingContext(
        session,
        activeBackend,
        startCount,
        capabilityBindings,
        runtimeBindings,
        runtimeBinding
      )

      switch (runtimeBinding.kind) {
        case 'reference-space':
          await provider.resolveReferenceSpace?.(context)
          break
        case 'input-source':
          await provider.resolveInputSource?.(context)
          break
        case 'hit-test':
          await provider.createHitTestSource?.(context)
          break
      }

      resolvedBindings.push(runtimeBinding)
    }
  }

  private async safeCleanupProviderSession(
    session: InternalXRSessionEntry,
    activeBackend: RenderBackendState,
    startCount: number,
    capabilityBindings: XRSessionCapabilityBindingSnapshot[],
    runtimeBindings: XRSessionRuntimeBindingSnapshot[],
    resolvedRuntimeBindings: XRSessionRuntimeBindingSnapshot[],
    sessionRequested: boolean
  ): Promise<void> {
    const provider = session.provider

    if (!provider) {
      return
    }

    for (const runtimeBinding of [...resolvedRuntimeBindings].reverse()) {
      try {
        await provider.disposeRuntimeBinding?.(
          this.toProviderRuntimeBindingContext(
            session,
            activeBackend,
            startCount,
            capabilityBindings,
            runtimeBindings,
            runtimeBinding
          )
        )
      } catch (error) {
        this.recordProviderCleanupFailure(session, activeBackend, startCount, error, {
          runtimeBindingId: runtimeBinding.id,
          runtimeBindingKind: runtimeBinding.kind,
          action: 'disposeRuntimeBinding',
        })
      }
    }

    if (!sessionRequested) {
      return
    }

    try {
      await provider.endSession?.(
        this.toProviderSessionContext(
          session,
          activeBackend,
          startCount,
          capabilityBindings,
          runtimeBindings
        )
      )
    } catch (error) {
      this.recordProviderCleanupFailure(session, activeBackend, startCount, error, {
        action: 'endSession',
      })
    }
  }

  private async releaseSessionBoundCapabilities(
    session: InternalXRSessionEntry,
    activeBackend: RenderBackendState
  ): Promise<void> {
    const bindings = session.boundCapabilities
      .map((binding) => {
        const capability = this.capabilities.get(binding.capabilityId)

        if (!capability) {
          return null
        }

        return {
          capability,
          snapshot: binding,
        }
      })
      .filter(
        (
          binding
        ): binding is {
          capability: InternalXRCapabilityEntry
          snapshot: XRSessionCapabilityBindingSnapshot
        } => binding !== null
      )

    await this.releaseResolvedBindings(
      session.id,
      session.mode,
      activeBackend,
      session.startCount,
      bindings
    )
  }

  private async decoordinateSessionRuntimeBindings(
    session: InternalXRSessionEntry,
    activeBackend: RenderBackendState
  ): Promise<void> {
    const bindings = session.boundRuntimeBindings
      .map((binding) => {
        const capability = this.capabilities.get(binding.capabilityId)

        if (!capability) {
          return null
        }

        const capabilityBinding =
          session.boundCapabilities.find(
            (candidate) => candidate.capabilityId === binding.capabilityId
          ) ?? null

        if (!capabilityBinding) {
          return null
        }

        return {
          capability,
          capabilityBinding,
          snapshot: binding,
        }
      })
      .filter(
        (
          binding
        ): binding is {
          capability: InternalXRCapabilityEntry
          capabilityBinding: XRSessionCapabilityBindingSnapshot
          snapshot: XRSessionRuntimeBindingSnapshot
        } => binding !== null
      )

    await this.decoordinateResolvedRuntimeBindings(
      session.id,
      session.mode,
      activeBackend,
      session.startCount,
      bindings
    )
  }

  private addActiveCapabilityClaim(
    capabilityId: string,
    claim: InternalActiveCapabilityClaim
  ): void {
    const claims = this.activeCapabilityClaims.get(capabilityId) ?? []
    claims.push(claim)
    this.activeCapabilityClaims.set(capabilityId, claims)
  }

  private removeActiveCapabilityClaim(capabilityId: string, sessionId: string): void {
    const claims = this.activeCapabilityClaims.get(capabilityId) ?? []
    const nextClaims = claims.filter((claim) => claim.sessionId !== sessionId)

    if (nextClaims.length === 0) {
      this.activeCapabilityClaims.delete(capabilityId)
      return
    }

    this.activeCapabilityClaims.set(capabilityId, nextClaims)
  }

  private resolveRuntimeBindingCapabilitySnapshot(
    session: InternalXRSessionEntry,
    binding: XRSessionRuntimeBindingDefinition
  ): XRSessionCapabilityBindingSnapshot | null {
    const capabilityAlias = binding.capabilityAlias?.trim()
    if (capabilityAlias) {
      const aliasBinding = session.capabilityBindings.find(
        (candidate) => candidate.alias?.trim() === capabilityAlias
      )

      if (aliasBinding) {
        return this.toCapabilityBindingSnapshot(aliasBinding)
      }
    }

    const capabilityId = binding.capabilityId?.trim()
    if (!capabilityId) {
      return null
    }

    const directBinding = session.capabilityBindings.find(
      (candidate) => candidate.capabilityId.trim() === capabilityId
    )

    return directBinding ? this.toCapabilityBindingSnapshot(directBinding) : null
  }

  private resolveRuntimeBindingCapabilityBinding(
    session: InternalXRSessionEntry,
    binding: XRSessionRuntimeBindingDefinition,
    capabilityBindings: ResolvedXRCapabilityBinding[],
    activeBackend: RenderBackendState,
    startCount: number
  ): ResolvedXRCapabilityBinding {
    const capabilityAlias = binding.capabilityAlias?.trim()

    if (capabilityAlias) {
      const aliasBinding = capabilityBindings.find(
        (candidate) => candidate.snapshot.alias === capabilityAlias
      )

      if (aliasBinding) {
        return aliasBinding
      }
    }

    const capabilityId = binding.capabilityId?.trim()
    if (capabilityId) {
      const directBinding = capabilityBindings.find(
        (candidate) => candidate.snapshot.capabilityId === capabilityId
      )

      if (directBinding) {
        return directBinding
      }
    }

    this.throwStructuredError({
      code: XR_ERROR_CODES.RUNTIME_BINDING_FAILED,
      level: 'error',
      message: `XR runtime binding "${binding.id.trim()}" in session "${session.id}" does not reference a bound capability.`,
      module: 'XRManager',
      phase: 'runtime',
      action: 'startSession',
      context: {
        sessionId: session.id,
        mode: session.mode,
        startCount,
        activeBackend,
        bindingId: binding.id.trim(),
        capabilityId: capabilityId ?? null,
        capabilityAlias: capabilityAlias ?? null,
      },
    })
  }

  private toResolvedRuntimeBindingSnapshot(
    binding: XRSessionRuntimeBindingDefinition,
    capabilityBinding: XRSessionCapabilityBindingSnapshot
  ): XRSessionRuntimeBindingSnapshot {
    return {
      id: binding.id.trim(),
      kind: binding.kind,
      capabilityId: capabilityBinding.capabilityId,
      capabilityLabel: capabilityBinding.capabilityLabel,
      capabilityKind: capabilityBinding.capabilityKind,
      capabilityAlias: capabilityBinding.alias,
      alias: binding.alias?.trim() || null,
      required: binding.required !== false,
      referenceSpaceType: binding.referenceSpaceType ?? null,
      handedness: binding.handedness ?? null,
      targetRayMode: binding.targetRayMode ?? null,
      profile: binding.profile?.trim() || null,
      entityTypes: binding.entityTypes ? [...binding.entityTypes] : [],
      referenceSpaceBindingId: binding.referenceSpaceBindingId?.trim() || null,
    }
  }

  private toCapabilityLifecycleContext(
    sessionId: string,
    sessionMode: XRSessionDefinition['mode'],
    activeBackend: RenderBackendState,
    startCount: number,
    binding: XRSessionCapabilityBindingSnapshot
  ): XRCapabilityLifecycleContext {
    return {
      activeBackend,
      sessionId,
      sessionMode,
      startCount,
      capabilityId: binding.capabilityId,
      alias: binding.alias,
      required: binding.required,
    }
  }

  private toRuntimeBindingLifecycleContext(
    sessionId: string,
    sessionMode: XRSessionDefinition['mode'],
    activeBackend: RenderBackendState,
    startCount: number,
    capabilityBinding: XRSessionCapabilityBindingSnapshot,
    binding: XRSessionRuntimeBindingSnapshot
  ): XRCapabilityRuntimeBindingContext {
    return {
      activeBackend,
      sessionId,
      sessionMode,
      startCount,
      capabilityId: capabilityBinding.capabilityId,
      capabilityAlias: capabilityBinding.alias,
      bindingId: binding.id,
      bindingKind: binding.kind,
      bindingAlias: binding.alias,
      required: binding.required,
      referenceSpaceType: binding.referenceSpaceType,
      handedness: binding.handedness,
      targetRayMode: binding.targetRayMode,
      profile: binding.profile,
      entityTypes: [...binding.entityTypes],
      referenceSpaceBindingId: binding.referenceSpaceBindingId,
    }
  }

  private toProviderSessionContext(
    session: InternalXRSessionEntry,
    activeBackend: RenderBackendState,
    startCount: number,
    capabilityBindings: XRSessionCapabilityBindingSnapshot[],
    runtimeBindings: XRSessionRuntimeBindingSnapshot[]
  ): XRProviderSessionContext {
    return {
      activeBackend,
      sessionId: session.id,
      sessionLabel: session.label,
      mode: session.mode,
      startCount,
      capabilityBindings,
      runtimeBindings,
    }
  }

  private toProviderRuntimeBindingContext(
    session: InternalXRSessionEntry,
    activeBackend: RenderBackendState,
    startCount: number,
    capabilityBindings: XRSessionCapabilityBindingSnapshot[],
    runtimeBindings: XRSessionRuntimeBindingSnapshot[],
    runtimeBinding: XRSessionRuntimeBindingSnapshot
  ): XRProviderRuntimeBindingContext {
    return {
      ...this.toProviderSessionContext(
        session,
        activeBackend,
        startCount,
        capabilityBindings,
        runtimeBindings
      ),
      runtimeBinding,
    }
  }

  private toProviderStartResultSnapshot(
    session: InternalXRSessionEntry,
    activeBackend: RenderBackendState,
    startCount: number,
    result: XRProviderStartResult,
    durationMs: number,
    capabilityBindings: XRSessionCapabilityBindingSnapshot[],
    runtimeBindings: XRSessionRuntimeBindingSnapshot[],
    resolvedRuntimeBindings: XRSessionRuntimeBindingSnapshot[]
  ): XRProviderStartResultSnapshot {
    if (result === null || typeof result !== 'object' || Array.isArray(result)) {
      this.throwStructuredError({
        code: XR_ERROR_CODES.SESSION_START_FAILED,
        level: 'error',
        message: `XR provider start result for session "${session.id}" requires an object when provided.`,
        module: 'XRManager',
        phase: 'runtime',
        action: 'startSession',
        context: {
          sessionId: session.id,
          mode: session.mode,
          startCount,
          activeBackend,
        },
      })
    }

    const status = result.status ?? 'started'

    if (!['started', 'deferred', 'skipped'].includes(status)) {
      this.throwStructuredError({
        code: XR_ERROR_CODES.SESSION_START_FAILED,
        level: 'error',
        message: `XR provider start result for session "${session.id}" contains an invalid status.`,
        module: 'XRManager',
        phase: 'runtime',
        action: 'startSession',
        context: {
          sessionId: session.id,
          mode: session.mode,
          startCount,
          activeBackend,
          status,
        },
      })
    }

    const metrics = this.toProviderStartMetricsSnapshot(
      session,
      activeBackend,
      startCount,
      result.metrics
    )

    return {
      status,
      label: result.label?.trim() || null,
      metrics: {
        capabilityBindingCount:
          metrics.capabilityBindingCount ?? capabilityBindings.length,
        runtimeBindingCount: metrics.runtimeBindingCount ?? runtimeBindings.length,
        resolvedRuntimeBindingCount:
          metrics.resolvedRuntimeBindingCount ?? resolvedRuntimeBindings.length,
        requiredCapabilityCount:
          metrics.requiredCapabilityCount ??
          capabilityBindings.filter((binding) => binding.required).length,
        optionalCapabilityCount:
          metrics.optionalCapabilityCount ??
          capabilityBindings.filter((binding) => !binding.required).length,
        durationMs: metrics.durationMs ?? durationMs,
        renderLoopProbeCount: metrics.renderLoopProbeCount,
        renderFrameCount: metrics.renderFrameCount,
        renderedViewCount: metrics.renderedViewCount,
        renderLoopDurationMs: metrics.renderLoopDurationMs,
      },
      messages: this.toProviderStartMessages(
        session,
        activeBackend,
        startCount,
        result.messages
      ),
      startCount,
      activeBackend,
    }
  }

  private toProviderStartMetricsSnapshot(
    session: InternalXRSessionEntry,
    activeBackend: RenderBackendState,
    startCount: number,
    metrics: XRProviderStartMetrics | null | undefined
  ): XRProviderStartResultSnapshot['metrics'] {
    if (metrics === undefined || metrics === null) {
      return {
        capabilityBindingCount: null,
        runtimeBindingCount: null,
        resolvedRuntimeBindingCount: null,
        requiredCapabilityCount: null,
        optionalCapabilityCount: null,
        durationMs: null,
        renderLoopProbeCount: null,
        renderFrameCount: null,
        renderedViewCount: null,
        renderLoopDurationMs: null,
      }
    }

    if (typeof metrics !== 'object' || Array.isArray(metrics)) {
      this.throwStructuredError({
        code: XR_ERROR_CODES.SESSION_START_FAILED,
        level: 'error',
        message: `XR provider start result for session "${session.id}" requires metrics to be an object when provided.`,
        module: 'XRManager',
        phase: 'runtime',
        action: 'startSession',
        context: {
          sessionId: session.id,
          mode: session.mode,
          startCount,
          activeBackend,
        },
      })
    }

    return {
      capabilityBindingCount: this.toProviderStartMetricValue(
        session,
        activeBackend,
        startCount,
        metrics,
        'capabilityBindingCount',
        false
      ),
      runtimeBindingCount: this.toProviderStartMetricValue(
        session,
        activeBackend,
        startCount,
        metrics,
        'runtimeBindingCount',
        false
      ),
      resolvedRuntimeBindingCount: this.toProviderStartMetricValue(
        session,
        activeBackend,
        startCount,
        metrics,
        'resolvedRuntimeBindingCount',
        false
      ),
      requiredCapabilityCount: this.toProviderStartMetricValue(
        session,
        activeBackend,
        startCount,
        metrics,
        'requiredCapabilityCount',
        false
      ),
      optionalCapabilityCount: this.toProviderStartMetricValue(
        session,
        activeBackend,
        startCount,
        metrics,
        'optionalCapabilityCount',
        false
      ),
      durationMs: this.toProviderStartMetricValue(
        session,
        activeBackend,
        startCount,
        metrics,
        'durationMs',
        true
      ),
      renderLoopProbeCount: this.toProviderStartMetricValue(
        session,
        activeBackend,
        startCount,
        metrics,
        'renderLoopProbeCount',
        false
      ),
      renderFrameCount: this.toProviderStartMetricValue(
        session,
        activeBackend,
        startCount,
        metrics,
        'renderFrameCount',
        false
      ),
      renderedViewCount: this.toProviderStartMetricValue(session, activeBackend, startCount, metrics, 'renderedViewCount', false),
      renderLoopDurationMs: this.toProviderStartMetricValue(
        session,
        activeBackend,
        startCount,
        metrics,
        'renderLoopDurationMs',
        true
      ),
    }
  }

  private toProviderStartMetricValue(
    session: InternalXRSessionEntry,
    activeBackend: RenderBackendState,
    startCount: number,
    metrics: XRProviderStartMetrics,
    field: keyof XRProviderStartMetrics,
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
        code: XR_ERROR_CODES.SESSION_START_FAILED,
        level: 'error',
        message: `XR provider start result for session "${session.id}" contains an invalid metric "${field}".`,
        module: 'XRManager',
        phase: 'runtime',
        action: 'startSession',
        context: {
          sessionId: session.id,
          mode: session.mode,
          startCount,
          activeBackend,
          field,
          value,
        },
      })
    }

    return value
  }

  private toProviderStartMessages(
    session: InternalXRSessionEntry,
    activeBackend: RenderBackendState,
    startCount: number,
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
        code: XR_ERROR_CODES.SESSION_START_FAILED,
        level: 'error',
        message: `XR provider start result for session "${session.id}" requires messages to be a string array when provided.`,
        module: 'XRManager',
        phase: 'runtime',
        action: 'startSession',
        context: {
          sessionId: session.id,
          mode: session.mode,
          startCount,
          activeBackend,
        },
      })
    }

    return messages.map((message) => message.trim()).filter((message) => message.length > 0)
  }

  private recordDegradation(
    kind: DiagnosticDegradationRecord['kind'],
    backend: RenderBackendState,
    reason: string,
    context: Record<string, unknown>
  ): void {
    const event =
      kind === 'feature-disabled' ? 'xrFeatureDisabled' : 'xrCapabilityUnavailable'

    this.diagnosticsManager.recordEvent({
      level: 'info',
      module: 'XRManager',
      event,
      message: reason,
      phase: 'runtime',
      context,
    })
    this.diagnosticsManager.recordDegradation({
      module: 'XRManager',
      target: 'xr',
      kind,
      backend,
      reason,
      phase: 'runtime',
      context,
    })
  }

  private recordProviderCleanupFailure(
    session: InternalXRSessionEntry,
    activeBackend: RenderBackendState,
    startCount: number,
    error: unknown,
    context: Record<string, unknown>
  ): void {
    this.diagnosticsManager.recordError({
      code: XR_ERROR_CODES.PROVIDER_CLEANUP_FAILED,
      level: 'error',
      message: `XR session "${session.id}" provider cleanup failed.`,
      module: 'XRManager',
      phase: 'runtime',
      action: String(context.action ?? 'providerCleanup'),
      cause: error,
      context: {
        sessionId: session.id,
        mode: session.mode,
        startCount,
        activeBackend,
        ...context,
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

function createXRSupportState(
  activeBackend: RenderBackendState,
  featureEnabled: boolean,
  xrApiAvailable: boolean
): RenderFeatureSupportState {
  if (!featureEnabled) {
    return {
      activeBackend,
      mode: 'unsupported',
      reason: 'XRManager is disabled by config.features.xr.enabled.',
    }
  }

  if (!xrApiAvailable) {
    return {
      activeBackend,
      mode: 'unsupported',
      reason:
        'XRManager cannot start WebXR sessions because the WebXR API is not available in the current runtime.',
    }
  }

  return {
    activeBackend,
    mode: 'native',
    reason: null,
  }
}

function detectWebXRAvailability(): boolean {
  if (typeof navigator === 'undefined') {
    return false
  }

  return 'xr' in navigator
}
