import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ComputeManager } from '../src/compute/ComputeManager'
import { DiagnosticsManager } from '../src/diagnostics/DiagnosticsManager'
import { Logger } from '../src/diagnostics/Logger'
import { COMPUTE_ERROR_CODES } from '../src/diagnostics/error-codes'
import type { RenderBackendState } from '../src/render/types'

function createDiagnosticsManager(): DiagnosticsManager {
  return new DiagnosticsManager(new Logger('debug'), {
    enabled: true,
    maxStoredErrors: 10,
    maxStoredEvents: 20,
    sdkVersion: 'test-sdk',
  })
}

function createComputeManager(activeBackend: RenderBackendState) {
  const diagnosticsManager = createDiagnosticsManager()
  const capabilityManager = {
    state: {
      backend: activeBackend,
    },
  }

  return {
    diagnosticsManager,
    capabilityManager,
    manager: new ComputeManager(capabilityManager as never, diagnosticsManager),
  }
}

describe('ComputeManager', () => {
  beforeEach(() => {
    vi.spyOn(console, 'log').mockImplementation(() => undefined)
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('registers and unregisters compute tasks while exposing a stable state snapshot', () => {
    const { manager, diagnosticsManager } = createComputeManager('webgpu')
    const run = vi.fn()

    expect(
      manager.registerTask({
        id: '  simulate-cloth  ',
        label: '  Simulate Cloth  ',
        run,
      })
    ).toBe(true)
    expect(
      manager.registerTask({
        id: 'simulate-cloth',
        run,
      })
    ).toBe(false)
    expect(manager.registerTask({ id: '   ', run })).toBe(false)
    expect(manager.state).toEqual({
      activeBackend: 'webgpu',
      computeSupported: true,
      registeredTaskCount: 1,
      runningTaskCount: 0,
      tasks: [
        {
          id: 'simulate-cloth',
          label: 'Simulate Cloth',
          backend: 'webgpu',
          status: 'idle',
          runCount: 0,
          lastStartedAt: null,
          lastCompletedAt: null,
          lastDurationMs: null,
          lastErrorMessage: null,
        },
      ],
    })
    expect(manager.unregisterTask('simulate-cloth')).toBe(true)
    expect(manager.unregisterTask('simulate-cloth')).toBe(false)
    expect(manager.state).toEqual({
      activeBackend: 'webgpu',
      computeSupported: true,
      registeredTaskCount: 0,
      runningTaskCount: 0,
      tasks: [],
    })
    expect(diagnosticsManager.getSnapshot().recentEvents).toEqual([
      expect.objectContaining({
        module: 'ComputeManager',
        event: 'computeTaskRegistered',
        context: expect.objectContaining({
          taskId: 'simulate-cloth',
          backend: 'webgpu',
        }),
      }),
      expect.objectContaining({
        module: 'ComputeManager',
        event: 'computeTaskUnregistered',
        context: expect.objectContaining({
          taskId: 'simulate-cloth',
          backend: 'webgpu',
        }),
      }),
    ])
  })

  it('runs compute tasks on the webgpu backend and reflects running/completed state transitions', async () => {
    const { manager, diagnosticsManager } = createComputeManager('webgpu')
    let resolveRun: (() => void) | null = null
    const run = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          resolveRun = resolve
        })
    )

    manager.registerTask({
      id: 'simulate-cloth',
      run,
    })

    const pendingRun = manager.runTask('simulate-cloth')

    expect(manager.state.runningTaskCount).toBe(1)
    expect(manager.state.tasks[0]).toMatchObject({
      id: 'simulate-cloth',
      status: 'running',
      runCount: 0,
      lastErrorMessage: null,
    })
    expect(run).toHaveBeenCalledWith({
      backend: 'webgpu',
      attempt: 1,
    })

    expect(resolveRun).not.toBeNull()
    resolveRun!()
    await expect(pendingRun).resolves.toBeUndefined()

    expect(manager.state).toMatchObject({
      activeBackend: 'webgpu',
      computeSupported: true,
      registeredTaskCount: 1,
      runningTaskCount: 0,
    })
    expect(manager.state.tasks[0]).toMatchObject({
      id: 'simulate-cloth',
      backend: 'webgpu',
      status: 'completed',
      runCount: 1,
      lastErrorMessage: null,
    })
    expect(manager.state.tasks[0]?.lastStartedAt).toEqual(expect.any(Number))
    expect(manager.state.tasks[0]?.lastCompletedAt).toEqual(expect.any(Number))
    expect(manager.state.tasks[0]?.lastDurationMs).toEqual(expect.any(Number))
    expect(diagnosticsManager.getSnapshot().recentEvents).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          module: 'ComputeManager',
          event: 'computeTaskStarted',
          context: expect.objectContaining({
            taskId: 'simulate-cloth',
            attempt: 1,
          }),
        }),
        expect.objectContaining({
          module: 'ComputeManager',
          event: 'computeTaskCompleted',
          context: expect.objectContaining({
            taskId: 'simulate-cloth',
            attempt: 1,
          }),
        }),
      ])
    )
  })

  it('rejects compute execution on unsupported backends and records the degradation boundary', async () => {
    const { manager, diagnosticsManager } = createComputeManager('webgl')
    const run = vi.fn()

    manager.registerTask({
      id: 'simulate-cloth',
      run,
    })

    await expect(manager.runTask('simulate-cloth')).rejects.toMatchObject({
      payload: {
        code: COMPUTE_ERROR_CODES.BACKEND_UNSUPPORTED,
        level: 'error',
        module: 'ComputeManager',
        phase: 'runtime',
        action: 'runTask',
        context: {
          taskId: 'simulate-cloth',
          requiredBackend: 'webgpu',
          activeBackend: 'webgl',
        },
      },
    })

    expect(run).not.toHaveBeenCalled()
    expect(manager.state).toEqual({
      activeBackend: 'webgl',
      computeSupported: false,
      registeredTaskCount: 1,
      runningTaskCount: 0,
      tasks: [
        {
          id: 'simulate-cloth',
          label: null,
          backend: 'webgpu',
          status: 'idle',
          runCount: 0,
          lastStartedAt: null,
          lastCompletedAt: null,
          lastDurationMs: null,
          lastErrorMessage: null,
        },
      ],
    })
    expect(diagnosticsManager.getSnapshot().recentDegradations).toEqual([
      expect.objectContaining({
        module: 'ComputeManager',
        target: 'compute',
        kind: 'unsupported',
        backend: 'webgl',
        phase: 'runtime',
        context: expect.objectContaining({
          taskId: 'simulate-cloth',
          requiredBackend: 'webgpu',
          activeBackend: 'webgl',
        }),
      }),
    ])
    expect(diagnosticsManager.getSnapshot().recentErrors).toEqual([
      expect.objectContaining({
        code: COMPUTE_ERROR_CODES.BACKEND_UNSUPPORTED,
        module: 'ComputeManager',
        action: 'runTask',
      }),
    ])
  })

  it('records structured task failures and leaves failed-state diagnostics behind', async () => {
    const { manager, diagnosticsManager } = createComputeManager('webgpu')
    const failure = new Error('shader compilation failed')

    manager.registerTask({
      id: 'simulate-cloth',
      run: async () => {
        throw failure
      },
    })

    await expect(manager.runTask('simulate-cloth')).rejects.toMatchObject({
      payload: {
        code: COMPUTE_ERROR_CODES.TASK_FAILED,
        level: 'error',
        module: 'ComputeManager',
        phase: 'runtime',
        action: 'runTask',
        cause: failure,
        context: {
          taskId: 'simulate-cloth',
          backend: 'webgpu',
          attempt: 1,
        },
      },
    })

    expect(manager.state.tasks[0]).toMatchObject({
      id: 'simulate-cloth',
      backend: 'webgpu',
      status: 'failed',
      runCount: 1,
      lastErrorMessage: 'shader compilation failed',
    })
    expect(manager.state.tasks[0]?.lastStartedAt).toEqual(expect.any(Number))
    expect(manager.state.tasks[0]?.lastCompletedAt).toEqual(expect.any(Number))
    expect(manager.state.tasks[0]?.lastDurationMs).toEqual(expect.any(Number))
    expect(diagnosticsManager.getSnapshot().recentErrors).toEqual([
      expect.objectContaining({
        code: COMPUTE_ERROR_CODES.TASK_FAILED,
        module: 'ComputeManager',
        action: 'runTask',
        cause: failure,
        context: expect.objectContaining({
          taskId: 'simulate-cloth',
          backend: 'webgpu',
          attempt: 1,
        }),
      }),
    ])
  })
})
