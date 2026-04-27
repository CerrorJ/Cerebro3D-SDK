import { CerebroError, normalizeToCerebroErrorPayload } from '../diagnostics/CerebroError'
import { COMPUTE_ERROR_CODES } from '../diagnostics/error-codes'
import type { DiagnosticsManager } from '../diagnostics/DiagnosticsManager'
import type { CerebroErrorPayload } from '../diagnostics/types'
import type { LifecycleParticipant } from '../lifecycle/types'
import type { RenderBackendState } from '../render/types'
import type { CapabilityManager } from '../capabilities/CapabilityManager'
import type {
  ComputeState,
  ComputeTaskBackend,
  ComputeTaskDefinition,
  ComputeTaskSnapshot,
  ComputeTaskStatus,
} from './types'

interface InternalComputeTaskEntry {
  id: string
  label: string | null
  backend: ComputeTaskBackend
  run: ComputeTaskDefinition['run']
  status: ComputeTaskStatus
  runCount: number
  lastStartedAt: number | null
  lastCompletedAt: number | null
  lastDurationMs: number | null
  lastErrorMessage: string | null
}

/**
 * 维护最小 compute 任务骨架。
 * 当前先统一承接任务注册、执行状态与 diagnostics，对具体 GPU compute 实现保持开放。
 */
export class ComputeManager implements LifecycleParticipant {
  private readonly tasks = new Map<string, InternalComputeTaskEntry>()
  private readonly runningTaskIds = new Set<string>()

  constructor(
    private readonly capabilityManager: Pick<CapabilityManager, 'state'>,
    private readonly diagnosticsManager: DiagnosticsManager
  ) {}

  public get state(): Readonly<ComputeState> {
    const activeBackend = this.capabilityManager.state.backend
    const tasks = [...this.tasks.values()].map((task) => this.toTaskSnapshot(task))

    return {
      activeBackend,
      computeSupported: activeBackend === 'webgpu',
      registeredTaskCount: tasks.length,
      runningTaskCount: this.runningTaskIds.size,
      tasks,
    }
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
      run: definition.run,
      status: 'idle',
      runCount: 0,
      lastStartedAt: null,
      lastCompletedAt: null,
      lastDurationMs: null,
      lastErrorMessage: null,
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
    this.runningTaskIds.add(taskId)
    entry.status = 'running'
    entry.lastStartedAt = startedAt
    entry.lastCompletedAt = null
    entry.lastDurationMs = null
    entry.lastErrorMessage = null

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
      },
    })

    try {
      await entry.run({
        backend: entry.backend,
        attempt,
      })

      const completedAt = Date.now()
      entry.status = 'completed'
      entry.runCount = attempt
      entry.lastCompletedAt = completedAt
      entry.lastDurationMs = completedAt - startedAt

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
          durationMs: entry.lastDurationMs,
        },
      })
    } catch (error) {
      const completedAt = Date.now()
      entry.status = 'failed'
      entry.runCount = attempt
      entry.lastCompletedAt = completedAt
      entry.lastDurationMs = completedAt - startedAt
      entry.lastErrorMessage = error instanceof Error ? error.message : String(error)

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
    this.runningTaskIds.clear()
    this.tasks.clear()
  }

  private toTaskSnapshot(task: InternalComputeTaskEntry): ComputeTaskSnapshot {
    return {
      id: task.id,
      label: task.label,
      backend: task.backend,
      status: task.status,
      runCount: task.runCount,
      lastStartedAt: task.lastStartedAt,
      lastCompletedAt: task.lastCompletedAt,
      lastDurationMs: task.lastDurationMs,
      lastErrorMessage: task.lastErrorMessage,
    }
  }

  private throwStructuredError(
    payload: Omit<CerebroErrorPayload, 'timestamp'>
  ): never {
    this.diagnosticsManager.recordError(payload)
    throw new CerebroError(payload)
  }
}
