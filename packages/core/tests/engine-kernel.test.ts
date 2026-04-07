import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { EngineKernel } from '../src/core/EngineKernel'
import { CerebroError } from '../src/diagnostics/CerebroError'
import { CORE_ERROR_CODES } from '../src/diagnostics/error-codes'
import type { LifecycleManager } from '../src/lifecycle/LifecycleManager'

const {
  mockCreateEngineModules,
  mockRegisterEngineLifecycle,
} = vi.hoisted(() => ({
  mockCreateEngineModules: vi.fn(),
  mockRegisterEngineLifecycle: vi.fn(),
}))

vi.mock('../src/core/EngineModules', () => ({
  createEngineModules: mockCreateEngineModules,
  registerEngineLifecycle: mockRegisterEngineLifecycle,
}))

function createMockModules() {
  return {
    animationManager: {
      state: {
        registeredObjectCount: 0,
        playingObjectCount: 0,
        pausedObjectCount: 0,
        activeActionCount: 0,
        transitionCount: 0,
        activeClips: [],
        activeTransitions: [],
      },
      registerObject: vi.fn(),
      unregisterObject: vi.fn(),
      listClips: vi.fn((): Array<{ name: string; duration: number; playing: boolean; paused: boolean }> => []),
      playClip: vi.fn(() => false),
      pause: vi.fn(() => false),
      resume: vi.fn(() => false),
      stop: vi.fn(() => false),
      pauseAll: vi.fn(),
      resumeAll: vi.fn(),
      stopAll: vi.fn(),
      clear: vi.fn(),
      dispose: vi.fn(),
    },
    assetCacheManager: {
      clear: vi.fn(),
      dispose: vi.fn(),
      acquire: vi.fn(),
      release: vi.fn(),
      getState: vi.fn(() => ({
        totalEntryCount: 0,
        textureEntryCount: 0,
        modelEntryCount: 0,
        environmentEntryCount: 0,
      })),
    },
    boundsManager: {
      calculate: vi.fn(() => ({
        box: {},
        center: { x: 0, y: 0, z: 0 },
        size: { x: 1, y: 1, z: 1 },
        maxDim: 1,
      })),
    },
    cameraFitManager: {},
    cameraManager: {
      activeCamera: {
        position: { x: 1, y: 2, z: 3 },
        aspect: 1.5,
        fov: 45,
        near: 0.1,
        far: 1000,
      },
    },
    controlsManager: {},
    environmentManager: {
      state: {
        backgroundColor: '#1a1a1a',
        backgroundMapUrl: null,
        environmentMapUrl: null,
        usesPmrem: false,
        cachedEnvironmentCount: 0,
      },
      setBackgroundColor: vi.fn(),
      setBackgroundMapFromURL: vi.fn(async () => undefined),
      clearBackground: vi.fn(),
      setEnvironmentMapFromURL: vi.fn(async () => undefined),
      clearEnvironment: vi.fn(),
    },
    gizmoManager: {
      state: {
        enabled: false,
        mode: 'translate',
        space: 'world',
        attachedObjectId: null,
        attachedObjectName: null,
        dragging: false,
      },
      setEnabled: vi.fn(),
      setMode: vi.fn(),
      setSpace: vi.fn(),
      attachByName: vi.fn(() => false),
      attachSelection: vi.fn(() => false),
      detach: vi.fn(),
      dispose: vi.fn(),
    },
    helperManager: {
      setGridVisible: vi.fn(),
      setAxesVisible: vi.fn(),
    },
    highlightManager: {
      state: {
        hoverEnabled: true,
        selectionEnabled: true,
        hoverColor: '#7fd0ff',
        selectionColor: '#ffb84d',
        hoveredObjectId: null,
        selectedObjectId: null,
      },
      setHoverEnabled: vi.fn(),
      setSelectionEnabled: vi.fn(),
      setHoverColor: vi.fn(),
      setSelectionColor: vi.fn(),
      clear: vi.fn(),
    },
    lightingManager: {
      adjustToBounds: vi.fn(),
    },
    materialManager: {
      state: {
        activeOverrideCount: 0,
        overrides: [],
      },
      applyColorByName: vi.fn(() => false),
      applyColorById: vi.fn(() => false),
      setWireframeByName: vi.fn(() => false),
      setWireframeById: vi.fn(() => false),
      clearByName: vi.fn(() => false),
      clearById: vi.fn(() => false),
      clearAll: vi.fn(),
      clearAllScopes: vi.fn(),
      dispose: vi.fn(),
    },
    modelLoaderManager: {
      loadFromFile: vi.fn(),
      loadFromURL: vi.fn(),
      releaseLoadedModel: vi.fn(),
    },
    objectManager: {
      add: vi.fn(),
      disposeObject: vi.fn(),
      findById: vi.fn(),
      findByName: vi.fn(),
    },
    postProcessingManager: {
      state: {
        enabled: false,
        outlineEnabled: false,
        bloomEnabled: false,
        fxaaEnabled: false,
        bloomStrength: 0.8,
        bloomRadius: 0.2,
        bloomThreshold: 0.85,
      },
      setEnabled: vi.fn(),
      setOutlineEnabled: vi.fn(),
      setBloomEnabled: vi.fn(),
      setFxaaEnabled: vi.fn(),
      setBloomStrength: vi.fn(),
      setBloomRadius: vi.fn(),
      setBloomThreshold: vi.fn(),
      render: vi.fn(),
      dispose: vi.fn(),
    },
    selectionManager: {
      current: null,
      clear: vi.fn(),
    },
    shadowManager: {
      state: {
        enabled: false,
        quality: 'medium',
        bias: -0.0006,
        normalBias: 0.01,
        coverage: 40,
        maxDistance: 200,
        castObjectCount: 0,
        receiveObjectCount: 0,
        objects: [],
      },
      setEnabled: vi.fn(),
      setQuality: vi.fn(),
      setBias: vi.fn(),
      setNormalBias: vi.fn(),
      setCoverage: vi.fn(),
      setMaxDistance: vi.fn(),
      setCastShadowByName: vi.fn(() => false),
      setCastShadowById: vi.fn(() => false),
      setReceiveShadowByName: vi.fn(() => false),
      setReceiveShadowById: vi.fn(() => false),
      clearByName: vi.fn(() => false),
      clearById: vi.fn(() => false),
      clearAll: vi.fn(),
      dispose: vi.fn(),
    },
    textureManager: {
      state: {
        activeOverrideCount: 0,
        cachedTextureCount: 0,
        overrides: [],
      },
      applyColorMapByName: vi.fn(async () => false),
      applyColorMapById: vi.fn(async () => false),
      clearByName: vi.fn(() => false),
      clearById: vi.fn(() => false),
      clearAll: vi.fn(),
      dispose: vi.fn(),
    },
    timeManager: {
      state: {
        frame: 0,
        rawDeltaSeconds: 0,
        deltaSeconds: 0,
        elapsedSeconds: 0,
        timeScale: 1,
        paused: false,
      },
      setTimeScale: vi.fn(),
      pause: vi.fn(),
      resume: vi.fn(),
      reset: vi.fn(),
      tick: vi.fn(() => ({
        frame: 1,
        rawDeltaSeconds: 0.016,
        deltaSeconds: 0.016,
        elapsedSeconds: 0.016,
        timeScale: 1,
        paused: false,
      })),
      dispose: vi.fn(),
    },
    renderLoopManager: {},
    rendererManager: {
      domElement: { id: 'canvas' } as HTMLCanvasElement,
    },
    sceneManager: {
      sceneGraph: {
        children: [],
        traverse: (callback: () => void) => callback(),
      },
    },
    transformManager: {
      setPosition: vi.fn(),
      setRotation: vi.fn(),
      setScale: vi.fn(),
      setTransform: vi.fn(),
      resetTransform: vi.fn(),
      lookAt: vi.fn(),
    },
    viewportManager: {
      sync: vi.fn(),
      state: {
        width: 800,
        height: 600,
        pixelRatio: 2,
      },
    },
  }
}

