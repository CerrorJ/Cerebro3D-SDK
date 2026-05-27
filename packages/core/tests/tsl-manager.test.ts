import { BoxGeometry, Mesh, MeshStandardMaterial } from 'three'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DiagnosticsManager } from '../src/diagnostics/DiagnosticsManager'
import { Logger } from '../src/diagnostics/Logger'
import { TSL_ERROR_CODES } from '../src/diagnostics/error-codes'
import { MaterialManager } from '../src/materials/MaterialManager'
import type { RenderBackendState } from '../src/render/types'
import { ObjectManager } from '../src/scene/ObjectManager'
import { SceneManager } from '../src/scene/SceneManager'
import { createBasicTSLProvider } from '../src/tsl/BasicTSLProvider'
import { TSLManager } from '../src/tsl/TSLManager'

function createDiagnosticsManager(): DiagnosticsManager {
  return new DiagnosticsManager(new Logger('debug'), {
    enabled: true,
    maxStoredErrors: 10,
    maxStoredEvents: 20,
    sdkVersion: 'test-sdk',
  })
}

function createTSLManager(activeBackend: RenderBackendState) {
  const diagnosticsManager = createDiagnosticsManager()
  const capabilityManager = {
    state: {
      backend: activeBackend,
      features: [],
      summary: {
        requestedBackend: 'auto',
        resolvedBackend: activeBackend,
        selectionMode: 'auto-default',
        selectionReason: 'test-backend',
        webgl: activeBackend === 'webgl',
        webgpu: activeBackend === 'webgpu',
        webgl2: true,
        antialias: true,
        precision: 'highp',
        fallbackApplied: false,
        fallbackReason: null,
      },
    },
  }

  return {
    diagnosticsManager,
    capabilityManager,
    manager: new TSLManager(capabilityManager as never, diagnosticsManager),
  }
}

function createCapabilityStub(activeBackend: RenderBackendState) {
  return {
    state: {
      backend: activeBackend,
      features: [],
      summary: {
        requestedBackend: 'auto' as const,
        resolvedBackend: activeBackend,
        selectionMode: 'auto-default' as const,
        selectionReason: 'auto-prefer-webgl-stable-default',
        webgl: activeBackend === 'webgl',
        webgpu: activeBackend === 'webgpu',
        webgl2: true,
        antialias: true,
        precision: 'highp' as const,
        fallbackApplied: false,
        fallbackReason: null,
      },
    },
  }
}

