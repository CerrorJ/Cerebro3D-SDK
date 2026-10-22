import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createBasicComputeProvider } from '../src/compute/BasicComputeProvider'
import { createWebGPUComputeProvider } from '../src/compute/WebGPUComputeProvider'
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

  function createScopedNativeLikeTask(workgroups: [number, number, number] = [1, 1, 1]) {
    const { manager } = createComputeManager('webgpu')
    const buffer = { destroy: vi.fn() }
    const pass = { setPipeline: vi.fn(), setBindGroup: vi.fn(), dispatchWorkgroups: vi.fn(), end: vi.fn() }
    const encoder = { beginComputePass: vi.fn(() => pass), finish: vi.fn(() => ({})) }
    const queue = { submit: vi.fn(), onSubmittedWorkDone: vi.fn(async () => undefined) }
    let scopeDepth = 0
    const device = {
      limits: { maxComputeWorkgroupsPerDimension: 65535 },
      createBuffer: vi.fn(() => buffer), createTexture: vi.fn(),
      createShaderModule: vi.fn(() => ({})), createComputePipeline: vi.fn(() => ({})),
      createCommandEncoder: vi.fn(() => encoder),
      pushErrorScope: vi.fn(() => { scopeDepth += 1 }),
      popErrorScope: vi.fn(() => { scopeDepth -= 1; return Promise.resolve(null) }), queue,
    }
    const run = vi.fn()
    manager.registerResource({ id: 'scoped-data', kind: 'storage-buffer', size: 16 })
    manager.registerTask({ id: 'scoped-task',
      provider: createWebGPUComputeProvider({ device, autoDispatch: true, errorScope: 'validation', awaitErrorScope: true }),
      dispatch: { shaderCode: '@compute @workgroup_size(1) fn main() {}', workgroups },
      resourceBindings: [{ resourceId: 'scoped-data', access: 'read-write' }], run,
    })
    return { manager, buffer, pass, encoder, queue, device, run, scopeDepth: () => scopeDepth }
  }

  it.each(['encoder', 'beginPass', 'pipeline', 'dispatch', 'end', 'finish', 'submit', 'queueWait'] as const)(
    'pops its GPU error scope after a synchronous %s failure and can run the next task', async (stage) => {
      const fixture = createScopedNativeLikeTask()
      const target = {
        encoder: fixture.device.createCommandEncoder, beginPass: fixture.encoder.beginComputePass,
        pipeline: fixture.pass.setPipeline, dispatch: fixture.pass.dispatchWorkgroups,
        end: fixture.pass.end, finish: fixture.encoder.finish, submit: fixture.queue.submit,
        queueWait: fixture.queue.onSubmittedWorkDone,
      }[stage]
      const cause = new Error(`Native ${stage} failure`)
      target.mockImplementationOnce(() => { throw cause })
      await expect(fixture.manager.runTask('scoped-task')).rejects.toMatchObject({ payload: { cause } })
      expect(fixture.scopeDepth()).toBe(0)
      expect(fixture.device.pushErrorScope).toHaveBeenCalledTimes(1)
      expect(fixture.device.popErrorScope).toHaveBeenCalledTimes(1)
      expect(fixture.buffer.destroy).toHaveBeenCalledTimes(1)
      expect(fixture.manager.state.activeBindingCount).toBe(0)
      await fixture.manager.runTask('scoped-task')
      expect(fixture.scopeDepth()).toBe(0)
      expect(fixture.device.popErrorScope).toHaveBeenCalledTimes(2)
      expect(fixture.run).toHaveBeenCalledTimes(1)
    }
  )

  it.each(['throw', 'reject'] as const)('retains the command error if popErrorScope also %ss', async (mode) => {
    const fixture = createScopedNativeLikeTask()
    const commandCause = new Error('encode failed')
    fixture.pass.dispatchWorkgroups.mockImplementationOnce(() => { throw commandCause })
    fixture.device.popErrorScope.mockImplementationOnce(() => {
      if (mode === 'throw') throw new Error('pop failed')
      return Promise.reject(new Error('pop rejected'))
    })
    await expect(fixture.manager.runTask('scoped-task')).rejects.toMatchObject({ payload: { cause: commandCause } })
    expect(fixture.device.popErrorScope).toHaveBeenCalledTimes(1)
  })

  it('rejects workgroups above the native device limit before pushing a scope or encoding', async () => {
    const fixture = createScopedNativeLikeTask([65536, 1, 1])
    await expect(fixture.manager.runTask('scoped-task')).rejects.toMatchObject({
      payload: { cause: expect.objectContaining({ message: expect.stringContaining('device limit 65535') }) },
    })
    expect(fixture.device.createCommandEncoder).not.toHaveBeenCalled()
    expect(fixture.device.pushErrorScope).not.toHaveBeenCalled()
    expect(fixture.buffer.destroy).toHaveBeenCalledTimes(1)
  })

  it.each([2 ** 32, Number.MAX_SAFE_INTEGER, Infinity, NaN, 0, -1, 1.5])(
    'rejects out-of-range workgroup count %s before acquiring native resources', async (count) => {
      const fixture = createScopedNativeLikeTask([count, 1, 1])
      await expect(fixture.manager.runTask('scoped-task')).rejects.toMatchObject({
        payload: { code: COMPUTE_ERROR_CODES.TASK_BINDING_FAILED },
      })
      expect(fixture.device.createBuffer).not.toHaveBeenCalled()
      expect(fixture.run).not.toHaveBeenCalled()
    }
  )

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
          providerAttached: false,
          status: 'idle',
          runCount: 0,
          lastStartedAt: null,
          lastCompletedAt: null,
          lastDurationMs: null,
          lastErrorMessage: null,
          dispatch: null,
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
          dispatches: [],
          lastDispatchResult: null,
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
      dispatch: null,
      dispatches: [],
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

  it('drives compute provider resource, runtime view, and dispatch lifecycle', async () => {
    const { manager } = createComputeManager('webgpu')
    const provider = {
      createResource: vi.fn(async () => undefined),
      destroyResource: vi.fn(async () => undefined),
      createRuntimeView: vi.fn(async () => undefined),
      disposeRuntimeView: vi.fn(async () => undefined),
      dispatchTask: vi.fn(async () => undefined),
    }
    const run = vi.fn(async () => undefined)

    manager.registerResource({
      id: 'particles',
      label: 'Particles',
      kind: 'storage-buffer',
      size: 4096,
      bufferAlignment: 256,
    })
    manager.registerTask({
      id: 'simulate-particles',
      provider,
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
          byteLength: 2048,
        },
      ],
      run,
    })

    await expect(manager.runTask('simulate-particles')).resolves.toBeUndefined()

    const resource = expect.objectContaining({
      resourceId: 'particles',
      resourceLabel: 'Particles',
      resourceKind: 'storage-buffer',
      access: 'read-write',
      alias: 'particles',
      size: 4096,
      bufferAlignment: 256,
    })
    const runtimeBinding = expect.objectContaining({
      id: 'particle-window',
      kind: 'buffer-range',
      resourceId: 'particles',
      resourceAlias: 'particles',
      byteOffset: 0,
      byteLength: 2048,
      bufferAlignment: 256,
    })

    expect(provider.createResource).toHaveBeenCalledWith({
      backend: 'webgpu',
      taskId: 'simulate-particles',
      attempt: 1,
      resource,
    })
    expect(provider.createRuntimeView).toHaveBeenCalledWith({
      backend: 'webgpu',
      taskId: 'simulate-particles',
      attempt: 1,
      resourceBindings: [resource],
      runtimeBindings: [runtimeBinding],
      runtimeBinding,
    })
    expect(provider.dispatchTask).toHaveBeenCalledWith({
      backend: 'webgpu',
      taskId: 'simulate-particles',
      attempt: 1,
      dispatch: null,
      dispatches: [],
      resourceBindings: [resource],
      runtimeBindings: [runtimeBinding],
    })
    expect(run).toHaveBeenCalledWith({
      backend: 'webgpu',
      attempt: 1,
      dispatch: null,
      dispatches: [],
      resourceBindings: [resource],
      runtimeBindings: [runtimeBinding],
    })
    expect(provider.disposeRuntimeView).toHaveBeenCalledWith({
      backend: 'webgpu',
      taskId: 'simulate-particles',
      attempt: 1,
      resourceBindings: [resource],
      runtimeBindings: [runtimeBinding],
      runtimeBinding,
    })
    expect(provider.destroyResource).toHaveBeenCalledWith({
      backend: 'webgpu',
      taskId: 'simulate-particles',
      attempt: 1,
      resource,
    })
    expect(manager.state).toMatchObject({
      runningTaskCount: 0,
      activeBindingCount: 0,
      activeRuntimeBindingCount: 0,
    })
    expect(manager.state.tasks[0]).toMatchObject({
      id: 'simulate-particles',
      providerAttached: true,
      status: 'completed',
    })
  })

  it('runs compute tasks through the basic compute provider', async () => {
    const { manager } = createComputeManager('webgpu')
    const dispatch = vi.fn(async () => undefined)
    const run = vi.fn(async () => undefined)

    manager.registerResource({
      id: 'particles',
      kind: 'storage-buffer',
      size: 4096,
    })
    manager.registerTask({
      id: 'simulate-particles',
      provider: createBasicComputeProvider({
        dispatch,
      }),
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
          byteLength: 1024,
        },
      ],
      run,
    })

    await expect(manager.runTask('simulate-particles')).resolves.toBeUndefined()

    expect(dispatch).toHaveBeenCalledWith(
      expect.objectContaining({
        taskId: 'simulate-particles',
        resourceBindings: [
          expect.objectContaining({
            resourceId: 'particles',
            alias: 'particles',
          }),
        ],
        runtimeBindings: [
          expect.objectContaining({
            id: 'particle-window',
            resourceId: 'particles',
            byteOffset: 0,
            byteLength: 1024,
          }),
        ],
      })
    )
    expect(run).toHaveBeenCalledOnce()
    expect(manager.state.tasks[0]).toMatchObject({
      id: 'simulate-particles',
      providerAttached: true,
      status: 'completed',
      lastDispatchResult: {
        status: 'completed',
        label: 'basic-compute-dispatch',
        metrics: {
          resourceCount: 1,
          runtimeBindingCount: 1,
          dispatchCount: 0,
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
        },
        messages: [],
        attempt: 1,
        backend: 'webgpu',
      },
    })
  })

  it('records compute provider dispatch results on task snapshots', async () => {
    const { manager } = createComputeManager('webgpu')
    const provider = {
      dispatchTask: vi.fn(async () => ({
        status: 'completed' as const,
        label: '  Particle Dispatch  ',
        metrics: {
          resourceCount: 1,
          runtimeBindingCount: 1,
          dispatchCount: null,
          bindGroupCount: 2,
          createdPipelineCount: 1,
          reusedPipelineCount: 0,
          createdBindGroupLayoutCount: 1,
          reusedBindGroupLayoutCount: 1,
          createdBindGroupCount: 2,
          reusedBindGroupCount: 0,
          gpuErrorCount: 0,
          workgroupCount: [4, 2, 1] as [number, number, number],
          submittedCommandBufferCount: 1,
          durationMs: 0.75,
        },
        messages: [' dispatched ', ''],
      })),
    }
    const run = vi.fn(async () => undefined)

    manager.registerResource({
      id: 'particles',
      kind: 'storage-buffer',
      size: 4096,
    })
    manager.registerTask({
      id: 'simulate-particles',
      provider,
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
          byteLength: 1024,
        },
      ],
      run,
    })

    await expect(manager.runTask('simulate-particles')).resolves.toBeUndefined()

    expect(manager.state.tasks[0]).toMatchObject({
      id: 'simulate-particles',
      status: 'completed',
      lastDispatchResult: {
        status: 'completed',
        label: 'Particle Dispatch',
        metrics: {
          resourceCount: 1,
          runtimeBindingCount: 1,
          dispatchCount: null,
          bindGroupCount: 2,
          createdPipelineCount: 1,
          reusedPipelineCount: 0,
          createdBindGroupLayoutCount: 1,
          reusedBindGroupLayoutCount: 1,
          createdBindGroupCount: 2,
          reusedBindGroupCount: 0,
          gpuErrorCount: 0,
          workgroupCount: [4, 2, 1],
          submittedCommandBufferCount: 1,
          durationMs: 0.75,
        },
        messages: ['dispatched'],
        attempt: 1,
        backend: 'webgpu',
      },
    })
  })

  it('rejects invalid compute provider dispatch results', async () => {
    const { manager } = createComputeManager('webgpu')

    manager.registerResource({
      id: 'particles',
      kind: 'storage-buffer',
      size: 4096,
    })
    manager.registerTask({
      id: 'simulate-particles',
      provider: {
        dispatchTask: vi.fn(async () => ({
          metrics: {
            resourceCount: -1,
          },
        })),
      },
      resourceBindings: [
        {
          resourceId: 'particles',
          access: 'read-write',
        },
      ],
      run: vi.fn(async () => undefined),
    })

    await expect(manager.runTask('simulate-particles')).rejects.toMatchObject({
      payload: {
        code: COMPUTE_ERROR_CODES.TASK_FAILED,
        message:
          'Compute provider dispatch result for task "simulate-particles" contains an invalid metric "resourceCount".',
        context: expect.objectContaining({
          taskId: 'simulate-particles',
          backend: 'webgpu',
          attempt: 1,
          field: 'resourceCount',
        }),
      },
    })
  })

  it('maps compute resources and runtime views through the WebGPU compute provider', async () => {
    const { manager } = createComputeManager('webgpu')
    const buffer = {
      destroy: vi.fn(),
    }
    const textureView = {}
    const texture = {
      createView: vi.fn(() => textureView),
      destroy: vi.fn(),
    }
    const device = {
      createBuffer: vi.fn(() => buffer),
      createTexture: vi.fn(() => texture),
    }
    const dispatch = vi.fn(async () => undefined)
    const run = vi.fn(async () => undefined)

    manager.registerResource({
      id: 'particles',
      label: 'Particles',
      kind: 'storage-buffer',
      size: 4096,
      bufferAlignment: 256,
    })
    manager.registerResource({
      id: 'histogram',
      label: 'Histogram',
      kind: 'storage-texture',
      format: 'rgba8unorm',
      textureExtent: [16, 16, 1],
    })
    manager.registerTask({
      id: 'simulate-particles',
      provider: createWebGPUComputeProvider({
        device,
        storageBufferUsage: 128,
        storageTextureUsage: 8,
        dispatch,
      }),
      resourceBindings: [
        {
          resourceId: 'particles',
          access: 'read-write',
          alias: 'particles',
        },
        {
          resourceId: 'histogram',
          access: 'write',
          alias: 'histogram',
        },
      ],
      runtimeBindings: [
        {
          id: 'particle-window',
          kind: 'buffer-range',
          resourceAlias: 'particles',
          byteOffset: 0,
          byteLength: 2048,
        },
        {
          id: 'histogram-region',
          kind: 'texture-region',
          resourceAlias: 'histogram',
          origin: [0, 0, 0],
          size: [16, 16, 1],
        },
      ],
      run,
    })

    await expect(manager.runTask('simulate-particles')).resolves.toBeUndefined()

    expect(device.createBuffer).toHaveBeenCalledWith({
      label: 'Particles',
      size: 4096,
      usage: 128,
    })
    expect(device.createTexture).toHaveBeenCalledWith({
      label: 'Histogram',
      size: [16, 16, 1],
      format: 'rgba8unorm',
      usage: 8,
    })
    expect(dispatch).toHaveBeenCalledWith(
      expect.objectContaining({
        taskId: 'simulate-particles',
        runtimeBindings: [
          expect.objectContaining({
            id: 'particle-window',
          }),
          expect.objectContaining({
            id: 'histogram-region',
          }),
        ],
      }),
      expect.objectContaining({
        dispatch: null,
        resources: [
          expect.objectContaining({
            resource: expect.objectContaining({
              resourceId: 'particles',
            }),
            handle: buffer,
          }),
          expect.objectContaining({
            resource: expect.objectContaining({
              resourceId: 'histogram',
            }),
            handle: texture,
          }),
        ],
        runtimeViews: [
          expect.objectContaining({
            runtimeBinding: expect.objectContaining({
              id: 'particle-window',
            }),
            resource: expect.objectContaining({
              handle: buffer,
            }),
          }),
          expect.objectContaining({
            runtimeBinding: expect.objectContaining({
              id: 'histogram-region',
            }),
            resource: expect.objectContaining({
              handle: texture,
            }),
          }),
        ],
        shaderModule: null,
        pipeline: null,
        bindGroupLayout: null,
        bindGroup: null,
      })
    )
    expect(run).toHaveBeenCalledOnce()
    expect(buffer.destroy).toHaveBeenCalledOnce()
    expect(texture.destroy).toHaveBeenCalledOnce()
    expect(manager.state.tasks[0]).toMatchObject({
      id: 'simulate-particles',
      providerAttached: true,
      status: 'completed',
    })
  })

  it('creates WebGPU shader module and compute pipeline from dispatch metadata', async () => {
    const { manager } = createComputeManager('webgpu')
    const buffer = {
      destroy: vi.fn(),
    }
    const shaderModule = {}
    const pipeline = {}
    const device = {
      createBuffer: vi.fn(() => buffer),
      createTexture: vi.fn(),
      createShaderModule: vi.fn(() => shaderModule),
      createComputePipeline: vi.fn(() => pipeline),
    }
    const dispatch = vi.fn(async () => undefined)
    const run = vi.fn(async () => undefined)

    manager.registerResource({
      id: 'particles',
      kind: 'storage-buffer',
      size: 4096,
    })
    manager.registerTask({
      id: 'simulate-particles',
      provider: createWebGPUComputeProvider({
        device,
        dispatch,
      }),
      dispatch: {
        label: 'Particle Integrate',
        shaderCode: '@compute @workgroup_size(64) fn main() {}',
        entryPoint: 'main',
        workgroups: [4, 1, 1],
      },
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
          byteLength: 1024,
        },
      ],
      run,
    })

    await expect(manager.runTask('simulate-particles')).resolves.toBeUndefined()

    expect(device.createShaderModule).toHaveBeenCalledWith({
      label: 'Particle Integrate',
      code: '@compute @workgroup_size(64) fn main() {}',
    })
    expect(device.createComputePipeline).toHaveBeenCalledWith({
      label: 'Particle Integrate',
      compute: {
        module: shaderModule,
        entryPoint: 'main',
      },
    })
    expect(dispatch).toHaveBeenCalledWith(
      expect.objectContaining({
        taskId: 'simulate-particles',
        dispatch: {
          label: 'Particle Integrate',
          shaderCode: '@compute @workgroup_size(64) fn main() {}',
          entryPoint: 'main',
          workgroups: [4, 1, 1],
          bindings: [],
        },
      }),
      expect.objectContaining({
        dispatch: {
          label: 'Particle Integrate',
          shaderCode: '@compute @workgroup_size(64) fn main() {}',
          entryPoint: 'main',
          workgroups: [4, 1, 1],
          bindings: [],
        },
        shaderModule,
        pipeline,
        bindGroupLayout: null,
        bindGroup: null,
      })
    )
    expect(run).toHaveBeenCalledWith(
      expect.objectContaining({
        dispatch: {
          label: 'Particle Integrate',
          shaderCode: '@compute @workgroup_size(64) fn main() {}',
          entryPoint: 'main',
          workgroups: [4, 1, 1],
          bindings: [],
        },
      })
    )
    expect(manager.state.tasks[0]).toMatchObject({
      id: 'simulate-particles',
      dispatch: {
        label: 'Particle Integrate',
        shaderCode: '@compute @workgroup_size(64) fn main() {}',
        entryPoint: 'main',
        workgroups: [4, 1, 1],
        bindings: [],
      },
      status: 'completed',
    })
  })

  it('creates WebGPU bind group layout and bind group from dispatch bindings', async () => {
    const { manager } = createComputeManager('webgpu')
    const buffer = {
      destroy: vi.fn(),
    }
    const textureView = {}
    const texture = {
      createView: vi.fn(() => textureView),
      destroy: vi.fn(),
    }
    const shaderModule = {}
    const pipeline = {}
    const bindGroupLayout = {}
    const bindGroup = {}
    const device = {
      createBuffer: vi.fn(() => buffer),
      createTexture: vi.fn(() => texture),
      createShaderModule: vi.fn(() => shaderModule),
      createComputePipeline: vi.fn(() => pipeline),
      createBindGroupLayout: vi.fn(() => bindGroupLayout),
      createBindGroup: vi.fn(() => bindGroup),
    }
    const dispatch = vi.fn(async () => undefined)
    const run = vi.fn(async () => undefined)

    manager.registerResource({
      id: 'particles',
      kind: 'storage-buffer',
      size: 4096,
    })
    manager.registerResource({
      id: 'histogram',
      kind: 'storage-texture',
      format: 'rgba8unorm',
      textureExtent: [16, 16, 1],
    })
    manager.registerTask({
      id: 'simulate-particles',
      provider: createWebGPUComputeProvider({
        device,
        dispatch,
      }),
      dispatch: {
        shaderCode: '@compute @workgroup_size(64) fn main() {}',
        bindings: [
          {
            runtimeBindingId: 'particle-window',
            binding: 0,
          },
          {
            runtimeBindingId: 'histogram-region',
            binding: 1,
            visibility: 4,
          },
        ],
      },
      resourceBindings: [
        {
          resourceId: 'particles',
          access: 'read-write',
          alias: 'particles',
        },
        {
          resourceId: 'histogram',
          access: 'write',
          alias: 'histogram',
        },
      ],
      runtimeBindings: [
        {
          id: 'particle-window',
          kind: 'buffer-range',
          resourceAlias: 'particles',
          byteOffset: 0,
          byteLength: 2048,
        },
        {
          id: 'histogram-region',
          kind: 'texture-region',
          resourceAlias: 'histogram',
          origin: [0, 0, 0],
          size: [16, 16, 1],
        },
      ],
      run,
    })

    await expect(manager.runTask('simulate-particles')).resolves.toBeUndefined()

    expect(texture.createView).toHaveBeenCalledWith({
      label: 'histogram-region',
      format: 'rgba8unorm',
      dimension: '2d',
      baseMipLevel: 0,
      mipLevelCount: 1,
      baseArrayLayer: 0,
      arrayLayerCount: 1,
    })
    expect(device.createBindGroupLayout).toHaveBeenCalledWith({
      label: undefined,
      entries: [
        {
          binding: 0,
          visibility: 4,
          buffer: {
            type: 'storage',
          },
        },
        {
          binding: 1,
          visibility: 4,
          storageTexture: {
            access: 'write-only',
            format: 'rgba8unorm',
          },
        },
      ],
    })
    expect(device.createBindGroup).toHaveBeenCalledWith({
      label: undefined,
      layout: bindGroupLayout,
      entries: [
        {
          binding: 0,
          resource: {
            buffer,
            offset: 0,
            size: 2048,
          },
        },
        {
          binding: 1,
          resource: textureView,
        },
      ],
    })
    expect(dispatch).toHaveBeenCalledWith(
      expect.objectContaining({
        dispatch: expect.objectContaining({
          bindings: [
            {
              runtimeBindingId: 'particle-window',
              group: 0,
              binding: 0,
              visibility: null,
            },
            {
              runtimeBindingId: 'histogram-region',
              group: 0,
              binding: 1,
              visibility: 4,
            },
          ],
        }),
      }),
      expect.objectContaining({
        bindGroupLayout,
        bindGroup,
      })
    )
    expect(run).toHaveBeenCalledOnce()
    expect(manager.state.tasks[0]).toMatchObject({
      id: 'simulate-particles',
      status: 'completed',
      lastDispatchResult: expect.objectContaining({
        status: 'deferred',
        label: 'webgpu-compute-dispatch',
        metrics: expect.objectContaining({
          bindGroupCount: 1,
          workgroupCount: [1, 1, 1],
          submittedCommandBufferCount: 0,
        }),
      }),
    })
  })

  it('falls back to texture handles for WebGPU bind groups when createView is unavailable', async () => {
    const { manager } = createComputeManager('webgpu')
    const texture = {
      destroy: vi.fn(),
    }
    const shaderModule = {}
    const pipeline = {}
    const bindGroupLayout = {}
    const bindGroup = {}
    const device = {
      createBuffer: vi.fn(),
      createTexture: vi.fn(() => texture),
      createShaderModule: vi.fn(() => shaderModule),
      createComputePipeline: vi.fn(() => pipeline),
      createBindGroupLayout: vi.fn(() => bindGroupLayout),
      createBindGroup: vi.fn(() => bindGroup),
    }
    const run = vi.fn(async () => undefined)

    manager.registerResource({
      id: 'histogram',
      kind: 'storage-texture',
      format: 'rgba8unorm',
      textureExtent: [16, 16, 1],
    })
    manager.registerTask({
      id: 'build-histogram',
      provider: createWebGPUComputeProvider({
        device,
      }),
      dispatch: {
        shaderCode: '@compute @workgroup_size(8, 8) fn main() {}',
        bindings: [
          {
            runtimeBindingId: 'histogram-region',
            binding: 0,
          },
        ],
      },
      resourceBindings: [
        {
          resourceId: 'histogram',
          access: 'write',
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

    await expect(manager.runTask('build-histogram')).resolves.toBeUndefined()

    expect(device.createBindGroup).toHaveBeenCalledWith({
      label: undefined,
      layout: bindGroupLayout,
      entries: [
        {
          binding: 0,
          resource: texture,
        },
      ],
    })
    expect(run).toHaveBeenCalledOnce()
  })

  it('can auto-dispatch WebGPU compute workgroups through a command encoder', async () => {
    const { manager } = createComputeManager('webgpu')
    const buffer = {
      destroy: vi.fn(),
    }
    const shaderModule = {}
    const pipeline = {}
    const bindGroupLayout = {}
    const bindGroup = {}
    const commandBuffer = {}
    const computePass = {
      setPipeline: vi.fn(),
      setBindGroup: vi.fn(),
      dispatchWorkgroups: vi.fn(),
      end: vi.fn(),
    }
    const commandEncoder = {
      beginComputePass: vi.fn(() => computePass),
      finish: vi.fn(() => commandBuffer),
    }
    const queue = {
      submit: vi.fn(),
    }
    const device = {
      createBuffer: vi.fn(() => buffer),
      createTexture: vi.fn(),
      createShaderModule: vi.fn(() => shaderModule),
      createComputePipeline: vi.fn(() => pipeline),
      createBindGroupLayout: vi.fn(() => bindGroupLayout),
      createBindGroup: vi.fn(() => bindGroup),
      createCommandEncoder: vi.fn(() => commandEncoder),
      queue,
    }
    const dispatch = vi.fn(async () => undefined)
    const run = vi.fn(async () => undefined)

    manager.registerResource({
      id: 'particles',
      kind: 'storage-buffer',
      size: 4096,
    })
    manager.registerTask({
      id: 'simulate-particles',
      provider: createWebGPUComputeProvider({
        device,
        autoDispatch: true,
        dispatch,
      }),
      dispatch: {
        label: 'Particle Integrate',
        shaderCode: '@compute @workgroup_size(64) fn main() {}',
        workgroups: [4, 2, 1],
        bindings: [
          {
            runtimeBindingId: 'particle-window',
            binding: 0,
          },
        ],
      },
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
          byteLength: 1024,
        },
      ],
      run,
    })

    await expect(manager.runTask('simulate-particles')).resolves.toBeUndefined()

    expect(device.createCommandEncoder).toHaveBeenCalledWith({
      label: 'Particle Integrate',
    })
    // Native GPUDevice methods reject detached invocations even though simple mocks allow them.
    expect(device.createBindGroupLayout.mock.contexts[0]).toBe(device)
    expect(device.createBindGroup.mock.contexts[0]).toBe(device)
    expect(commandEncoder.beginComputePass).toHaveBeenCalledWith({
      label: 'Particle Integrate',
    })
    expect(computePass.setPipeline).toHaveBeenCalledWith(pipeline)
    expect(computePass.setBindGroup).toHaveBeenCalledWith(0, bindGroup)
    expect(computePass.dispatchWorkgroups).toHaveBeenCalledWith(4, 2, 1)
    expect(computePass.end).toHaveBeenCalledOnce()
    expect(commandEncoder.finish).toHaveBeenCalledOnce()
    expect(queue.submit).toHaveBeenCalledWith([commandBuffer])
    expect(dispatch).toHaveBeenCalledWith(
      expect.objectContaining({
        taskId: 'simulate-particles',
      }),
      expect.objectContaining({
        commandEncoder,
        computePass,
        commandBuffer,
        bindGroup,
        pipeline,
      })
    )
    expect(run).toHaveBeenCalledOnce()
    expect(manager.state.tasks[0]).toMatchObject({
      id: 'simulate-particles',
      status: 'completed',
      lastDispatchResult: expect.objectContaining({
        status: 'completed',
        label: 'Particle Integrate',
        metrics: expect.objectContaining({
          bindGroupCount: 1,
          workgroupCount: [4, 2, 1],
          submittedCommandBufferCount: 1,
        }),
      }),
    })
  })

  it('can auto-dispatch multiple WebGPU compute passes from one task', async () => {
    const { manager } = createComputeManager('webgpu')
    const buffer = {
      destroy: vi.fn(),
    }
    const shaderModuleA = {}
    const shaderModuleB = {}
    const pipelineA = {}
    const pipelineB = {}
    const commandBufferA = {}
    const commandBufferB = {}
    const computePassA = {
      setPipeline: vi.fn(),
      setBindGroup: vi.fn(),
      dispatchWorkgroups: vi.fn(),
      end: vi.fn(),
    }
    const computePassB = {
      setPipeline: vi.fn(),
      setBindGroup: vi.fn(),
      dispatchWorkgroups: vi.fn(),
      end: vi.fn(),
    }
    const commandEncoderA = {
      beginComputePass: vi.fn(() => computePassA),
      finish: vi.fn(() => commandBufferA),
    }
    const commandEncoderB = {
      beginComputePass: vi.fn(() => computePassB),
      finish: vi.fn(() => commandBufferB),
    }
    const queue = {
      submit: vi.fn(),
    }
    const device = {
      createBuffer: vi.fn(() => buffer),
      createTexture: vi.fn(),
      createShaderModule: vi.fn().mockReturnValueOnce(shaderModuleA).mockReturnValueOnce(shaderModuleB),
      createComputePipeline: vi.fn().mockReturnValueOnce(pipelineA).mockReturnValueOnce(pipelineB),
      createCommandEncoder: vi.fn().mockReturnValueOnce(commandEncoderA).mockReturnValueOnce(commandEncoderB),
      queue,
    }
    const dispatch = vi.fn(async () => undefined)
    const run = vi.fn(async () => undefined)

    manager.registerResource({
      id: 'particles',
      kind: 'storage-buffer',
      size: 4096,
    })
    manager.registerTask({
      id: 'simulate-particles',
      provider: createWebGPUComputeProvider({
        device,
        autoDispatch: true,
        dispatch,
      }),
      dispatches: [
        {
          label: 'Particle Integrate',
          shaderCode: '@compute @workgroup_size(64) fn integrate() {}',
          entryPoint: 'integrate',
          workgroups: [4, 1, 1],
        },
        {
          label: 'Particle Constrain',
          shaderCode: '@compute @workgroup_size(64) fn constrain() {}',
          entryPoint: 'constrain',
          workgroups: [2, 1, 1],
        },
      ],
      resourceBindings: [
        {
          resourceId: 'particles',
          access: 'read-write',
        },
      ],
      run,
    })

    await expect(manager.runTask('simulate-particles')).resolves.toBeUndefined()

    expect(device.createShaderModule).toHaveBeenNthCalledWith(1, {
      label: 'Particle Integrate',
      code: '@compute @workgroup_size(64) fn integrate() {}',
    })
    expect(device.createShaderModule).toHaveBeenNthCalledWith(2, {
      label: 'Particle Constrain',
      code: '@compute @workgroup_size(64) fn constrain() {}',
    })
    expect(computePassA.setPipeline).toHaveBeenCalledWith(pipelineA)
    expect(computePassB.setPipeline).toHaveBeenCalledWith(pipelineB)
    expect(computePassA.dispatchWorkgroups).toHaveBeenCalledWith(4, 1, 1)
    expect(computePassB.dispatchWorkgroups).toHaveBeenCalledWith(2, 1, 1)
    expect(queue.submit).toHaveBeenNthCalledWith(1, [commandBufferA])
    expect(queue.submit).toHaveBeenNthCalledWith(2, [commandBufferB])
    expect(dispatch).toHaveBeenCalledWith(
      expect.objectContaining({
        dispatch: null,
        dispatches: [
          expect.objectContaining({
            label: 'Particle Integrate',
            workgroups: [4, 1, 1],
          }),
          expect.objectContaining({
            label: 'Particle Constrain',
            workgroups: [2, 1, 1],
          }),
        ],
      }),
      expect.objectContaining({
        dispatch: null,
        dispatches: [
          expect.objectContaining({ label: 'Particle Integrate' }),
          expect.objectContaining({ label: 'Particle Constrain' }),
        ],
        commandBuffer: commandBufferB,
        commandBuffers: [commandBufferA, commandBufferB],
        dispatchRuntimes: [
          expect.objectContaining({ pipeline: pipelineA }),
          expect.objectContaining({ pipeline: pipelineB }),
        ],
      })
    )
    expect(run).toHaveBeenCalledWith(
      expect.objectContaining({
        dispatch: null,
        dispatches: [
          expect.objectContaining({ label: 'Particle Integrate' }),
          expect.objectContaining({ label: 'Particle Constrain' }),
        ],
      })
    )
    expect(manager.state.tasks[0]).toMatchObject({
      id: 'simulate-particles',
      status: 'completed',
      dispatch: null,
      dispatches: [
        expect.objectContaining({ label: 'Particle Integrate' }),
        expect.objectContaining({ label: 'Particle Constrain' }),
      ],
      lastDispatchResult: expect.objectContaining({
        status: 'completed',
        label: 'webgpu-compute-dispatch',
        metrics: expect.objectContaining({
          dispatchCount: 2,
          bindGroupCount: 0,
          submittedCommandBufferCount: 2,
        }),
      }),
    })
  })

  it('reports WebGPU compute pipeline and bind group reuse metrics', async () => {
    const { manager } = createComputeManager('webgpu')
    const buffer = {
      destroy: vi.fn(),
    }
    const shaderModule = {}
    const pipelineLayout = {}
    const pipeline = {}
    const bindGroupLayout = {}
    const bindGroup = {}
    const commandBufferA = {}
    const commandBufferB = {}
    const computePassA = {
      setPipeline: vi.fn(),
      setBindGroup: vi.fn(),
      dispatchWorkgroups: vi.fn(),
      end: vi.fn(),
    }
    const computePassB = {
      setPipeline: vi.fn(),
      setBindGroup: vi.fn(),
      dispatchWorkgroups: vi.fn(),
      end: vi.fn(),
    }
    const commandEncoderA = {
      beginComputePass: vi.fn(() => computePassA),
      finish: vi.fn(() => commandBufferA),
    }
    const commandEncoderB = {
      beginComputePass: vi.fn(() => computePassB),
      finish: vi.fn(() => commandBufferB),
    }
    const queue = {
      submit: vi.fn(),
    }
    const device = {
      createBuffer: vi.fn(() => buffer),
      createTexture: vi.fn(),
      createShaderModule: vi.fn(() => shaderModule),
      createPipelineLayout: vi.fn(() => pipelineLayout),
      createComputePipeline: vi.fn(() => pipeline),
      createBindGroupLayout: vi.fn(() => bindGroupLayout),
      createBindGroup: vi.fn(() => bindGroup),
      createCommandEncoder: vi
        .fn()
        .mockReturnValueOnce(commandEncoderA)
        .mockReturnValueOnce(commandEncoderB),
      queue,
    }
    const dispatch = vi.fn(async () => undefined)
    const run = vi.fn(async () => undefined)

    manager.registerResource({
      id: 'particles',
      kind: 'storage-buffer',
      size: 4096,
    })
    manager.registerTask({
      id: 'simulate-particles',
      provider: createWebGPUComputeProvider({
        device,
        autoDispatch: true,
        reusePipelines: true,
        reuseBindGroupLayouts: true,
        reuseBindGroups: true,
        dispatch,
      }),
      dispatches: [
        {
          label: 'Particle Integrate',
          shaderCode: '@compute @workgroup_size(64) fn main() {}',
          workgroups: [4, 1, 1],
          bindings: [
            {
              runtimeBindingId: 'particle-window',
              binding: 0,
            },
          ],
        },
        {
          label: 'Particle Integrate Reuse',
          shaderCode: '@compute @workgroup_size(64) fn main() {}',
          workgroups: [2, 1, 1],
          bindings: [
            {
              runtimeBindingId: 'particle-window',
              binding: 0,
            },
          ],
        },
      ],
      resourceBindings: [
        {
          resourceId: 'particles',
          access: 'read-write',
        },
      ],
      runtimeBindings: [
        {
          id: 'particle-window',
          kind: 'buffer-range',
          resourceId: 'particles',
          byteOffset: 0,
          byteLength: 1024,
        },
      ],
      run,
    })

    await expect(manager.runTask('simulate-particles')).resolves.toBeUndefined()

    expect(device.createShaderModule).toHaveBeenCalledOnce()
    expect(device.createComputePipeline).toHaveBeenCalledOnce()
    expect(device.createPipelineLayout).toHaveBeenCalledOnce()
    expect(device.createBindGroupLayout).toHaveBeenCalledOnce()
    expect(device.createBindGroup).toHaveBeenCalledOnce()
    expect(computePassA.setPipeline).toHaveBeenCalledWith(pipeline)
    expect(computePassB.setPipeline).toHaveBeenCalledWith(pipeline)
    expect(computePassA.setBindGroup).toHaveBeenCalledWith(0, bindGroup)
    expect(computePassB.setBindGroup).toHaveBeenCalledWith(0, bindGroup)
    expect(dispatch).toHaveBeenCalledWith(
      expect.objectContaining({
        taskId: 'simulate-particles',
      }),
      expect.objectContaining({
        dispatchRuntimes: [
          expect.objectContaining({
            pipeline,
            pipelineReused: false,
            bindGroupLayoutReuseCount: 0,
            bindGroupReuseCount: 0,
          }),
          expect.objectContaining({
            pipeline,
            pipelineReused: true,
            bindGroupLayoutReuseCount: 1,
            bindGroupReuseCount: 1,
          }),
        ],
        metrics: expect.objectContaining({
          createdPipelineCount: 1,
          reusedPipelineCount: 1,
          createdBindGroupLayoutCount: 1,
          reusedBindGroupLayoutCount: 1,
          createdBindGroupCount: 1,
          reusedBindGroupCount: 1,
        }),
      })
    )
    expect(manager.state.tasks[0]).toMatchObject({
      lastDispatchResult: expect.objectContaining({
        metrics: expect.objectContaining({
          dispatchCount: 2,
          bindGroupCount: 2,
          createdPipelineCount: 1,
          reusedPipelineCount: 1,
          createdBindGroupLayoutCount: 1,
          reusedBindGroupLayoutCount: 1,
          createdBindGroupCount: 1,
          reusedBindGroupCount: 1,
          submittedCommandBufferCount: 2,
        }),
      }),
    })
  })

  it('records awaited WebGPU compute GPU error scopes as provider diagnostics', async () => {
    const { manager } = createComputeManager('webgpu')
    const buffer = {
      destroy: vi.fn(),
    }
    const shaderModule = {}
    const pipeline = {}
    const commandBuffer = {}
    const gpuError = {
      message: 'bind group validation failed',
    }
    const computePass = {
      setPipeline: vi.fn(),
      setBindGroup: vi.fn(),
      dispatchWorkgroups: vi.fn(),
      end: vi.fn(),
    }
    const commandEncoder = {
      beginComputePass: vi.fn(() => computePass),
      finish: vi.fn(() => commandBuffer),
    }
    const queue = {
      submit: vi.fn(),
    }
    const device = {
      createBuffer: vi.fn(() => buffer),
      createTexture: vi.fn(),
      createShaderModule: vi.fn(() => shaderModule),
      createComputePipeline: vi.fn(() => pipeline),
      createCommandEncoder: vi.fn(() => commandEncoder),
      pushErrorScope: vi.fn(),
      popErrorScope: vi.fn(async () => gpuError),
      queue,
    }
    const dispatch = vi.fn(async () => undefined)
    const run = vi.fn(async () => undefined)

    manager.registerResource({
      id: 'particles',
      kind: 'storage-buffer',
      size: 4096,
    })
    manager.registerTask({
      id: 'simulate-particles',
      provider: createWebGPUComputeProvider({
        device,
        autoDispatch: true,
        errorScope: 'validation',
        awaitErrorScope: true,
        dispatch,
      }),
      dispatch: {
        label: 'Particle Integrate',
        shaderCode: '@compute @workgroup_size(64) fn main() {}',
      },
      resourceBindings: [
        {
          resourceId: 'particles',
          access: 'read-write',
        },
      ],
      run,
    })

    await expect(manager.runTask('simulate-particles')).rejects.toMatchObject({
      payload: {
        code: COMPUTE_ERROR_CODES.TASK_FAILED,
        message: 'Compute task "simulate-particles" failed.',
        cause: expect.objectContaining({
          message:
            'WebGPUComputeProvider GPU validation error: bind group validation failed',
        }),
      },
    })

    expect(device.pushErrorScope).toHaveBeenCalledWith('validation')
    expect(device.popErrorScope).toHaveBeenCalledOnce()
    expect(queue.submit).toHaveBeenCalledWith([commandBuffer])
    expect(dispatch).not.toHaveBeenCalled()
    expect(run).not.toHaveBeenCalled()
    expect(manager.state.tasks[0]).toMatchObject({
      status: 'failed',
      lastErrorMessage:
        'WebGPUComputeProvider GPU validation error: bind group validation failed',
    })
  })

  it('can await submitted WebGPU queue work before continuing the compute task', async () => {
    const { manager } = createComputeManager('webgpu')
    let resolveSubmittedWork: (() => void) | null = null
    const buffer = {
      destroy: vi.fn(),
    }
    const shaderModule = {}
    const pipeline = {}
    const bindGroupLayout = {}
    const bindGroup = {}
    const commandBuffer = {}
    const submittedWorkDone = new Promise<void>((resolve) => {
      resolveSubmittedWork = resolve
    })
    const computePass = {
      setPipeline: vi.fn(),
      setBindGroup: vi.fn(),
      dispatchWorkgroups: vi.fn(),
      end: vi.fn(),
    }
    const commandEncoder = {
      beginComputePass: vi.fn(() => computePass),
      finish: vi.fn(() => commandBuffer),
    }
    const queue = {
      submit: vi.fn(),
      onSubmittedWorkDone: vi.fn(() => submittedWorkDone),
    }
    const device = {
      createBuffer: vi.fn(() => buffer),
      createTexture: vi.fn(),
      createShaderModule: vi.fn(() => shaderModule),
      createComputePipeline: vi.fn(() => pipeline),
      createBindGroupLayout: vi.fn(() => bindGroupLayout),
      createBindGroup: vi.fn(() => bindGroup),
      createCommandEncoder: vi.fn(() => commandEncoder),
      queue,
    }
    const dispatch = vi.fn(async () => undefined)
    const run = vi.fn(async () => undefined)

    manager.registerResource({
      id: 'particles',
      kind: 'storage-buffer',
      size: 4096,
    })
    manager.registerTask({
      id: 'simulate-particles',
      provider: createWebGPUComputeProvider({
        device,
        autoDispatch: true,
        awaitSubmittedWorkDone: true,
        dispatch,
      }),
      dispatch: {
        label: 'Particle Integrate',
        shaderCode: '@compute @workgroup_size(64) fn main() {}',
        bindings: [
          {
            runtimeBindingId: 'particle-window',
            binding: 0,
          },
        ],
      },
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
          byteLength: 1024,
        },
      ],
      run,
    })

    const pendingTask = manager.runTask('simulate-particles')

    await vi.waitFor(() => {
      expect(queue.submit).toHaveBeenCalledWith([commandBuffer])
    })
    expect(queue.onSubmittedWorkDone).toHaveBeenCalledOnce()
    expect(dispatch).not.toHaveBeenCalled()
    expect(run).not.toHaveBeenCalled()

    expect(resolveSubmittedWork).not.toBeNull()
    resolveSubmittedWork!()
    await expect(pendingTask).resolves.toBeUndefined()

    expect(dispatch).toHaveBeenCalledWith(
      expect.objectContaining({
        taskId: 'simulate-particles',
      }),
      expect.objectContaining({
        submittedWorkDone,
      })
    )
    expect(run).toHaveBeenCalledOnce()
  })

  it('creates and auto-dispatches multiple WebGPU bind groups', async () => {
    const { manager } = createComputeManager('webgpu')
    const positionsBuffer = {
      destroy: vi.fn(),
    }
    const velocitiesBuffer = {
      destroy: vi.fn(),
    }
    const shaderModule = {}
    const pipelineLayout = {}
    const pipeline = {}
    const bindGroupLayout0 = {}
    const bindGroupLayout1 = {}
    const bindGroup0 = {}
    const bindGroup1 = {}
    const commandBuffer = {}
    const computePass = {
      setPipeline: vi.fn(),
      setBindGroup: vi.fn(),
      dispatchWorkgroups: vi.fn(),
      end: vi.fn(),
    }
    const commandEncoder = {
      beginComputePass: vi.fn(() => computePass),
      finish: vi.fn(() => commandBuffer),
    }
    const queue = {
      submit: vi.fn(),
    }
    const device = {
      createBuffer: vi.fn((descriptor: { label?: string }) =>
        descriptor.label === 'Positions' ? positionsBuffer : velocitiesBuffer
      ),
      createTexture: vi.fn(),
      createShaderModule: vi.fn(() => shaderModule),
      createPipelineLayout: vi.fn(() => pipelineLayout),
      createComputePipeline: vi.fn(() => pipeline),
      createBindGroupLayout: vi
        .fn()
        .mockReturnValueOnce(bindGroupLayout0)
        .mockReturnValueOnce(bindGroupLayout1),
      createBindGroup: vi.fn().mockReturnValueOnce(bindGroup0).mockReturnValueOnce(bindGroup1),
      createCommandEncoder: vi.fn(() => commandEncoder),
      queue,
    }
    const dispatch = vi.fn(async () => undefined)
    const run = vi.fn(async () => undefined)

    manager.registerResource({
      id: 'positions',
      label: 'Positions',
      kind: 'storage-buffer',
      size: 4096,
    })
    manager.registerResource({
      id: 'velocities',
      label: 'Velocities',
      kind: 'storage-buffer',
      size: 4096,
    })
    manager.registerTask({
      id: 'integrate-particles',
      provider: createWebGPUComputeProvider({
        device,
        autoDispatch: true,
        dispatch,
      }),
      dispatch: {
        label: 'Particle Integrate',
        shaderCode: '@compute @workgroup_size(64) fn main() {}',
        workgroups: [2, 1, 1],
        bindings: [
          {
            runtimeBindingId: 'positions-window',
            group: 0,
            binding: 0,
          },
          {
            runtimeBindingId: 'velocities-window',
            group: 1,
            binding: 0,
          },
        ],
      },
      resourceBindings: [
        {
          resourceId: 'positions',
          access: 'read-write',
          alias: 'positions',
        },
        {
          resourceId: 'velocities',
          access: 'read',
          alias: 'velocities',
        },
      ],
      runtimeBindings: [
        {
          id: 'positions-window',
          kind: 'buffer-range',
          resourceAlias: 'positions',
          byteOffset: 0,
          byteLength: 2048,
        },
        {
          id: 'velocities-window',
          kind: 'buffer-range',
          resourceAlias: 'velocities',
          byteOffset: 512,
          byteLength: 1024,
        },
      ],
      run,
    })

    await expect(manager.runTask('integrate-particles')).resolves.toBeUndefined()

    expect(device.createBindGroupLayout).toHaveBeenNthCalledWith(1, {
      label: 'Particle Integrate',
      entries: [
        {
          binding: 0,
          visibility: 4,
          buffer: {
            type: 'storage',
          },
        },
      ],
    })
    expect(device.createBindGroupLayout).toHaveBeenNthCalledWith(2, {
      label: 'Particle Integrate:group-1',
      entries: [
        {
          binding: 0,
          visibility: 4,
          buffer: {
            type: 'read-only-storage',
          },
        },
      ],
    })
    expect(device.createBindGroup).toHaveBeenNthCalledWith(1, {
      label: 'Particle Integrate',
      layout: bindGroupLayout0,
      entries: [
        {
          binding: 0,
          resource: {
            buffer: positionsBuffer,
            offset: 0,
            size: 2048,
          },
        },
      ],
    })
    expect(device.createBindGroup).toHaveBeenNthCalledWith(2, {
      label: 'Particle Integrate:group-1',
      layout: bindGroupLayout1,
      entries: [
        {
          binding: 0,
          resource: {
            buffer: velocitiesBuffer,
            offset: 512,
            size: 1024,
          },
        },
      ],
    })
    expect(device.createPipelineLayout).toHaveBeenCalledWith({
      label: 'Particle Integrate',
      bindGroupLayouts: [bindGroupLayout0, bindGroupLayout1],
    })
    expect(device.createComputePipeline).toHaveBeenCalledWith({
      label: 'Particle Integrate',
      layout: pipelineLayout,
      compute: {
        module: shaderModule,
        entryPoint: 'main',
      },
    })
    expect(computePass.setBindGroup).toHaveBeenNthCalledWith(1, 0, bindGroup0)
    expect(computePass.setBindGroup).toHaveBeenNthCalledWith(2, 1, bindGroup1)
    expect(dispatch).toHaveBeenCalledWith(
      expect.objectContaining({
        dispatch: expect.objectContaining({
          bindings: [
            {
              runtimeBindingId: 'positions-window',
              group: 0,
              binding: 0,
              visibility: null,
            },
            {
              runtimeBindingId: 'velocities-window',
              group: 1,
              binding: 0,
              visibility: null,
            },
          ],
        }),
      }),
      expect.objectContaining({
        pipelineLayout,
        bindGroupLayout: bindGroupLayout0,
        bindGroup: bindGroup0,
        bindGroups: [
          {
            group: 0,
            layout: bindGroupLayout0,
            bindGroup: bindGroup0,
          },
          {
            group: 1,
            layout: bindGroupLayout1,
            bindGroup: bindGroup1,
          },
        ],
      })
    )
    expect(run).toHaveBeenCalledOnce()
  })

  it('rejects compute dispatch bindings that reference unknown runtime views', async () => {
    const { manager } = createComputeManager('webgpu')
    const run = vi.fn(async () => undefined)

    manager.registerResource({
      id: 'particles',
      kind: 'storage-buffer',
      size: 4096,
    })
    manager.registerTask({
      id: 'simulate-particles',
      dispatch: {
        shaderCode: '@compute @workgroup_size(64) fn main() {}',
        bindings: [
          {
            runtimeBindingId: 'missing-window',
            binding: 0,
          },
        ],
      },
      resourceBindings: [
        {
          resourceId: 'particles',
          access: 'read-write',
        },
      ],
      runtimeBindings: [
        {
          id: 'particle-window',
          kind: 'buffer-range',
          resourceId: 'particles',
          byteOffset: 0,
          byteLength: 1024,
        },
      ],
      run,
    })

    await expect(manager.runTask('simulate-particles')).rejects.toMatchObject({
      payload: {
        code: COMPUTE_ERROR_CODES.TASK_BINDING_FAILED,
        message:
          'Compute task "simulate-particles" dispatch binding references an unknown runtime binding "missing-window".',
        context: expect.objectContaining({
          taskId: 'simulate-particles',
          dispatch: expect.objectContaining({
            bindings: [
              {
                runtimeBindingId: 'missing-window',
                binding: 0,
              },
            ],
          }),
        }),
      },
    })

    expect(run).not.toHaveBeenCalled()
    expect(manager.state.activeBindingCount).toBe(0)
  })

  it('rejects compute tasks with invalid dispatch metadata', async () => {
    const { manager } = createComputeManager('webgpu')
    const run = vi.fn(async () => undefined)

    manager.registerResource({
      id: 'particles',
      kind: 'storage-buffer',
      size: 4096,
    })
    manager.registerTask({
      id: 'simulate-particles',
      dispatch: {
        shaderCode: '@compute @workgroup_size(64) fn main() {}',
        workgroups: [4, 0, 1],
      },
      resourceBindings: [
        {
          resourceId: 'particles',
          access: 'read-write',
        },
      ],
      run,
    })

    await expect(manager.runTask('simulate-particles')).rejects.toMatchObject({
      payload: {
        code: COMPUTE_ERROR_CODES.TASK_BINDING_FAILED,
        message:
          'Compute task "simulate-particles" requires workgroups to contain exactly three positive 32-bit integers when provided.',
        context: expect.objectContaining({
          taskId: 'simulate-particles',
          dispatch: {
            shaderCode: '@compute @workgroup_size(64) fn main() {}',
            workgroups: [4, 0, 1],
          },
        }),
      },
    })

    expect(run).not.toHaveBeenCalled()
    expect(manager.state.activeBindingCount).toBe(0)
  })

  it('rejects compute dispatch bindings with invalid bind group indexes', async () => {
    const { manager } = createComputeManager('webgpu')
    const run = vi.fn(async () => undefined)

    manager.registerResource({
      id: 'particles',
      kind: 'storage-buffer',
      size: 4096,
    })
    manager.registerTask({
      id: 'simulate-particles',
      dispatch: {
        shaderCode: '@compute @workgroup_size(64) fn main() {}',
        bindings: [
          {
            runtimeBindingId: 'particle-window',
            group: -1,
            binding: 0,
          },
        ],
      },
      resourceBindings: [
        {
          resourceId: 'particles',
          access: 'read-write',
        },
      ],
      runtimeBindings: [
        {
          id: 'particle-window',
          kind: 'buffer-range',
          resourceId: 'particles',
          byteOffset: 0,
          byteLength: 1024,
        },
      ],
      run,
    })

    await expect(manager.runTask('simulate-particles')).rejects.toMatchObject({
      payload: {
        code: COMPUTE_ERROR_CODES.TASK_BINDING_FAILED,
        message:
          'Compute task "simulate-particles" requires dispatch binding groups to be non-negative integers when provided.',
        context: expect.objectContaining({
          taskId: 'simulate-particles',
        }),
      },
    })

    expect(run).not.toHaveBeenCalled()
    expect(manager.state.activeBindingCount).toBe(0)
  })

  it('cleans up compute provider runtime when dispatch fails', async () => {
    const { manager } = createComputeManager('webgpu')
    const release = vi.fn(async () => undefined)
    const providerFailure = new Error('provider dispatch rejected')
    const provider = {
      createResource: vi.fn(async () => undefined),
      destroyResource: vi.fn(async () => undefined),
      createRuntimeView: vi.fn(async () => undefined),
      disposeRuntimeView: vi.fn(async () => undefined),
      dispatchTask: vi.fn(async () => {
        throw providerFailure
      }),
    }
    const run = vi.fn(async () => undefined)

    manager.registerResource({
      id: 'histogram',
      kind: 'storage-texture',
      format: 'rgba8unorm',
      textureExtent: [16, 16, 1],
      release,
    })
    manager.registerTask({
      id: 'build-histogram',
      provider,
      resourceBindings: [
        {
          resourceId: 'histogram',
          access: 'read-write',
          alias: 'histogram',
        },
      ],
      runtimeBindings: [
        {
          id: 'histogram-region',
          kind: 'texture-region',
          resourceAlias: 'histogram',
          origin: [0, 0, 0],
          size: [16, 16, 1],
        },
      ],
      run,
    })

    await expect(manager.runTask('build-histogram')).rejects.toMatchObject({
      payload: {
        code: COMPUTE_ERROR_CODES.TASK_FAILED,
        cause: providerFailure,
        context: expect.objectContaining({
          taskId: 'build-histogram',
          boundResourceCount: 1,
          runtimeBindingCount: 1,
        }),
      },
    })

    expect(run).not.toHaveBeenCalled()
    expect(provider.createResource).toHaveBeenCalledOnce()
    expect(provider.createRuntimeView).toHaveBeenCalledOnce()
    expect(provider.dispatchTask).toHaveBeenCalledOnce()
    expect(provider.disposeRuntimeView).toHaveBeenCalledOnce()
    expect(provider.destroyResource).toHaveBeenCalledOnce()
    expect(release).toHaveBeenCalledOnce()
    expect(manager.state).toMatchObject({
      runningTaskCount: 0,
      activeBindingCount: 0,
      activeRuntimeBindingCount: 0,
    })
    expect(manager.state.tasks[0]).toMatchObject({
      id: 'build-histogram',
      providerAttached: true,
      status: 'failed',
      lastErrorMessage: 'provider dispatch rejected',
    })
  })

  it('rolls back compute provider runtime when runtime view creation fails', async () => {
    const { manager } = createComputeManager('webgpu')
    const release = vi.fn(async () => undefined)
    const providerFailure = new Error('provider view rejected')
    const provider = {
      createResource: vi.fn(async () => undefined),
      destroyResource: vi.fn(async () => undefined),
      createRuntimeView: vi
        .fn()
        .mockResolvedValueOnce(undefined)
        .mockRejectedValueOnce(providerFailure),
      disposeRuntimeView: vi.fn(async () => undefined),
      dispatchTask: vi.fn(async () => undefined),
    }
    const run = vi.fn(async () => undefined)

    manager.registerResource({
      id: 'particles',
      kind: 'storage-buffer',
      size: 4096,
      release,
    })
    manager.registerTask({
      id: 'simulate-particles',
      provider,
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
          byteOffset: 0,
          byteLength: 1024,
        },
        {
          id: 'velocities-window',
          kind: 'buffer-range',
          resourceAlias: 'particles',
          byteOffset: 1024,
          byteLength: 1024,
        },
      ],
      run,
    })

    await expect(manager.runTask('simulate-particles')).rejects.toMatchObject({
      payload: {
        code: COMPUTE_ERROR_CODES.TASK_FAILED,
        cause: providerFailure,
        context: expect.objectContaining({
          taskId: 'simulate-particles',
          runtimeBindingCount: 2,
        }),
      },
    })

    expect(run).not.toHaveBeenCalled()
    expect(provider.dispatchTask).not.toHaveBeenCalled()
    expect(provider.disposeRuntimeView).toHaveBeenCalledTimes(2)
    expect(provider.disposeRuntimeView).toHaveBeenNthCalledWith(2,
      expect.objectContaining({
        taskId: 'simulate-particles',
        runtimeBinding: expect.objectContaining({
          id: 'positions-window',
        }),
      })
    )
    expect(provider.destroyResource).toHaveBeenCalledOnce()
    expect(release).toHaveBeenCalledOnce()
    expect(manager.state).toMatchObject({
      runningTaskCount: 0,
      activeBindingCount: 0,
      activeRuntimeBindingCount: 0,
    })
    expect(manager.state.tasks[0]).toMatchObject({
      id: 'simulate-particles',
      status: 'failed',
      lastErrorMessage: 'provider view rejected',
    })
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
          providerAttached: false,
          status: 'idle',
          runCount: 0,
          lastStartedAt: null,
          lastCompletedAt: null,
          lastDurationMs: null,
          lastErrorMessage: null,
          dispatch: null,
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
          dispatches: [],
          lastDispatchResult: null,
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
