import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DiagnosticsManager } from '../src/diagnostics/DiagnosticsManager'
import { Logger } from '../src/diagnostics/Logger'
import { PHYSICS_ERROR_CODES } from '../src/diagnostics/error-codes'
import type { RenderBackendState } from '../src/render/types'
import { createRapierPhysicsProvider } from '../src/physics/RapierPhysicsProvider'
import { PhysicsManager } from '../src/physics/PhysicsManager'

function createDiagnosticsManager(): DiagnosticsManager {
  return new DiagnosticsManager(new Logger('debug'), {
    enabled: true,
    maxStoredErrors: 10,
    maxStoredEvents: 20,
    sdkVersion: 'test-sdk',
  })
}

function createPhysicsManager(
  activeBackend: RenderBackendState,
  options: {
    featureEnabled?: boolean
    runtimeObjects?: Array<{
      id: string
      name: string
      position?: [number, number, number]
      rotation?: [number, number, number]
      scale?: [number, number, number]
    }>
  } = {}
) {
  const diagnosticsManager = createDiagnosticsManager()
  const capabilityManager = {
    state: {
      backend: activeBackend,
    },
  }
  const runtimeObjects =
    options.runtimeObjects ??
    [
      {
        id: 'mesh-1',
        name: 'Robot',
        position: [1, 2, 3] as [number, number, number],
        rotation: [0.1, 0.2, 0.3] as [number, number, number],
        scale: [1, 1, 1] as [number, number, number],
      },
    ]
  const objectsById = new Map(
    runtimeObjects.map((object) => [
      object.id,
      {
        name: object.name,
        position: {
          x: object.position?.[0] ?? 0,
          y: object.position?.[1] ?? 0,
          z: object.position?.[2] ?? 0,
        },
        rotation: {
          x: object.rotation?.[0] ?? 0,
          y: object.rotation?.[1] ?? 0,
          z: object.rotation?.[2] ?? 0,
        },
        scale: {
          x: object.scale?.[0] ?? 1,
          y: object.scale?.[1] ?? 1,
          z: object.scale?.[2] ?? 1,
        },
      },
    ])
  )
  const objectsByName = new Map(
    [...objectsById.values()].map((object) => [object.name, object])
  )
  const objectResolver = {
    findById: vi.fn((objectId: string) => objectsById.get(objectId) ?? null),
    findByName: vi.fn((objectName: string) => objectsByName.get(objectName) ?? null),
  }

  return {
    diagnosticsManager,
    capabilityManager,
    objectResolver,
    manager: new PhysicsManager(capabilityManager as never, diagnosticsManager, {
      featureEnabled: options.featureEnabled,
      objectResolver: objectResolver as never,
    }),
  }
}