describe('TSLManager', () => {
  beforeEach(() => {
    vi.spyOn(console, 'log').mockImplementation(() => undefined)
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('registers and unregisters tsl graphs while exposing a stable state snapshot', () => {
    const { manager, diagnosticsManager } = createTSLManager('webgpu')
    const activate = vi.fn()

    expect(
      manager.registerGraph({
        id: '  toon-surface  ',
        label: '  Toon Surface  ',
        activate,
      })
    ).toBe(true)
    expect(
      manager.registerGraph({
        id: 'toon-surface',
        activate,
      })
    ).toBe(false)
    expect(manager.registerGraph({ id: '   ', activate })).toBe(false)
    expect(manager.state).toEqual({
      activeBackend: 'webgpu',
      tslSupported: true,
      registeredGraphCount: 1,
      activeGraphCount: 0,
      totalBoundObjectCount: 0,
      activeRuntimeBindingCount: 0,
      graphs: [
        {
          id: 'toon-surface',
          label: 'Toon Surface',
          backend: 'webgpu',
          providerAttached: false,
          status: 'idle',
          activationCount: 0,
          lastActivatedAt: null,
          lastDeactivatedAt: null,
          lastDurationMs: null,
          lastErrorMessage: null,
          graphNodeCount: 0,
          graphNodes: [],
          boundObjectCount: 0,
          boundObjects: [],
          boundRuntimeBindingCount: 0,
          boundRuntimeBindings: [],
          lastActivationResult: null,
        },
      ],
    })
    expect(manager.unregisterGraph('toon-surface')).toBe(true)
    expect(manager.unregisterGraph('toon-surface')).toBe(false)
    expect(manager.state).toEqual({
      activeBackend: 'webgpu',
      tslSupported: true,
      registeredGraphCount: 0,
      activeGraphCount: 0,
      totalBoundObjectCount: 0,
      activeRuntimeBindingCount: 0,
      graphs: [],
    })
    expect(diagnosticsManager.getSnapshot().recentEvents).toEqual([
      expect.objectContaining({
        module: 'TSLManager',
        event: 'tslGraphRegistered',
        context: expect.objectContaining({
          graphId: 'toon-surface',
          backend: 'webgpu',
        }),
      }),
      expect.objectContaining({
        module: 'TSLManager',
        event: 'tslGraphUnregistered',
        context: expect.objectContaining({
          graphId: 'toon-surface',
          backend: 'webgpu',
        }),
      }),
    ])
  })

  it('activates and deactivates tsl graphs on the webgpu backend', async () => {
    const { manager, diagnosticsManager } = createTSLManager('webgpu')
    let resolveActivation: (() => void) | null = null
    const deactivate = vi.fn()

    manager.registerGraph({
      id: 'toon-surface',
      activate: () =>
        new Promise<void>((resolve) => {
          resolveActivation = resolve
        }),
      deactivate,
    })

    const pendingActivation = manager.activateGraph('toon-surface')

    expect(manager.state.activeGraphCount).toBe(0)
    expect(manager.state.graphs[0]).toMatchObject({
      id: 'toon-surface',
      status: 'activating',
      activationCount: 0,
      lastErrorMessage: null,
    })

    await vi.waitFor(() => {
      expect(resolveActivation).not.toBeNull()
    })
    resolveActivation!()
    await expect(pendingActivation).resolves.toBeUndefined()
    await expect(manager.deactivateGraph('toon-surface')).resolves.toBe(true)

    expect(manager.state).toMatchObject({
      activeBackend: 'webgpu',
      tslSupported: true,
      registeredGraphCount: 1,
      activeGraphCount: 0,
      totalBoundObjectCount: 0,
      activeRuntimeBindingCount: 0,
    })
    expect(manager.state.graphs[0]).toMatchObject({
      id: 'toon-surface',
      status: 'idle',
      activationCount: 1,
      lastErrorMessage: null,
    })
    expect(manager.state.graphs[0]?.lastActivatedAt).toEqual(expect.any(Number))
    expect(manager.state.graphs[0]?.lastDeactivatedAt).toEqual(expect.any(Number))
    expect(manager.state.graphs[0]?.lastDurationMs).toEqual(expect.any(Number))
    expect(deactivate).toHaveBeenCalled()
    expect(diagnosticsManager.getSnapshot().recentEvents).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          module: 'TSLManager',
          event: 'tslGraphActivationStarted',
          context: expect.objectContaining({
            graphId: 'toon-surface',
            activation: 1,
          }),
        }),
        expect.objectContaining({
          module: 'TSLManager',
          event: 'tslGraphActivated',
          context: expect.objectContaining({
            graphId: 'toon-surface',
            activation: 1,
          }),
        }),
        expect.objectContaining({
          module: 'TSLManager',
          event: 'tslGraphDeactivated',
          context: expect.objectContaining({
            graphId: 'toon-surface',
          }),
        }),
      ])
    )
  })

  it('drives tsl provider graph lifecycle with resolved binding snapshots', async () => {
    const diagnosticsManager = createDiagnosticsManager()
    const capabilityManager = createCapabilityStub('webgpu')
    const sceneManager = new SceneManager()
    const objectManager = new ObjectManager(sceneManager)
    const materialManager = new MaterialManager(objectManager)
    const hero = new Mesh(new BoxGeometry(), new MeshStandardMaterial())
    const driver = new Mesh(new BoxGeometry(), new MeshStandardMaterial())
    hero.name = 'hero'
    driver.name = 'driver'
    driver.position.set(2, 3, 4)
    objectManager.add(hero)
    objectManager.add(driver)
    const provider = {
      compileGraph: vi.fn(async () => undefined),
      createMaterialOverride: vi.fn(async () => undefined),
      applyGraphToObject: vi.fn(async () => undefined),
      disposeGraph: vi.fn(async () => undefined),
    }
    const activate = vi.fn(async () => undefined)
    const deactivate = vi.fn(async () => undefined)

    const manager = new TSLManager(capabilityManager as never, diagnosticsManager, {
      objectResolver: objectManager,
      materialManager,
    })

    manager.registerGraph({
      id: 'toon-surface',
      label: 'Toon Surface',
      provider,
      nodes: [
        {
          id: 'base-color',
          label: 'Base Color',
          kind: 'input',
        },
        {
          id: 'toon-material',
          kind: 'material',
        },
      ],
      materialBindings: [
        {
          objectName: 'hero',
          color: '#ffaa00',
        },
      ],
      runtimeBindings: [
        {
          id: 'driver-object',
          objectName: 'driver',
          alias: 'driver',
        },
      ],
      activate,
      deactivate,
    })

    await expect(manager.activateGraph('toon-surface')).resolves.toBeUndefined()

    const materialBinding = expect.objectContaining({
      objectId: hero.uuid,
      objectName: 'hero',
      resolvedObjectName: 'hero',
    })
    const runtimeBinding = expect.objectContaining({
      id: 'driver-object',
      objectId: driver.uuid,
      objectName: 'driver',
      resolvedObjectName: 'driver',
      alias: 'driver',
      transform: {
        position: [2, 3, 4],
        rotation: [0, 0, 0],
        scale: [1, 1, 1],
      },
    })

    expect(provider.compileGraph).toHaveBeenCalledWith({
      backend: 'webgpu',
      graphId: 'toon-surface',
      graphLabel: 'Toon Surface',
      activation: 1,
      graphNodes: [
        {
          id: 'base-color',
          label: 'Base Color',
          kind: 'input',
        },
        {
          id: 'toon-material',
          label: null,
          kind: 'material',
        },
      ],
      materialBindings: [materialBinding],
      runtimeBindings: [runtimeBinding],
    })
    expect(provider.createMaterialOverride).toHaveBeenCalledWith(
      expect.objectContaining({
        graphId: 'toon-surface',
        materialBinding,
        materialBindingIndex: 0,
      })
    )
    expect(provider.applyGraphToObject).toHaveBeenCalledWith(
      expect.objectContaining({
        graphId: 'toon-surface',
        materialBinding,
        materialBindingIndex: 0,
      })
    )
    expect(manager.state.graphs[0]).toMatchObject({
      id: 'toon-surface',
      providerAttached: true,
      status: 'active',
      lastActivationResult: {
        status: 'applied',
        label: 'Toon Surface',
        metrics: {
          graphNodeCount: 2,
          materialBindingCount: 1,
          runtimeBindingCount: 1,
          materialOverrideCount: 1,
          appliedObjectCount: 1,
          durationMs: expect.any(Number),
        },
        messages: [],
        activation: 1,
        backend: 'webgpu',
      },
    })

    await expect(manager.deactivateGraph('toon-surface')).resolves.toBe(true)

    expect(deactivate).toHaveBeenCalledOnce()
    expect(provider.disposeGraph).toHaveBeenCalledWith(
      expect.objectContaining({
        graphId: 'toon-surface',
        graphLabel: 'Toon Surface',
        activation: 1,
        materialBindings: [materialBinding],
        runtimeBindings: [runtimeBinding],
      })
    )

    objectManager.disposeObject(hero)
    objectManager.disposeObject(driver)
  })

  it('runs tsl graphs through the basic tsl provider runtime snapshot', async () => {
    const diagnosticsManager = createDiagnosticsManager()
    const capabilityManager = createCapabilityStub('webgpu')
    const sceneManager = new SceneManager()
    const objectManager = new ObjectManager(sceneManager)
    const materialManager = new MaterialManager(objectManager)
    const mesh = new Mesh(
      new BoxGeometry(),
      new MeshStandardMaterial({
        color: '#224466',
      })
    )
    mesh.name = 'hero'
    mesh.position.set(1, 2, 3)
    objectManager.add(mesh)
    const compileGraph = vi.fn(async () => undefined)
    const createMaterialOverride = vi.fn(async () => undefined)
    const applyGraphToObject = vi.fn(async () => undefined)
    const disposeGraph = vi.fn(async () => undefined)
    const provider = createBasicTSLProvider({
      compileGraph,
      createMaterialOverride,
      applyGraphToObject,
      disposeGraph,
    })

    const manager = new TSLManager(capabilityManager as never, diagnosticsManager, {
      objectResolver: objectManager,
      materialManager,
    })

    manager.registerGraph({
      id: 'basic-toon',
      label: 'Basic Toon',
      provider,
      nodes: [
        {
          id: 'input-color',
          kind: 'input',
        },
        {
          id: 'output-surface',
          kind: 'output',
        },
      ],
      materialBindings: [
        {
          objectName: 'hero',
          color: '#ffaa00',
        },
      ],
      activate: vi.fn(async () => undefined),
      deactivate: vi.fn(async () => undefined),
    })

    await expect(manager.activateGraph('basic-toon')).resolves.toBeUndefined()

    expect(compileGraph).toHaveBeenCalledOnce()
    expect(createMaterialOverride).toHaveBeenCalledOnce()
    expect(applyGraphToObject).toHaveBeenCalledOnce()
    expect(provider.getSnapshot()).toEqual({
      activeGraphCount: 1,
      graphs: [
        {
          graphId: 'basic-toon',
          graphLabel: 'Basic Toon',
          activation: 1,
          graphNodes: [
            {
              id: 'input-color',
              label: null,
              kind: 'input',
            },
            {
              id: 'output-surface',
              label: null,
              kind: 'output',
            },
          ],
          materialOverrideCount: 1,
          appliedObjectIds: [mesh.uuid],
          materialBindings: [
            {
              objectId: mesh.uuid,
              objectName: 'hero',
              resolvedObjectName: 'hero',
              transform: {
                position: [1, 2, 3],
                rotation: [0, 0, 0],
                scale: [1, 1, 1],
              },
            },
          ],
          runtimeBindings: [],
        },
      ],
    })
    expect(manager.state.graphs[0]).toMatchObject({
      id: 'basic-toon',
      providerAttached: true,
      status: 'active',
      lastActivationResult: {
        status: 'applied',
        label: 'Basic Toon',
        metrics: {
          graphNodeCount: 2,
          materialBindingCount: 1,
          runtimeBindingCount: 0,
          materialOverrideCount: 1,
          appliedObjectCount: 1,
          durationMs: expect.any(Number),
        },
        messages: [],
        activation: 1,
        backend: 'webgpu',
      },
    })

    await expect(manager.deactivateGraph('basic-toon')).resolves.toBe(true)

    expect(disposeGraph).toHaveBeenCalledOnce()
    expect(provider.getSnapshot()).toEqual({
      activeGraphCount: 0,
      graphs: [],
    })

    objectManager.disposeObject(mesh)
  })

  it('records tsl provider activation results on graph snapshots', async () => {
    const diagnosticsManager = createDiagnosticsManager()
    const capabilityManager = createCapabilityStub('webgpu')
    const sceneManager = new SceneManager()
    const objectManager = new ObjectManager(sceneManager)
    const materialManager = new MaterialManager(objectManager)
    const mesh = new Mesh(new BoxGeometry(), new MeshStandardMaterial())
    mesh.name = 'hero'
    objectManager.add(mesh)
    const provider = {
      compileGraph: vi.fn(async () => ({
        status: 'compiled' as const,
        label: '  Toon Compile  ',
        metrics: {
          graphNodeCount: 0,
          materialBindingCount: 1,
          runtimeBindingCount: 0,
          durationMs: 0.5,
        },
        messages: [' compiled ', ''],
      })),
      createMaterialOverride: vi.fn(async () => undefined),
      applyGraphToObject: vi.fn(async () => undefined),
      disposeGraph: vi.fn(async () => undefined),
    }
    const manager = new TSLManager(capabilityManager as never, diagnosticsManager, {
      objectResolver: objectManager,
      materialManager,
    })

    manager.registerGraph({
      id: 'toon-surface',
      provider,
      materialBindings: [
        {
          objectName: 'hero',
          color: '#ffaa00',
        },
      ],
      activate: vi.fn(async () => undefined),
      deactivate: vi.fn(async () => undefined),
    })

    await expect(manager.activateGraph('toon-surface')).resolves.toBeUndefined()

    expect(manager.state.graphs[0]).toMatchObject({
      id: 'toon-surface',
      status: 'active',
      lastActivationResult: {
        status: 'applied',
        label: 'Toon Compile',
        metrics: {
          materialBindingCount: 1,
          runtimeBindingCount: 0,
          materialOverrideCount: 1,
          appliedObjectCount: 1,
          durationMs: 0.5,
        },
        messages: ['compiled'],
        activation: 1,
        backend: 'webgpu',
      },
    })

    objectManager.disposeObject(mesh)
  })

  it('rejects invalid tsl provider activation results', async () => {
    const diagnosticsManager = createDiagnosticsManager()
    const capabilityManager = createCapabilityStub('webgpu')
    const provider = {
      compileGraph: vi.fn(async () => ({
        metrics: {
          materialBindingCount: -1,
        },
      })),
    }
    const manager = new TSLManager(capabilityManager as never, diagnosticsManager)

    manager.registerGraph({
      id: 'toon-surface',
      provider,
      activate: vi.fn(async () => undefined),
    })

    await expect(manager.activateGraph('toon-surface')).rejects.toMatchObject({
      payload: {
        code: TSL_ERROR_CODES.GRAPH_ACTIVATION_FAILED,
        message:
          'TSL provider activation result for graph "toon-surface" contains an invalid metric "materialBindingCount".',
        context: expect.objectContaining({
          graphId: 'toon-surface',
          backend: 'webgpu',
          activation: 1,
          field: 'materialBindingCount',
        }),
      },
    })
  })

  it('disposes tsl provider graphs and rolls back material bindings when provider apply fails', async () => {
    const diagnosticsManager = createDiagnosticsManager()
    const capabilityManager = createCapabilityStub('webgpu')
    const sceneManager = new SceneManager()
    const objectManager = new ObjectManager(sceneManager)
    const materialManager = new MaterialManager(objectManager)
    const mesh = new Mesh(
      new BoxGeometry(),
      new MeshStandardMaterial({
        color: '#224466',
      })
    )
    const originalMaterial = mesh.material
    mesh.name = 'hero'
    objectManager.add(mesh)
    const failure = new Error('provider material apply failed')
    const provider = {
      compileGraph: vi.fn(async () => undefined),
      createMaterialOverride: vi.fn(async () => undefined),
      applyGraphToObject: vi.fn(async () => {
        throw failure
      }),
      disposeGraph: vi.fn(async () => undefined),
    }

    const manager = new TSLManager(capabilityManager as never, diagnosticsManager, {
      objectResolver: objectManager,
      materialManager,
    })

    manager.registerGraph({
      id: 'toon-surface',
      provider,
      materialBindings: [
        {
          objectName: 'hero',
          color: '#ffaa00',
        },
      ],
      activate: vi.fn(async () => undefined),
    })

    await expect(manager.activateGraph('toon-surface')).rejects.toMatchObject({
      payload: {
        code: TSL_ERROR_CODES.GRAPH_ACTIVATION_FAILED,
        cause: failure,
        context: expect.objectContaining({
          graphId: 'toon-surface',
          boundObjectCount: 1,
        }),
      },
    })

    expect(provider.disposeGraph).toHaveBeenCalledWith(
      expect.objectContaining({
        graphId: 'toon-surface',
        materialBindings: [
          expect.objectContaining({
            objectId: mesh.uuid,
            objectName: 'hero',
          }),
        ],
      })
    )
    expect(mesh.material).toBe(originalMaterial)
    expect((mesh.material as MeshStandardMaterial).color.getHexString()).toBe('224466')
    expect(manager.state.graphs[0]).toMatchObject({
      id: 'toon-surface',
      providerAttached: true,
      status: 'failed',
      boundObjectCount: 0,
      boundRuntimeBindingCount: 0,
      lastErrorMessage: 'provider material apply failed',
    })

    objectManager.disposeObject(mesh)
  })

  it('records provider cleanup failures without replacing the original activation error', async () => {
    const diagnosticsManager = createDiagnosticsManager()
    const capabilityManager = createCapabilityStub('webgpu')
    const sceneManager = new SceneManager()
    const objectManager = new ObjectManager(sceneManager)
    const materialManager = new MaterialManager(objectManager)
    const mesh = new Mesh(
      new BoxGeometry(),
      new MeshStandardMaterial({
        color: '#224466',
      })
    )
    const originalMaterial = mesh.material
    mesh.name = 'hero'
    objectManager.add(mesh)
    const applyFailure = new Error('provider material apply failed')
    const cleanupFailure = new Error('provider dispose failed')
    const provider = {
      compileGraph: vi.fn(async () => undefined),
      createMaterialOverride: vi.fn(async () => undefined),
      applyGraphToObject: vi.fn(async () => {
        throw applyFailure
      }),
      disposeGraph: vi.fn(async () => {
        throw cleanupFailure
      }),
    }

    const manager = new TSLManager(capabilityManager as never, diagnosticsManager, {
      objectResolver: objectManager,
      materialManager,
    })

    manager.registerGraph({
      id: 'toon-surface',
      provider,
      materialBindings: [
        {
          objectName: 'hero',
          color: '#ffaa00',
        },
      ],
      activate: vi.fn(async () => undefined),
    })

    await expect(manager.activateGraph('toon-surface')).rejects.toMatchObject({
      payload: {
        code: TSL_ERROR_CODES.GRAPH_ACTIVATION_FAILED,
        cause: applyFailure,
      },
    })

    expect(provider.disposeGraph).toHaveBeenCalledOnce()
    expect(mesh.material).toBe(originalMaterial)
    expect((mesh.material as MeshStandardMaterial).color.getHexString()).toBe('224466')
    expect(manager.state.graphs[0]).toMatchObject({
      id: 'toon-surface',
      status: 'failed',
      boundObjectCount: 0,
      boundRuntimeBindingCount: 0,
      lastErrorMessage: 'provider material apply failed',
    })
    expect(diagnosticsManager.getSnapshot().recentErrors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: TSL_ERROR_CODES.PROVIDER_CLEANUP_FAILED,
          action: 'disposeProviderGraph',
          cause: cleanupFailure,
          context: expect.objectContaining({
            graphId: 'toon-surface',
            boundObjectCount: 1,
          }),
        }),
        expect.objectContaining({
          code: TSL_ERROR_CODES.GRAPH_ACTIVATION_FAILED,
          action: 'activateGraph',
          cause: applyFailure,
        }),
      ])
    )

    objectManager.disposeObject(mesh)
  })

  it('keeps deactivation cleanup moving when tsl provider dispose fails', async () => {
    const diagnosticsManager = createDiagnosticsManager()
    const capabilityManager = createCapabilityStub('webgpu')
    const sceneManager = new SceneManager()
    const objectManager = new ObjectManager(sceneManager)
    const materialManager = new MaterialManager(objectManager)
    const mesh = new Mesh(
      new BoxGeometry(),
      new MeshStandardMaterial({
        color: '#224466',
      })
    )
    const originalMaterial = mesh.material
    mesh.name = 'hero'
    objectManager.add(mesh)
    const cleanupFailure = new Error('provider dispose failed')
    const provider = {
      compileGraph: vi.fn(async () => undefined),
      createMaterialOverride: vi.fn(async () => undefined),
      applyGraphToObject: vi.fn(async () => undefined),
      disposeGraph: vi.fn(async () => {
        throw cleanupFailure
      }),
    }

    const manager = new TSLManager(capabilityManager as never, diagnosticsManager, {
      objectResolver: objectManager,
      materialManager,
    })

    manager.registerGraph({
      id: 'toon-surface',
      provider,
      materialBindings: [
        {
          objectName: 'hero',
          color: '#ffaa00',
        },
      ],
      activate: vi.fn(async () => undefined),
      deactivate: vi.fn(async () => undefined),
    })

    await expect(manager.activateGraph('toon-surface')).resolves.toBeUndefined()
    await expect(manager.deactivateGraph('toon-surface')).resolves.toBe(true)

    expect(mesh.material).toBe(originalMaterial)
    expect((mesh.material as MeshStandardMaterial).color.getHexString()).toBe('224466')
    expect(manager.state.graphs[0]).toMatchObject({
      id: 'toon-surface',
      status: 'idle',
      boundObjectCount: 0,
      boundRuntimeBindingCount: 0,
    })
    expect(diagnosticsManager.getSnapshot().recentErrors).toEqual([
      expect.objectContaining({
        code: TSL_ERROR_CODES.PROVIDER_CLEANUP_FAILED,
        action: 'disposeProviderGraph',
        cause: cleanupFailure,
        context: expect.objectContaining({
          graphId: 'toon-surface',
          boundObjectCount: 1,
        }),
      }),
    ])

    objectManager.disposeObject(mesh)
  })

  it('rejects tsl activation on unsupported backends and records the degradation boundary', async () => {
    const { manager, diagnosticsManager } = createTSLManager('webgl')
    const activate = vi.fn()

    manager.registerGraph({
      id: 'toon-surface',
      activate,
    })

    await expect(manager.activateGraph('toon-surface')).rejects.toMatchObject({
      payload: {
        code: TSL_ERROR_CODES.BACKEND_UNSUPPORTED,
        level: 'error',
        module: 'TSLManager',
        phase: 'runtime',
        action: 'activateGraph',
        context: {
          graphId: 'toon-surface',
          requiredBackend: 'webgpu',
          activeBackend: 'webgl',
        },
      },
    })

    expect(activate).not.toHaveBeenCalled()
    expect(manager.state).toEqual({
      activeBackend: 'webgl',
      tslSupported: false,
      registeredGraphCount: 1,
      activeGraphCount: 0,
      totalBoundObjectCount: 0,
      activeRuntimeBindingCount: 0,
      graphs: [
        {
          id: 'toon-surface',
          label: null,
          backend: 'webgpu',
          providerAttached: false,
          status: 'idle',
          activationCount: 0,
          lastActivatedAt: null,
          lastDeactivatedAt: null,
          lastDurationMs: null,
          lastErrorMessage: null,
          graphNodeCount: 0,
          graphNodes: [],
          boundObjectCount: 0,
          boundObjects: [],
          boundRuntimeBindingCount: 0,
          boundRuntimeBindings: [],
          lastActivationResult: null,
        },
      ],
    })
    expect(diagnosticsManager.getSnapshot().recentDegradations).toEqual([
      expect.objectContaining({
        module: 'TSLManager',
        target: 'tsl',
        kind: 'unsupported',
        backend: 'webgl',
        phase: 'runtime',
        context: expect.objectContaining({
          graphId: 'toon-surface',
          requiredBackend: 'webgpu',
          activeBackend: 'webgl',
        }),
      }),
    ])
    expect(diagnosticsManager.getSnapshot().recentErrors).toEqual([
      expect.objectContaining({
        code: TSL_ERROR_CODES.BACKEND_UNSUPPORTED,
        module: 'TSLManager',
        action: 'activateGraph',
      }),
    ])
  })

  it('records structured activation failures and leaves failed-state diagnostics behind', async () => {
    const { manager, diagnosticsManager } = createTSLManager('webgpu')
    const failure = new Error('node graph compile failed')

    manager.registerGraph({
      id: 'toon-surface',
      activate: async () => {
        throw failure
      },
    })

    await expect(manager.activateGraph('toon-surface')).rejects.toMatchObject({
      payload: {
        code: TSL_ERROR_CODES.GRAPH_ACTIVATION_FAILED,
        level: 'error',
        module: 'TSLManager',
        phase: 'runtime',
        action: 'activateGraph',
        cause: failure,
        context: {
          graphId: 'toon-surface',
          backend: 'webgpu',
          activation: 1,
        },
      },
    })

    expect(manager.state.graphs[0]).toMatchObject({
      id: 'toon-surface',
      backend: 'webgpu',
      status: 'failed',
      activationCount: 1,
      lastErrorMessage: 'node graph compile failed',
    })
    expect(manager.state.graphs[0]?.lastActivatedAt).toEqual(expect.any(Number))
    expect(manager.state.graphs[0]?.lastDurationMs).toEqual(expect.any(Number))
    expect(diagnosticsManager.getSnapshot().recentErrors).toEqual([
      expect.objectContaining({
        code: TSL_ERROR_CODES.GRAPH_ACTIVATION_FAILED,
        module: 'TSLManager',
        action: 'activateGraph',
        cause: failure,
        context: expect.objectContaining({
          graphId: 'toon-surface',
          backend: 'webgpu',
          activation: 1,
        }),
      }),
    ])
  })

  it('binds named material targets through resolved object ids and restores them on deactivate', async () => {
    const diagnosticsManager = createDiagnosticsManager()
    const capabilityManager = createCapabilityStub('webgpu')
    const sceneManager = new SceneManager()
    const objectManager = new ObjectManager(sceneManager)
    const materialManager = new MaterialManager(objectManager)
    const mesh = new Mesh(
      new BoxGeometry(),
      new MeshStandardMaterial({
        color: '#224466',
      })
    )
    const originalMaterial = mesh.material
    mesh.name = 'robot'
    objectManager.add(mesh)

    const manager = new TSLManager(capabilityManager as never, diagnosticsManager, {
      objectResolver: objectManager,
      materialManager,
    })

    manager.registerGraph({
      id: 'toon-surface',
      materialBindings: [
        {
          objectName: 'robot',
          color: ' #ff8800 ',
          wireframe: true,
        },
      ],
      activate: vi.fn(),
      deactivate: vi.fn(),
    })

    await expect(manager.activateGraph('toon-surface')).resolves.toBeUndefined()

    expect((mesh.material as MeshStandardMaterial).color.getHexString()).toBe('ff8800')
    expect((mesh.material as MeshStandardMaterial).wireframe).toBe(true)
    expect(manager.state).toMatchObject({
      activeGraphCount: 1,
      totalBoundObjectCount: 1,
      activeRuntimeBindingCount: 0,
      graphs: [
        {
          id: 'toon-surface',
          status: 'active',
          boundObjectCount: 1,
          boundObjects: [
            {
              objectId: mesh.uuid,
              objectName: 'robot',
              resolvedObjectName: 'robot',
              transform: {
                position: [0, 0, 0],
                rotation: [0, 0, 0],
                scale: [1, 1, 1],
              },
            },
          ],
          boundRuntimeBindingCount: 0,
          boundRuntimeBindings: [],
        },
      ],
    })

    await expect(manager.deactivateGraph('toon-surface')).resolves.toBe(true)

    expect(mesh.material).toBe(originalMaterial)
    expect((mesh.material as MeshStandardMaterial).color.getHexString()).toBe('224466')
    expect((mesh.material as MeshStandardMaterial).wireframe).toBe(false)

    objectManager.disposeObject(mesh)
  })

  it('rolls back partially applied bindings and blocks cross-graph conflicts by resolved object id', async () => {
    const diagnosticsManager = createDiagnosticsManager()
    const capabilityManager = createCapabilityStub('webgpu')
    const sceneManager = new SceneManager()
    const objectManager = new ObjectManager(sceneManager)
    const materialManager = new MaterialManager(objectManager)
    const mesh = new Mesh(
      new BoxGeometry(),
      new MeshStandardMaterial({
        color: '#335577',
      })
    )
    const originalMaterial = mesh.material
    mesh.name = 'robot'
    objectManager.add(mesh)

    const manager = new TSLManager(capabilityManager as never, diagnosticsManager, {
      objectResolver: objectManager,
      materialManager,
    })

    manager.registerGraph({
      id: 'broken-graph',
      materialBindings: [
        {
          objectName: 'robot',
          color: '#ffaa00',
        },
        {
          objectName: 'missing',
          wireframe: true,
        },
      ],
      activate: vi.fn(),
    })

    await expect(manager.activateGraph('broken-graph')).rejects.toMatchObject({
      payload: {
        code: TSL_ERROR_CODES.GRAPH_BINDING_FAILED,
      },
    })
    expect(mesh.material).toBe(originalMaterial)
    expect((mesh.material as MeshStandardMaterial).color.getHexString()).toBe('335577')
    expect(manager.state.totalBoundObjectCount).toBe(0)
    expect(manager.state.graphs[0]).toMatchObject({
      id: 'broken-graph',
      status: 'failed',
      boundObjectCount: 0,
      boundObjects: [],
    })

    manager.registerGraph({
      id: 'primary-graph',
      materialBindings: [
        {
          objectName: 'robot',
          color: '#44aaee',
        },
      ],
      activate: vi.fn(),
    })
    manager.registerGraph({
      id: 'conflict-graph',
      materialBindings: [
        {
          objectId: mesh.uuid,
          wireframe: true,
        },
      ],
      activate: vi.fn(),
    })

    await expect(manager.activateGraph('primary-graph')).resolves.toBeUndefined()
    await expect(manager.activateGraph('conflict-graph')).rejects.toMatchObject({
      payload: {
        code: TSL_ERROR_CODES.GRAPH_BINDING_FAILED,
        context: expect.objectContaining({
          objectId: mesh.uuid,
          ownerGraphId: 'primary-graph',
        }),
      },
    })
    expect(manager.state.totalBoundObjectCount).toBe(1)
    expect((mesh.material as MeshStandardMaterial).color.getHexString()).toBe('44aaee')

    await expect(manager.deactivateGraph('primary-graph')).resolves.toBe(true)
    expect(mesh.material).toBe(originalMaterial)

    objectManager.disposeObject(mesh)
  })

  it('rejects duplicated material binding targets within the same graph', async () => {
    const diagnosticsManager = createDiagnosticsManager()
    const capabilityManager = createCapabilityStub('webgpu')
    const sceneManager = new SceneManager()
    const objectManager = new ObjectManager(sceneManager)
    const materialManager = new MaterialManager(objectManager)
    const mesh = new Mesh(new BoxGeometry(), new MeshStandardMaterial())
    mesh.name = 'robot'
    objectManager.add(mesh)

    const manager = new TSLManager(capabilityManager as never, diagnosticsManager, {
      objectResolver: objectManager,
      materialManager,
    })

    manager.registerGraph({
      id: 'toon-surface',
      materialBindings: [
        {
          objectName: 'robot',
          color: '#ff8800',
        },
        {
          objectId: mesh.uuid,
          wireframe: true,
        },
      ],
      activate: vi.fn(),
    })

    await expect(manager.activateGraph('toon-surface')).rejects.toMatchObject({
      payload: {
        code: TSL_ERROR_CODES.GRAPH_BINDING_FAILED,
        message:
          `TSL graph "toon-surface" contains duplicated material binding targets for object "${mesh.uuid}".`,
        context: expect.objectContaining({
          graphId: 'toon-surface',
          objectId: mesh.uuid,
          resolvedObjectName: 'robot',
        }),
      },
    })

    expect(manager.state.totalBoundObjectCount).toBe(0)
    expect(manager.state.activeRuntimeBindingCount).toBe(0)

    objectManager.disposeObject(mesh)
  })

  it('rejects material bindings with an empty color override', async () => {
    const diagnosticsManager = createDiagnosticsManager()
    const capabilityManager = createCapabilityStub('webgpu')
    const sceneManager = new SceneManager()
    const objectManager = new ObjectManager(sceneManager)
    const materialManager = new MaterialManager(objectManager)
    const mesh = new Mesh(new BoxGeometry(), new MeshStandardMaterial())
    mesh.name = 'robot'
    objectManager.add(mesh)

    const manager = new TSLManager(capabilityManager as never, diagnosticsManager, {
      objectResolver: objectManager,
      materialManager,
    })

    manager.registerGraph({
      id: 'toon-surface',
      materialBindings: [
        {
          objectName: 'robot',
          color: '   ',
        },
      ],
      activate: vi.fn(),
    })

    await expect(manager.activateGraph('toon-surface')).rejects.toMatchObject({
      payload: {
        code: TSL_ERROR_CODES.GRAPH_BINDING_FAILED,
        message:
          'TSL graph "toon-surface" contains a material binding with an empty color override.',
        context: expect.objectContaining({
          graphId: 'toon-surface',
          objectId: mesh.uuid,
          color: '   ',
        }),
      },
    })

    expect(manager.state.totalBoundObjectCount).toBe(0)
    expect(manager.state.activeRuntimeBindingCount).toBe(0)

    objectManager.disposeObject(mesh)
  })

  it('rejects material bindings with invalid override metadata', async () => {
    const diagnosticsManager = createDiagnosticsManager()
    const capabilityManager = createCapabilityStub('webgpu')
    const sceneManager = new SceneManager()
    const objectManager = new ObjectManager(sceneManager)
    const materialManager = new MaterialManager(objectManager)
    const mesh = new Mesh(new BoxGeometry(), new MeshStandardMaterial())
    mesh.name = 'robot'
    objectManager.add(mesh)

    const manager = new TSLManager(capabilityManager as never, diagnosticsManager, {
      objectResolver: objectManager,
      materialManager,
    })

    manager.registerGraph({
      id: 'broken-color-graph',
      materialBindings: [
        {
          objectName: 'robot',
          color: Number.NaN as never,
        },
      ],
      activate: vi.fn(),
    })

    await expect(manager.activateGraph('broken-color-graph')).rejects.toMatchObject({
      payload: {
        code: TSL_ERROR_CODES.GRAPH_BINDING_FAILED,
        message:
          'TSL graph "broken-color-graph" contains a material binding with an invalid color override.',
        context: expect.objectContaining({
          graphId: 'broken-color-graph',
          objectId: mesh.uuid,
          color: Number.NaN,
        }),
      },
    })

    manager.registerGraph({
      id: 'broken-color-format-graph',
      materialBindings: [
        {
          objectName: 'robot',
          color: 'tomato',
        },
      ],
      activate: vi.fn(),
    })

    await expect(manager.activateGraph('broken-color-format-graph')).rejects.toMatchObject({
      payload: {
        code: TSL_ERROR_CODES.GRAPH_BINDING_FAILED,
        message:
          'TSL graph "broken-color-format-graph" contains a material binding with an invalid color override.',
        context: expect.objectContaining({
          graphId: 'broken-color-format-graph',
          objectId: mesh.uuid,
          color: 'tomato',
          expectedFormat: '#rgb | #rrggbb',
        }),
      },
    })

    manager.registerGraph({
      id: 'broken-wireframe-graph',
      materialBindings: [
        {
          objectName: 'robot',
          wireframe: 'yes' as never,
        },
      ],
      activate: vi.fn(),
    })

    await expect(manager.activateGraph('broken-wireframe-graph')).rejects.toMatchObject({
      payload: {
        code: TSL_ERROR_CODES.GRAPH_BINDING_FAILED,
        message:
          'TSL graph "broken-wireframe-graph" contains a material binding with an invalid wireframe override.',
        context: expect.objectContaining({
          graphId: 'broken-wireframe-graph',
          objectId: mesh.uuid,
          wireframe: 'yes',
        }),
      },
    })

    expect(manager.state.totalBoundObjectCount).toBe(0)
    expect(manager.state.activeRuntimeBindingCount).toBe(0)

    objectManager.disposeObject(mesh)
  })

  it('coordinates graph runtime bindings through resolved object snapshots and clears them on deactivate', async () => {
    const diagnosticsManager = createDiagnosticsManager()
    const capabilityManager = createCapabilityStub('webgpu')
    const sceneManager = new SceneManager()
    const objectManager = new ObjectManager(sceneManager)
    const materialManager = new MaterialManager(objectManager)
    const mesh = new Mesh(
      new BoxGeometry(),
      new MeshStandardMaterial({
        color: '#447799',
      })
    )
    mesh.name = 'robot'
    mesh.position.set(1, 2, 3)
    mesh.rotation.set(0.1, 0.2, 0.3)
    objectManager.add(mesh)
    const coordinate = vi.fn(async () => undefined)
    const deactivate = vi.fn(async () => undefined)
    const decoordinate = vi.fn(async () => undefined)

    const manager = new TSLManager(capabilityManager as never, diagnosticsManager, {
      objectResolver: objectManager,
      materialManager,
    })

    manager.registerGraph({
      id: 'toon-surface',
      runtimeBindings: [
        {
          id: 'hero-object',
          objectName: 'robot',
          alias: 'hero',
        },
      ],
      coordinate,
      activate: vi.fn(async () => undefined),
      deactivate,
      decoordinate,
    })

    await expect(manager.activateGraph('toon-surface')).resolves.toBeUndefined()

    expect(coordinate).toHaveBeenCalledWith({
      backend: 'webgpu',
      activation: 1,
      runtimeBindings: [
        {
          id: 'hero-object',
          objectId: mesh.uuid,
          objectName: 'robot',
          resolvedObjectName: 'robot',
          alias: 'hero',
          transform: {
            position: [1, 2, 3],
            rotation: [0.1, 0.2, 0.3],
            scale: [1, 1, 1],
          },
        },
      ],
    })
    expect(manager.state).toMatchObject({
      activeGraphCount: 1,
      activeRuntimeBindingCount: 1,
      graphs: [
        {
          id: 'toon-surface',
          status: 'active',
          boundRuntimeBindingCount: 1,
          boundRuntimeBindings: [
            {
              id: 'hero-object',
              objectId: mesh.uuid,
              objectName: 'robot',
              resolvedObjectName: 'robot',
              alias: 'hero',
              transform: {
                position: [1, 2, 3],
                rotation: [0.1, 0.2, 0.3],
                scale: [1, 1, 1],
              },
            },
          ],
        },
      ],
    })

    await expect(manager.deactivateGraph('toon-surface')).resolves.toBe(true)

    expect(deactivate).toHaveBeenCalledWith({
      backend: 'webgpu',
      activation: 1,
      materialBindings: [],
      runtimeBindings: [
        {
          id: 'hero-object',
          objectId: mesh.uuid,
          objectName: 'robot',
          resolvedObjectName: 'robot',
          alias: 'hero',
          transform: {
            position: [1, 2, 3],
            rotation: [0.1, 0.2, 0.3],
            scale: [1, 1, 1],
          },
        },
      ],
    })
    expect(decoordinate).toHaveBeenCalledWith({
      backend: 'webgpu',
      activation: 1,
      runtimeBindings: [
        {
          id: 'hero-object',
          objectId: mesh.uuid,
          objectName: 'robot',
          resolvedObjectName: 'robot',
          alias: 'hero',
          transform: {
            position: [1, 2, 3],
            rotation: [0.1, 0.2, 0.3],
            scale: [1, 1, 1],
          },
        },
      ],
    })
    expect(manager.state.activeRuntimeBindingCount).toBe(0)

    objectManager.disposeObject(mesh)
  })

  it('rejects duplicated runtime binding ids within the same graph', async () => {
    const diagnosticsManager = createDiagnosticsManager()
    const capabilityManager = createCapabilityStub('webgpu')
    const sceneManager = new SceneManager()
    const objectManager = new ObjectManager(sceneManager)
    const materialManager = new MaterialManager(objectManager)
    const mesh = new Mesh(new BoxGeometry(), new MeshStandardMaterial())
    mesh.name = 'robot'
    objectManager.add(mesh)

    const manager = new TSLManager(capabilityManager as never, diagnosticsManager, {
      objectResolver: objectManager,
      materialManager,
    })

    manager.registerGraph({
      id: 'toon-surface',
      runtimeBindings: [
        {
          id: 'hero-object',
          objectName: 'robot',
          alias: 'hero-primary',
        },
        {
          id: 'hero-object',
          objectId: mesh.uuid,
          alias: 'hero-secondary',
        },
      ],
      activate: vi.fn(),
    })

    await expect(manager.activateGraph('toon-surface')).rejects.toMatchObject({
      payload: {
        code: TSL_ERROR_CODES.RUNTIME_BINDING_FAILED,
        message:
          'TSL graph "toon-surface" contains a duplicated runtime binding id "hero-object".',
        context: expect.objectContaining({
          graphId: 'toon-surface',
          bindingId: 'hero-object',
        }),
      },
    })

    expect(manager.state.totalBoundObjectCount).toBe(0)
    expect(manager.state.activeRuntimeBindingCount).toBe(0)

    objectManager.disposeObject(mesh)
  })

  it('rejects duplicated runtime binding aliases within the same graph', async () => {
    const diagnosticsManager = createDiagnosticsManager()
    const capabilityManager = createCapabilityStub('webgpu')
    const sceneManager = new SceneManager()
    const objectManager = new ObjectManager(sceneManager)
    const materialManager = new MaterialManager(objectManager)
    const hero = new Mesh(new BoxGeometry(), new MeshStandardMaterial())
    hero.name = 'robot'
    const sidekick = new Mesh(new BoxGeometry(), new MeshStandardMaterial())
    sidekick.name = 'assistant'
    objectManager.add(hero)
    objectManager.add(sidekick)

    const manager = new TSLManager(capabilityManager as never, diagnosticsManager, {
      objectResolver: objectManager,
      materialManager,
    })

    manager.registerGraph({
      id: 'toon-surface',
      runtimeBindings: [
        {
          id: 'hero-object',
          objectName: 'robot',
          alias: 'shared-runtime',
        },
        {
          id: 'assistant-object',
          objectName: 'assistant',
          alias: 'shared-runtime',
        },
      ],
      activate: vi.fn(),
    })

    await expect(manager.activateGraph('toon-surface')).rejects.toMatchObject({
      payload: {
        code: TSL_ERROR_CODES.RUNTIME_BINDING_FAILED,
        message:
          'TSL graph "toon-surface" contains a duplicated runtime binding alias "shared-runtime".',
        context: expect.objectContaining({
          graphId: 'toon-surface',
          bindingId: 'assistant-object',
          alias: 'shared-runtime',
        }),
      },
    })

    expect(manager.state.totalBoundObjectCount).toBe(0)
    expect(manager.state.activeRuntimeBindingCount).toBe(0)

    objectManager.disposeObject(hero)
    objectManager.disposeObject(sidekick)
  })

  it('rejects duplicated runtime binding targets within the same graph', async () => {
    const diagnosticsManager = createDiagnosticsManager()
    const capabilityManager = createCapabilityStub('webgpu')
    const sceneManager = new SceneManager()
    const objectManager = new ObjectManager(sceneManager)
    const materialManager = new MaterialManager(objectManager)
    const mesh = new Mesh(new BoxGeometry(), new MeshStandardMaterial())
    mesh.name = 'robot'
    objectManager.add(mesh)

    const manager = new TSLManager(capabilityManager as never, diagnosticsManager, {
      objectResolver: objectManager,
      materialManager,
    })

    manager.registerGraph({
      id: 'toon-surface',
      runtimeBindings: [
        {
          id: 'hero-object',
          objectName: 'robot',
          alias: 'hero-primary',
        },
        {
          id: 'hero-shadow-object',
          objectId: mesh.uuid,
          alias: 'hero-secondary',
        },
      ],
      activate: vi.fn(),
    })

    await expect(manager.activateGraph('toon-surface')).rejects.toMatchObject({
      payload: {
        code: TSL_ERROR_CODES.RUNTIME_BINDING_FAILED,
        message:
          `TSL graph "toon-surface" contains duplicated runtime binding targets for object "${mesh.uuid}".`,
        context: expect.objectContaining({
          graphId: 'toon-surface',
          bindingId: 'hero-shadow-object',
          objectId: mesh.uuid,
          resolvedObjectName: 'robot',
        }),
      },
    })

    expect(manager.state.totalBoundObjectCount).toBe(0)
    expect(manager.state.activeRuntimeBindingCount).toBe(0)

    objectManager.disposeObject(mesh)
  })
})
