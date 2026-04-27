import { CerebroError, normalizeToCerebroErrorPayload } from '../diagnostics/CerebroError'
import { TSL_ERROR_CODES } from '../diagnostics/error-codes'
import type { DiagnosticsManager } from '../diagnostics/DiagnosticsManager'
import type { CerebroErrorPayload } from '../diagnostics/types'
import type { LifecycleParticipant } from '../lifecycle/types'
import type { CapabilityManager } from '../capabilities/CapabilityManager'
import type {
  TSLGraphBackend,
  TSLGraphDefinition,
  TSLGraphSnapshot,
  TSLGraphStatus,
  TSLState,
} from './types'

interface InternalTSLGraphEntry {
  id: string
  label: string | null
  backend: TSLGraphBackend
  activate: TSLGraphDefinition['activate']
  deactivate: TSLGraphDefinition['deactivate']
  status: TSLGraphStatus
  activationCount: number
  lastActivatedAt: number | null
  lastDeactivatedAt: number | null
  lastDurationMs: number | null
  lastErrorMessage: string | null
}

export class TSLManager implements LifecycleParticipant {
  private readonly graphs = new Map<string, InternalTSLGraphEntry>()
  private readonly activatingGraphIds = new Set<string>()

  constructor(
    private readonly capabilityManager: Pick<CapabilityManager, 'state'>,
    private readonly diagnosticsManager: DiagnosticsManager
  ) {}

  public get state(): Readonly<TSLState> {
    const activeBackend = this.capabilityManager.state.backend
    const graphs = [...this.graphs.values()].map((graph) => this.toGraphSnapshot(graph))

    return {
      activeBackend,
      tslSupported: activeBackend === 'webgpu',
      registeredGraphCount: graphs.length,
      activeGraphCount: graphs.filter((graph) => graph.status === 'active').length,
      graphs,
    }
  }

  public registerGraph(definition: TSLGraphDefinition): boolean {
    const id = definition.id.trim()

    if (id.length === 0 || this.graphs.has(id)) {
      return false
    }

    const entry: InternalTSLGraphEntry = {
      id,
      label: definition.label?.trim() || null,
      backend: definition.backend ?? 'webgpu',
      activate: definition.activate,
      deactivate: definition.deactivate,
      status: 'idle',
      activationCount: 0,
      lastActivatedAt: null,
      lastDeactivatedAt: null,
      lastDurationMs: null,
      lastErrorMessage: null,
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
      },
    })

    return true
  }

  public unregisterGraph(graphId: string): boolean {
    const entry = this.graphs.get(graphId)

    if (!entry || this.activatingGraphIds.has(graphId) || entry.status === 'active') {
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

    if (this.activatingGraphIds.has(graphId) || entry.status === 'active') {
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
    this.activatingGraphIds.add(graphId)
    entry.status = 'activating'
    entry.lastActivatedAt = startedAt
    entry.lastDurationMs = null
    entry.lastErrorMessage = null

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
      },
    })

    try {
      await entry.activate({
        backend: entry.backend,
        activation,
      })

      const completedAt = Date.now()
      entry.status = 'active'
      entry.activationCount = activation
      entry.lastDurationMs = completedAt - startedAt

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
          durationMs: entry.lastDurationMs,
        },
      })
    } catch (error) {
      const completedAt = Date.now()
      entry.status = 'failed'
      entry.activationCount = activation
      entry.lastDurationMs = completedAt - startedAt
      entry.lastErrorMessage = error instanceof Error ? error.message : String(error)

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

    if (!entry || this.activatingGraphIds.has(graphId) || entry.status !== 'active') {
      return false
    }

    await entry.deactivate?.()
    entry.status = 'idle'
    entry.lastDeactivatedAt = Date.now()

    this.diagnosticsManager.recordEvent({
      level: 'info',
      module: 'TSLManager',
      event: 'tslGraphDeactivated',
      message: `TSL graph "${graphId}" deactivated successfully.`,
      phase: 'runtime',
      context: {
        graphId,
        backend: entry.backend,
      },
    })

    return true
  }

  public async dispose(): Promise<void> {
    for (const [graphId, entry] of this.graphs.entries()) {
      if (entry.status === 'active') {
        await entry.deactivate?.()
      }

      this.graphs.delete(graphId)
    }

    this.activatingGraphIds.clear()
  }

  private toGraphSnapshot(graph: InternalTSLGraphEntry): TSLGraphSnapshot {
    return {
      id: graph.id,
      label: graph.label,
      backend: graph.backend,
      status: graph.status,
      activationCount: graph.activationCount,
      lastActivatedAt: graph.lastActivatedAt,
      lastDeactivatedAt: graph.lastDeactivatedAt,
      lastDurationMs: graph.lastDurationMs,
      lastErrorMessage: graph.lastErrorMessage,
    }
  }

  private throwStructuredError(
    payload: Omit<CerebroErrorPayload, 'timestamp'>
  ): never {
    this.diagnosticsManager.recordError(payload)
    throw new CerebroError(payload)
  }
}