describe('PhysicsManager', () => {
  beforeEach(() => {
    vi.spyOn(console, 'log').mockImplementation(() => undefined)
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('registers and unregisters backends, worlds, and bodies while exposing a stable state snapshot', () => {
    const { manager, diagnosticsManager } = createPhysicsManager('webgl')

    expect(
      manager.registerBackend({
        id: '  cannon-runtime  ',
        label: '  Cannon Runtime  ',
        kind: 'rigid-body',
      })
    ).toBe(true)
    expect(
      manager.registerWorld({
        id: '  default-world  ',
        label: '  Default World  ',
        backendBindings: [
          {
            backendId: 'cannon-runtime',
            alias: 'main',
          },
        ],
      })
    ).toBe(true)
    expect(manager.registerWorld({ id: 'default-world' })).toBe(false)
    expect(
      manager.registerBody({
        id: '  robot-body  ',
        worldId: 'default-world',
        objectId: '  mesh-1  ',
        objectName: '  Robot  ',
        bodyType: 'dynamic',
        mass: 12,
      })
    ).toBe(true)
    expect(
      manager.registerBody({
        id: 'missing-world-body',
        worldId: 'missing-world',
        objectId: 'mesh-2',
        bodyType: 'static',
      })
    ).toBe(false)

    expect(manager.state).toEqual({
      activeBackend: 'webgl',
      support: {
        activeBackend: 'webgl',
        mode: 'native',
        reason: null,
      },
      physicsSupported: true,
      registeredBackendCount: 1,
      registeredWorldCount: 1,
      registeredBodyCount: 1,
      activeWorldId: null,
      activeBindingCount: 0,
      activeRuntimeBindingCount: 0,
      backends: [
        {
          id: 'cannon-runtime',
          label: 'Cannon Runtime',
          kind: 'rigid-body',
          providerAttached: false,
          activeBindingCount: 0,
          ownerWorldIds: [],
          lastAcquiredAt: null,
          lastReleasedAt: null,
          lastErrorMessage: null,
        },
      ],
      worlds: [
        {
          id: 'default-world',
          label: 'Default World',
          status: 'idle',
          startCount: 0,
          stepCount: 0,
          registeredBodyCount: 1,
          activeBodyCount: 0,
          simulation: {
            gravity: [0, -9.81, 0],
            fixedTimeStepSeconds: null,
            maxSubSteps: null,
          },
          lastStartedAt: null,
          lastStoppedAt: null,
          lastSteppedAt: null,
          lastDurationMs: null,
          lastStepDeltaSeconds: null,
          lastErrorMessage: null,
          boundBackendCount: 0,
          boundBackends: [
            {
              backendId: 'cannon-runtime',
              backendLabel: 'Cannon Runtime',
              backendKind: 'rigid-body',
              alias: 'main',
              required: true,
            },
          ],
          boundRuntimeBindingCount: 0,
          boundRuntimeBindings: [],
          recentContacts: [],
          recentDebugLines: [],
          recentStepMetrics: null,
        },
      ],
      bodies: [
        {
          id: 'robot-body',
          worldId: 'default-world',
          objectId: 'mesh-1',
          objectName: 'Robot',
          bodyType: 'dynamic',
          mass: 12,
          shape: null,
          material: null,
          filter: null,
          active: false,
          runtimeBindingActive: false,
          resolvedObjectName: null,
          transform: null,
        },
      ],
    })

    expect(manager.unregisterBody('robot-body')).toBe(true)
    expect(manager.unregisterWorld('default-world')).toBe(true)
    expect(manager.unregisterBackend('cannon-runtime')).toBe(true)
    expect(manager.state.registeredBackendCount).toBe(0)
    expect(manager.state.registeredWorldCount).toBe(0)
    expect(manager.state.registeredBodyCount).toBe(0)
    expect(diagnosticsManager.getSnapshot().recentEvents).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          module: 'PhysicsManager',
          event: 'physicsBackendRegistered',
          context: expect.objectContaining({
            backendId: 'cannon-runtime',
            backendKind: 'rigid-body',
          }),
        }),
        expect.objectContaining({
          module: 'PhysicsManager',
          event: 'physicsWorldRegistered',
          context: expect.objectContaining({
            worldId: 'default-world',
            boundBackendCount: 1,
          }),
        }),
        expect.objectContaining({
          module: 'PhysicsManager',
          event: 'physicsBodyRegistered',
          context: expect.objectContaining({
            bodyId: 'robot-body',
            worldId: 'default-world',
            objectId: 'mesh-1',
            bodyType: 'dynamic',
          }),
        }),
        expect.objectContaining({
          module: 'PhysicsManager',
          event: 'physicsBodyUnregistered',
          context: expect.objectContaining({
            bodyId: 'robot-body',
            worldId: 'default-world',
            objectId: 'mesh-1',
          }),
        }),
        expect.objectContaining({
          module: 'PhysicsManager',
          event: 'physicsWorldUnregistered',
          context: expect.objectContaining({
            worldId: 'default-world',
            boundBackendCount: 1,
          }),
        }),
        expect.objectContaining({
          module: 'PhysicsManager',
          event: 'physicsBackendUnregistered',
          context: expect.objectContaining({
            backendId: 'cannon-runtime',
            backendKind: 'rigid-body',
          }),
        }),
      ])
    )
  })

  it('starts, steps, and stops physics worlds with resolved backend bindings', async () => {
    const { manager, diagnosticsManager } = createPhysicsManager('webgpu')
    let resolveStart: (() => void) | null = null
    const acquire = vi.fn(async () => undefined)
    const release = vi.fn(async () => undefined)
    const coordinate = vi.fn(async () => undefined)
    const decoordinate = vi.fn(async () => undefined)
    const start = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          resolveStart = resolve
        })
    )
    const step = vi.fn(async () => undefined)
    const stop = vi.fn(async () => undefined)

    manager.registerBackend({
      id: 'rapier-runtime',
      label: 'Rapier Runtime',
      kind: 'rigid-body',
      acquire,
      release,
    })
    manager.registerWorld({
      id: 'default-world',
      backendBindings: [
        {
          backendId: 'rapier-runtime',
          alias: 'main',
        },
      ],
      start,
      step,
      stop,
    })
    manager.registerBody({
      id: 'robot-body',
      worldId: 'default-world',
      objectId: 'mesh-1',
      bodyType: 'dynamic',
      mass: 8,
      coordinate,
      decoordinate,
    })

    const pendingStart = manager.startWorld('default-world')

    expect(manager.state.activeWorldId).toBeNull()
    expect(manager.state.activeBindingCount).toBe(1)
    expect(manager.state.activeRuntimeBindingCount).toBe(1)
    expect(manager.state.backends[0]).toMatchObject({
      id: 'rapier-runtime',
      activeBindingCount: 1,
      ownerWorldIds: ['default-world'],
    })
    expect(manager.state.worlds[0]).toMatchObject({
      id: 'default-world',
      status: 'starting',
      startCount: 0,
      stepCount: 0,
      registeredBodyCount: 1,
      activeBodyCount: 0,
      lastErrorMessage: null,
      boundBackendCount: 0,
      boundRuntimeBindingCount: 1,
    })
    expect(manager.state.bodies[0]).toMatchObject({
      id: 'robot-body',
      active: false,
      runtimeBindingActive: true,
      resolvedObjectName: 'Robot',
      transform: {
        position: [1, 2, 3],
        rotation: [0.1, 0.2, 0.3],
        scale: [1, 1, 1],
      },
    })
    expect(acquire).toHaveBeenCalledWith({
      activeBackend: 'webgpu',
      worldId: 'default-world',
      startCount: 1,
      backendId: 'rapier-runtime',
      alias: 'main',
      required: true,
      registeredBodyCount: 1,
    })

    await vi.waitFor(() => {
      expect(resolveStart).not.toBeNull()
    })
    expect(coordinate).toHaveBeenCalledWith({
      activeBackend: 'webgpu',
      worldId: 'default-world',
      startCount: 1,
      stepCount: 0,
      bodyId: 'robot-body',
      objectId: 'mesh-1',
      objectName: null,
      resolvedObjectName: 'Robot',
      bodyType: 'dynamic',
      mass: 8,
      shape: null,
      material: null,
      filter: null,
      transform: {
        position: [1, 2, 3],
        rotation: [0.1, 0.2, 0.3],
        scale: [1, 1, 1],
      },
    })
    resolveStart!()
    await expect(pendingStart).resolves.toBeUndefined()
    await expect(manager.stepWorld('default-world', 1 / 60)).resolves.toBeUndefined()
    await expect(manager.stopWorld('default-world')).resolves.toBe(true)

    expect(start).toHaveBeenCalledWith({
      activeBackend: 'webgpu',
      worldId: 'default-world',
      startCount: 1,
      registeredBodyCount: 1,
      simulation: {
        gravity: [0, -9.81, 0],
        fixedTimeStepSeconds: null,
        maxSubSteps: null,
      },
      backendBindings: [
        {
          backendId: 'rapier-runtime',
          backendLabel: 'Rapier Runtime',
          backendKind: 'rigid-body',
          alias: 'main',
          required: true,
        },
      ],
      bodies: [
        {
          id: 'robot-body',
          worldId: 'default-world',
          objectId: 'mesh-1',
          objectName: null,
          bodyType: 'dynamic',
          mass: 8,
          shape: null,
          material: null,
          filter: null,
          active: true,
          runtimeBindingActive: true,
          resolvedObjectName: 'Robot',
          transform: {
            position: [1, 2, 3],
            rotation: [0.1, 0.2, 0.3],
            scale: [1, 1, 1],
          },
        },
      ],
      runtimeBindings: [
        {
          bodyId: 'robot-body',
          objectId: 'mesh-1',
          objectName: null,
          resolvedObjectName: 'Robot',
          bodyType: 'dynamic',
          mass: 8,
          shape: null,
          material: null,
          filter: null,
          transform: {
            position: [1, 2, 3],
            rotation: [0.1, 0.2, 0.3],
            scale: [1, 1, 1],
          },
        },
      ],
    })
    expect(step).toHaveBeenCalledWith({
      activeBackend: 'webgpu',
      worldId: 'default-world',
      stepCount: 1,
      deltaSeconds: 1 / 60,
      bodyCount: 1,
      simulation: {
        gravity: [0, -9.81, 0],
        fixedTimeStepSeconds: null,
        maxSubSteps: null,
      },
      backendBindings: [
        {
          backendId: 'rapier-runtime',
          backendLabel: 'Rapier Runtime',
          backendKind: 'rigid-body',
          alias: 'main',
          required: true,
        },
      ],
      bodies: [
        {
          id: 'robot-body',
          worldId: 'default-world',
          objectId: 'mesh-1',
          objectName: null,
          bodyType: 'dynamic',
          mass: 8,
          shape: null,
          material: null,
          filter: null,
          active: true,
          runtimeBindingActive: true,
          resolvedObjectName: 'Robot',
          transform: {
            position: [1, 2, 3],
            rotation: [0.1, 0.2, 0.3],
            scale: [1, 1, 1],
          },
        },
      ],
      runtimeBindings: [
        {
          bodyId: 'robot-body',
          objectId: 'mesh-1',
          objectName: null,
          resolvedObjectName: 'Robot',
          bodyType: 'dynamic',
          mass: 8,
          shape: null,
          material: null,
          filter: null,
          transform: {
            position: [1, 2, 3],
            rotation: [0.1, 0.2, 0.3],
            scale: [1, 1, 1],
          },
        },
      ],
    })
    expect(stop).toHaveBeenCalledWith({
      activeBackend: 'webgpu',
      worldId: 'default-world',
      startCount: 1,
      stepCount: 1,
      simulation: {
        gravity: [0, -9.81, 0],
        fixedTimeStepSeconds: null,
        maxSubSteps: null,
      },
      backendBindings: [
        {
          backendId: 'rapier-runtime',
          backendLabel: 'Rapier Runtime',
          backendKind: 'rigid-body',
          alias: 'main',
          required: true,
        },
      ],
      bodies: [
        {
          id: 'robot-body',
          worldId: 'default-world',
          objectId: 'mesh-1',
          objectName: null,
          bodyType: 'dynamic',
          mass: 8,
          shape: null,
          material: null,
          filter: null,
          active: true,
          runtimeBindingActive: true,
          resolvedObjectName: 'Robot',
          transform: {
            position: [1, 2, 3],
            rotation: [0.1, 0.2, 0.3],
            scale: [1, 1, 1],
          },
        },
      ],
      runtimeBindings: [
        {
          bodyId: 'robot-body',
          objectId: 'mesh-1',
          objectName: null,
          resolvedObjectName: 'Robot',
          bodyType: 'dynamic',
          mass: 8,
          shape: null,
          material: null,
          filter: null,
          transform: {
            position: [1, 2, 3],
            rotation: [0.1, 0.2, 0.3],
            scale: [1, 1, 1],
          },
        },
      ],
    })
    expect(decoordinate).toHaveBeenCalledWith({
      activeBackend: 'webgpu',
      worldId: 'default-world',
      startCount: 1,
      stepCount: 1,
      bodyId: 'robot-body',
      objectId: 'mesh-1',
      objectName: null,
      resolvedObjectName: 'Robot',
      bodyType: 'dynamic',
      mass: 8,
      shape: null,
      material: null,
      filter: null,
      transform: {
        position: [1, 2, 3],
        rotation: [0.1, 0.2, 0.3],
        scale: [1, 1, 1],
      },
    })
    expect(release).toHaveBeenCalledWith({
      activeBackend: 'webgpu',
      worldId: 'default-world',
      startCount: 1,
      backendId: 'rapier-runtime',
      alias: 'main',
      required: true,
      registeredBodyCount: 1,
    })
    expect(manager.state).toMatchObject({
      activeBackend: 'webgpu',
      physicsSupported: true,
      registeredBackendCount: 1,
      registeredWorldCount: 1,
      registeredBodyCount: 1,
      activeWorldId: null,
      activeBindingCount: 0,
      activeRuntimeBindingCount: 0,
    })
    expect(manager.state.worlds[0]).toMatchObject({
      id: 'default-world',
      status: 'idle',
      startCount: 1,
      stepCount: 1,
      registeredBodyCount: 1,
      activeBodyCount: 0,
      boundBackendCount: 0,
      boundRuntimeBindingCount: 0,
      lastStepDeltaSeconds: 1 / 60,
      lastErrorMessage: null,
    })
    expect(manager.state.bodies[0]).toMatchObject({
      id: 'robot-body',
      runtimeBindingActive: false,
      resolvedObjectName: null,
      transform: null,
    })
    expect(manager.state.worlds[0]?.lastStartedAt).toEqual(expect.any(Number))
    expect(manager.state.worlds[0]?.lastStoppedAt).toEqual(expect.any(Number))
    expect(manager.state.worlds[0]?.lastSteppedAt).toEqual(expect.any(Number))
    expect(manager.state.worlds[0]?.lastDurationMs).toEqual(expect.any(Number))
    expect(diagnosticsManager.getSnapshot().recentEvents).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          module: 'PhysicsManager',
          event: 'physicsWorldStartRequested',
          context: expect.objectContaining({
            worldId: 'default-world',
            startCount: 1,
            registeredBodyCount: 1,
            boundBackendCount: 1,
            runtimeBindingCount: 1,
          }),
        }),
        expect.objectContaining({
          module: 'PhysicsManager',
          event: 'physicsWorldStarted',
          context: expect.objectContaining({
            worldId: 'default-world',
            startCount: 1,
            registeredBodyCount: 1,
            boundBackendCount: 1,
            runtimeBindingCount: 1,
          }),
        }),
        expect.objectContaining({
          module: 'PhysicsManager',
          event: 'physicsWorldStepped',
          context: expect.objectContaining({
            worldId: 'default-world',
            stepCount: 1,
            bodyCount: 1,
            boundBackendCount: 1,
            runtimeBindingCount: 1,
          }),
        }),
        expect.objectContaining({
          module: 'PhysicsManager',
          event: 'physicsWorldStopped',
          context: expect.objectContaining({
            worldId: 'default-world',
            stepCount: 1,
            boundBackendCount: 0,
            runtimeBindingCount: 0,
          }),
        }),
      ])
    )
  })

  it('passes physics world simulation metadata to lifecycle and provider contexts', async () => {
    const { manager } = createPhysicsManager('webgpu')
    const provider = {
      createWorld: vi.fn(async () => undefined),
      createBody: vi.fn(async () => undefined),
      syncBodyFromObject: vi.fn(async () => undefined),
      step: vi.fn(async () => undefined),
      disposeBody: vi.fn(async () => undefined),
      destroyWorld: vi.fn(async () => undefined),
    }
    const start = vi.fn(async () => undefined)
    const step = vi.fn(async () => undefined)

    manager.registerBackend({
      id: 'provider-runtime',
      kind: 'rigid-body',
      provider,
    })
    manager.registerWorld({
      id: 'default-world',
      simulation: {
        gravity: [0, -3.72, 0],
        fixedTimeStepSeconds: 1 / 120,
        maxSubSteps: 4,
      },
      backendBindings: [{ backendId: 'provider-runtime' }],
      start,
      step,
    })
    manager.registerBody({
      id: 'robot-body',
      worldId: 'default-world',
      objectId: 'mesh-1',
      bodyType: 'dynamic',
      mass: 8,
    })

    expect(manager.state.worlds[0]?.simulation).toEqual({
      gravity: [0, -3.72, 0],
      fixedTimeStepSeconds: 1 / 120,
      maxSubSteps: 4,
    })

    await expect(manager.startWorld('default-world')).resolves.toBeUndefined()
    await expect(manager.stepWorld('default-world', 1 / 60)).resolves.toBeUndefined()

    const simulation = {
      gravity: [0, -3.72, 0],
      fixedTimeStepSeconds: 1 / 120,
      maxSubSteps: 4,
    }

    expect(start).toHaveBeenCalledWith(
      expect.objectContaining({
        simulation,
      })
    )
    expect(step).toHaveBeenCalledWith(
      expect.objectContaining({
        simulation,
      })
    )
    expect(provider.createWorld).toHaveBeenCalledWith(
      expect.objectContaining({
        simulation,
      })
    )
    expect(provider.step).toHaveBeenCalledWith(
      expect.objectContaining({
        simulation,
      })
    )
  })

  it('drives dynamic body write-back through the Rapier physics provider', async () => {
    const { manager } = createPhysicsManager('webgpu')

    manager.registerBackend({
      id: 'rapier-runtime',
      kind: 'rigid-body',
      provider: createRapierPhysicsProvider(),
    })
    manager.registerWorld({
      id: 'default-world',
      simulation: {
        gravity: [0, -10, 0],
      },
      backendBindings: [{ backendId: 'rapier-runtime' }],
    })
    manager.registerBody({
      id: 'robot-body',
      worldId: 'default-world',
      objectId: 'mesh-1',
      bodyType: 'dynamic',
      mass: 8,
      shape: {
        kind: 'box',
        size: [1, 1, 1],
      },
      filter: {
        collisionMemberships: [0],
        collisionFilters: [0],
        solverMemberships: [0],
        solverFilters: [0],
      },
    })

    await expect(manager.startWorld('default-world')).resolves.toBeUndefined()
    await expect(manager.stepWorld('default-world', 0.1)).resolves.toBeUndefined()

    expect(manager.state.bodies[0]?.transform?.position[1]).toBeLessThan(2)
    expect(manager.state.worlds[0]).toMatchObject({
      id: 'default-world',
      status: 'active',
      stepCount: 1,
      boundRuntimeBindingCount: 1,
    })

    await expect(manager.stopWorld('default-world')).resolves.toBe(true)
  })

  it('reports provider contact events on world snapshots', async () => {
    const { manager } = createPhysicsManager('webgpu', {
      runtimeObjects: [
        {
          id: 'mesh-1',
          name: 'Robot',
          position: [0, 0, 0],
        },
        {
          id: 'mesh-2',
          name: 'Floor',
          position: [0, 0.5, 0],
        },
      ],
    })

    manager.registerBackend({
      id: 'provider-runtime',
      kind: 'rigid-body',
      provider: {
        step: () => ({
          contacts: [
            {
              bodyAId: 'robot-body',
              bodyBId: 'floor-body',
              phase: 'started',
            },
          ],
        }),
      },
    })
    manager.registerWorld({
      id: 'default-world',
      backendBindings: [{ backendId: 'provider-runtime' }],
    })
    manager.registerBody({
      id: 'robot-body',
      worldId: 'default-world',
      objectId: 'mesh-1',
      bodyType: 'dynamic',
      mass: 1,
    })
    manager.registerBody({
      id: 'floor-body',
      worldId: 'default-world',
      objectId: 'mesh-2',
      bodyType: 'static',
    })

    await expect(manager.startWorld('default-world')).resolves.toBeUndefined()
    await expect(manager.stepWorld('default-world', 1 / 60)).resolves.toBeUndefined()

    expect(manager.state.worlds[0]?.recentContacts).toEqual([
      {
        bodyAId: 'robot-body',
        bodyBId: 'floor-body',
        objectAId: 'mesh-1',
        objectBId: 'mesh-2',
        objectAName: 'Robot',
        objectBName: 'Floor',
        phase: 'started',
        backendId: 'provider-runtime',
        stepCount: 1,
      },
    ])
  })

  it('reports provider debug lines on world snapshots', async () => {
    const { manager } = createPhysicsManager('webgpu')

    manager.registerBackend({
      id: 'provider-runtime',
      kind: 'rigid-body',
      provider: {
        step: () => ({
          debugLines: [
            {
              from: [0, 1, 2],
              to: [3, 4, 5],
              color: [0.1, 0.2, 0.3, 1],
            },
          ],
        }),
      },
    })
    manager.registerWorld({
      id: 'default-world',
      backendBindings: [{ backendId: 'provider-runtime' }],
    })
    manager.registerBody({
      id: 'robot-body',
      worldId: 'default-world',
      objectId: 'mesh-1',
      bodyType: 'dynamic',
      mass: 1,
    })

    await expect(manager.startWorld('default-world')).resolves.toBeUndefined()
    await expect(manager.stepWorld('default-world', 1 / 60)).resolves.toBeUndefined()

    expect(manager.state.worlds[0]?.recentDebugLines).toEqual([
      {
        from: [0, 1, 2],
        to: [3, 4, 5],
        color: [0.1, 0.2, 0.3, 1],
        backendId: 'provider-runtime',
        stepCount: 1,
      },
    ])
  })

  it('reports provider body state on body snapshots', async () => {
    const { manager } = createPhysicsManager('webgpu')

    manager.registerBackend({
      id: 'provider-runtime',
      kind: 'rigid-body',
      provider: {
        step: () => ({
          bodyStates: [
            {
              bodyId: 'robot-body',
              sleeping: true,
              moving: false,
              ccdEnabled: true,
              linearVelocity: [0, 0, 0],
              angularVelocity: [0.1, 0.2, 0.3],
              material: {
                friction: 0.7,
                restitution: 0.2,
                density: 1.1,
              },
              filter: {
                collisionMemberships: [0, 2],
                collisionFilters: [0, 1],
                solverMemberships: [2],
                solverFilters: [0, 2],
              },
            },
          ],
        }),
      },
    })
    manager.registerWorld({
      id: 'default-world',
      backendBindings: [{ backendId: 'provider-runtime' }],
    })
    manager.registerBody({
      id: 'robot-body',
      worldId: 'default-world',
      objectId: 'mesh-1',
      bodyType: 'dynamic',
      mass: 1,
    })

    await expect(manager.startWorld('default-world')).resolves.toBeUndefined()
    await expect(manager.stepWorld('default-world', 1 / 60)).resolves.toBeUndefined()

    expect(manager.state.bodies[0]?.providerState).toEqual({
      sleeping: true,
      moving: false,
      ccdEnabled: true,
      linearVelocity: [0, 0, 0],
      angularVelocity: [0.1, 0.2, 0.3],
      material: {
        friction: 0.7,
        restitution: 0.2,
        density: 1.1,
      },
      filter: {
        collisionMemberships: [0, 2],
        collisionFilters: [0, 1],
        solverMemberships: [2],
        solverFilters: [0, 2],
      },
      backendId: 'provider-runtime',
      stepCount: 1,
    })

    await expect(manager.stopWorld('default-world')).resolves.toBe(true)
    expect(manager.state.bodies[0]?.providerState).toBeUndefined()
  })

  it('reports provider step metrics on world snapshots', async () => {
    const { manager } = createPhysicsManager('webgpu')

    manager.registerBackend({
      id: 'provider-runtime',
      kind: 'rigid-body',
      provider: {
        step: () => ({
          stepMetrics: {
            totalMs: 1.2,
            collisionDetectionMs: 0.3,
            broadPhaseMs: 0.1,
            narrowPhaseMs: 0.2,
            solverMs: 0.4,
            ccdMs: 0,
            islandConstructionMs: 0.05,
            userChangesMs: 0.06,
          },
        }),
      },
    })
    manager.registerWorld({
      id: 'default-world',
      backendBindings: [{ backendId: 'provider-runtime' }],
    })
    manager.registerBody({
      id: 'robot-body',
      worldId: 'default-world',
      objectId: 'mesh-1',
      bodyType: 'dynamic',
      mass: 1,
    })

    await expect(manager.startWorld('default-world')).resolves.toBeUndefined()
    await expect(manager.stepWorld('default-world', 1 / 60)).resolves.toBeUndefined()

    expect(manager.state.worlds[0]?.recentStepMetrics).toEqual({
      totalMs: 1.2,
      collisionDetectionMs: 0.3,
      broadPhaseMs: 0.1,
      narrowPhaseMs: 0.2,
      solverMs: 0.4,
      ccdMs: 0,
      islandConstructionMs: 0.05,
      userChangesMs: 0.06,
      backendId: 'provider-runtime',
      stepCount: 1,
    })
  })

  it('rejects invalid provider step metrics', async () => {
    const { manager } = createPhysicsManager('webgpu')

    manager.registerBackend({
      id: 'provider-runtime',
      kind: 'rigid-body',
      provider: {
        step: () => ({
          stepMetrics: {
            totalMs: -1,
          },
        }),
      },
    })
    manager.registerWorld({
      id: 'default-world',
      backendBindings: [{ backendId: 'provider-runtime' }],
    })
    manager.registerBody({
      id: 'robot-body',
      worldId: 'default-world',
      objectId: 'mesh-1',
      bodyType: 'dynamic',
      mass: 1,
    })

    await expect(manager.startWorld('default-world')).resolves.toBeUndefined()
    await expect(manager.stepWorld('default-world', 1 / 60)).rejects.toMatchObject({
      payload: {
        code: PHYSICS_ERROR_CODES.BODY_BINDING_FAILED,
        message:
          'Physics provider step result for backend "provider-runtime" contains an invalid step metric totalMs.',
        context: expect.objectContaining({
          worldId: 'default-world',
          backendId: 'provider-runtime',
          stepCount: 1,
        }),
      },
    })
  })

  it('rejects invalid provider body state updates', async () => {
    const { manager } = createPhysicsManager('webgpu')

    manager.registerBackend({
      id: 'provider-runtime',
      kind: 'rigid-body',
      provider: {
        step: () => ({
          bodyStates: [
            {
              bodyId: 'robot-body',
              sleeping: 'yes',
            },
          ] as never,
        }),
      },
    })
    manager.registerWorld({
      id: 'default-world',
      backendBindings: [{ backendId: 'provider-runtime' }],
    })
    manager.registerBody({
      id: 'robot-body',
      worldId: 'default-world',
      objectId: 'mesh-1',
      bodyType: 'dynamic',
      mass: 1,
    })

    await expect(manager.startWorld('default-world')).resolves.toBeUndefined()
    await expect(manager.stepWorld('default-world', 1 / 60)).rejects.toMatchObject({
      payload: {
        code: PHYSICS_ERROR_CODES.BODY_BINDING_FAILED,
        message:
          'Physics provider step result for backend "provider-runtime" contains an invalid body state sleeping value.',
        context: expect.objectContaining({
          worldId: 'default-world',
          backendId: 'provider-runtime',
          stepCount: 1,
        }),
      },
    })
  })

  it('rejects invalid provider body state material and filter snapshots', async () => {
    const { manager } = createPhysicsManager('webgpu')

    manager.registerBackend({
      id: 'provider-runtime',
      kind: 'rigid-body',
      provider: {
        step: () => ({
          bodyStates: [
            {
              bodyId: 'robot-body',
              material: {
                friction: Number.NaN,
                restitution: null,
                density: null,
              },
            },
          ],
        }),
      },
    })
    manager.registerWorld({
      id: 'default-world',
      backendBindings: [{ backendId: 'provider-runtime' }],
    })
    manager.registerBody({
      id: 'robot-body',
      worldId: 'default-world',
      objectId: 'mesh-1',
      bodyType: 'dynamic',
      mass: 1,
    })

    await expect(manager.startWorld('default-world')).resolves.toBeUndefined()
    await expect(manager.stepWorld('default-world', 1 / 60)).rejects.toMatchObject({
      payload: {
        code: PHYSICS_ERROR_CODES.BODY_BINDING_FAILED,
        message:
          'Physics provider step result for backend "provider-runtime" contains an invalid body state material snapshot.',
        context: expect.objectContaining({
          worldId: 'default-world',
          backendId: 'provider-runtime',
          stepCount: 1,
        }),
      },
    })

    await expect(manager.stopWorld('default-world')).resolves.toBe(true)

    manager.registerBackend({
      id: 'provider-runtime-filter',
      kind: 'rigid-body',
      provider: {
        step: () => ({
          bodyStates: [
            {
              bodyId: 'filter-body',
              filter: {
                collisionMemberships: [16],
                collisionFilters: null,
                solverMemberships: null,
                solverFilters: null,
              },
            },
          ],
        }),
      },
    })
    manager.registerWorld({
      id: 'filter-world',
      backendBindings: [{ backendId: 'provider-runtime-filter' }],
    })
    manager.registerBody({
      id: 'filter-body',
      worldId: 'filter-world',
      objectId: 'mesh-1',
      bodyType: 'dynamic',
      mass: 1,
    })

    await expect(manager.startWorld('filter-world')).resolves.toBeUndefined()
    await expect(manager.stepWorld('filter-world', 1 / 60)).rejects.toMatchObject({
      payload: {
        code: PHYSICS_ERROR_CODES.BODY_BINDING_FAILED,
        message:
          'Physics provider step result for backend "provider-runtime-filter" contains an invalid body state filter collisionMemberships snapshot.',
        context: expect.objectContaining({
          worldId: 'filter-world',
          backendId: 'provider-runtime-filter',
          stepCount: 1,
        }),
      },
    })
  })

  it('rejects invalid provider debug lines', async () => {
    const { manager } = createPhysicsManager('webgpu')

    manager.registerBackend({
      id: 'provider-runtime',
      kind: 'rigid-body',
      provider: {
        step: () => ({
          debugLines: [
            {
              from: [0, Number.NaN, 2],
              to: [3, 4, 5],
            },
          ],
        }),
      },
    })
    manager.registerWorld({
      id: 'default-world',
      backendBindings: [{ backendId: 'provider-runtime' }],
    })
    manager.registerBody({
      id: 'robot-body',
      worldId: 'default-world',
      objectId: 'mesh-1',
      bodyType: 'dynamic',
      mass: 1,
    })

    await expect(manager.startWorld('default-world')).resolves.toBeUndefined()
    await expect(manager.stepWorld('default-world', 1 / 60)).rejects.toMatchObject({
      payload: {
        code: PHYSICS_ERROR_CODES.BODY_BINDING_FAILED,
        message:
          'Physics provider step result for backend "provider-runtime" contains an invalid debug line from point.',
        context: expect.objectContaining({
          worldId: 'default-world',
          backendId: 'provider-runtime',
          stepCount: 1,
        }),
      },
    })
  })

  it('rejects invalid provider contact events', async () => {
    const { manager } = createPhysicsManager('webgpu')

    manager.registerBackend({
      id: 'provider-runtime',
      kind: 'rigid-body',
      provider: {
        step: () => ({
          contacts: [
            {
              bodyAId: 'robot-body',
              bodyBId: 'missing-body',
            },
          ],
        }),
      },
    })
    manager.registerWorld({
      id: 'default-world',
      backendBindings: [{ backendId: 'provider-runtime' }],
    })
    manager.registerBody({
      id: 'robot-body',
      worldId: 'default-world',
      objectId: 'mesh-1',
      bodyType: 'dynamic',
      mass: 1,
    })

    await expect(manager.startWorld('default-world')).resolves.toBeUndefined()
    await expect(manager.stepWorld('default-world', 1 / 60)).rejects.toMatchObject({
      payload: {
        code: PHYSICS_ERROR_CODES.BODY_BINDING_FAILED,
        message:
          'Physics provider step result for backend "provider-runtime" references an unknown contact body.',
        context: expect.objectContaining({
          worldId: 'default-world',
          backendId: 'provider-runtime',
          stepCount: 1,
        }),
      },
    })
  })

  it('reports Rapier provider contact pairs', async () => {
    const { manager } = createPhysicsManager('webgpu', {
      runtimeObjects: [
        {
          id: 'mesh-1',
          name: 'Robot',
          position: [0, 0, 0],
        },
        {
          id: 'mesh-2',
          name: 'Block',
          position: [0, 0, 0],
        },
      ],
    })

    manager.registerBackend({
      id: 'rapier-runtime',
      kind: 'rigid-body',
      provider: createRapierPhysicsProvider(),
    })
    manager.registerWorld({
      id: 'default-world',
      simulation: {
        gravity: [0, 0, 0],
      },
      backendBindings: [{ backendId: 'rapier-runtime' }],
    })
    manager.registerBody({
      id: 'robot-body',
      worldId: 'default-world',
      objectId: 'mesh-1',
      bodyType: 'dynamic',
      mass: 1,
      shape: {
        kind: 'box',
        size: [1, 1, 1],
      },
    })
    manager.registerBody({
      id: 'block-body',
      worldId: 'default-world',
      objectId: 'mesh-2',
      bodyType: 'static',
      shape: {
        kind: 'box',
        size: [1, 1, 1],
      },
    })

    await expect(manager.startWorld('default-world')).resolves.toBeUndefined()
    await expect(manager.stepWorld('default-world', 1 / 60)).resolves.toBeUndefined()

    expect(manager.state.worlds[0]?.recentContacts).toEqual([
      expect.objectContaining({
        bodyAId: 'robot-body',
        bodyBId: 'block-body',
        phase: 'started',
        backendId: 'rapier-runtime',
        stepCount: 1,
      }),
    ])
  })

  it('reports Rapier provider debug lines', async () => {
    const { manager } = createPhysicsManager('webgpu')

    manager.registerBackend({
      id: 'rapier-runtime',
      kind: 'rigid-body',
      provider: createRapierPhysicsProvider(),
    })
    manager.registerWorld({
      id: 'default-world',
      simulation: {
        gravity: [0, 0, 0],
      },
      backendBindings: [{ backendId: 'rapier-runtime' }],
    })
    manager.registerBody({
      id: 'robot-body',
      worldId: 'default-world',
      objectId: 'mesh-1',
      bodyType: 'dynamic',
      mass: 1,
      shape: {
        kind: 'box',
        size: [1, 1, 1],
      },
    })

    await expect(manager.startWorld('default-world')).resolves.toBeUndefined()
    await expect(manager.stepWorld('default-world', 1 / 60)).resolves.toBeUndefined()

    expect(manager.state.worlds[0]?.recentDebugLines.length).toBeGreaterThan(0)
    expect(manager.state.worlds[0]?.recentDebugLines[0]).toMatchObject({
      backendId: 'rapier-runtime',
      stepCount: 1,
    })
    expect(manager.state.worlds[0]?.recentDebugLines[0]?.from).toHaveLength(3)
    expect(manager.state.worlds[0]?.recentDebugLines[0]?.to).toHaveLength(3)
  })

  it('reports Rapier provider body states', async () => {
    const { manager } = createPhysicsManager('webgpu')

    manager.registerBackend({
      id: 'rapier-runtime',
      kind: 'rigid-body',
      provider: createRapierPhysicsProvider(),
    })
    manager.registerWorld({
      id: 'default-world',
      simulation: {
        gravity: [0, -10, 0],
      },
      backendBindings: [{ backendId: 'rapier-runtime' }],
    })
    manager.registerBody({
      id: 'robot-body',
      worldId: 'default-world',
      objectId: 'mesh-1',
      bodyType: 'dynamic',
      mass: 8,
      activation: {
        canSleep: true,
        startAsleep: true,
        ccdEnabled: true,
      },
      shape: {
        kind: 'box',
        size: [1, 1, 1],
      },
    })

    await expect(manager.startWorld('default-world')).resolves.toBeUndefined()
    await expect(manager.stepWorld('default-world', 0.1)).resolves.toBeUndefined()

    expect(manager.state.bodies[0]?.providerState).toMatchObject({
      sleeping: true,
      moving: false,
      ccdEnabled: true,
      linearVelocity: [0, 0, 0],
      angularVelocity: [0, 0, 0],
      backendId: 'rapier-runtime',
      stepCount: 1,
    })
  })

  it('reports Rapier provider step metrics', async () => {
    const { manager } = createPhysicsManager('webgpu')

    manager.registerBackend({
      id: 'rapier-runtime',
      kind: 'rigid-body',
      provider: createRapierPhysicsProvider(),
    })
    manager.registerWorld({
      id: 'default-world',
      simulation: {
        gravity: [0, -10, 0],
      },
      backendBindings: [{ backendId: 'rapier-runtime' }],
    })
    manager.registerBody({
      id: 'robot-body',
      worldId: 'default-world',
      objectId: 'mesh-1',
      bodyType: 'dynamic',
      mass: 8,
      shape: {
        kind: 'box',
        size: [1, 1, 1],
      },
    })

    await expect(manager.startWorld('default-world')).resolves.toBeUndefined()
    await expect(manager.stepWorld('default-world', 0.1)).resolves.toBeUndefined()

    expect(manager.state.worlds[0]?.recentStepMetrics).toMatchObject({
      backendId: 'rapier-runtime',
      stepCount: 1,
    })
    expect(
      manager.state.worlds[0]?.recentStepMetrics?.totalMs ?? 0
    ).toBeGreaterThanOrEqual(0)
  })

  it('exposes validated physics body activation metadata to runtime bindings', async () => {
    const { manager } = createPhysicsManager('webgpu')

    manager.registerBackend({
      id: 'rapier-runtime',
      kind: 'rigid-body',
    })
    manager.registerWorld({
      id: 'default-world',
      backendBindings: [{ backendId: 'rapier-runtime' }],
    })
    manager.registerBody({
      id: 'robot-body',
      worldId: 'default-world',
      objectId: 'mesh-1',
      bodyType: 'dynamic',
      mass: 8,
      activation: {
        canSleep: true,
        startAsleep: true,
        ccdEnabled: true,
      },
    })

    expect(manager.state.bodies[0]).toMatchObject({
      id: 'robot-body',
      activation: {
        canSleep: true,
        startAsleep: true,
        ccdEnabled: true,
      },
    })

    await expect(manager.startWorld('default-world')).resolves.toBeUndefined()

    expect(manager.state.worlds[0]?.boundRuntimeBindings[0]).toMatchObject({
      bodyId: 'robot-body',
      activation: {
        canSleep: true,
        startAsleep: true,
        ccdEnabled: true,
      },
    })
  })

  it('rejects physics world start when body activation metadata is invalid', async () => {
    const { manager } = createPhysicsManager('webgpu')

    manager.registerBackend({
      id: 'rapier-runtime',
      kind: 'rigid-body',
    })
    manager.registerWorld({
      id: 'default-world',
      backendBindings: [{ backendId: 'rapier-runtime' }],
    })
    manager.registerBody({
      id: 'robot-body',
      worldId: 'default-world',
      objectId: 'mesh-1',
      bodyType: 'dynamic',
      mass: 8,
      activation: {
        ccdEnabled: 'yes',
      } as never,
    })

    await expect(manager.startWorld('default-world')).rejects.toMatchObject({
      payload: {
        code: PHYSICS_ERROR_CODES.BODY_BINDING_FAILED,
        message:
          'Physics body "robot-body" in world "default-world" requires ccdEnabled to be a boolean when provided.',
        context: expect.objectContaining({
          worldId: 'default-world',
          bodyId: 'robot-body',
          activation: {
            ccdEnabled: 'yes',
          },
        }),
      },
    })

    expect(manager.state.activeBindingCount).toBe(0)
    expect(manager.state.activeRuntimeBindingCount).toBe(0)
  })

  it('keeps Rapier dynamic bodies asleep when activation requests startAsleep', async () => {
    const { manager } = createPhysicsManager('webgpu')

    manager.registerBackend({
      id: 'rapier-runtime',
      kind: 'rigid-body',
      provider: createRapierPhysicsProvider(),
    })
    manager.registerWorld({
      id: 'default-world',
      simulation: {
        gravity: [0, -10, 0],
      },
      backendBindings: [{ backendId: 'rapier-runtime' }],
    })
    manager.registerBody({
      id: 'robot-body',
      worldId: 'default-world',
      objectId: 'mesh-1',
      bodyType: 'dynamic',
      mass: 8,
      activation: {
        canSleep: true,
        startAsleep: true,
        ccdEnabled: true,
      },
      shape: {
        kind: 'box',
        size: [1, 1, 1],
      },
    })

    await expect(manager.startWorld('default-world')).resolves.toBeUndefined()
    await expect(manager.stepWorld('default-world', 0.1)).resolves.toBeUndefined()

    expect(manager.state.bodies[0]?.transform?.position).toEqual([1, 2, 3])
    expect(manager.state.worlds[0]?.boundRuntimeBindings[0]).toMatchObject({
      bodyId: 'robot-body',
      activation: {
        canSleep: true,
        startAsleep: true,
        ccdEnabled: true,
      },
    })

    await expect(manager.stopWorld('default-world')).resolves.toBe(true)
  })

  it('rejects physics world start when simulation metadata is invalid', async () => {
    const { manager } = createPhysicsManager('webgpu')

    manager.registerBackend({
      id: 'rapier-runtime',
      kind: 'rigid-body',
    })
    manager.registerWorld({
      id: 'default-world',
      simulation: {
        gravity: [0, Number.NaN, 0],
        fixedTimeStepSeconds: 1 / 60,
        maxSubSteps: 2,
      },
      backendBindings: [{ backendId: 'rapier-runtime' }],
    })

    await expect(manager.startWorld('default-world')).rejects.toMatchObject({
      payload: {
        code: PHYSICS_ERROR_CODES.WORLD_BINDING_FAILED,
        message:
          'Physics world "default-world" requires gravity to contain exactly three finite numbers.',
        context: expect.objectContaining({
          worldId: 'default-world',
          simulation: expect.objectContaining({
            gravity: [0, Number.NaN, 0],
          }),
        }),
      },
    })

    expect(manager.state.activeBindingCount).toBe(0)
    expect(manager.state.activeRuntimeBindingCount).toBe(0)
  })

  it('drives physics provider world and body lifecycle through start, step, and stop', async () => {
    const { manager } = createPhysicsManager('webgpu')
    const provider = {
      createWorld: vi.fn(async () => undefined),
      destroyWorld: vi.fn(async () => undefined),
      createBody: vi.fn(async () => undefined),
      syncBodyFromObject: vi.fn(async () => undefined),
      step: vi.fn(async () => undefined),
      disposeBody: vi.fn(async () => undefined),
    }

    manager.registerBackend({
      id: 'provider-runtime',
      label: 'Provider Runtime',
      kind: 'rigid-body',
      provider,
    })
    manager.registerWorld({
      id: 'default-world',
      backendBindings: [
        {
          backendId: 'provider-runtime',
          alias: 'provider',
        },
      ],
    })
    manager.registerBody({
      id: 'robot-body',
      worldId: 'default-world',
      objectId: 'mesh-1',
      bodyType: 'dynamic',
      mass: 8,
    })

    await expect(manager.startWorld('default-world')).resolves.toBeUndefined()
    await expect(manager.stepWorld('default-world', 1 / 120)).resolves.toBeUndefined()
    await expect(manager.stopWorld('default-world')).resolves.toBe(true)

    expect(manager.state.backends[0]).toMatchObject({
      id: 'provider-runtime',
      providerAttached: true,
    })
    expect(provider.createWorld).toHaveBeenCalledWith(
      expect.objectContaining({
        activeBackend: 'webgpu',
        worldId: 'default-world',
        startCount: 1,
        registeredBodyCount: 1,
        backend: expect.objectContaining({
          backendId: 'provider-runtime',
          backendKind: 'rigid-body',
          alias: 'provider',
        }),
        runtimeBindings: [
          expect.objectContaining({
            bodyId: 'robot-body',
            objectId: 'mesh-1',
            resolvedObjectName: 'Robot',
            bodyType: 'dynamic',
            mass: 8,
          }),
        ],
      })
    )
    expect(provider.createBody).toHaveBeenCalledWith(
      expect.objectContaining({
        worldId: 'default-world',
        backend: expect.objectContaining({
          backendId: 'provider-runtime',
        }),
        body: expect.objectContaining({
          bodyId: 'robot-body',
          objectId: 'mesh-1',
        }),
      })
    )
    expect(provider.syncBodyFromObject).toHaveBeenCalledTimes(2)
    expect(provider.step).toHaveBeenCalledWith(
      expect.objectContaining({
        worldId: 'default-world',
        stepCount: 1,
        deltaSeconds: 1 / 120,
        backend: expect.objectContaining({
          backendId: 'provider-runtime',
        }),
        runtimeBindings: [
          expect.objectContaining({
            bodyId: 'robot-body',
            objectId: 'mesh-1',
          }),
        ],
      })
    )
    expect(provider.disposeBody).toHaveBeenCalledWith(
      expect.objectContaining({
        worldId: 'default-world',
        body: expect.objectContaining({
          bodyId: 'robot-body',
        }),
      })
    )
    expect(provider.destroyWorld).toHaveBeenCalledWith(
      expect.objectContaining({
        worldId: 'default-world',
        backend: expect.objectContaining({
          backendId: 'provider-runtime',
        }),
      })
    )
    expect(manager.state.activeBindingCount).toBe(0)
    expect(manager.state.activeRuntimeBindingCount).toBe(0)
  })

  it('applies provider step body transform updates back to runtime objects', async () => {
    const { manager } = createPhysicsManager('webgpu')
    const provider = {
      createWorld: vi.fn(async () => undefined),
      createBody: vi.fn(async () => undefined),
      syncBodyFromObject: vi.fn(async () => undefined),
      step: vi.fn(async () => ({
        bodyTransforms: [
          {
            bodyId: 'robot-body',
            transform: {
              position: [4, 5, 6] as [number, number, number],
              rotation: [0.4, 0.5, 0.6] as [number, number, number],
              scale: [2, 2, 2] as [number, number, number],
            },
          },
        ],
      })),
      disposeBody: vi.fn(async () => undefined),
      destroyWorld: vi.fn(async () => undefined),
    }
    const step = vi.fn(async () => undefined)

    manager.registerBackend({
      id: 'provider-runtime',
      kind: 'rigid-body',
      provider,
    })
    manager.registerWorld({
      id: 'default-world',
      backendBindings: [{ backendId: 'provider-runtime' }],
      step,
    })
    manager.registerBody({
      id: 'robot-body',
      worldId: 'default-world',
      objectId: 'mesh-1',
      bodyType: 'dynamic',
      mass: 8,
      shape: {
        kind: 'box',
        size: [1, 1, 1],
      },
    })

    await expect(manager.startWorld('default-world')).resolves.toBeUndefined()
    await expect(manager.stepWorld('default-world', 1 / 60)).resolves.toBeUndefined()

    expect(manager.state.bodies[0]).toMatchObject({
      id: 'robot-body',
      runtimeBindingActive: true,
      transform: {
        position: [4, 5, 6],
        rotation: [0.4, 0.5, 0.6],
        scale: [2, 2, 2],
      },
    })
    expect(step).toHaveBeenCalledWith(
      expect.objectContaining({
        runtimeBindings: [
          expect.objectContaining({
            bodyId: 'robot-body',
            transform: {
              position: [4, 5, 6],
              rotation: [0.4, 0.5, 0.6],
              scale: [2, 2, 2],
            },
          }),
        ],
      })
    )
  })

  it('rejects invalid provider body transform updates during step', async () => {
    const { manager } = createPhysicsManager('webgpu')
    const provider = {
      createWorld: vi.fn(async () => undefined),
      createBody: vi.fn(async () => undefined),
      syncBodyFromObject: vi.fn(async () => undefined),
      step: vi.fn(async () => ({
        bodyTransforms: [
          {
            bodyId: 'robot-body',
            transform: {
              position: [4, 5, 6] as [number, number, number],
              rotation: [0.4, 0.5, 0.6] as [number, number, number],
              scale: [1, 0, 1] as [number, number, number],
            },
          },
        ],
      })),
    }

    manager.registerBackend({
      id: 'provider-runtime',
      kind: 'rigid-body',
      provider,
    })
    manager.registerWorld({
      id: 'default-world',
      backendBindings: [{ backendId: 'provider-runtime' }],
    })
    manager.registerBody({
      id: 'robot-body',
      worldId: 'default-world',
      objectId: 'mesh-1',
      bodyType: 'dynamic',
      mass: 8,
    })

    await expect(manager.startWorld('default-world')).resolves.toBeUndefined()
    await expect(manager.stepWorld('default-world', 1 / 60)).rejects.toMatchObject({
      payload: {
        code: PHYSICS_ERROR_CODES.BODY_BINDING_FAILED,
        message:
          'Physics body "robot-body" in world "default-world" requires a finite transform with positive scale values.',
        context: expect.objectContaining({
          worldId: 'default-world',
          bodyId: 'robot-body',
          transform: {
            position: [4, 5, 6],
            rotation: [0.4, 0.5, 0.6],
            scale: [1, 0, 1],
          },
        }),
      },
    })

    expect(manager.state).toMatchObject({
      activeWorldId: 'default-world',
      activeBindingCount: 1,
      activeRuntimeBindingCount: 1,
    })
  })

  it('rolls back physics provider world creation when provider body creation fails', async () => {
    const { manager } = createPhysicsManager('webgpu')
    const failure = new Error('provider body shape rejected')
    const release = vi.fn(async () => undefined)
    const decoordinate = vi.fn(async () => undefined)
    const provider = {
      createWorld: vi.fn(async () => undefined),
      destroyWorld: vi.fn(async () => undefined),
      createBody: vi.fn(async () => {
        throw failure
      }),
      disposeBody: vi.fn(async () => undefined),
    }

    manager.registerBackend({
      id: 'provider-runtime',
      kind: 'rigid-body',
      provider,
      release,
    })
    manager.registerWorld({
      id: 'default-world',
      backendBindings: [{ backendId: 'provider-runtime' }],
    })
    manager.registerBody({
      id: 'robot-body',
      worldId: 'default-world',
      objectId: 'mesh-1',
      bodyType: 'dynamic',
      mass: 8,
      decoordinate,
    })

    await expect(manager.startWorld('default-world')).rejects.toMatchObject({
      payload: {
        code: PHYSICS_ERROR_CODES.WORLD_START_FAILED,
        cause: failure,
        context: expect.objectContaining({
          worldId: 'default-world',
          boundBackendCount: 1,
          runtimeBindingCount: 1,
        }),
      },
    })

    expect(provider.createWorld).toHaveBeenCalledOnce()
    expect(provider.createBody).toHaveBeenCalledOnce()
    expect(provider.disposeBody).toHaveBeenCalledWith(
      expect.objectContaining({
        body: expect.objectContaining({
          bodyId: 'robot-body',
        }),
      })
    )
    expect(provider.destroyWorld).toHaveBeenCalledOnce()
    expect(decoordinate).toHaveBeenCalledOnce()
    expect(release).toHaveBeenCalledOnce()
    expect(manager.state.activeBindingCount).toBe(0)
    expect(manager.state.activeRuntimeBindingCount).toBe(0)
    expect(manager.state.worlds[0]).toMatchObject({
      id: 'default-world',
      status: 'failed',
      boundBackendCount: 0,
      boundRuntimeBindingCount: 0,
      lastErrorMessage: 'provider body shape rejected',
    })
  })

  it('records provider step failures while keeping the active world available for cleanup', async () => {
    const { manager, diagnosticsManager } = createPhysicsManager('webgpu')
    const failure = new Error('provider solver diverged')
    const provider = {
      createWorld: vi.fn(async () => undefined),
      createBody: vi.fn(async () => undefined),
      syncBodyFromObject: vi.fn(async () => undefined),
      step: vi.fn(async () => {
        throw failure
      }),
      disposeBody: vi.fn(async () => undefined),
      destroyWorld: vi.fn(async () => undefined),
    }
    const step = vi.fn(async () => undefined)

    manager.registerBackend({
      id: 'provider-runtime',
      kind: 'rigid-body',
      provider,
    })
    manager.registerWorld({
      id: 'default-world',
      backendBindings: [{ backendId: 'provider-runtime' }],
      step,
    })
    manager.registerBody({
      id: 'robot-body',
      worldId: 'default-world',
      objectId: 'mesh-1',
      bodyType: 'dynamic',
      mass: 8,
    })

    await expect(manager.startWorld('default-world')).resolves.toBeUndefined()
    await expect(manager.stepWorld('default-world', 1 / 60)).rejects.toMatchObject({
      payload: {
        code: PHYSICS_ERROR_CODES.WORLD_STEP_FAILED,
        cause: failure,
        context: expect.objectContaining({
          worldId: 'default-world',
          stepCount: 1,
          deltaSeconds: 1 / 60,
          runtimeBindingCount: 1,
        }),
      },
    })

    expect(step).not.toHaveBeenCalled()
    expect(provider.syncBodyFromObject).toHaveBeenCalledTimes(2)
    expect(provider.step).toHaveBeenCalledOnce()
    expect(manager.state).toMatchObject({
      activeWorldId: 'default-world',
      activeBindingCount: 1,
      activeRuntimeBindingCount: 1,
    })
    expect(manager.state.worlds[0]).toMatchObject({
      id: 'default-world',
      status: 'active',
      stepCount: 0,
      lastErrorMessage: 'provider solver diverged',
    })
    expect(diagnosticsManager.getSnapshot().recentErrors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: PHYSICS_ERROR_CODES.WORLD_STEP_FAILED,
          module: 'PhysicsManager',
          action: 'stepWorld',
          cause: failure,
        }),
      ])
    )

    await expect(manager.stopWorld('default-world')).resolves.toBe(true)
    expect(provider.disposeBody).toHaveBeenCalled()
    expect(provider.destroyWorld).toHaveBeenCalled()
    expect(manager.state.activeBindingCount).toBe(0)
    expect(manager.state.activeRuntimeBindingCount).toBe(0)
  })

  it('releases physics provider runtime when disposing an active world', async () => {
    const { manager } = createPhysicsManager('webgpu')
    const provider = {
      createWorld: vi.fn(async () => undefined),
      createBody: vi.fn(async () => undefined),
      syncBodyFromObject: vi.fn(async () => undefined),
      step: vi.fn(async () => undefined),
      disposeBody: vi.fn(async () => undefined),
      destroyWorld: vi.fn(async () => undefined),
    }
    const release = vi.fn(async () => undefined)
    const decoordinate = vi.fn(async () => undefined)
    const stop = vi.fn(async () => undefined)

    manager.registerBackend({
      id: 'provider-runtime',
      kind: 'rigid-body',
      provider,
      release,
    })
    manager.registerWorld({
      id: 'default-world',
      backendBindings: [{ backendId: 'provider-runtime' }],
      stop,
    })
    manager.registerBody({
      id: 'robot-body',
      worldId: 'default-world',
      objectId: 'mesh-1',
      bodyType: 'dynamic',
      mass: 8,
      decoordinate,
    })

    await expect(manager.startWorld('default-world')).resolves.toBeUndefined()
    await expect(manager.dispose()).resolves.toBeUndefined()

    expect(stop).toHaveBeenCalledOnce()
    expect(provider.disposeBody).toHaveBeenCalledWith(
      expect.objectContaining({
        worldId: 'default-world',
        body: expect.objectContaining({
          bodyId: 'robot-body',
        }),
      })
    )
    expect(provider.destroyWorld).toHaveBeenCalledWith(
      expect.objectContaining({
        worldId: 'default-world',
        backend: expect.objectContaining({
          backendId: 'provider-runtime',
        }),
      })
    )
    expect(decoordinate).toHaveBeenCalledOnce()
    expect(release).toHaveBeenCalledOnce()
    expect(manager.state).toMatchObject({
      registeredBackendCount: 0,
      registeredWorldCount: 0,
      registeredBodyCount: 0,
      activeBindingCount: 0,
      activeRuntimeBindingCount: 0,
    })
  })

  it('rejects physics world start when the feature gate is disabled', async () => {
    const { manager, diagnosticsManager } = createPhysicsManager('webgl', {
      featureEnabled: false,
    })

    manager.registerWorld({
      id: 'default-world',
    })

    await expect(manager.startWorld('default-world')).rejects.toMatchObject({
      payload: {
        code: PHYSICS_ERROR_CODES.FEATURE_DISABLED,
        level: 'error',
        module: 'PhysicsManager',
        phase: 'runtime',
        action: 'startWorld',
        context: {
          worldId: 'default-world',
        },
      },
    })

    expect(manager.state.support).toEqual({
      activeBackend: 'webgl',
      mode: 'unsupported',
      reason: 'PhysicsManager is disabled by config.features.physics.enabled.',
    })
    expect(diagnosticsManager.getSnapshot().recentDegradations).toEqual([
      expect.objectContaining({
        module: 'PhysicsManager',
        target: 'physics',
        kind: 'feature-disabled',
        backend: 'webgl',
        phase: 'runtime',
        context: expect.objectContaining({
          worldId: 'default-world',
        }),
      }),
    ])
  })

  it('rejects physics world start when a referenced backend is missing', async () => {
    const { manager } = createPhysicsManager('webgpu')

    manager.registerWorld({
      id: 'default-world',
      backendBindings: [
        {
          backendId: 'rapier-runtime',
        },
      ],
    })

    await expect(manager.startWorld('default-world')).rejects.toMatchObject({
      payload: {
        code: PHYSICS_ERROR_CODES.BACKEND_NOT_FOUND,
        module: 'PhysicsManager',
        action: 'startWorld',
        context: expect.objectContaining({
          worldId: 'default-world',
          backendId: 'rapier-runtime',
        }),
      },
    })
  })

  it('rejects physics world start when backend bindings duplicate the same backend target', async () => {
    const { manager } = createPhysicsManager('webgpu')

    manager.registerBackend({
      id: 'rapier-runtime',
      kind: 'rigid-body',
      acquire: vi.fn(async () => undefined),
    })
    manager.registerWorld({
      id: 'default-world',
      backendBindings: [
        {
          backendId: 'rapier-runtime',
          alias: 'primary',
        },
        {
          backendId: 'rapier-runtime',
          alias: 'secondary',
        },
      ],
    })

    await expect(manager.startWorld('default-world')).rejects.toMatchObject({
      payload: {
        code: PHYSICS_ERROR_CODES.WORLD_BINDING_FAILED,
        message:
          'Physics world "default-world" contains a duplicated backend binding target "rapier-runtime".',
        context: expect.objectContaining({
          worldId: 'default-world',
          backendId: 'rapier-runtime',
        }),
      },
    })

    expect(manager.state.activeBindingCount).toBe(0)
    expect(manager.state.activeRuntimeBindingCount).toBe(0)
  })

  it('rejects physics world start when backend bindings duplicate the same alias', async () => {
    const { manager } = createPhysicsManager('webgpu')

    manager.registerBackend({
      id: 'rapier-runtime',
      kind: 'rigid-body',
    })
    manager.registerBackend({
      id: 'constraint-runtime',
      kind: 'constraint-solver',
    })
    manager.registerWorld({
      id: 'default-world',
      backendBindings: [
        {
          backendId: 'rapier-runtime',
          alias: 'shared-backend',
        },
        {
          backendId: 'constraint-runtime',
          alias: 'shared-backend',
        },
      ],
    })

    await expect(manager.startWorld('default-world')).rejects.toMatchObject({
      payload: {
        code: PHYSICS_ERROR_CODES.WORLD_BINDING_FAILED,
        message:
          'Physics world "default-world" contains a duplicated backend binding alias "shared-backend".',
        context: expect.objectContaining({
          worldId: 'default-world',
          backendId: 'constraint-runtime',
          alias: 'shared-backend',
        }),
      },
    })

    expect(manager.state.activeBindingCount).toBe(0)
    expect(manager.state.activeRuntimeBindingCount).toBe(0)
  })

  it('rejects physics world start when a registered body does not resolve to a scene object', async () => {
    const { manager } = createPhysicsManager('webgpu', {
      runtimeObjects: [],
    })

    manager.registerBackend({
      id: 'rapier-runtime',
      kind: 'rigid-body',
    })
    manager.registerWorld({
      id: 'default-world',
      backendBindings: [
        {
          backendId: 'rapier-runtime',
        },
      ],
    })
    manager.registerBody({
      id: 'robot-body',
      worldId: 'default-world',
      objectId: 'mesh-1',
      objectName: 'Robot',
      bodyType: 'dynamic',
    })

    await expect(manager.startWorld('default-world')).rejects.toMatchObject({
      payload: {
        code: PHYSICS_ERROR_CODES.BODY_BINDING_FAILED,
        module: 'PhysicsManager',
        action: 'startWorld',
        context: expect.objectContaining({
          worldId: 'default-world',
          bodyId: 'robot-body',
          objectId: 'mesh-1',
          objectName: 'Robot',
        }),
      },
    })
  })

  it('rejects physics world start when multiple bodies resolve to the same runtime object', async () => {
    const { manager } = createPhysicsManager('webgpu')

    manager.registerBackend({
      id: 'rapier-runtime',
      kind: 'rigid-body',
    })
    manager.registerWorld({
      id: 'default-world',
      backendBindings: [
        {
          backendId: 'rapier-runtime',
        },
      ],
    })
    manager.registerBody({
      id: 'robot-body',
      worldId: 'default-world',
      objectId: 'mesh-1',
      bodyType: 'dynamic',
      mass: 8,
    })
    manager.registerBody({
      id: 'robot-shadow-body',
      worldId: 'default-world',
      objectId: 'mesh-1',
      objectName: 'Robot',
      bodyType: 'kinematic',
    })

    await expect(manager.startWorld('default-world')).rejects.toMatchObject({
      payload: {
        code: PHYSICS_ERROR_CODES.BODY_BINDING_FAILED,
        message:
          'Physics world "default-world" contains duplicated body runtime binding targets for object "mesh-1".',
        context: expect.objectContaining({
          worldId: 'default-world',
          bodyId: 'robot-shadow-body',
          objectId: 'mesh-1',
          resolvedObjectName: 'Robot',
        }),
      },
    })

    expect(manager.state.activeBindingCount).toBe(0)
    expect(manager.state.activeRuntimeBindingCount).toBe(0)
  })

  it('rejects physics world start when a dynamic body lacks a positive mass', async () => {
    const { manager } = createPhysicsManager('webgpu')

    manager.registerBackend({
      id: 'rapier-runtime',
      kind: 'rigid-body',
    })
    manager.registerWorld({
      id: 'default-world',
      backendBindings: [
        {
          backendId: 'rapier-runtime',
        },
      ],
    })
    manager.registerBody({
      id: 'robot-body',
      worldId: 'default-world',
      objectId: 'mesh-1',
      bodyType: 'dynamic',
    })

    await expect(manager.startWorld('default-world')).rejects.toMatchObject({
      payload: {
        code: PHYSICS_ERROR_CODES.BODY_BINDING_FAILED,
        message:
          'Physics body "robot-body" in world "default-world" requires a positive mass because it is declared as dynamic.',
        context: expect.objectContaining({
          worldId: 'default-world',
          bodyId: 'robot-body',
          bodyType: 'dynamic',
          mass: null,
        }),
      },
    })

    expect(manager.state.activeBindingCount).toBe(0)
    expect(manager.state.activeRuntimeBindingCount).toBe(0)
  })

  it('rejects physics world start when a non-dynamic body declares a positive mass', async () => {
    const { manager } = createPhysicsManager('webgpu')

    manager.registerBackend({
      id: 'rapier-runtime',
      kind: 'rigid-body',
    })
    manager.registerWorld({
      id: 'default-world',
      backendBindings: [
        {
          backendId: 'rapier-runtime',
        },
      ],
    })
    manager.registerBody({
      id: 'robot-body',
      worldId: 'default-world',
      objectId: 'mesh-1',
      bodyType: 'static',
      mass: 5,
    })

    await expect(manager.startWorld('default-world')).rejects.toMatchObject({
      payload: {
        code: PHYSICS_ERROR_CODES.BODY_BINDING_FAILED,
        message:
          'Physics body "robot-body" in world "default-world" cannot declare a positive mass because it is not dynamic.',
        context: expect.objectContaining({
          worldId: 'default-world',
          bodyId: 'robot-body',
          bodyType: 'static',
          mass: 5,
        }),
      },
    })

    expect(manager.state.activeBindingCount).toBe(0)
    expect(manager.state.activeRuntimeBindingCount).toBe(0)
  })

  it('rejects physics world start when body mass metadata is not a finite non-negative number', async () => {
    const { manager } = createPhysicsManager('webgpu')

    manager.registerBackend({
      id: 'rapier-runtime',
      kind: 'rigid-body',
    })
    manager.registerWorld({
      id: 'default-world',
      backendBindings: [
        {
          backendId: 'rapier-runtime',
        },
      ],
    })
    manager.registerBody({
      id: 'robot-body',
      worldId: 'default-world',
      objectId: 'mesh-1',
      bodyType: 'kinematic',
      mass: Number.NaN,
    })

    await expect(manager.startWorld('default-world')).rejects.toMatchObject({
      payload: {
        code: PHYSICS_ERROR_CODES.BODY_BINDING_FAILED,
        message:
          'Physics body "robot-body" in world "default-world" requires a finite non-negative mass value when mass metadata is provided.',
        context: expect.objectContaining({
          worldId: 'default-world',
          bodyId: 'robot-body',
          bodyType: 'kinematic',
          mass: Number.NaN,
        }),
      },
    })

    expect(manager.state.activeBindingCount).toBe(0)
    expect(manager.state.activeRuntimeBindingCount).toBe(0)
  })

  it('exposes validated physics body shape metadata to runtime bindings', async () => {
    const { manager } = createPhysicsManager('webgpu', {
      runtimeObjects: [
        {
          id: 'mesh-1',
          name: 'Robot',
        },
        {
          id: 'mesh-2',
          name: 'Ball',
        },
        {
          id: 'mesh-3',
          name: 'Character',
        },
      ],
    })

    manager.registerBackend({
      id: 'rapier-runtime',
      kind: 'rigid-body',
    })
    manager.registerWorld({
      id: 'default-world',
      backendBindings: [{ backendId: 'rapier-runtime' }],
    })
    manager.registerBody({
      id: 'robot-body',
      worldId: 'default-world',
      objectId: 'mesh-1',
      bodyType: 'dynamic',
      mass: 8,
      shape: {
        kind: 'box',
        size: [1, 2, 3],
      },
    })
    manager.registerBody({
      id: 'ball-body',
      worldId: 'default-world',
      objectId: 'mesh-2',
      bodyType: 'static',
      shape: {
        kind: 'sphere',
        radius: 0.5,
      },
    })
    manager.registerBody({
      id: 'character-body',
      worldId: 'default-world',
      objectId: 'mesh-3',
      bodyType: 'kinematic',
      shape: {
        kind: 'capsule',
        radius: 0.25,
        height: 1.75,
      },
    })

    expect(manager.state.bodies).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: 'robot-body',
          shape: {
            kind: 'box',
            size: [1, 2, 3],
          },
        }),
        expect.objectContaining({
          id: 'ball-body',
          shape: {
            kind: 'sphere',
            radius: 0.5,
          },
        }),
        expect.objectContaining({
          id: 'character-body',
          shape: {
            kind: 'capsule',
            radius: 0.25,
            height: 1.75,
          },
        }),
      ])
    )

    await expect(manager.startWorld('default-world')).resolves.toBeUndefined()

    expect(manager.state.worlds[0]?.boundRuntimeBindings).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          bodyId: 'robot-body',
          shape: {
            kind: 'box',
            size: [1, 2, 3],
          },
        }),
        expect.objectContaining({
          bodyId: 'ball-body',
          shape: {
            kind: 'sphere',
            radius: 0.5,
          },
        }),
        expect.objectContaining({
          bodyId: 'character-body',
          shape: {
            kind: 'capsule',
            radius: 0.25,
            height: 1.75,
          },
        }),
      ])
    )
  })

  it('exposes validated physics body material metadata to runtime bindings', async () => {
    const { manager } = createPhysicsManager('webgpu')

    manager.registerBackend({
      id: 'rapier-runtime',
      kind: 'rigid-body',
    })
    manager.registerWorld({
      id: 'default-world',
      backendBindings: [{ backendId: 'rapier-runtime' }],
    })
    manager.registerBody({
      id: 'robot-body',
      worldId: 'default-world',
      objectId: 'mesh-1',
      bodyType: 'dynamic',
      mass: 8,
      material: {
        friction: 0.7,
        restitution: 0.25,
        density: 1.2,
      },
    })

    expect(manager.state.bodies[0]).toMatchObject({
      id: 'robot-body',
      material: {
        friction: 0.7,
        restitution: 0.25,
        density: 1.2,
      },
    })

    await expect(manager.startWorld('default-world')).resolves.toBeUndefined()

    expect(manager.state.worlds[0]?.boundRuntimeBindings[0]).toMatchObject({
      bodyId: 'robot-body',
      material: {
        friction: 0.7,
        restitution: 0.25,
        density: 1.2,
      },
    })
  })

  it('rejects physics world start when body material metadata is invalid', async () => {
    const { manager } = createPhysicsManager('webgpu')

    manager.registerBackend({
      id: 'rapier-runtime',
      kind: 'rigid-body',
    })
    manager.registerWorld({
      id: 'default-world',
      backendBindings: [{ backendId: 'rapier-runtime' }],
    })
    manager.registerBody({
      id: 'robot-body',
      worldId: 'default-world',
      objectId: 'mesh-1',
      bodyType: 'dynamic',
      mass: 8,
      material: {
        friction: 0.6,
        restitution: 1.5,
      },
    })

    await expect(manager.startWorld('default-world')).rejects.toMatchObject({
      payload: {
        code: PHYSICS_ERROR_CODES.BODY_BINDING_FAILED,
        message:
          'Physics body "robot-body" in world "default-world" requires restitution to be a finite value between 0 and 1 when provided.',
        context: expect.objectContaining({
          worldId: 'default-world',
          bodyId: 'robot-body',
          material: {
            friction: 0.6,
            restitution: 1.5,
          },
        }),
      },
    })

    expect(manager.state.activeBindingCount).toBe(0)
    expect(manager.state.activeRuntimeBindingCount).toBe(0)
  })

  it('exposes validated physics body filter metadata to runtime bindings', async () => {
    const { manager } = createPhysicsManager('webgpu')

    manager.registerBackend({
      id: 'rapier-runtime',
      kind: 'rigid-body',
    })
    manager.registerWorld({
      id: 'default-world',
      backendBindings: [{ backendId: 'rapier-runtime' }],
    })
    manager.registerBody({
      id: 'robot-body',
      worldId: 'default-world',
      objectId: 'mesh-1',
      bodyType: 'dynamic',
      mass: 8,
      filter: {
        collisionMemberships: [0, 2],
        collisionFilters: [0, 1, 2],
        solverMemberships: [2],
        solverFilters: [0, 2],
      },
    })

    expect(manager.state.bodies[0]).toMatchObject({
      id: 'robot-body',
      filter: {
        collisionMemberships: [0, 2],
        collisionFilters: [0, 1, 2],
        solverMemberships: [2],
        solverFilters: [0, 2],
      },
    })

    await expect(manager.startWorld('default-world')).resolves.toBeUndefined()

    expect(manager.state.worlds[0]?.boundRuntimeBindings[0]).toMatchObject({
      bodyId: 'robot-body',
      filter: {
        collisionMemberships: [0, 2],
        collisionFilters: [0, 1, 2],
        solverMemberships: [2],
        solverFilters: [0, 2],
      },
    })
  })

  it('rejects physics world start when body filter metadata is invalid', async () => {
    const { manager } = createPhysicsManager('webgpu')

    manager.registerBackend({
      id: 'rapier-runtime',
      kind: 'rigid-body',
    })
    manager.registerWorld({
      id: 'default-world',
      backendBindings: [{ backendId: 'rapier-runtime' }],
    })
    manager.registerBody({
      id: 'robot-body',
      worldId: 'default-world',
      objectId: 'mesh-1',
      bodyType: 'dynamic',
      mass: 8,
      filter: {
        collisionMemberships: [0, 16],
        collisionFilters: [0],
      },
    })

    await expect(manager.startWorld('default-world')).rejects.toMatchObject({
      payload: {
        code: PHYSICS_ERROR_CODES.BODY_BINDING_FAILED,
        message:
          'Physics body "robot-body" in world "default-world" requires collisionMemberships to contain unique integer group ids between 0 and 15 when provided.',
        context: expect.objectContaining({
          worldId: 'default-world',
          bodyId: 'robot-body',
          filter: {
            collisionMemberships: [0, 16],
            collisionFilters: [0],
          },
        }),
      },
    })

    expect(manager.state.activeBindingCount).toBe(0)
    expect(manager.state.activeRuntimeBindingCount).toBe(0)
  })

  it('rejects physics world start when body shape metadata is invalid', async () => {
    const { manager } = createPhysicsManager('webgpu')

    manager.registerBackend({
      id: 'rapier-runtime',
      kind: 'rigid-body',
    })
    manager.registerWorld({
      id: 'default-world',
      backendBindings: [{ backendId: 'rapier-runtime' }],
    })
    manager.registerBody({
      id: 'robot-body',
      worldId: 'default-world',
      objectId: 'mesh-1',
      bodyType: 'dynamic',
      mass: 8,
      shape: {
        kind: 'box',
        size: [1, 0, 1],
      },
    })

    await expect(manager.startWorld('default-world')).rejects.toMatchObject({
      payload: {
        code: PHYSICS_ERROR_CODES.BODY_BINDING_FAILED,
        message:
          'Physics body "robot-body" in world "default-world" requires a box shape with finite positive size values.',
        context: expect.objectContaining({
          worldId: 'default-world',
          bodyId: 'robot-body',
          shape: {
            kind: 'box',
            size: [1, 0, 1],
          },
        }),
      },
    })

    expect(manager.state.activeBindingCount).toBe(0)
    expect(manager.state.activeRuntimeBindingCount).toBe(0)
  })

  it('rejects physics world start when a body resolves to an invalid runtime transform', async () => {
    const { manager } = createPhysicsManager('webgpu', {
      runtimeObjects: [
        {
          id: 'mesh-1',
          name: 'Robot',
          position: [1, Number.NaN, 3],
          rotation: [0.1, 0.2, 0.3],
          scale: [1, 0, 1],
        },
      ],
    })

    manager.registerBackend({
      id: 'rapier-runtime',
      kind: 'rigid-body',
    })
    manager.registerWorld({
      id: 'default-world',
      backendBindings: [{ backendId: 'rapier-runtime' }],
    })
    manager.registerBody({
      id: 'robot-body',
      worldId: 'default-world',
      objectId: 'mesh-1',
      bodyType: 'dynamic',
      mass: 8,
    })

    await expect(manager.startWorld('default-world')).rejects.toMatchObject({
      payload: {
        code: PHYSICS_ERROR_CODES.BODY_BINDING_FAILED,
        message:
          'Physics body "robot-body" in world "default-world" requires a finite transform with positive scale values.',
        context: expect.objectContaining({
          worldId: 'default-world',
          bodyId: 'robot-body',
          objectId: 'mesh-1',
          transform: {
            position: [1, Number.NaN, 3],
            rotation: [0.1, 0.2, 0.3],
            scale: [1, 0, 1],
          },
        }),
      },
    })

    expect(manager.state.activeBindingCount).toBe(0)
    expect(manager.state.activeRuntimeBindingCount).toBe(0)
  })

  it('rolls back acquired backends when a later backend acquire fails', async () => {
    const { manager } = createPhysicsManager('webgpu')
    const release = vi.fn(async () => undefined)

    manager.registerBackend({
      id: 'rigid-runtime',
      kind: 'rigid-body',
      acquire: vi.fn(async () => undefined),
      release,
    })
    manager.registerBackend({
      id: 'constraint-runtime',
      kind: 'constraint-solver',
      acquire: vi.fn(async () => {
        throw new Error('constraint backend unavailable')
      }),
      release: vi.fn(async () => undefined),
    })
    manager.registerWorld({
      id: 'default-world',
      backendBindings: [
        {
          backendId: 'rigid-runtime',
        },
        {
          backendId: 'constraint-runtime',
        },
      ],
    })
    manager.registerBody({
      id: 'robot-body',
      worldId: 'default-world',
      objectId: 'mesh-1',
      bodyType: 'dynamic',
      mass: 8,
    })

    await expect(manager.startWorld('default-world')).rejects.toMatchObject({
      payload: {
        code: PHYSICS_ERROR_CODES.WORLD_BINDING_FAILED,
        context: expect.objectContaining({
          worldId: 'default-world',
          backendId: 'constraint-runtime',
        }),
      },
    })

    expect(release).toHaveBeenCalledOnce()
    expect(manager.state.activeBindingCount).toBe(0)
    expect(manager.state.worlds[0]).toMatchObject({
      id: 'default-world',
      status: 'failed',
      boundBackendCount: 0,
    })
    expect(manager.state.backends[1]).toMatchObject({
      id: 'constraint-runtime',
      lastErrorMessage: 'constraint backend unavailable',
    })
  })

  it('records structured step failures and keeps failed-step diagnostics visible', async () => {
    const { manager, diagnosticsManager } = createPhysicsManager('webgpu')
    const failure = new Error('constraint solver diverged')

    manager.registerBackend({
      id: 'rapier-runtime',
      kind: 'rigid-body',
    })
    manager.registerWorld({
      id: 'default-world',
      backendBindings: [
        {
          backendId: 'rapier-runtime',
        },
      ],
      start: vi.fn(),
      step: async () => {
        throw failure
      },
    })
    manager.registerBody({
      id: 'robot-body',
      worldId: 'default-world',
      objectId: 'mesh-1',
      bodyType: 'dynamic',
      mass: 8,
    })

    await expect(manager.startWorld('default-world')).resolves.toBeUndefined()
    await expect(manager.stepWorld('default-world', 1 / 30)).rejects.toMatchObject({
      payload: {
        code: PHYSICS_ERROR_CODES.WORLD_STEP_FAILED,
        level: 'error',
        module: 'PhysicsManager',
        phase: 'runtime',
        action: 'stepWorld',
        cause: failure,
        context: {
          worldId: 'default-world',
          stepCount: 1,
          deltaSeconds: 1 / 30,
          bodyCount: 1,
          activeBackend: 'webgpu',
          boundBackendCount: 1,
        },
      },
    })

    expect(manager.state.worlds[0]).toMatchObject({
      id: 'default-world',
      status: 'active',
      startCount: 1,
      stepCount: 0,
      boundBackendCount: 1,
      lastStepDeltaSeconds: 1 / 30,
      lastErrorMessage: 'constraint solver diverged',
    })
    expect(diagnosticsManager.getSnapshot().recentErrors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: PHYSICS_ERROR_CODES.WORLD_STEP_FAILED,
          module: 'PhysicsManager',
          action: 'stepWorld',
          cause: failure,
          context: expect.objectContaining({
            worldId: 'default-world',
            stepCount: 1,
            deltaSeconds: 1 / 30,
            boundBackendCount: 1,
          }),
        }),
      ])
    )
  })

  it('rolls back coordinated bodies when a later body coordination fails', async () => {
    const { manager } = createPhysicsManager('webgpu', {
      runtimeObjects: [
        {
          id: 'mesh-1',
          name: 'Robot',
        },
        {
          id: 'mesh-2',
          name: 'Armature',
        },
      ],
    })
    const decoordinateRobot = vi.fn(async () => undefined)

    manager.registerBackend({
      id: 'rapier-runtime',
      kind: 'rigid-body',
    })
    manager.registerWorld({
      id: 'default-world',
      backendBindings: [
        {
          backendId: 'rapier-runtime',
        },
      ],
    })
    manager.registerBody({
      id: 'robot-body',
      worldId: 'default-world',
      objectId: 'mesh-1',
      bodyType: 'dynamic',
      coordinate: vi.fn(async () => undefined),
      decoordinate: decoordinateRobot,
      mass: 8,
    })
    manager.registerBody({
      id: 'armature-body',
      worldId: 'default-world',
      objectId: 'mesh-2',
      bodyType: 'kinematic',
      coordinate: vi.fn(async () => {
        throw new Error('joint map unavailable')
      }),
      decoordinate: vi.fn(async () => undefined),
    })

    await expect(manager.startWorld('default-world')).rejects.toMatchObject({
      payload: {
        code: PHYSICS_ERROR_CODES.BODY_COORDINATION_FAILED,
        context: expect.objectContaining({
          worldId: 'default-world',
          bodyId: 'armature-body',
          objectId: 'mesh-2',
        }),
      },
    })

    expect(decoordinateRobot).toHaveBeenCalledOnce()
    expect(manager.state.activeBindingCount).toBe(0)
    expect(manager.state.activeRuntimeBindingCount).toBe(0)
    expect(manager.state.worlds[0]).toMatchObject({
      id: 'default-world',
      status: 'failed',
      boundBackendCount: 0,
      boundRuntimeBindingCount: 0,
    })
    expect(manager.state.bodies).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: 'robot-body',
          runtimeBindingActive: false,
        }),
        expect.objectContaining({
          id: 'armature-body',
          runtimeBindingActive: false,
        }),
      ])
    )
  })
})
