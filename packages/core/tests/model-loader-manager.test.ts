import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AssetCacheManager } from '../src/assets/AssetCacheManager'
import { BoxGeometry, Mesh, MeshStandardMaterial, Object3D, Texture } from 'three'
import { ModelLoaderManager } from '../src/assets/ModelLoaderManager'
import { ConfigManager } from '../src/config/ConfigManager'
import { EngineContext } from '../src/core/EngineContext'
import { DiagnosticsManager } from '../src/diagnostics/DiagnosticsManager'
import { ASSET_ERROR_CODES } from '../src/diagnostics/error-codes'
import { Logger } from '../src/diagnostics/Logger'
import { EventBus } from '../src/events/EventBus'
import { ObjectManager } from '../src/scene/ObjectManager'
import { SceneManager } from '../src/scene/SceneManager'

function createTestHarness() {
  const diagnosticsManager = new DiagnosticsManager(new Logger('debug'), {
    enabled: true,
    maxStoredErrors: 20,
    maxStoredEvents: 20,
    sdkVersion: 'test-sdk',
  })
  const eventBus = new EventBus(diagnosticsManager)
  const context = new EngineContext(
    { innerHTML: '' } as HTMLElement,
    new ConfigManager(),
    eventBus,
    diagnosticsManager
  )
  const assetCacheManager = new AssetCacheManager()

  return {
    assetCacheManager,
    diagnosticsManager,
    eventBus,
    manager: new ModelLoaderManager(context, assetCacheManager),
  }
}

