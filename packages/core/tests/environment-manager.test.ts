import { Color, Scene, Texture } from 'three'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AssetCacheManager } from '../src/assets/AssetCacheManager'
import { ConfigManager } from '../src/config/ConfigManager'
import { EngineContext } from '../src/core/EngineContext'
import { DiagnosticsManager } from '../src/diagnostics/DiagnosticsManager'
import { Logger } from '../src/diagnostics/Logger'
import { EnvironmentManager } from '../src/environment/EnvironmentManager'
import { EventBus } from '../src/events/EventBus'

describe('EnvironmentManager', () => {
  beforeEach(() => {
    vi.spyOn(console, 'log').mockImplementation(() => undefined)
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('initializes scene background from the resolved config clear color', () => {
    const diagnosticsManager = new DiagnosticsManager(new Logger('debug'), {
      enabled: true,
      maxStoredErrors: 10,
      maxStoredEvents: 10,
      sdkVersion: 'test-sdk',
    })
    const eventBus = new EventBus(diagnosticsManager)
    const context = new EngineContext(
      { innerHTML: '' } as HTMLElement,
      new ConfigManager({
        renderer: {
          clearColor: 0x123456,
        },
      }),
      eventBus,
      diagnosticsManager
    )
    const scene = new Scene()
    const manager = new EnvironmentManager(
      context,
      {
        sceneGraph: scene,
      } as never,
      new AssetCacheManager(),
      {
        instance: {} as never,
      } as never,
      {
        createPmremGenerator: () => ({
          compileEquirectangularShader: () => undefined,
          fromEquirectangular: () => ({
            texture: new Texture(),
            dispose: () => undefined,
          }) as never,
          dispose: () => undefined,
        }),
      }
    )

    manager.init()

    expect(manager.state).toEqual({
      backgroundColor: '#123456',
      backgroundMapUrl: null,
      environmentMapUrl: null,
      backgroundIntensity: 1,
      environmentIntensity: 1,
      backgroundRotationDegrees: 0,
      environmentRotationDegrees: 0,
      support: {
        activeBackend: 'webgl',
        mode: 'native',
        reason: null,
      },
      pmremSupported: true,
      usesPmrem: false,
      cachedEnvironmentCount: 0,
    })
    expect(scene.background).toBeInstanceOf(Color)
  })

  it('supports background/environment separation and environment cache reuse for the same HDR url', async () => {
    const diagnosticsManager = new DiagnosticsManager(new Logger('debug'), {
      enabled: true,
      maxStoredErrors: 10,
      maxStoredEvents: 10,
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
    const scene = new Scene()
    const sourceTexture = new Texture()
    const environmentTexture = new Texture()
    const sourceDisposeSpy = vi.spyOn(sourceTexture, 'dispose')
    const renderTargetDisposeSpy = vi.fn()
    const hdrLoader = {
      loadAsync: vi.fn(async () => sourceTexture),
    }
    const manager = new EnvironmentManager(
      context,
      {
        sceneGraph: scene,
      } as never,
      assetCacheManager,
      {
        instance: {} as never,
      } as never,
      {
        hdrLoader,
        createPmremGenerator: () => ({
          compileEquirectangularShader: () => undefined,
          fromEquirectangular: () => ({
            texture: environmentTexture,
            dispose: renderTargetDisposeSpy,
          }) as never,
          dispose: () => undefined,
        }),
      }
    )

    manager.init()
    await manager.setBackgroundMapFromURL('/env/studio.hdr')
    await manager.setEnvironmentMapFromURL('/env/studio.hdr')

    expect(hdrLoader.loadAsync).toHaveBeenCalledTimes(1)
    expect(manager.state).toEqual({
      backgroundColor: null,
      backgroundMapUrl: '/env/studio.hdr',
      environmentMapUrl: '/env/studio.hdr',
      backgroundIntensity: 1,
      environmentIntensity: 1,
      backgroundRotationDegrees: 0,
      environmentRotationDegrees: 0,
      support: {
        activeBackend: 'webgl',
        mode: 'native',
        reason: null,
      },
      pmremSupported: true,
      usesPmrem: true,
      cachedEnvironmentCount: 1,
    })
    expect(scene.background).toBe(sourceTexture)
    expect(scene.environment).toBe(environmentTexture)
    expect(assetCacheManager.getState()).toEqual({
      totalEntryCount: 1,
      textureEntryCount: 0,
      modelEntryCount: 0,
      environmentEntryCount: 1,
      pendingEntryCount: 0,
      failedEntryCount: 0,
      failedTextureEntryCount: 0,
      failedModelEntryCount: 0,
      failedEnvironmentEntryCount: 0,
    })

    manager.clearBackground()

    expect(manager.state.backgroundMapUrl).toBeNull()
    expect(manager.state.environmentMapUrl).toBe('/env/studio.hdr')
    expect(assetCacheManager.getState().environmentEntryCount).toBe(1)

    manager.clearEnvironment()

    expect(scene.background).toBeNull()
    expect(scene.environment).toBeNull()
    expect(sourceDisposeSpy).toHaveBeenCalled()
    expect(renderTargetDisposeSpy).toHaveBeenCalled()
    expect(assetCacheManager.getState()).toEqual({
      totalEntryCount: 0,
      textureEntryCount: 0,
      modelEntryCount: 0,
      environmentEntryCount: 0,
      pendingEntryCount: 0,
      failedEntryCount: 0,
      failedTextureEntryCount: 0,
      failedModelEntryCount: 0,
      failedEnvironmentEntryCount: 0,
    })
  })

  it('updates stable environment tuning semantics for intensity and horizontal rotation', () => {
    const diagnosticsManager = new DiagnosticsManager(new Logger('debug'), {
      enabled: true,
      maxStoredErrors: 10,
      maxStoredEvents: 10,
      sdkVersion: 'test-sdk',
    })
    const eventBus = new EventBus(diagnosticsManager)
    const context = new EngineContext(
      { innerHTML: '' } as HTMLElement,
      new ConfigManager(),
      eventBus,
      diagnosticsManager
    )
    const backgroundRotationSet = vi.fn()
    const environmentRotationSet = vi.fn()
    const sceneGraph = {
      background: null,
      environment: null,
      backgroundIntensity: 1,
      environmentIntensity: 1,
      backgroundRotation: {
        set: backgroundRotationSet,
      },
      environmentRotation: {
        set: environmentRotationSet,
      },
    }
    const manager = new EnvironmentManager(
      context,
      {
        sceneGraph,
      } as never,
      new AssetCacheManager(),
      {
        instance: {} as never,
      } as never,
      {
        createPmremGenerator: () => ({
          compileEquirectangularShader: () => undefined,
          fromEquirectangular: () => ({
            texture: new Texture(),
            dispose: () => undefined,
          }) as never,
          dispose: () => undefined,
        }),
      }
    )

    manager.init()
    manager.setBackgroundIntensity(2.5)
    manager.setEnvironmentIntensity(1.75)
    manager.setBackgroundRotationDegrees(45)
    manager.setEnvironmentRotationDegrees(-90)

    expect(manager.state).toMatchObject({
      backgroundIntensity: 2.5,
      environmentIntensity: 1.75,
      backgroundRotationDegrees: 45,
      environmentRotationDegrees: -90,
    })
    expect(sceneGraph.backgroundIntensity).toBe(2.5)
    expect(sceneGraph.environmentIntensity).toBe(1.75)
    expect(backgroundRotationSet).toHaveBeenLastCalledWith(0, Math.PI / 4, 0)
    expect(environmentRotationSet).toHaveBeenLastCalledWith(0, -Math.PI / 2, 0)
  })

  it('ignores late environment loads after dispose to avoid reviving cleared scene state', async () => {
    const diagnosticsManager = new DiagnosticsManager(new Logger('debug'), {
      enabled: true,
      maxStoredErrors: 10,
      maxStoredEvents: 10,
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
    const scene = new Scene()
    let resolveTexture: ((texture: Texture) => void) | null = null
    const hdrLoader = {
      loadAsync: vi.fn(
        () =>
          new Promise<Texture>((resolve) => {
            resolveTexture = resolve
          })
      ),
    }
    const manager = new EnvironmentManager(
      context,
      {
        sceneGraph: scene,
      } as never,
      assetCacheManager,
      {
        instance: {} as never,
      } as never,
      {
        hdrLoader,
        createPmremGenerator: () => ({
          compileEquirectangularShader: () => undefined,
          fromEquirectangular: (texture) => ({
            texture,
            dispose: () => undefined,
          }) as never,
          dispose: () => undefined,
        }),
      }
    )

    manager.init()
    const pendingApply = manager.setEnvironmentMapFromURL('/env/studio.hdr')

    await Promise.resolve()
    manager.dispose()
    expect(resolveTexture).not.toBeNull()
    resolveTexture!(new Texture())
    await pendingApply

    expect(scene.environment).toBeNull()
    expect(manager.state.environmentMapUrl).toBeNull()
    expect(assetCacheManager.getState().environmentEntryCount).toBe(0)
  })

  it('exposes degraded support state and disables pmrem on the webgpu backend', async () => {
    const diagnosticsManager = new DiagnosticsManager(new Logger('debug'), {
      enabled: true,
      maxStoredErrors: 10,
      maxStoredEvents: 10,
      sdkVersion: 'test-sdk',
    })
    const eventBus = new EventBus(diagnosticsManager)
    const context = new EngineContext(
      { innerHTML: '' } as HTMLElement,
      new ConfigManager(),
      eventBus,
      diagnosticsManager
    )
    const scene = new Scene()
    const sourceTexture = new Texture()
    const createPmremGenerator = vi.fn(() => ({
      compileEquirectangularShader: () => undefined,
      fromEquirectangular: () => ({
        texture: new Texture(),
        dispose: () => undefined,
      }) as never,
      dispose: () => undefined,
    }))
    const manager = new EnvironmentManager(
      context,
      {
        sceneGraph: scene,
      } as never,
      new AssetCacheManager(),
      {
        backendKind: 'webgpu',
        instance: {} as never,
      } as never,
      {
        hdrLoader: {
          loadAsync: vi.fn(async () => sourceTexture),
        },
        createPmremGenerator,
      }
    )

    manager.init()
    await manager.setEnvironmentMapFromURL('/env/studio.hdr')

    const degradationSummary = diagnosticsManager.getSnapshot().recentDegradations.find(
      (record) => record.target === 'environment' && record.kind === 'degraded'
    )
    const runtimeDegradationSummary = diagnosticsManager
      .getSnapshot()
      .recentDegradations.find(
        (record) => record.target === 'environment' && record.phase === 'runtime'
      )

    expect(createPmremGenerator).not.toHaveBeenCalled()
    expect(manager.state).toMatchObject({
      support: {
        activeBackend: 'webgpu',
        mode: 'degraded',
      },
      pmremSupported: false,
      usesPmrem: false,
      environmentMapUrl: '/env/studio.hdr',
    })
    expect(scene.environment).toBe(sourceTexture)
    expect(degradationSummary).toMatchObject({
      module: 'EnvironmentManager',
      target: 'environment',
      kind: 'degraded',
      backend: 'webgpu',
    })
    expect(runtimeDegradationSummary).toMatchObject({
      module: 'EnvironmentManager',
      target: 'environment',
      kind: 'degraded',
      phase: 'runtime',
      context: expect.objectContaining({
        action: 'setEnvironmentMapFromURL',
        usesPmrem: false,
        url: '/env/studio.hdr',
      }),
    })
  })

  it('keeps supported background and tuning actions mutation-safe on the webgpu degraded path without extra runtime degradation', async () => {
    const diagnosticsManager = new DiagnosticsManager(new Logger('debug'), {
      enabled: true,
      maxStoredErrors: 10,
      maxStoredEvents: 10,
      sdkVersion: 'test-sdk',
    })
    const eventBus = new EventBus(diagnosticsManager)
    const context = new EngineContext(
      { innerHTML: '' } as HTMLElement,
      new ConfigManager(),
      eventBus,
      diagnosticsManager
    )
    const scene = new Scene()
    const backgroundTexture = new Texture()
    const hdrLoader = {
      loadAsync: vi.fn(async () => backgroundTexture),
    }
    const manager = new EnvironmentManager(
      context,
      {
        sceneGraph: scene,
      } as never,
      new AssetCacheManager(),
      {
        backendKind: 'webgpu',
        instance: {} as never,
      } as never,
      {
        hdrLoader,
        createPmremGenerator: vi.fn(() => ({
          compileEquirectangularShader: () => undefined,
          fromEquirectangular: () => ({
            texture: new Texture(),
            dispose: () => undefined,
          }) as never,
          dispose: () => undefined,
        })),
      }
    )

    manager.init()
    await manager.setBackgroundMapFromURL('/env/background.hdr')
    manager.setBackgroundIntensity(2.25)
    manager.setEnvironmentIntensity(1.5)
    manager.setBackgroundRotationDegrees(30)
    manager.setEnvironmentRotationDegrees(-45)

    const runtimeDegradations = diagnosticsManager
      .getSnapshot()
      .recentDegradations.filter(
        (record) => record.target === 'environment' && record.phase === 'runtime'
      )

    expect(manager.state).toMatchObject({
      backgroundMapUrl: '/env/background.hdr',
      environmentMapUrl: null,
      backgroundIntensity: 2.25,
      environmentIntensity: 1.5,
      backgroundRotationDegrees: 30,
      environmentRotationDegrees: -45,
      support: {
        activeBackend: 'webgpu',
        mode: 'degraded',
      },
      pmremSupported: false,
      usesPmrem: false,
    })
    expect(scene.background).toBe(backgroundTexture)
    expect(runtimeDegradations).toEqual([])
  })

  it('keeps environment actions available on the unresolved backend direct-texture path', async () => {
    const diagnosticsManager = new DiagnosticsManager(new Logger('debug'), {
      enabled: true,
      maxStoredErrors: 10,
      maxStoredEvents: 10,
      sdkVersion: 'test-sdk',
    })
    const eventBus = new EventBus(diagnosticsManager)
    const context = new EngineContext(
      { innerHTML: '' } as HTMLElement,
      new ConfigManager(),
      eventBus,
      diagnosticsManager
    )
    const scene = new Scene()
    const backgroundTexture = new Texture()
    const environmentTexture = new Texture()
    const hdrLoader = {
      loadAsync: vi
        .fn()
        .mockResolvedValueOnce(backgroundTexture)
        .mockResolvedValueOnce(environmentTexture),
    }
    const createPmremGenerator = vi.fn(() => ({
      compileEquirectangularShader: () => undefined,
      fromEquirectangular: () => ({
        texture: new Texture(),
        dispose: () => undefined,
      }) as never,
      dispose: () => undefined,
    }))
    const manager = new EnvironmentManager(
      context,
      {
        sceneGraph: scene,
      } as never,
      new AssetCacheManager(),
      {
        render: vi.fn(),
      } as never,
      {
        hdrLoader,
        createPmremGenerator,
      }
    )

    manager.init()
    await manager.setBackgroundMapFromURL('/env/unresolved-background.hdr')
    await manager.setEnvironmentMapFromURL('/env/unresolved-environment.hdr')
    manager.setBackgroundIntensity(1.8)
    manager.setEnvironmentIntensity(1.35)
    manager.setBackgroundRotationDegrees(22.5)
    manager.setEnvironmentRotationDegrees(-30)

    const degradationSummary = diagnosticsManager.getSnapshot().recentDegradations.find(
      (record) =>
        record.target === 'environment' &&
        record.kind === 'degraded' &&
        record.phase === 'init'
    )
    const runtimeDegradations = diagnosticsManager
      .getSnapshot()
      .recentDegradations.filter(
        (record) => record.target === 'environment' && record.phase === 'runtime'
      )

    expect(createPmremGenerator).not.toHaveBeenCalled()
    expect(manager.state).toMatchObject({
      backgroundMapUrl: '/env/unresolved-background.hdr',
      environmentMapUrl: '/env/unresolved-environment.hdr',
      backgroundIntensity: 1.8,
      environmentIntensity: 1.35,
      backgroundRotationDegrees: 22.5,
      environmentRotationDegrees: -30,
      support: {
        activeBackend: 'unknown',
        mode: 'degraded',
        reason:
          'EnvironmentManager is running without a resolved WebGL backend, so PMREM preprocessing is unavailable and environment textures stay on the direct texture path.',
      },
      pmremSupported: false,
      usesPmrem: false,
    })
    expect(scene.background).toBe(backgroundTexture)
    expect(scene.environment).toBe(environmentTexture)
    expect(degradationSummary).toMatchObject({
      module: 'EnvironmentManager',
      target: 'environment',
      kind: 'degraded',
      backend: 'unknown',
    })
    expect(runtimeDegradations).toEqual([
      expect.objectContaining({
        module: 'EnvironmentManager',
        target: 'environment',
        kind: 'degraded',
        phase: 'runtime',
        context: expect.objectContaining({
          action: 'setEnvironmentMapFromURL',
          backend: 'unknown',
          usesPmrem: false,
          url: '/env/unresolved-environment.hdr',
        }),
      }),
    ])
  })

  it('keeps environment capabilities disabled when the feature switch is off', async () => {
    const diagnosticsManager = new DiagnosticsManager(new Logger('debug'), {
      enabled: true,
      maxStoredErrors: 10,
      maxStoredEvents: 10,
      sdkVersion: 'test-sdk',
    })
    const eventBus = new EventBus(diagnosticsManager)
    const context = new EngineContext(
      { innerHTML: '' } as HTMLElement,
      new ConfigManager({
        features: {
          environment: {
            enabled: false,
          },
        },
      }),
      eventBus,
      diagnosticsManager
    )
    const scene = new Scene()
    const hdrLoader = {
      loadAsync: vi.fn(async () => new Texture()),
    }
    const createPmremGenerator = vi.fn(() => ({
      compileEquirectangularShader: () => undefined,
      fromEquirectangular: () => ({
        texture: new Texture(),
        dispose: () => undefined,
      }) as never,
      dispose: () => undefined,
    }))
    const manager = new EnvironmentManager(
      context,
      {
        sceneGraph: scene,
      } as never,
      new AssetCacheManager(),
      {
        instance: {} as never,
      } as never,
      {
        hdrLoader,
        createPmremGenerator,
      }
    )
    manager.init()
    manager.setBackgroundColor('#224466')
    manager.setBackgroundIntensity(2)
    manager.setEnvironmentRotationDegrees(90)
    manager.clearBackground()
    manager.clearEnvironment()
    await manager.setEnvironmentMapFromURL('/env/studio.hdr')
    const disabledSummary = diagnosticsManager.getSnapshot().recentDegradations.find(
      (record) => record.target === 'environment' && record.kind === 'feature-disabled'
    )
    const runtimeDisabledSummary = diagnosticsManager
      .getSnapshot()
      .recentDegradations.find(
        (record) =>
          record.target === 'environment' &&
          record.kind === 'feature-disabled' &&
          record.phase === 'runtime' &&
          record.context?.action === 'setBackgroundColor'
      )
    expect(createPmremGenerator).not.toHaveBeenCalled()
    expect(hdrLoader.loadAsync).not.toHaveBeenCalled()
    expect(manager.state).toMatchObject({
      backgroundColor: null,
      environmentMapUrl: null,
      backgroundIntensity: 1,
      environmentRotationDegrees: 0,
      support: {
        activeBackend: 'webgl',
        mode: 'unsupported',
        reason: 'EnvironmentManager is disabled by config.features.environment.enabled.',
      },
      pmremSupported: false,
      usesPmrem: false,
    })
    expect(scene.background).toBeNull()
    expect(scene.environment).toBeNull()
    expect(disabledSummary).toMatchObject({
      module: 'EnvironmentManager',
      target: 'environment',
      kind: 'feature-disabled',
      backend: 'webgl',
    })
    expect(runtimeDisabledSummary).toMatchObject({
      module: 'EnvironmentManager',
      target: 'environment',
      kind: 'feature-disabled',
      phase: 'runtime',
      context: expect.objectContaining({
        action: 'setBackgroundColor',
        color: '#224466',
      }),
    })
  })
})
