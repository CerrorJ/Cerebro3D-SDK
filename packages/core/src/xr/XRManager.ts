import { CerebroError, normalizeToCerebroErrorPayload } from '../diagnostics/CerebroError'
import { XR_ERROR_CODES } from '../diagnostics/error-codes'
import type { DiagnosticsManager } from '../diagnostics/DiagnosticsManager'
import type { CerebroErrorPayload, DiagnosticDegradationRecord } from '../diagnostics/types'
import type { LifecycleParticipant } from '../lifecycle/types'
import type { CapabilityManager } from '../capabilities/CapabilityManager'
import type { RenderBackendState, RenderFeatureSupportState } from '../render/types'
import type {
  XRSessionDefinition,
  XRSessionSnapshot,
  XRSessionStatus,
  XRState,
} from './types'

interface InternalXRSessionEntry {
  id: string
  label: string | null
  mode: XRSessionDefinition['mode']
  start: XRSessionDefinition['start']
  stop: XRSessionDefinition['stop']
  status: XRSessionStatus
  startCount: number
  lastStartedAt: number | null
  lastStoppedAt: number | null
  lastDurationMs: number | null
  lastErrorMessage: string | null
}

interface XRManagerOptions {
  featureEnabled?: boolean
  xrApiAvailable?: boolean
}

/**
 * 维护 WebXR 的最小稳定入口骨架。
 * 当前先统一承接 session 注册、启动/停止状态与 diagnostics，对真实 WebXR session 绑定保持开放。
 */
export class XRManager implements LifecycleParticipant {
  private readonly sessions = new Map<string, InternalXRSessionEntry>()
  private readonly startingSessionIds = new Set<string>()
  private readonly featureEnabled: boolean
  private readonly xrApiAvailable: boolean

  constructor(
    private readonly capabilityManager: Pick<CapabilityManager, 'state'>,
    private readonly diagnosticsManager: DiagnosticsManager,
    options: XRManagerOptions = {}
  ) {
    this.featureEnabled = options.featureEnabled ?? true
    this.xrApiAvailable = options.xrApiAvailable ?? detectWebXRAvailability()
  }

  public get state(): Readonly<XRState> {
    const activeBackend = this.capabilityManager.state.backend
    const support = createXRSupportState(activeBackend, this.featureEnabled, this.xrApiAvailable)
    const sessions = [...this.sessions.values()].map((session) => this.toSessionSnapshot(session))
    const activeSession = sessions.find((session) => session.status === 'active') ?? null

    return {
      activeBackend,
      support,
      xrApiAvailable: this.xrApiAvailable,
      xrSupported: support.mode === 'native',
      registeredSessionCount: sessions.length,
      activeSessionId: activeSession?.id ?? null,
      activeSessionMode: activeSession?.mode ?? null,
      sessions,
    }
  }

  public registerSession(definition: XRSessionDefinition): boolean {
    const id = definition.id.trim()

    if (id.length === 0 || this.sessions.has(id)) {
      return false
    }

    const entry: InternalXRSessionEntry = {
      id,
      label: definition.label?.trim() || null,
      mode: definition.mode,
      start: definition.start,
      stop: definition.stop,
      status: 'idle',
      startCount: 0,
      lastStartedAt: null,
      lastStoppedAt: null,
      lastDurationMs: null,
      lastErrorMessage: null,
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
    const startedAt = Date.now()
    this.startingSessionIds.add(sessionId)
    entry.status = 'starting'
    entry.lastStartedAt = startedAt
    entry.lastDurationMs = null
    entry.lastErrorMessage = null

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
      },
    })

    try {
      await entry.start({
        activeBackend,
        mode: entry.mode,
        startCount,
      })

      const completedAt = Date.now()
      entry.status = 'active'
      entry.startCount = startCount
      entry.lastDurationMs = completedAt - startedAt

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
          durationMs: entry.lastDurationMs,
        },
      })
    } catch (error) {
      const completedAt = Date.now()
      entry.status = 'failed'
      entry.startCount = startCount
      entry.lastDurationMs = completedAt - startedAt
      entry.lastErrorMessage = error instanceof Error ? error.message : String(error)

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
        },
      })

      const { timestamp: _timestamp, ...payload } = normalizedError
      this.diagnosticsManager.recordError(payload)
      throw new CerebroError(payload)
    } finally {
      this.startingSessionIds.delete(sessionId)
    }
  }

  public async stopSession(sessionId: string): Promise<boolean> {
    const entry = this.sessions.get(sessionId)

    if (!entry || this.startingSessionIds.has(sessionId) || entry.status !== 'active') {
      return false
    }

    await entry.stop?.()
    entry.status = 'idle'
    entry.lastStoppedAt = Date.now()

    this.diagnosticsManager.recordEvent({
      level: 'info',
      module: 'XRManager',
      event: 'xrSessionStopped',
      message: `XR session "${sessionId}" stopped successfully.`,
      phase: 'runtime',
      context: {
        sessionId,
        mode: entry.mode,
      },
    })

    return true
  }

  public async dispose(): Promise<void> {
    for (const [sessionId, entry] of this.sessions.entries()) {
      if (entry.status === 'active') {
        await entry.stop?.()
      }

      this.sessions.delete(sessionId)
    }

    this.startingSessionIds.clear()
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
    }
  }

  private findActiveSessionEntry(): InternalXRSessionEntry | null {
    for (const session of this.sessions.values()) {
      if (session.status === 'active') {
        return session
      }
    }

    return null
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