describe('EngineKernel high-risk boundaries', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  beforeEach(() => {
    vi.spyOn(console, 'log').mockImplementation(() => undefined)
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    mockCreateEngineModules.mockReset()
    mockRegisterEngineLifecycle.mockReset()
    mockCreateEngineModules.mockImplementation(() => createMockModules())
    mockRegisterEngineLifecycle.mockImplementation(() => undefined)
  })

  it('throws a structured container-not-found error when a string container cannot be resolved', async () => {
    const getElementById = vi.fn(() => null)
    vi.stubGlobal('document', {
      getElementById,
    })

    await expect(EngineKernel.create('missing-container')).rejects.toMatchObject({
      payload: {
        code: CORE_ERROR_CODES.CONTAINER_NOT_FOUND,
        level: 'fatal',
        module: 'EngineKernel',
        phase: 'init',
        action: 'resolveContainer',
        context: {
          container: 'missing-container',
        },
      },
    })
    expect(getElementById).toHaveBeenCalledWith('missing-container')
  })

  it('runs safe cleanup and preserves the structured lifecycle error when initialization fails', async () => {
    const disposeSpy = vi.fn(async () => undefined)
    const initCause = new Error('init failed')
    const container = { innerHTML: 'booting' } as HTMLElement

    mockRegisterEngineLifecycle.mockImplementation(
      (lifecycleManager: LifecycleManager) => {
        lifecycleManager.register('failingModule', {
          register: async () => undefined,
          init: async () => {
            throw initCause
          },
          dispose: disposeSpy,
        })
      }
    )

    await expect(EngineKernel.create(container)).rejects.toMatchObject({
      payload: {
        code: 'C3D-LIFECYCLE-001',
        level: 'fatal',
        module: 'LifecycleManager',
        phase: 'init',
        action: 'failingModule.init',
        cause: initCause,
      },
    })

    expect(disposeSpy).toHaveBeenCalledTimes(1)
    expect(container.innerHTML).toBe('')
  })

  it('records repeated dispose as a warning while keeping diagnostics readable', async () => {
    const container = { innerHTML: 'active' } as HTMLElement
    const kernel = await EngineKernel.create(container)

    await kernel.dispose()
    await expect(kernel.dispose()).resolves.toBeUndefined()

    const snapshot = kernel.getDiagnosticsSnapshot()
    const lastError = snapshot.recentErrors[snapshot.recentErrors.length - 1]

    expect(snapshot.runtime.engineState).toBe('disposed')
    expect(snapshot.scene).toEqual({
      rootChildren: 0,
      totalObjects: 0,
      loadedModelCount: 0,
      loadedModelNames: [],
    })
    expect(lastError).toMatchObject({
      code: CORE_ERROR_CODES.ENGINE_ALREADY_DISPOSED,
      level: 'warn',
      phase: 'dispose',
      action: 'dispose',
    })
  })

  it('rejects runtime calls after dispose and records invalid-state diagnostics', async () => {
    const container = { innerHTML: 'active' } as HTMLElement
    const kernel = await EngineKernel.create(container)

    await kernel.dispose()

    let capturedError: unknown

    try {
      kernel.resize()
    } catch (error) {
      capturedError = error
    }

    expect(capturedError).toBeInstanceOf(CerebroError)
    expect((capturedError as Error).message).toMatch(/Engine is not ready/)

    const snapshot = kernel.getDiagnosticsSnapshot()
    const lastError = snapshot.recentErrors[snapshot.recentErrors.length - 1]

    expect(lastError).toMatchObject({
      code: CORE_ERROR_CODES.ENGINE_INVALID_STATE,
      level: 'error',
      phase: 'runtime',
      action: 'resize',
      context: {
        state: 'disposed',
      },
    })
  })

  it('releases loaded model cache handles while clearing models and during dispose', async () => {
    const container = { innerHTML: 'active' } as HTMLElement
    const modules = createMockModules()
    const model = {
      name: 'robot',
      children: [],
      visible: true,
      type: 'Group',
    } as unknown as object

    mockCreateEngineModules.mockImplementation(() => ({
      ...modules,
      modelLoaderManager: {
        ...modules.modelLoaderManager,
        loadFromURL: vi.fn(async () => model),
      },
    }))

    const kernel = await EngineKernel.create(container)

    await kernel.loadModelFromURL('/models/robot.glb')
    kernel.clearModels()
    await kernel.loadModelFromURL('/models/robot.glb')
    await kernel.dispose()

    expect(modules.modelLoaderManager.releaseLoadedModel).toHaveBeenCalledTimes(2)
    expect(modules.animationManager.registerObject).toHaveBeenCalledTimes(2)
    expect(modules.animationManager.unregisterObject).toHaveBeenCalledTimes(2)
    expect(modules.shadowManager.clearAll).toHaveBeenCalled()
  })

  it('bridges transform operations by name and by selection through the transform manager', async () => {
    const container = { innerHTML: 'active' } as HTMLElement
    const modules = createMockModules()
    const selectedObject = {
      name: 'robot',
      uuid: 'mesh-1',
      position: { set: vi.fn() },
      rotation: { set: vi.fn() },
      scale: { set: vi.fn() },
      lookAt: vi.fn(),
    } as unknown as object

    modules.objectManager.findByName = vi.fn(() => selectedObject as never)
    modules.objectManager.findById = vi.fn(() => selectedObject as never)
    ;(modules.selectionManager as { current: unknown }).current = {
      objectId: 'mesh-1',
      name: 'robot',
      type: 'Mesh',
      point: [0, 0, 0],
      distance: 1,
      clientX: 100,
      clientY: 120,
    }
    mockCreateEngineModules.mockImplementation(() => modules)

    const kernel = await EngineKernel.create(container)

    expect(kernel.setSceneObjectPositionByName('robot', [1, 2, 3])).toBe(true)
    expect(kernel.setSelectionRotation([0, 1, 0])).toBe(true)
    expect(kernel.setSceneObjectScaleByName('robot', [2, 2, 2])).toBe(true)
    expect(
      kernel.setSelectionTransform({
        position: [4, 5, 6],
      })
    ).toBe(true)
    expect(kernel.lookAtSceneObjectByName('robot', [0, 0, 0])).toBe(true)
    expect(kernel.resetSelectionTransform()).toBe(true)

    expect(modules.transformManager.setPosition).toHaveBeenCalled()
    expect(modules.transformManager.setRotation).toHaveBeenCalled()
    expect(modules.transformManager.setScale).toHaveBeenCalled()
    expect(modules.transformManager.setTransform).toHaveBeenCalledWith(
      selectedObject,
      {
        position: [4, 5, 6],
      }
    )
    expect(modules.transformManager.lookAt).toHaveBeenCalled()
    expect(modules.transformManager.resetTransform).toHaveBeenCalledWith(selectedObject)
  })

  it('bridges environment background and environment-map operations through the environment manager', async () => {
    const container = { innerHTML: 'active' } as HTMLElement
    const modules = createMockModules()
    mockCreateEngineModules.mockImplementation(() => modules)

    const kernel = await EngineKernel.create(container)

    expect(kernel.getEnvironmentState()).toMatchObject({
      backgroundColor: '#1a1a1a',
      environmentMapUrl: null,
    })

    kernel.setBackgroundColor('#224466')
    await kernel.setBackgroundMapFromURL('/env/studio.hdr')
    kernel.clearBackground()
    await kernel.setEnvironmentMapFromURL('/env/studio.hdr')
    kernel.clearEnvironment()

    expect(modules.environmentManager.setBackgroundColor).toHaveBeenCalledWith('#224466')
    expect(modules.environmentManager.setBackgroundMapFromURL).toHaveBeenCalledWith(
      '/env/studio.hdr'
    )
    expect(modules.environmentManager.clearBackground).toHaveBeenCalled()
    expect(modules.environmentManager.setEnvironmentMapFromURL).toHaveBeenCalledWith(
      '/env/studio.hdr'
    )
    expect(modules.environmentManager.clearEnvironment).toHaveBeenCalled()
  })

  it('bridges shadow operations through the shadow manager', async () => {
    const container = { innerHTML: 'active' } as HTMLElement
    const modules = createMockModules()
    modules.shadowManager.setCastShadowByName = vi.fn(() => true)
    modules.shadowManager.setCastShadowById = vi.fn(() => true)
    modules.shadowManager.setReceiveShadowByName = vi.fn(() => true)
    modules.shadowManager.setReceiveShadowById = vi.fn(() => true)
    modules.shadowManager.clearByName = vi.fn(() => true)
    modules.shadowManager.clearById = vi.fn(() => true)
    ;(modules.selectionManager as { current: unknown }).current = {
      objectId: 'mesh-1',
      name: 'robot',
      type: 'Mesh',
      point: [0, 0, 0],
      distance: 1,
      clientX: 20,
      clientY: 24,
    }
    mockCreateEngineModules.mockImplementation(() => modules)

    const kernel = await EngineKernel.create(container)

    expect(kernel.getShadowState()).toMatchObject({
      enabled: false,
      quality: 'medium',
      bias: -0.0006,
      normalBias: 0.01,
      coverage: 40,
      maxDistance: 200,
    })
    kernel.setShadowEnabled(true)
    kernel.setShadowQuality('high')
    kernel.setShadowBias(-0.003)
    kernel.setShadowNormalBias(0.25)
    kernel.setShadowCoverage(72)
    kernel.setShadowMaxDistance(320)
    expect(kernel.setSceneObjectCastShadowByName('robot', true)).toBe(true)
    expect(kernel.setSelectionCastShadow(false)).toBe(true)
    expect(kernel.setSceneObjectReceiveShadowByName('robot', true)).toBe(true)
    expect(kernel.setSelectionReceiveShadow(false)).toBe(true)
    expect(kernel.clearShadowByName('robot')).toBe(true)
    expect(kernel.clearSelectionShadow()).toBe(true)
    kernel.clearAllShadows()

    expect(modules.shadowManager.setEnabled).toHaveBeenCalledWith(true)
    expect(modules.shadowManager.setQuality).toHaveBeenCalledWith('high')
    expect(modules.shadowManager.setBias).toHaveBeenCalledWith(-0.003)
    expect(modules.shadowManager.setNormalBias).toHaveBeenCalledWith(0.25)
    expect(modules.shadowManager.setCoverage).toHaveBeenCalledWith(72)
    expect(modules.shadowManager.setMaxDistance).toHaveBeenCalledWith(320)
    expect(modules.shadowManager.setCastShadowByName).toHaveBeenCalledWith('robot', true)
    expect(modules.shadowManager.setCastShadowById).toHaveBeenCalledWith('mesh-1', false)
    expect(modules.shadowManager.setReceiveShadowByName).toHaveBeenCalledWith('robot', true)
    expect(modules.shadowManager.setReceiveShadowById).toHaveBeenCalledWith('mesh-1', false)
    expect(modules.shadowManager.clearByName).toHaveBeenCalledWith('robot')
    expect(modules.shadowManager.clearById).toHaveBeenCalledWith('mesh-1')
    expect(modules.shadowManager.clearAll).toHaveBeenCalled()
  })

  it('bridges gizmo operations through the gizmo manager', async () => {
    const container = { innerHTML: 'active' } as HTMLElement
    const modules = createMockModules()
    modules.gizmoManager.attachByName = vi.fn(() => true)
    modules.gizmoManager.attachSelection = vi.fn(() => true)
    mockCreateEngineModules.mockImplementation(() => modules)

    const kernel = await EngineKernel.create(container)

    expect(kernel.getGizmoState()).toMatchObject({
      enabled: false,
      mode: 'translate',
      space: 'world',
    })
    kernel.setGizmoEnabled(true)
    kernel.setGizmoMode('rotate')
    kernel.setGizmoSpace('local')
    expect(kernel.attachGizmoByName('robot')).toBe(true)
    expect(kernel.attachGizmoToSelection()).toBe(true)
    kernel.detachGizmo()

    expect(modules.gizmoManager.setEnabled).toHaveBeenCalledWith(true)
    expect(modules.gizmoManager.setMode).toHaveBeenCalledWith('rotate')
    expect(modules.gizmoManager.setSpace).toHaveBeenCalledWith('local')
    expect(modules.gizmoManager.attachByName).toHaveBeenCalledWith('robot')
    expect(modules.gizmoManager.attachSelection).toHaveBeenCalled()
    expect(modules.gizmoManager.detach).toHaveBeenCalled()
  })

  it('bridges post-processing controls through the post-processing manager', async () => {
    const container = { innerHTML: 'active' } as HTMLElement
    const modules = createMockModules()
    mockCreateEngineModules.mockImplementation(() => modules)

    const kernel = await EngineKernel.create(container)

    expect(kernel.getPostProcessingState()).toMatchObject({
      enabled: false,
      outlineEnabled: false,
      bloomEnabled: false,
      fxaaEnabled: false,
    })
    kernel.setPostProcessingEnabled(true)
    kernel.setOutlineEnabled(true)
    kernel.setBloomEnabled(true)
    kernel.setFxaaEnabled(true)
    kernel.setBloomStrength(1.5)
    kernel.setBloomRadius(0.4)
    kernel.setBloomThreshold(0.7)

    expect(modules.postProcessingManager.setEnabled).toHaveBeenCalledWith(true)
    expect(modules.postProcessingManager.setOutlineEnabled).toHaveBeenCalledWith(true)
    expect(modules.postProcessingManager.setBloomEnabled).toHaveBeenCalledWith(true)
    expect(modules.postProcessingManager.setFxaaEnabled).toHaveBeenCalledWith(true)
    expect(modules.postProcessingManager.setBloomStrength).toHaveBeenCalledWith(1.5)
    expect(modules.postProcessingManager.setBloomRadius).toHaveBeenCalledWith(0.4)
    expect(modules.postProcessingManager.setBloomThreshold).toHaveBeenCalledWith(0.7)
  })

  it('bridges time and animation operations through dedicated managers', async () => {
    const container = { innerHTML: 'active' } as HTMLElement
    const modules = createMockModules()
    vi.spyOn(Math, 'random').mockReturnValueOnce(0.9).mockReturnValueOnce(0.5)
    const selectedObject = {
      name: 'robot',
      uuid: 'animated-1',
    } as unknown as object
    const animationOptions = {
      loop: 'once' as const,
      speed: 1.5,
      clampWhenFinished: true,
      startAtSeconds: 0.2,
      fadeInSeconds: 0.1,
    }
    const animationTransitionOptions = {
      transitionSeconds: 0.3,
      speed: 1.1,
      fadeInSeconds: 0.05,
    }
    const animationRandomTransitionOptions = {
      ...animationTransitionOptions,
      mode: 'allow-current' as const,
    }

    modules.objectManager.findByName = vi.fn(() => selectedObject as never)
    modules.objectManager.findById = vi.fn(() => selectedObject as never)
    modules.animationManager.listClips = vi.fn(() => [
      {
        name: 'Idle',
        duration: 1.5,
        playing: false,
        paused: false,
      },
      {
        name: 'Walk',
        duration: 1.8,
        playing: true,
        paused: false,
      },
      {
        name: 'Run',
        duration: 1.1,
        playing: false,
        paused: false,
      },
    ])
    modules.animationManager.playClip = vi.fn(() => true)
    modules.animationManager.pause = vi.fn(() => true)
    modules.animationManager.resume = vi.fn(() => true)
    modules.animationManager.stop = vi.fn(() => true)
    ;(
      modules.animationManager.state as {
        activeClips: Array<{
          objectId: string
          objectName: string | null
          clipName: string
          duration: number
          timeSeconds: number
          loop: 'repeat' | 'once' | 'pingpong'
          clampWhenFinished: boolean
          speed: number
          paused: boolean
        }>
      }
    ).activeClips = [
      {
        objectId: 'animated-1',
        objectName: 'robot',
        clipName: 'Walk',
        duration: 1.8,
        timeSeconds: 0.4,
        loop: 'repeat',
        clampWhenFinished: false,
        speed: 1,
        paused: false,
      },
    ]
    ;(modules.selectionManager as { current: unknown }).current = {
      objectId: 'animated-1',
      name: 'robot',
      type: 'Group',
      point: [0, 0, 0],
      distance: 1,
      clientX: 10,
      clientY: 12,
    }
    mockCreateEngineModules.mockImplementation(() => modules)

    const kernel = await EngineKernel.create(container)

    expect(kernel.getTimeState()).toMatchObject({
      timeScale: 1,
      paused: false,
    })
    kernel.setTimeScale(0.5)
    kernel.pauseTime()
    kernel.resumeTime()
    kernel.resetTime()

    expect(kernel.getAnimationState()).toMatchObject({
      registeredObjectCount: 0,
      pausedObjectCount: 0,
      activeActionCount: 0,
      transitionCount: 0,
    })
    expect(kernel.listAnimationClipsByName('robot')).toEqual([
      {
        name: 'Idle',
        duration: 1.5,
        playing: false,
        paused: false,
      },
      {
        name: 'Walk',
        duration: 1.8,
        playing: true,
        paused: false,
      },
      {
        name: 'Run',
        duration: 1.1,
        playing: false,
        paused: false,
      },
    ])
    expect(kernel.listSelectionAnimationClips()).toEqual([
      {
        name: 'Idle',
        duration: 1.5,
        playing: false,
        paused: false,
      },
      {
        name: 'Walk',
        duration: 1.8,
        playing: true,
        paused: false,
      },
      {
        name: 'Run',
        duration: 1.1,
        playing: false,
        paused: false,
      },
    ])
    expect(kernel.playAnimationClipByName('robot', 'Idle', animationOptions)).toBe(true)
    expect(kernel.playSelectionAnimationClip(undefined, animationOptions)).toBe(true)
    expect(kernel.transitionAnimationClipByName('robot', 'Idle', animationTransitionOptions)).toBe(true)
    expect(
      kernel.transitionToRandomAnimationClipByName('robot', animationTransitionOptions)
    ).toBe(true)
    expect(kernel.transitionSelectionAnimationClip('Idle', animationTransitionOptions)).toBe(true)
    expect(kernel.transitionToNextSelectionAnimationClip(animationTransitionOptions)).toBe(true)
    expect(kernel.transitionToPreviousSelectionAnimationClip(animationTransitionOptions)).toBe(true)
    expect(
      kernel.transitionToRandomSelectionAnimationClip(animationRandomTransitionOptions)
    ).toBe(true)
    expect(kernel.pauseAnimationByName('robot')).toBe(true)
    expect(kernel.pauseSelectionAnimation()).toBe(true)
    kernel.pauseAllAnimations()
    expect(kernel.resumeAnimationByName('robot')).toBe(true)
    expect(kernel.resumeSelectionAnimation()).toBe(true)
    kernel.resumeAllAnimations()
    expect(kernel.stopAnimationByName('robot')).toBe(true)
    expect(kernel.stopSelectionAnimation()).toBe(true)
    kernel.stopAllAnimations()

    expect(modules.timeManager.setTimeScale).toHaveBeenCalledWith(0.5)
    expect(modules.timeManager.pause).toHaveBeenCalled()
    expect(modules.timeManager.resume).toHaveBeenCalled()
    expect(modules.timeManager.reset).toHaveBeenCalled()
    expect(modules.animationManager.listClips).toHaveBeenCalledTimes(6)
    expect(modules.animationManager.playClip).toHaveBeenNthCalledWith(
      1,
      selectedObject,
      'Idle',
      animationOptions
    )
    expect(modules.animationManager.playClip).toHaveBeenNthCalledWith(
      2,
      selectedObject,
      undefined,
      animationOptions
    )
    expect(modules.animationManager.playClip).toHaveBeenNthCalledWith(
      3,
      selectedObject,
      'Idle',
      animationTransitionOptions
    )
    expect(modules.animationManager.playClip).toHaveBeenNthCalledWith(
      4,
      selectedObject,
      'Run',
      animationTransitionOptions
    )
    expect(modules.animationManager.playClip).toHaveBeenNthCalledWith(
      5,
      selectedObject,
      'Idle',
      animationTransitionOptions
    )
    expect(modules.animationManager.playClip).toHaveBeenNthCalledWith(
      6,
      selectedObject,
      'Run',
      animationTransitionOptions
    )
    expect(modules.animationManager.playClip).toHaveBeenNthCalledWith(
      7,
      selectedObject,
      'Idle',
      animationTransitionOptions
    )
    expect(modules.animationManager.playClip).toHaveBeenNthCalledWith(
      8,
      selectedObject,
      'Walk',
      animationRandomTransitionOptions
    )
    expect(modules.animationManager.pause).toHaveBeenCalledTimes(2)
    expect(modules.animationManager.pauseAll).toHaveBeenCalled()
    expect(modules.animationManager.resume).toHaveBeenCalledTimes(2)
    expect(modules.animationManager.resumeAll).toHaveBeenCalled()
    expect(modules.animationManager.stop).toHaveBeenCalledTimes(2)
    expect(modules.animationManager.stopAll).toHaveBeenCalled()
  })
})