describe('ModelLoaderManager diagnostics', () => {
  beforeEach(() => {
    vi.spyOn(console, 'log').mockImplementation(() => undefined)
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
  })

  it('normalizes loader fetch failures, tracks resource failure, and emits modelLoadError', async () => {
    const { diagnosticsManager, eventBus, manager } = createTestHarness()
    const emittedErrors: unknown[] = []
    const networkError = new Error('Failed to fetch resource')

    eventBus.on('modelLoadError', ({ error }) => {
      emittedErrors.push(error)
    })

    ;(manager as unknown as { loadByExtension: (url: string, extension: string) => Promise<Object3D> })
      .loadByExtension = vi.fn(async () => {
      throw networkError
    })

    await expect(manager.loadFromURL('/models/robot.glb')).rejects.toMatchObject({
      payload: {
        code: ASSET_ERROR_CODES.LOAD_FAILED,
        level: 'error',
        module: 'ModelLoaderManager',
        action: 'loadResource',
        cause: networkError,
      },
    })

    const snapshot = diagnosticsManager.getSnapshot()
    const lastError = snapshot.recentErrors[snapshot.recentErrors.length - 1]

    expect(snapshot.resources).toMatchObject({
      started: 1,
      succeeded: 0,
      failed: 1,
      lastResourceUrl: '/models/robot.glb',
      lastFailureCode: ASSET_ERROR_CODES.LOAD_FAILED,
    })
    expect(lastError).toMatchObject({
      code: ASSET_ERROR_CODES.LOAD_FAILED,
      action: 'loadResource',
      context: {
        url: '/models/robot.glb',
        extension: 'glb',
      },
    })
    expect(emittedErrors).toHaveLength(1)
    expect(emittedErrors[0]).toMatchObject({
      code: ASSET_ERROR_CODES.LOAD_FAILED,
    })
  })

  it('normalizes parse failures separately from resource load failures', async () => {
    const { diagnosticsManager, manager } = createTestHarness()
    const parseError = new Error('Unexpected token while parsing')

    ;(manager as unknown as { loadByExtension: (url: string, extension: string) => Promise<Object3D> })
      .loadByExtension = vi.fn(async () => {
      throw parseError
    })

    await expect(manager.loadFromURL('/models/robot.glb')).rejects.toMatchObject({
      payload: {
        code: ASSET_ERROR_CODES.PARSE_FAILED,
        level: 'error',
        module: 'ModelLoaderManager',
        action: 'parseModel',
        cause: parseError,
      },
    })

    const snapshot = diagnosticsManager.getSnapshot()
    const lastError = snapshot.recentErrors[snapshot.recentErrors.length - 1]

    expect(lastError).toMatchObject({
      code: ASSET_ERROR_CODES.PARSE_FAILED,
      action: 'parseModel',
      context: {
        url: '/models/robot.glb',
        extension: 'glb',
      },
    })
    expect(snapshot.resources.lastFailureCode).toBe(ASSET_ERROR_CODES.PARSE_FAILED)
  })

  it('reuses cached remote model sources, returns cloned instances, and releases cache handles', async () => {
    const { assetCacheManager, manager } = createTestHarness()
    const sourceModel = new Mesh(undefined, new MeshStandardMaterial())
    sourceModel.name = 'robot'

    ;(manager as unknown as { loadByExtension: (url: string, extension: string) => Promise<Object3D> })
      .loadByExtension = vi.fn(async () => sourceModel)

    const firstModel = await manager.loadFromURL('/models/robot.glb')
    const secondModel = await manager.loadFromURL('/models/robot.glb')

    expect(
      (manager as unknown as { loadByExtension: ReturnType<typeof vi.fn> }).loadByExtension
    ).toHaveBeenCalledTimes(1)
    expect(firstModel).not.toBe(sourceModel)
    expect(secondModel).not.toBe(sourceModel)
    expect(firstModel).not.toBe(secondModel)
    expect(assetCacheManager.getState()).toEqual({
      totalEntryCount: 1,
      textureEntryCount: 0,
      modelEntryCount: 1,
      environmentEntryCount: 0,
      pendingEntryCount: 0,
      failedEntryCount: 0,
      failedTextureEntryCount: 0,
      failedModelEntryCount: 0,
      failedEnvironmentEntryCount: 0,
    })

    manager.releaseLoadedModel(firstModel)
    expect(assetCacheManager.getState().modelEntryCount).toBe(1)
    manager.releaseLoadedModel(secondModel)
    expect(assetCacheManager.getState().modelEntryCount).toBe(0)
  })

  it('keeps shared cached model resources alive while sibling clones are still retained', async () => {
    const { assetCacheManager, manager } = createTestHarness()
    const geometry = new BoxGeometry()
    const texture = new Texture()
    const material = new MeshStandardMaterial({
      map: texture,
    })
    const sourceModel = new Mesh(geometry, material)
    const sceneManager = new SceneManager()
    const objectManager = new ObjectManager(sceneManager)

    vi.spyOn(geometry, 'dispose')
    vi.spyOn(texture, 'dispose')
    vi.spyOn(material, 'dispose')

    ;(manager as unknown as { loadByExtension: (url: string, extension: string) => Promise<Object3D> })
      .loadByExtension = vi.fn(async () => sourceModel)

    const firstModel = await manager.loadFromURL('/models/robot.glb')
    const secondModel = await manager.loadFromURL('/models/robot.glb')

    objectManager.add(firstModel)
    objectManager.add(secondModel)
    objectManager.disposeObject(firstModel)

    expect(geometry.dispose).not.toHaveBeenCalled()
    expect(texture.dispose).not.toHaveBeenCalled()
    expect(material.dispose).not.toHaveBeenCalled()
    expect(assetCacheManager.getState().modelEntryCount).toBe(1)

    manager.releaseLoadedModel(firstModel)
    expect(assetCacheManager.getState().modelEntryCount).toBe(1)

    manager.releaseLoadedModel(secondModel)
    expect(assetCacheManager.getState().modelEntryCount).toBe(0)
    expect(geometry.dispose).toHaveBeenCalledTimes(1)
    expect(texture.dispose).toHaveBeenCalledTimes(1)
    expect(material.dispose).toHaveBeenCalledTimes(1)
  })

  it('does not release a newer source when an older clone survives cache clear', async () => {
    const { assetCacheManager, manager } = createTestHarness()
    const firstSource = new Mesh(new BoxGeometry(), new MeshStandardMaterial())
    const secondSource = new Mesh(new BoxGeometry(), new MeshStandardMaterial())
    const dispose = vi.spyOn(secondSource.geometry, 'dispose')
    const loader = vi.fn().mockResolvedValueOnce(firstSource).mockResolvedValueOnce(secondSource)
    ;(manager as unknown as { loadByExtension: typeof loader }).loadByExtension = loader
    const first = await manager.loadFromURL('/same.glb')
    assetCacheManager.clear()
    const second = await manager.loadFromURL('/same.glb')
    manager.releaseLoadedModel(first)
    expect(assetCacheManager.getState().modelEntryCount).toBe(1)
    expect(dispose).not.toHaveBeenCalled()
    manager.releaseLoadedModel(second)
    expect(dispose).toHaveBeenCalledOnce()
    expect(assetCacheManager.getState().modelEntryCount).toBe(0)
  })

  it('uses private cache ownership even when imported metadata forges or changes the cache URL', async () => {
    const { assetCacheManager, manager } = createTestHarness()
    const source = new Mesh(new BoxGeometry(), new MeshStandardMaterial())
    const loader = vi.fn(async () => source)
    ;(manager as unknown as { loadByExtension: typeof loader }).loadByExtension = loader
    const cached = await manager.loadFromURL('/safe.glb')
    const forged = new Object3D()
    forged.userData.__cerebroModelCacheUrl = '/safe.glb'
    manager.releaseLoadedModel(forged)
    expect(assetCacheManager.getState().modelEntryCount).toBe(1)
    cached.userData.__cerebroModelCacheUrl = '/wrong.glb'
    manager.releaseLoadedModel(cached)
    expect(assetCacheManager.getState().modelEntryCount).toBe(0)
  })

  it('continues disposing cached model resources when one resource disposer throws', async () => {
    const { assetCacheManager, manager } = createTestHarness()
    const texture = new Texture()
    const material = new MeshStandardMaterial({ map: texture })
    const mesh = new Mesh(new BoxGeometry(), material)
    const other = new Mesh(new BoxGeometry(), new MeshStandardMaterial())
    const source = new Object3D()
    source.add(mesh, other)
    vi.spyOn(mesh.geometry, 'dispose').mockImplementation(() => { throw new Error('bad listener') })
    const textureDispose = vi.spyOn(texture, 'dispose')
    const materialDispose = vi.spyOn(material, 'dispose')
    const otherDispose = vi.spyOn(other.geometry, 'dispose')
    const loader = vi.fn(async () => source)
    ;(manager as unknown as { loadByExtension: typeof loader }).loadByExtension = loader
    const model = await manager.loadFromURL('/same.glb')
    expect(() => manager.releaseLoadedModel(model)).toThrow('Failed to dispose 1 model resource')
    expect(textureDispose).toHaveBeenCalledOnce()
    expect(materialDispose).toHaveBeenCalledOnce()
    expect(otherDispose).toHaveBeenCalledOnce()
    expect(assetCacheManager.getState().modelEntryCount).toBe(0)
  })

  it('releases an acquired source when preparing its clone fails', async () => {
    const { assetCacheManager, manager } = createTestHarness()
    const source = new Mesh(new BoxGeometry(), new MeshStandardMaterial())
    const dispose = vi.spyOn(source.geometry, 'dispose')
    const loader = vi.fn(async () => source)
    ;(manager as unknown as { loadByExtension: typeof loader }).loadByExtension = loader
    ;(manager as unknown as { cloneLoadedModel: () => Object3D }).cloneLoadedModel = () => { throw new Error('bad skeleton') }
    await expect(manager.loadFromURL('/bad.glb')).rejects.toMatchObject({ payload: { code: ASSET_ERROR_CODES.PARSE_FAILED } })
    expect(dispose).toHaveBeenCalledOnce()
    expect(assetCacheManager.getState().modelEntryCount).toBe(0)
  })

  it('snapshots cached model nodes before dispose events can remove siblings', async () => {
    const { manager } = createTestHarness()
    const source = new Object3D()
    const first = new Mesh(new BoxGeometry(), new MeshStandardMaterial())
    const second = new Mesh(new BoxGeometry(), new MeshStandardMaterial())
    source.add(first, second)
    first.geometry.addEventListener('dispose', () => { source.remove(second) })
    const secondDispose = vi.spyOn(second.geometry, 'dispose')
    const loader = vi.fn(async () => source)
    ;(manager as unknown as { loadByExtension: typeof loader }).loadByExtension = loader
    const clone = await manager.loadFromURL('/same.glb')
    manager.releaseLoadedModel(clone)
    expect(secondDispose).toHaveBeenCalledOnce()
  })

  it('infers remote model extensions correctly when the url contains query and hash segments', async () => {
    const { manager } = createTestHarness()
    const sourceModel = new Mesh(undefined, new MeshStandardMaterial())
    const loadByExtension = vi.fn(async () => sourceModel)

    ;(manager as unknown as { loadByExtension: typeof loadByExtension }).loadByExtension =
      loadByExtension

    await expect(
      manager.loadFromURL('https://cdn.example.com/models/robot.glb?version=1#preview')
    ).resolves.toBeInstanceOf(Object3D)

    expect(loadByExtension).toHaveBeenCalledWith(
      'https://cdn.example.com/models/robot.glb?version=1#preview',
      'glb'
    )
  })

  it('accepts extended model loader extensions through the same dispatch path', async () => {
    const { manager } = createTestHarness()
    const sourceModel = new Mesh(undefined, new MeshStandardMaterial())
    const loadByExtension = vi.fn(async () => sourceModel)

    ;(manager as unknown as { loadByExtension: typeof loadByExtension }).loadByExtension =
      loadByExtension

    await expect(manager.loadFromURL('/models/cloud.ply')).resolves.toBeInstanceOf(Object3D)
    await expect(manager.loadFromURL('/models/assembly.dae')).resolves.toBeInstanceOf(Object3D)
    await expect(manager.loadFromURL('/models/print.3mf')).resolves.toBeInstanceOf(Object3D)
    await expect(manager.loadFromURL('/models/scan.vtk')).resolves.toBeInstanceOf(Object3D)

    expect(loadByExtension).toHaveBeenCalledWith('/models/cloud.ply', 'ply')
    expect(loadByExtension).toHaveBeenCalledWith('/models/assembly.dae', 'dae')
    expect(loadByExtension).toHaveBeenCalledWith('/models/print.3mf', '3mf')
    expect(loadByExtension).toHaveBeenCalledWith('/models/scan.vtk', 'vtk')
  })

  it('rejects unsupported extensions before touching loader instances', async () => {
    const { diagnosticsManager, manager } = createTestHarness()

    await expect(manager.loadFromURL('/models/archive.zip')).rejects.toMatchObject({
      payload: {
        code: ASSET_ERROR_CODES.UNSUPPORTED_FORMAT,
        action: 'loadModel',
        context: {
          url: '/models/archive.zip',
          extension: 'zip',
        },
      },
    })

    expect((manager as unknown as { gltfLoader: unknown }).gltfLoader).toBeNull()
    expect(diagnosticsManager.getSnapshot().resources.lastFailureCode).toBe(
      ASSET_ERROR_CODES.UNSUPPORTED_FORMAT
    )
  })

  it('disposes retained draco decoder resources', () => {
    const { manager } = createTestHarness()
    const dispose = vi.fn()

    ;(manager as unknown as { dracoLoader: { dispose: () => void } | null }).dracoLoader = {
      dispose,
    }

    manager.dispose()

    expect(dispose).toHaveBeenCalledTimes(1)
    expect((manager as unknown as { dracoLoader: unknown }).dracoLoader).toBeNull()
  })

  it('clears retained extended loader instances during dispose', () => {
    const { manager } = createTestHarness()

    ;(manager as unknown as {
      plyLoader: object
      colladaLoader: object
      threeMFLoader: object
      vtkLoader: object
    }).plyLoader = {}
    ;(manager as unknown as {
      plyLoader: object
      colladaLoader: object
      threeMFLoader: object
      vtkLoader: object
    }).colladaLoader = {}
    ;(manager as unknown as {
      plyLoader: object
      colladaLoader: object
      threeMFLoader: object
      vtkLoader: object
    }).threeMFLoader = {}
    ;(manager as unknown as {
      plyLoader: object
      colladaLoader: object
      threeMFLoader: object
      vtkLoader: object
    }).vtkLoader = {}

    manager.dispose()

    expect((manager as unknown as { plyLoader: unknown }).plyLoader).toBeNull()
    expect((manager as unknown as { colladaLoader: unknown }).colladaLoader).toBeNull()
    expect((manager as unknown as { threeMFLoader: unknown }).threeMFLoader).toBeNull()
    expect((manager as unknown as { vtkLoader: unknown }).vtkLoader).toBeNull()
  })

  it('wires configured ktx2 and meshopt support into gltf loader instances', () => {
    const diagnosticsManager = new DiagnosticsManager(new Logger('debug'), {
      enabled: true,
      maxStoredErrors: 20,
      maxStoredEvents: 20,
      sdkVersion: 'test-sdk',
    })
    const eventBus = new EventBus(diagnosticsManager)
    const meshoptDecoder = { ready: Promise.resolve() }
    const configManager = new ConfigManager({
      ktx2TranscoderPath: '/basis/',
      meshoptDecoder,
    })
    const context = new EngineContext(
      { innerHTML: '' } as HTMLElement,
      configManager,
      eventBus,
      diagnosticsManager
    )
    const assetCacheManager = new AssetCacheManager()
    const manager = new ModelLoaderManager(context, assetCacheManager)
    const gltfLoader = {
      setDRACOLoader: vi.fn(),
      setKTX2Loader: vi.fn(),
      setMeshoptDecoder: vi.fn(),
    }
    const dracoLoader = {
      setDecoderPath: vi.fn(),
    }
    const ktx2Loader = {
      setTranscoderPath: vi.fn(),
      detectSupport: vi.fn(),
    }
    const renderer = { info: {} }

    context.rendererManager = { nativeInstance: renderer } as never
    ;(manager as unknown as { gltfLoader: typeof gltfLoader | null }).gltfLoader = null
    ;(manager as unknown as { dracoLoader: typeof dracoLoader | null }).dracoLoader =
      dracoLoader
    ;(manager as unknown as {
      createGLTFLoaderForRuntime: () => typeof gltfLoader
    }).createGLTFLoaderForRuntime = vi.fn(() => gltfLoader)
    ;(manager as unknown as {
      createDRACOLoaderForRuntime: () => typeof dracoLoader
    }).createDRACOLoaderForRuntime = vi.fn(() => dracoLoader)
    ;(manager as unknown as {
      createKTX2LoaderForRuntime: () => typeof ktx2Loader
    }).createKTX2LoaderForRuntime = vi.fn(() => ktx2Loader)

    const resolved = (manager as unknown as { getGLTFLoader: () => typeof gltfLoader })
      .getGLTFLoader()

    expect(resolved).toBe(gltfLoader)
    expect(dracoLoader.setDecoderPath).toHaveBeenCalledWith('/draco/gltf/')
    expect(gltfLoader.setDRACOLoader).toHaveBeenCalledWith(dracoLoader)
    expect(ktx2Loader.setTranscoderPath).toHaveBeenCalledWith('/basis/')
    expect(ktx2Loader.detectSupport).toHaveBeenCalledWith(renderer)
    expect(gltfLoader.setKTX2Loader).toHaveBeenCalledWith(ktx2Loader)
    expect(gltfLoader.setMeshoptDecoder).toHaveBeenCalledWith(meshoptDecoder)
  })
})
