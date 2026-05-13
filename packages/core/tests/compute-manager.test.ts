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

  it('registers and unregisters compute resources and tasks while exposing a stable state snapshot', () => {
    const { manager, diagnosticsManager } = createComputeManager('webgpu')
    const run = vi.fn()

    expect(
      manager.registerResource({
        id: '  cloth-positions  ',
        label: '  Cloth Positions  ',
        kind: 'storage-buffer',
        size: 4096,
      })
    ).toBe(true)
    expect(
      manager.registerTask({
        id: '  simulate-cloth  ',
        label: '  Simulate Cloth  ',
        resourceBindings: [
          {
            resourceId: 'cloth-positions',
            access: 'read-write',
            alias: 'positions',
          },
        ],
        run,
      })
    ).toBe(true)
    expect(
      manager.registerResource({
        id: 'cloth-positions',
        kind: 'storage-buffer',
      })
    ).toBe(false)
    expect(manager.registerTask({ id: 'simulate-cloth', run })).toBe(false)
    expect(manager.state).toEqual({
      activeBackend: 'webgpu',
      computeSupported: true,
      registeredResourceCount: 1,
      registeredTaskCount: 1,
      runningTaskCount: 0,
      activeBindingCount: 0,
      activeRuntimeBindingCount: 0,
      resources: [
        {
          id: 'cloth-positions',
          label: 'Cloth Positions',
          kind: 'storage-buffer',
          size: 4096,
          format: null,
          bufferAlignment: null,
          textureExtent: null,
          activeBindingCount: 0,
          ownerTaskIds: [],
          lastAcquiredAt: null,
          lastReleasedAt: null,
          lastErrorMessage: null,
        },
      ],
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
          boundResourceCount: 1,
          boundResources: [
            {
              resourceId: 'cloth-positions',
              resourceLabel: 'Cloth Positions',
              resourceKind: 'storage-buffer',
              access: 'read-write',
              alias: 'positions',
              size: 4096,
              format: null,
              bufferAlignment: null,
              textureExtent: null,
            },
          ],
          boundRuntimeBindingCount: 0,
          boundRuntimeBindings: [],
        },
      ],
    })

    expect(manager.unregisterTask('simulate-cloth')).toBe(true)
    expect(manager.unregisterResource('cloth-positions')).toBe(true)
    expect(manager.state).toEqual({
      activeBackend: 'webgpu',
      computeSupported: true,
      registeredResourceCount: 0,
      registeredTaskCount: 0,
      runningTaskCount: 0,
      activeBindingCount: 0,
      activeRuntimeBindingCount: 0,
      resources: [],
      tasks: [],
    })
    expect(diagnosticsManager.getSnapshot().recentEvents).toEqual([
      expect.objectContaining({
        module: 'ComputeManager',
        event: 'computeResourceRegistered',
        context: expect.objectContaining({
          resourceId: 'cloth-positions',
          resourceKind: 'storage-buffer',
        }),
      }),
      expect.objectContaining({
        module: 'ComputeManager',
        event: 'computeTaskRegistered',
        context: expect.objectContaining({
          taskId: 'simulate-cloth',
          boundResourceCount: 1,
        }),
      }),
      expect.objectContaining({
        module: 'ComputeManager',
        event: 'computeTaskUnregistered',
      }),
      expect.objectContaining({
        module: 'ComputeManager',
        event: 'computeResourceUnregistered',
      }),
    ])
  })

  it('runs compute tasks with resolved resource bindings and releases resources after completion', async () => {
    const { manager, diagnosticsManager } = createComputeManager('webgpu')
    let resolveRun: (() => void) | null = null
    const acquire = vi.fn(async () => undefined)
    const release = vi.fn(async () => undefined)
    const coordinate = vi.fn(async () => undefined)
    const decoordinate = vi.fn(async () => undefined)
    const run = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          resolveRun = resolve
        })
    )

    manager.registerResource({
      id: 'cloth-positions',
      label: 'Cloth Positions',
      kind: 'storage-buffer',
      size: 4096,
      acquire,
      release,
    })
    manager.registerTask({
      id: 'simulate-cloth',
      resourceBindings: [
        {
          resourceId: 'cloth-positions',
          access: 'read-write',
          alias: 'positions',
        },
      ],
      runtimeBindings: [
        {
          id: 'positions-window',
          kind: 'buffer-range',
          resourceAlias: 'positions',
          alias: 'mainWindow',
          byteOffset: 0,
          byteLength: 2048,
        },
      ],
      coordinate,
      run,
      decoordinate,
    })

    const pendingRun = manager.runTask('simulate-cloth')

    expect(manager.state.runningTaskCount).toBe(1)
    expect(manager.state.activeBindingCount).toBe(1)
    expect(manager.state.resources[0]).toMatchObject({
      id: 'cloth-positions',
      activeBindingCount: 1,
      ownerTaskIds: ['simulate-cloth'],
    })
    await vi.waitFor(() => {
      expect(run).toHaveBeenCalledTimes(1)
    })
    expect(manager.state.activeRuntimeBindingCount).toBe(1)
    expect(run).toHaveBeenCalledWith({
      backend: 'webgpu',
      attempt: 1,
      resourceBindings: [
        {
          resourceId: 'cloth-positions',
          resourceLabel: 'Cloth Positions',
          resourceKind: 'storage-buffer',
          access: 'read-write',
          alias: 'positions',
          size: 4096,
          format: null,
          bufferAlignment: null,
          textureExtent: null,
        },
      ],
      runtimeBindings: [
        {
          id: 'positions-window',
          kind: 'buffer-range',
          resourceId: 'cloth-positions',
          resourceLabel: 'Cloth Positions',
          resourceKind: 'storage-buffer',
          access: 'read-write',
          resourceAlias: 'positions',
          alias: 'mainWindow',
          byteOffset: 0,
          byteLength: 2048,
          origin: null,
          size: null,
          format: null,
          bufferAlignment: null,
          textureExtent: null,
        },
      ],
    })
    expect(acquire).toHaveBeenCalledWith({
      backend: 'webgpu',
      taskId: 'simulate-cloth',
      attempt: 1,
      resourceId: 'cloth-positions',
      access: 'read-write',
      alias: 'positions',
    })
    expect(coordinate).toHaveBeenCalledWith({
      backend: 'webgpu',
      attempt: 1,
      runtimeBindings: [
        {
          id: 'positions-window',
          kind: 'buffer-range',
          resourceId: 'cloth-positions',
          resourceLabel: 'Cloth Positions',
          resourceKind: 'storage-buffer',
          access: 'read-write',
          resourceAlias: 'positions',
          alias: 'mainWindow',
          byteOffset: 0,
          byteLength: 2048,
          origin: null,
          size: null,
          format: null,
          bufferAlignment: null,
          textureExtent: null,
        },
      ],
    })

    expect(resolveRun).not.toBeNull()
    resolveRun!()
    await expect(pendingRun).resolves.toBeUndefined()

    expect(release).toHaveBeenCalledWith({
      backend: 'webgpu',
      taskId: 'simulate-cloth',
      attempt: 1,
      resourceId: 'cloth-positions',
      access: 'read-write',
      alias: 'positions',
    })
    expect(manager.state).toMatchObject({
      activeBackend: 'webgpu',
      computeSupported: true,
      registeredResourceCount: 1,
      registeredTaskCount: 1,
      runningTaskCount: 0,
      activeBindingCount: 0,
      activeRuntimeBindingCount: 0,
    })
    expect(manager.state.resources[0]).toMatchObject({
      id: 'cloth-positions',
      activeBindingCount: 0,
      lastAcquiredAt: expect.any(Number),
      lastReleasedAt: expect.any(Number),
      lastErrorMessage: null,
    })
    expect(manager.state.tasks[0]).toMatchObject({
      id: 'simulate-cloth',
      status: 'completed',
      runCount: 1,
      boundResourceCount: 1,
      boundRuntimeBindingCount: 0,
    })
    expect(decoordinate).toHaveBeenCalledWith({
      backend: 'webgpu',
      attempt: 1,
      runtimeBindings: [
        {
          id: 'positions-window',
          kind: 'buffer-range',
          resourceId: 'cloth-positions',
          resourceLabel: 'Cloth Positions',
          resourceKind: 'storage-buffer',
          access: 'read-write',
          resourceAlias: 'positions',
          alias: 'mainWindow',
          byteOffset: 0,
          byteLength: 2048,
          origin: null,
          size: null,
          format: null,
          bufferAlignment: null,
          textureExtent: null,
        },
      ],
    })
    expect(diagnosticsManager.getSnapshot().recentEvents).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          module: 'ComputeManager',
          event: 'computeTaskStarted',
          context: expect.objectContaining({
            taskId: 'simulate-cloth',
            attempt: 1,
            boundResourceCount: 1,
            runtimeBindingCount: 1,
          }),
        }),
        expect.objectContaining({
          module: 'ComputeManager',
          event: 'computeTaskCompleted',
          context: expect.objectContaining({
            taskId: 'simulate-cloth',
            attempt: 1,
            boundResourceCount: 1,
            runtimeBindingCount: 1,
          }),
        }),
      ])
    )
  })

  it('rejects compute execution on unsupported backends and records the degradation boundary', async () => {
    const { manager, diagnosticsManager } = createComputeManager('webgl')
    const run = vi.fn()

    manager.registerResource({
      id: 'cloth-positions',
      kind: 'storage-buffer',
      size: 4096,
    })
    manager.registerTask({
      id: 'simulate-cloth',
      resourceBindings: [
        {
          resourceId: 'cloth-positions',
          access: 'read-write',
        },
      ],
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
      registeredResourceCount: 1,
      registeredTaskCount: 1,
      runningTaskCount: 0,
      activeBindingCount: 0,
      activeRuntimeBindingCount: 0,
      resources: [
        {
          id: 'cloth-positions',
          label: null,
          kind: 'storage-buffer',
          size: 4096,
          format: null,
          bufferAlignment: null,
          textureExtent: null,
          activeBindingCount: 0,
          ownerTaskIds: [],
          lastAcquiredAt: null,
          lastReleasedAt: null,
          lastErrorMessage: null,
        },
      ],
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
          boundResourceCount: 1,
          boundResources: [
            {
              resourceId: 'cloth-positions',
              resourceLabel: null,
              resourceKind: 'storage-buffer',
              access: 'read-write',
              alias: null,
              size: 4096,
              format: null,
              bufferAlignment: null,
              textureExtent: null,
            },
          ],
          boundRuntimeBindingCount: 0,
          boundRuntimeBindings: [],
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
  })

  it('rolls back acquired resources when a later binding acquire fails', async () => {
    const { manager } = createComputeManager('webgpu')
    const releasePositions = vi.fn(async () => undefined)
    const acquireFailure = new Error('texture binding upload failed')

    manager.registerResource({
      id: 'cloth-positions',
      kind: 'storage-buffer',
      acquire: vi.fn(async () => undefined),
      release: releasePositions,
    })
    manager.registerResource({
      id: 'cloth-velocity',
      kind: 'storage-buffer',
      acquire: vi.fn(async () => {
        throw acquireFailure
      }),
      release: vi.fn(async () => undefined),
    })
    manager.registerTask({
      id: 'simulate-cloth',
      resourceBindings: [
        {
          resourceId: 'cloth-positions',
          access: 'read-write',
        },
        {
          resourceId: 'cloth-velocity',
          access: 'read-write',
        },
      ],
      run: vi.fn(),
    })

    await expect(manager.runTask('simulate-cloth')).rejects.toMatchObject({
      payload: {
        code: COMPUTE_ERROR_CODES.TASK_BINDING_FAILED,
        context: expect.objectContaining({
          taskId: 'simulate-cloth',
          resourceId: 'cloth-velocity',
        }),
      },
    })

    expect(releasePositions).toHaveBeenCalledOnce()
    expect(manager.state.activeBindingCount).toBe(0)
    expect(manager.state.resources[0]).toMatchObject({
      id: 'cloth-positions',
      activeBindingCount: 0,
      lastReleasedAt: expect.any(Number),
    })
    expect(manager.state.resources[1]).toMatchObject({
      id: 'cloth-velocity',
      lastErrorMessage: 'texture binding upload failed',
    })
    expect(manager.state.tasks[0]).toMatchObject({
      id: 'simulate-cloth',
      status: 'failed',
      lastErrorMessage: 'Compute task "simulate-cloth" failed while acquiring a bound resource.',
    })
  })

  it('blocks conflicting resource claims across running tasks', async () => {
    const { manager } = createComputeManager('webgpu')
    let resolveRun: (() => void) | null = null

    manager.registerResource({
      id: 'cloth-positions',
      kind: 'storage-buffer',
    })
    manager.registerTask({
      id: 'read-positions',
      resourceBindings: [
        {
          resourceId: 'cloth-positions',
          access: 'read',
        },
      ],
      run: () =>
        new Promise<void>((resolve) => {
          resolveRun = resolve
        }),
    })
    manager.registerTask({
      id: 'write-positions',
      resourceBindings: [
        {
          resourceId: 'cloth-positions',
          access: 'write',
        },
      ],
      run: vi.fn(),
    })

    const pendingRead = manager.runTask('read-positions')

    await expect(manager.runTask('write-positions')).rejects.toMatchObject({
      payload: {
        code: COMPUTE_ERROR_CODES.TASK_BINDING_FAILED,
        context: expect.objectContaining({
          taskId: 'write-positions',
          resourceId: 'cloth-positions',
          ownerTaskIds: ['read-positions'],
        }),
      },
    })
    expect(manager.state.activeBindingCount).toBe(1)

    expect(resolveRun).not.toBeNull()
    resolveRun!()
    await expect(pendingRead).resolves.toBeUndefined()
    expect(manager.state.activeBindingCount).toBe(0)
  })

  it('records structured task failures and releases acquired resources', async () => {
    const { manager, diagnosticsManager } = createComputeManager('webgpu')
    const failure = new Error('shader compilation failed')
    const release = vi.fn(async () => undefined)

    manager.registerResource({
      id: 'cloth-positions',
      kind: 'storage-buffer',
      release,
    })
    manager.registerTask({
      id: 'simulate-cloth',
      resourceBindings: [
        {
          resourceId: 'cloth-positions',
          access: 'read-write',
        },
      ],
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
          boundResourceCount: 1,
        },
      },
    })

    expect(release).toHaveBeenCalledOnce()
    expect(manager.state.activeBindingCount).toBe(0)
    expect(manager.state.tasks[0]).toMatchObject({
      id: 'simulate-cloth',
      backend: 'webgpu',
      status: 'failed',
      runCount: 1,
      lastErrorMessage: 'shader compilation failed',
      boundResourceCount: 1,
    })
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
          boundResourceCount: 1,
        }),
      }),
    ])
  })

  it('rolls back coordinated runtime bindings when coordination fails before task execution', async () => {
    const { manager } = createComputeManager('webgpu')
    const release = vi.fn(async () => undefined)

    manager.registerResource({
      id: 'light-clusters',
      kind: 'storage-texture',
      format: 'rgba16float',
      textureExtent: [16, 16, 1],
      release,
    })
    manager.registerTask({
      id: 'cluster-lights',
      resourceBindings: [
        {
          resourceId: 'light-clusters',
          access: 'read-write',
          alias: 'clusters',
        },
      ],
      runtimeBindings: [
        {
          id: 'cluster-tile',
          kind: 'texture-region',
          resourceAlias: 'clusters',
          origin: [0, 0, 0],
          size: [16, 16, 1],
        },
      ],
      coordinate: vi.fn(async () => {
        throw new Error('dispatch region rejected')
      }),
      run: vi.fn(),
      decoordinate: vi.fn(async () => undefined),
    })

    await expect(manager.runTask('cluster-lights')).rejects.toMatchObject({
      payload: {
        code: COMPUTE_ERROR_CODES.RUNTIME_COORDINATION_FAILED,
        context: expect.objectContaining({
          taskId: 'cluster-lights',
          runtimeBindingCount: 1,
        }),
      },
    })

    expect(release).toHaveBeenCalledOnce()
    expect(manager.state.activeBindingCount).toBe(0)
    expect(manager.state.activeRuntimeBindingCount).toBe(0)
    expect(manager.state.tasks[0]).toMatchObject({
      id: 'cluster-lights',
      status: 'failed',
      boundRuntimeBindingCount: 0,
      lastErrorMessage: 'Compute task "cluster-lights" failed while coordinating runtime bindings.',
    })
  })

  it('rejects buffer runtime bindings that exceed the declared resource range', async () => {
    const { manager } = createComputeManager('webgpu')
    const run = vi.fn()

    manager.registerResource({
      id: 'particles',
      kind: 'storage-buffer',
      size: 1024,
    })
    manager.registerTask({
      id: 'simulate-particles',
      resourceBindings: [
        {
          resourceId: 'particles',
          access: 'read-write',
          alias: 'particles',
        },
      ],
      runtimeBindings: [
        {
          id: 'particle-window',
          kind: 'buffer-range',
          resourceAlias: 'particles',
          byteOffset: 768,
          byteLength: 512,
        },
      ],
      run,
    })

    await expect(manager.runTask('simulate-particles')).rejects.toMatchObject({
      payload: {
        code: COMPUTE_ERROR_CODES.RUNTIME_BINDING_FAILED,
        message:
          'Compute runtime binding "particle-window" contains an invalid buffer range.',
        context: expect.objectContaining({
          taskId: 'simulate-particles',
          bindingId: 'particle-window',
          resourceId: 'particles',
          resourceSize: 1024,
          byteOffset: 768,
          byteLength: 512,
        }),
      },
    })

    expect(run).not.toHaveBeenCalled()
    expect(manager.state.activeBindingCount).toBe(0)
    expect(manager.state.activeRuntimeBindingCount).toBe(0)
  })

  it('rejects buffer runtime bindings without a valid storage-buffer alignment metadata value', async () => {
    const { manager } = createComputeManager('webgpu')
    const run = vi.fn()

    manager.registerResource({
      id: 'particles',
      kind: 'storage-buffer',
      size: 1024,
      bufferAlignment: 1,
    })
    manager.registerTask({
      id: 'simulate-particles',
      resourceBindings: [
        {
          resourceId: 'particles',
          access: 'read-write',
          alias: 'particles',
        },
      ],
      runtimeBindings: [
        {
          id: 'particle-window',
          kind: 'buffer-range',
          resourceAlias: 'particles',
          byteOffset: 0,
          byteLength: 512,
        },
      ],
      run,
    })

    await expect(manager.runTask('simulate-particles')).rejects.toMatchObject({
      payload: {
        code: COMPUTE_ERROR_CODES.RUNTIME_BINDING_FAILED,
        message:
          'Compute runtime binding "particle-window" requires a valid storage-buffer alignment metadata value.',
        context: expect.objectContaining({
          taskId: 'simulate-particles',
          bindingId: 'particle-window',
          resourceId: 'particles',
          bufferAlignment: 1,
        }),
      },
    })

    expect(run).not.toHaveBeenCalled()
    expect(manager.state.activeBindingCount).toBe(0)
    expect(manager.state.activeRuntimeBindingCount).toBe(0)
  })

  it('rejects buffer runtime bindings that do not satisfy the declared storage-buffer alignment', async () => {
    const { manager } = createComputeManager('webgpu')
    const run = vi.fn()

    manager.registerResource({
      id: 'particles',
      kind: 'storage-buffer',
      size: 1024,
      bufferAlignment: 256,
    })
    manager.registerTask({
      id: 'simulate-particles',
      resourceBindings: [
        {
          resourceId: 'particles',
          access: 'read-write',
          alias: 'particles',
        },
      ],
      runtimeBindings: [
        {
          id: 'particle-window',
          kind: 'buffer-range',
          resourceAlias: 'particles',
          byteOffset: 128,
          byteLength: 512,
        },
      ],
      run,
    })

    await expect(manager.runTask('simulate-particles')).rejects.toMatchObject({
      payload: {
        code: COMPUTE_ERROR_CODES.RUNTIME_BINDING_FAILED,
        message:
          'Compute runtime binding "particle-window" contains an invalid buffer range.',
        context: expect.objectContaining({
          taskId: 'simulate-particles',
          bindingId: 'particle-window',
          resourceId: 'particles',
          bufferAlignment: 256,
          byteOffset: 128,
          byteLength: 512,
        }),
      },
    })

    expect(run).not.toHaveBeenCalled()
    expect(manager.state.activeBindingCount).toBe(0)
    expect(manager.state.activeRuntimeBindingCount).toBe(0)
  })

  it('rejects texture runtime bindings with non-integer regions', async () => {
    const { manager } = createComputeManager('webgpu')
    const run = vi.fn()

    manager.registerResource({
      id: 'histogram',
      kind: 'storage-texture',
      format: 'rgba8unorm',
      textureExtent: [16, 16, 1],
    })
    manager.registerTask({
      id: 'build-histogram',
      resourceBindings: [
        {
          resourceId: 'histogram',
          access: 'read-write',
        },
      ],
      runtimeBindings: [
        {
          id: 'histogram-region',
          kind: 'texture-region',
          resourceId: 'histogram',
          origin: [0.5, 0, 0],
          size: [16, 16, 1],
        },
      ],
      run,
    })

    await expect(manager.runTask('build-histogram')).rejects.toMatchObject({
      payload: {
        code: COMPUTE_ERROR_CODES.RUNTIME_BINDING_FAILED,
        message:
          'Compute runtime binding "histogram-region" contains an invalid texture region.',
        context: expect.objectContaining({
          taskId: 'build-histogram',
          bindingId: 'histogram-region',
          origin: [0.5, 0, 0],
          size: [16, 16, 1],
        }),
      },
    })

    expect(run).not.toHaveBeenCalled()
    expect(manager.state.activeBindingCount).toBe(0)
    expect(manager.state.activeRuntimeBindingCount).toBe(0)
  })

  it('rejects texture runtime bindings without storage-texture format metadata', async () => {
    const { manager } = createComputeManager('webgpu')
    const run = vi.fn()

    manager.registerResource({
      id: 'histogram',
      kind: 'storage-texture',
      textureExtent: [16, 16, 1],
    })
    manager.registerTask({
      id: 'build-histogram',
      resourceBindings: [
        {
          resourceId: 'histogram',
          access: 'read-write',
        },
      ],
      runtimeBindings: [
        {
          id: 'histogram-region',
          kind: 'texture-region',
          resourceId: 'histogram',
          origin: [0, 0, 0],
          size: [16, 16, 1],
        },
      ],
      run,
    })

    await expect(manager.runTask('build-histogram')).rejects.toMatchObject({
      payload: {
        code: COMPUTE_ERROR_CODES.RUNTIME_BINDING_FAILED,
        message:
          'Compute runtime binding "histogram-region" requires storage-texture format metadata.',
        context: expect.objectContaining({
          taskId: 'build-histogram',
          bindingId: 'histogram-region',
          resourceId: 'histogram',
          resourceKind: 'storage-texture',
        }),
      },
    })

    expect(run).not.toHaveBeenCalled()
    expect(manager.state.activeBindingCount).toBe(0)
    expect(manager.state.activeRuntimeBindingCount).toBe(0)
  })

  it('rejects texture runtime bindings with unsupported storage-texture format metadata', async () => {
    const { manager } = createComputeManager('webgpu')
    const run = vi.fn()

    manager.registerResource({
      id: 'histogram',
      kind: 'storage-texture',
      format: 'bgra8unorm',
      textureExtent: [16, 16, 1],
    })
    manager.registerTask({
      id: 'build-histogram',
      resourceBindings: [
        {
          resourceId: 'histogram',
          access: 'read-write',
        },
      ],
      runtimeBindings: [
        {
          id: 'histogram-region',
          kind: 'texture-region',
          resourceId: 'histogram',
          origin: [0, 0, 0],
          size: [16, 16, 1],
        },
      ],
      run,
    })

    await expect(manager.runTask('build-histogram')).rejects.toMatchObject({
      payload: {
        code: COMPUTE_ERROR_CODES.RUNTIME_BINDING_FAILED,
        message:
          'Compute runtime binding "histogram-region" references an unsupported storage-texture format metadata value.',
        context: expect.objectContaining({
          taskId: 'build-histogram',
          bindingId: 'histogram-region',
          resourceId: 'histogram',
          format: 'bgra8unorm',
        }),
      },
    })

    expect(run).not.toHaveBeenCalled()
    expect(manager.state.activeBindingCount).toBe(0)
    expect(manager.state.activeRuntimeBindingCount).toBe(0)
  })

  it('rejects texture runtime bindings without a valid storage-texture extent', async () => {
    const { manager } = createComputeManager('webgpu')
    const run = vi.fn()

    manager.registerResource({
      id: 'histogram',
      kind: 'storage-texture',
      format: 'rgba8unorm',
    })
    manager.registerTask({
      id: 'build-histogram',
      resourceBindings: [
        {
          resourceId: 'histogram',
          access: 'read-write',
        },
      ],
      runtimeBindings: [
        {
          id: 'histogram-region',
          kind: 'texture-region',
          resourceId: 'histogram',
          origin: [0, 0, 0],
          size: [16, 16, 1],
        },
      ],
      run,
    })

    await expect(manager.runTask('build-histogram')).rejects.toMatchObject({
      payload: {
        code: COMPUTE_ERROR_CODES.RUNTIME_BINDING_FAILED,
        message:
          'Compute runtime binding "histogram-region" requires a valid storage-texture extent.',
        context: expect.objectContaining({
          taskId: 'build-histogram',
          bindingId: 'histogram-region',
          resourceId: 'histogram',
          textureExtent: null,
        }),
      },
    })

    expect(run).not.toHaveBeenCalled()
    expect(manager.state.activeBindingCount).toBe(0)
    expect(manager.state.activeRuntimeBindingCount).toBe(0)
  })

  it('rejects texture runtime bindings that exceed the declared texture extent', async () => {
    const { manager } = createComputeManager('webgpu')
    const run = vi.fn()

    manager.registerResource({
      id: 'histogram',
      kind: 'storage-texture',
      format: 'rgba8unorm',
      textureExtent: [16, 16, 1],
    })
    manager.registerTask({
      id: 'build-histogram',
      resourceBindings: [
        {
          resourceId: 'histogram',
          access: 'read-write',
        },
      ],
      runtimeBindings: [
        {
          id: 'histogram-region',
          kind: 'texture-region',
          resourceId: 'histogram',
          origin: [8, 0, 0],
          size: [12, 16, 1],
        },
      ],
      run,
    })

    await expect(manager.runTask('build-histogram')).rejects.toMatchObject({
      payload: {
        code: COMPUTE_ERROR_CODES.RUNTIME_BINDING_FAILED,
        message:
          'Compute runtime binding "histogram-region" contains an invalid texture region.',
        context: expect.objectContaining({
          taskId: 'build-histogram',
          bindingId: 'histogram-region',
          origin: [8, 0, 0],
          size: [12, 16, 1],
          textureExtent: [16, 16, 1],
        }),
      },
    })

    expect(run).not.toHaveBeenCalled()
    expect(manager.state.activeBindingCount).toBe(0)
    expect(manager.state.activeRuntimeBindingCount).toBe(0)
  })

  it('rejects duplicated resource bindings within the same compute task', async () => {
    const { manager } = createComputeManager('webgpu')
    const run = vi.fn()

    manager.registerResource({
      id: 'particles',
      kind: 'storage-buffer',
      size: 2048,
    })
    manager.registerTask({
      id: 'simulate-particles',
      resourceBindings: [
        {
          resourceId: 'particles',
          access: 'read',
          alias: 'inputParticles',
        },
        {
          resourceId: 'particles',
          access: 'write',
          alias: 'outputParticles',
        },
      ],
      run,
    })

    await expect(manager.runTask('simulate-particles')).rejects.toMatchObject({
      payload: {
        code: COMPUTE_ERROR_CODES.TASK_BINDING_FAILED,
        message:
          'Compute task "simulate-particles" contains a duplicated resource binding for "particles".',
        context: expect.objectContaining({
          taskId: 'simulate-particles',
          resourceId: 'particles',
        }),
      },
    })

    expect(run).not.toHaveBeenCalled()
    expect(manager.state.activeBindingCount).toBe(0)
    expect(manager.state.activeRuntimeBindingCount).toBe(0)
  })

  it('rejects duplicated resource aliases within the same compute task', async () => {
    const { manager } = createComputeManager('webgpu')
    const run = vi.fn()

    manager.registerResource({
      id: 'positions',
      kind: 'storage-buffer',
      size: 2048,
    })
    manager.registerResource({
      id: 'velocities',
      kind: 'storage-buffer',
      size: 2048,
    })
    manager.registerTask({
      id: 'integrate-particles',
      resourceBindings: [
        {
          resourceId: 'positions',
          access: 'read-write',
          alias: 'particles',
        },
        {
          resourceId: 'velocities',
          access: 'read',
          alias: 'particles',
        },
      ],
      run,
    })

    await expect(manager.runTask('integrate-particles')).rejects.toMatchObject({
      payload: {
        code: COMPUTE_ERROR_CODES.TASK_BINDING_FAILED,
        message:
          'Compute task "integrate-particles" contains a duplicated resource alias "particles".',
        context: expect.objectContaining({
          taskId: 'integrate-particles',
          resourceId: 'velocities',
          alias: 'particles',
        }),
      },
    })

    expect(run).not.toHaveBeenCalled()
    expect(manager.state.activeBindingCount).toBe(0)
    expect(manager.state.activeRuntimeBindingCount).toBe(0)
  })

  it('rejects duplicated runtime binding aliases within the same compute task', async () => {
    const { manager } = createComputeManager('webgpu')
    const run = vi.fn()

    manager.registerResource({
      id: 'particles',
      kind: 'storage-buffer',
      size: 4096,
    })
    manager.registerTask({
      id: 'simulate-particles',
      resourceBindings: [
        {
          resourceId: 'particles',
          access: 'read-write',
          alias: 'particles',
        },
      ],
      runtimeBindings: [
        {
          id: 'positions-window',
          kind: 'buffer-range',
          resourceAlias: 'particles',
          alias: 'sharedWindow',
          byteOffset: 0,
          byteLength: 1024,
        },
        {
          id: 'velocities-window',
          kind: 'buffer-range',
          resourceAlias: 'particles',
          alias: 'sharedWindow',
          byteOffset: 1024,
          byteLength: 1024,
        },
      ],
      run,
    })

    await expect(manager.runTask('simulate-particles')).rejects.toMatchObject({
      payload: {
        code: COMPUTE_ERROR_CODES.RUNTIME_BINDING_FAILED,
        message:
          'Compute task "simulate-particles" contains a duplicated runtime binding alias "sharedWindow".',
        context: expect.objectContaining({
          taskId: 'simulate-particles',
          bindingId: 'velocities-window',
          alias: 'sharedWindow',
        }),
      },
    })

    expect(run).not.toHaveBeenCalled()
    expect(manager.state.activeBindingCount).toBe(0)
    expect(manager.state.activeRuntimeBindingCount).toBe(0)
  })
})
