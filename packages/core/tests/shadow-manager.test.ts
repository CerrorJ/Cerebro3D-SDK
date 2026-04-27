import {
  BasicShadowMap,
  DirectionalLight,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  PCFShadowMap,
  PCFSoftShadowMap,
  WebGLRenderer,
} from 'three'
import { describe, expect, it, vi } from 'vitest'
import { DiagnosticsManager } from '../src/diagnostics/DiagnosticsManager'
import { Logger } from '../src/diagnostics/Logger'
import { ShadowManager } from '../src/shadow/ShadowManager'

function createDiagnosticsManager() {
  return new DiagnosticsManager(new Logger('debug'), {
    enabled: true,
    maxStoredErrors: 10,
    maxStoredEvents: 10,
    sdkVersion: 'test-sdk',
  })
}

describe('ShadowManager', () => {
  it('applies global shadow state, presets, and advanced shadow camera tuning', () => {
    const renderer = {
      shadowMap: {
        enabled: false,
        type: BasicShadowMap,
      },
    } as unknown as WebGLRenderer
    const light = new DirectionalLight()
    const objectManager = {
      findByName: vi.fn(() => null),
      findById: vi.fn(() => null),
    }
    const manager = new ShadowManager(
      {
        instance: renderer,
      } as never,
      {
        mainDirectionalLight: light,
      } as never,
      objectManager as never
    )

    manager.init()

    expect(manager.state).toMatchObject({
      enabled: false,
      quality: 'medium',
      bias: -0.0006,
      normalBias: 0.01,
      coverage: 40,
      maxDistance: 200,
    })
    expect(renderer.shadowMap.enabled).toBe(false)
    expect(renderer.shadowMap.type).toBe(PCFShadowMap)
    expect(light.castShadow).toBe(false)
    expect(light.shadow.bias).toBeCloseTo(-0.0006)
    expect(light.shadow.normalBias).toBeCloseTo(0.01)
    expect(light.shadow.mapSize.x).toBe(1024)
    expect(light.shadow.camera.left).toBe(-40)
    expect(light.shadow.camera.right).toBe(40)
    expect(light.shadow.camera.top).toBe(40)
    expect(light.shadow.camera.bottom).toBe(-40)
    expect(light.shadow.camera.far).toBe(200)

    manager.setEnabled(true)
    manager.setQuality('high')
    manager.setBias(-0.003)
    manager.setNormalBias(0.4)
    manager.setCoverage(72)
    manager.setMaxDistance(320)

    expect(manager.state).toMatchObject({
      enabled: true,
      quality: 'high',
      bias: -0.003,
      normalBias: 0.4,
      coverage: 72,
      maxDistance: 320,
    })
    expect(renderer.shadowMap.enabled).toBe(true)
    expect(renderer.shadowMap.type).toBe(PCFSoftShadowMap)
    expect(light.castShadow).toBe(true)
    expect(light.shadow.mapSize.x).toBe(2048)
    expect(light.shadow.bias).toBeCloseTo(-0.003)
    expect(light.shadow.normalBias).toBeCloseTo(0.4)
    expect(light.shadow.camera.left).toBe(-72)
    expect(light.shadow.camera.right).toBe(72)
    expect(light.shadow.camera.top).toBe(72)
    expect(light.shadow.camera.bottom).toBe(-72)
    expect(light.shadow.camera.far).toBe(320)
  })

  it('tracks cast/receive state by name and clears object shadow flags', () => {
    const renderer = {
      shadowMap: {
        enabled: false,
        type: BasicShadowMap,
      },
    } as unknown as WebGLRenderer
    const light = new DirectionalLight()
    const object = new Object3D()
    const mesh = new Mesh(undefined, new MeshStandardMaterial())

    object.name = 'robot'
    object.add(mesh)

    const manager = new ShadowManager(
      {
        instance: renderer,
      } as never,
      {
        mainDirectionalLight: light,
      } as never,
      {
        findByName: vi.fn((name: string) => (name === 'robot' ? object : null)),
        findById: vi.fn((objectId: string) => (objectId === object.uuid ? object : null)),
      } as never
    )

    expect(manager.setCastShadowByName('robot', true)).toBe(true)
    expect(manager.setReceiveShadowById(object.uuid, true)).toBe(true)
    expect(mesh.castShadow).toBe(true)
    expect(mesh.receiveShadow).toBe(true)
    expect(manager.state).toMatchObject({
      castObjectCount: 1,
      receiveObjectCount: 1,
    })

    expect(manager.clearByName('robot')).toBe(true)
    expect(mesh.castShadow).toBe(false)
    expect(mesh.receiveShadow).toBe(false)
    expect(manager.state.objects).toEqual([])
  })

  it('restores authored shadow defaults instead of hard-resetting to false', () => {
    const renderer = {
      shadowMap: {
        enabled: false,
        type: BasicShadowMap,
      },
    } as unknown as WebGLRenderer
    const light = new DirectionalLight()
    const object = new Object3D()
    const mesh = new Mesh(undefined, new MeshStandardMaterial())
    const child = new Mesh(undefined, new MeshStandardMaterial())

    object.name = 'robot'
    mesh.castShadow = true
    mesh.receiveShadow = false
    child.castShadow = false
    child.receiveShadow = true
    object.add(mesh)
    mesh.add(child)

    const manager = new ShadowManager(
      {
        instance: renderer,
      } as never,
      {
        mainDirectionalLight: light,
      } as never,
      {
        findByName: vi.fn((name: string) => (name === 'robot' ? object : null)),
        findById: vi.fn((objectId: string) => (objectId === object.uuid ? object : null)),
      } as never
    )

    expect(manager.setCastShadowByName('robot', false)).toBe(true)
    expect(manager.setReceiveShadowByName('robot', true)).toBe(true)
    expect(mesh.castShadow).toBe(false)
    expect(mesh.receiveShadow).toBe(true)
    expect(child.castShadow).toBe(false)
    expect(child.receiveShadow).toBe(true)

    expect(manager.clearByName('robot')).toBe(true)
    expect(mesh.castShadow).toBe(true)
    expect(mesh.receiveShadow).toBe(false)
    expect(child.castShadow).toBe(false)
    expect(child.receiveShadow).toBe(true)
    expect(manager.state.objects).toEqual([])
  })

  it('does not mutate unmanaged object shadow flags when clearing', () => {
    const renderer = {
      shadowMap: {
        enabled: false,
        type: BasicShadowMap,
      },
    } as unknown as WebGLRenderer
    const light = new DirectionalLight()
    const object = new Object3D()
    const mesh = new Mesh(undefined, new MeshStandardMaterial())

    object.name = 'robot'
    mesh.castShadow = true
    mesh.receiveShadow = true
    object.add(mesh)

    const manager = new ShadowManager(
      {
        instance: renderer,
      } as never,
      {
        mainDirectionalLight: light,
      } as never,
      {
        findByName: vi.fn((name: string) => (name === 'robot' ? object : null)),
        findById: vi.fn((objectId: string) => (objectId === object.uuid ? object : null)),
      } as never
    )

    expect(manager.clearByName('robot')).toBe(true)
    expect(mesh.castShadow).toBe(true)
    expect(mesh.receiveShadow).toBe(true)
    expect(manager.state.objects).toEqual([])
  })

  it('supports shadows on the webgpu backend through the unified renderer shadowMap capability', () => {
    const diagnosticsManager = createDiagnosticsManager()
    const renderer = {
      isWebGPURenderer: true,
      shadowMap: {
        enabled: false,
        type: BasicShadowMap,
      },
    }
    const light = new DirectionalLight()
    const object = new Object3D()
    const mesh = new Mesh(undefined, new MeshStandardMaterial())

    object.name = 'robot'
    object.add(mesh)

    const manager = new ShadowManager(
      {
        backendKind: 'webgpu',
        nativeInstance: renderer,
      } as never,
      {
        mainDirectionalLight: light,
      } as never,
      {
        findByName: vi.fn((name: string) => (name === 'robot' ? object : null)),
        findById: vi.fn((objectId: string) => (objectId === object.uuid ? object : null)),
      } as never,
      {
        diagnosticsRecorder: diagnosticsManager,
      }
    )

    manager.init()
    manager.setEnabled(true)
    manager.setQuality('high')

    expect(manager.state.support).toMatchObject({
      activeBackend: 'webgpu',
      mode: 'native',
    })
    expect(manager.state.enabled).toBe(true)
    expect(renderer.shadowMap.enabled).toBe(true)
    expect(renderer.shadowMap.type).toBe(PCFSoftShadowMap)
    expect(light.castShadow).toBe(true)
    expect(manager.setCastShadowByName('robot', true)).toBe(true)
    expect(mesh.castShadow).toBe(true)
    expect(
      diagnosticsManager.getSnapshot().recentDegradations.find((record) => record.target === 'shadow')
    ).toBeUndefined()
  })

  it('keeps shadow controls neutral while a shadow-capable renderer is still unresolved', () => {
    const diagnosticsManager = createDiagnosticsManager()
    const light = new DirectionalLight()
    const object = new Object3D()
    const mesh = new Mesh(undefined, new MeshStandardMaterial())

    object.name = 'robot'
    object.add(mesh)

    const manager = new ShadowManager(
      {
        render: vi.fn(),
      } as never,
      {
        mainDirectionalLight: light,
      } as never,
      {
        findByName: vi.fn((name: string) => (name === 'robot' ? object : null)),
        findById: vi.fn((objectId: string) => (objectId === object.uuid ? object : null)),
      } as never,
      {
        diagnosticsRecorder: diagnosticsManager,
      }
    )

    manager.init()
    manager.setEnabled(true)
    manager.setQuality('high')
    manager.setBias(-0.003)
    manager.setNormalBias(0.4)
    manager.setCoverage(72)
    manager.setMaxDistance(320)

    const initDegradationSummary = diagnosticsManager.getSnapshot().recentDegradations.find(
      (record) =>
        record.target === 'shadow' &&
        record.kind === 'unsupported' &&
        record.phase === 'init'
    )
    const runtimeDegradations = diagnosticsManager
      .getSnapshot()
      .recentDegradations.filter(
        (record) => record.target === 'shadow' && record.phase === 'runtime'
      )

    expect(manager.state).toMatchObject({
      enabled: false,
      quality: 'medium',
      bias: -0.0006,
      normalBias: 0.01,
      coverage: 40,
      maxDistance: 200,
      support: {
        activeBackend: 'unknown',
        mode: 'unsupported',
        reason:
          'ShadowManager is running before a shadow-capable renderer is resolved, so shadow rendering stays disabled.',
      },
    })
    expect(light.castShadow).toBe(false)
    expect(manager.setCastShadowByName('robot', true)).toBe(false)
    expect(mesh.castShadow).toBe(false)
    expect(mesh.receiveShadow).toBe(false)
    expect(initDegradationSummary).toMatchObject({
      module: 'ShadowManager',
      target: 'shadow',
      kind: 'unsupported',
      backend: 'unknown',
    })
    expect(runtimeDegradations).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          module: 'ShadowManager',
          target: 'shadow',
          kind: 'unsupported',
          phase: 'runtime',
          context: expect.objectContaining({
            action: 'setEnabled',
            enabled: true,
          }),
        }),
        expect.objectContaining({
          module: 'ShadowManager',
          target: 'shadow',
          kind: 'unsupported',
          phase: 'runtime',
          context: expect.objectContaining({
            action: 'setQuality',
            quality: 'high',
          }),
        }),
        expect.objectContaining({
          module: 'ShadowManager',
          target: 'shadow',
          kind: 'unsupported',
          phase: 'runtime',
          context: expect.objectContaining({
            action: 'setBias',
            bias: -0.003,
          }),
        }),
      ])
    )
  })

  it('keeps shadows disabled when the feature switch is off', () => {
    const diagnosticsManager = createDiagnosticsManager()
    const renderer = {
      shadowMap: {
        enabled: false,
        type: BasicShadowMap,
      },
    } as unknown as WebGLRenderer
    const light = new DirectionalLight()
    const object = new Object3D()
    const mesh = new Mesh(undefined, new MeshStandardMaterial())

    object.name = 'robot'
    object.add(mesh)

    const manager = new ShadowManager(
      {
        instance: renderer,
      } as never,
      {
        mainDirectionalLight: light,
      } as never,
      {
        findByName: vi.fn((name: string) => (name === 'robot' ? object : null)),
        findById: vi.fn((objectId: string) => (objectId === object.uuid ? object : null)),
      } as never,
      {
        featureEnabled: false,
        diagnosticsRecorder: diagnosticsManager,
      }
    )

    manager.init()
    manager.setEnabled(true)
    manager.setQuality('high')
    manager.setBias(-0.003)

    const degradationSummary = diagnosticsManager.getSnapshot().recentDegradations.find(
      (record) => record.target === 'shadow' && record.kind === 'feature-disabled'
    )
    const runtimeDegradationSummary = diagnosticsManager
      .getSnapshot()
      .recentDegradations.find(
        (record) =>
          record.target === 'shadow' &&
          record.kind === 'feature-disabled' &&
          record.phase === 'runtime'
      )

    expect(manager.state).toMatchObject({
      enabled: false,
      quality: 'medium',
      bias: -0.0006,
      support: {
        activeBackend: 'webgl',
        mode: 'unsupported',
        reason: 'ShadowManager is disabled by config.features.shadow.enabled.',
      },
    })
    expect(renderer.shadowMap.enabled).toBe(false)
    expect(light.castShadow).toBe(false)
    expect(manager.setCastShadowByName('robot', true)).toBe(false)
    expect(mesh.castShadow).toBe(false)
    expect(degradationSummary).toMatchObject({
      module: 'ShadowManager',
      target: 'shadow',
      kind: 'feature-disabled',
      backend: 'webgl',
    })
    expect(runtimeDegradationSummary).toMatchObject({
      module: 'ShadowManager',
      target: 'shadow',
      kind: 'feature-disabled',
      phase: 'runtime',
      context: expect.objectContaining({
        action: 'setEnabled',
      }),
    })
  })
})
