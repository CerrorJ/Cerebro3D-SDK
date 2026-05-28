import { describe, expect, it, vi } from 'vitest'
import type {
  AnimationPlaybackOptions,
  AnimationRandomTransitionOptions,
  AnimationSequenceOptions,
  AnimationTransitionOptions,
} from '../src/animation/types'
import { CerebroEngine } from '../src/core/CerebroEngine'
import type { DiagnosticsSnapshot } from '../src/diagnostics/types'
import type { TransformInput } from '../src/scene/types'

type TestableCerebroEngineConstructor = new (kernel: EngineKernelStub) => CerebroEngine

interface EngineKernelStub {
  loadLocalModel: ReturnType<typeof vi.fn>
  loadModelFromURL: ReturnType<typeof vi.fn>
  clearModels: ReturnType<typeof vi.fn>
  setGridVisible: ReturnType<typeof vi.fn>
  setAxesVisible: ReturnType<typeof vi.fn>
  getCapabilityState: ReturnType<typeof vi.fn>
  hasFeature: ReturnType<typeof vi.fn>
  getSceneSummary: ReturnType<typeof vi.fn>
  findSceneObjectByName: ReturnType<typeof vi.fn>
  getSceneBoundsByName: ReturnType<typeof vi.fn>
  serializeScene: ReturnType<typeof vi.fn>
  getExporterState: ReturnType<typeof vi.fn>
  exportSceneJson: ReturnType<typeof vi.fn>
  supportsExport: ReturnType<typeof vi.fn>
  getCameraState: ReturnType<typeof vi.fn>
  getEnvironmentState: ReturnType<typeof vi.fn>
  setBackgroundColor: ReturnType<typeof vi.fn>
  setBackgroundMapFromURL: ReturnType<typeof vi.fn>
  setBackgroundIntensity: ReturnType<typeof vi.fn>
  setBackgroundRotationDegrees: ReturnType<typeof vi.fn>
  clearBackground: ReturnType<typeof vi.fn>
  setEnvironmentMapFromURL: ReturnType<typeof vi.fn>
  setEnvironmentIntensity: ReturnType<typeof vi.fn>
  setEnvironmentRotationDegrees: ReturnType<typeof vi.fn>
  clearEnvironment: ReturnType<typeof vi.fn>
  getSelectionState: ReturnType<typeof vi.fn>
  selectSceneObjectByName: ReturnType<typeof vi.fn>
  clearSelection: ReturnType<typeof vi.fn>
  getGizmoState: ReturnType<typeof vi.fn>
  setGizmoEnabled: ReturnType<typeof vi.fn>
  setGizmoMode: ReturnType<typeof vi.fn>
  setGizmoSpace: ReturnType<typeof vi.fn>
  attachGizmoByName: ReturnType<typeof vi.fn>
  attachGizmoToSelection: ReturnType<typeof vi.fn>
  detachGizmo: ReturnType<typeof vi.fn>
  getMaterialState: ReturnType<typeof vi.fn>
  applyMaterialColorByName: ReturnType<typeof vi.fn>
  applyMaterialColorToSelection: ReturnType<typeof vi.fn>
  setMaterialWireframeByName: ReturnType<typeof vi.fn>
  setSelectionMaterialWireframe: ReturnType<typeof vi.fn>
  clearMaterialByName: ReturnType<typeof vi.fn>
  clearSelectionMaterial: ReturnType<typeof vi.fn>
  clearAllMaterialOverrides: ReturnType<typeof vi.fn>
  getMeasurementState: ReturnType<typeof vi.fn>
  measureDistanceBetweenPoints: ReturnType<typeof vi.fn>
  measureDistanceBetweenObjects: ReturnType<typeof vi.fn>
  measureAngleBetweenPoints: ReturnType<typeof vi.fn>
  measureTriangleAreaBetweenPoints: ReturnType<typeof vi.fn>
  clearMeasurement: ReturnType<typeof vi.fn>
  clearAllMeasurements: ReturnType<typeof vi.fn>
  getAnnotationState: ReturnType<typeof vi.fn>
  addWorldAnnotationLabel: ReturnType<typeof vi.fn>
  addObjectAnnotationLabel: ReturnType<typeof vi.fn>
  updateAnnotation: ReturnType<typeof vi.fn>
  setAnnotationVisible: ReturnType<typeof vi.fn>
  clearAnnotation: ReturnType<typeof vi.fn>
  clearAllAnnotations: ReturnType<typeof vi.fn>
  getInspectorState: ReturnType<typeof vi.fn>
  getPerformanceState: ReturnType<typeof vi.fn>
  getDebugState: ReturnType<typeof vi.fn>
  getOverlayState: ReturnType<typeof vi.fn>
  addCss3DWorldOverlay: ReturnType<typeof vi.fn>
  addCss3DObjectOverlay: ReturnType<typeof vi.fn>
  addHudOverlayItem: ReturnType<typeof vi.fn>
  updateOverlay: ReturnType<typeof vi.fn>
  setOverlayVisible: ReturnType<typeof vi.fn>
  clearOverlay: ReturnType<typeof vi.fn>
  clearAllOverlays: ReturnType<typeof vi.fn>
  getHighlightState: ReturnType<typeof vi.fn>
  setHoverHighlightEnabled: ReturnType<typeof vi.fn>
  setSelectionHighlightEnabled: ReturnType<typeof vi.fn>
  setHoverHighlightColor: ReturnType<typeof vi.fn>
  setSelectionHighlightColor: ReturnType<typeof vi.fn>
  clearHighlights: ReturnType<typeof vi.fn>
  getTextureState: ReturnType<typeof vi.fn>
  applyColorMapByName: ReturnType<typeof vi.fn>
  applyColorMapToSelection: ReturnType<typeof vi.fn>
  applyNormalMapByName: ReturnType<typeof vi.fn>
  applyNormalMapToSelection: ReturnType<typeof vi.fn>
  applyRoughnessMapByName: ReturnType<typeof vi.fn>
  applyRoughnessMapToSelection: ReturnType<typeof vi.fn>
  applyMetalnessMapByName: ReturnType<typeof vi.fn>
  applyMetalnessMapToSelection: ReturnType<typeof vi.fn>
  registerDataTexture: ReturnType<typeof vi.fn>
  registerCanvasTexture: ReturnType<typeof vi.fn>
  registerVideoTexture: ReturnType<typeof vi.fn>
  clearRegisteredTexture: ReturnType<typeof vi.fn>
  clearRegisteredTextures: ReturnType<typeof vi.fn>
  clearTextureChannelByName: ReturnType<typeof vi.fn>
  clearSelectionTextureChannel: ReturnType<typeof vi.fn>
  clearTextureByName: ReturnType<typeof vi.fn>
  clearSelectionTexture: ReturnType<typeof vi.fn>
  clearAllTextureOverrides: ReturnType<typeof vi.fn>
  setSceneObjectPositionByName: ReturnType<typeof vi.fn>
  setSelectionPosition: ReturnType<typeof vi.fn>
  setSceneObjectRotationByName: ReturnType<typeof vi.fn>
  setSelectionRotation: ReturnType<typeof vi.fn>
  setSceneObjectScaleByName: ReturnType<typeof vi.fn>
  setSelectionScale: ReturnType<typeof vi.fn>
  setSceneObjectTransformByName: ReturnType<typeof vi.fn>
  setSelectionTransform: ReturnType<typeof vi.fn>
  lookAtSceneObjectByName: ReturnType<typeof vi.fn>
  lookAtSelection: ReturnType<typeof vi.fn>
  resetSceneObjectTransformByName: ReturnType<typeof vi.fn>
  resetSelectionTransform: ReturnType<typeof vi.fn>
  getShadowState: ReturnType<typeof vi.fn>
  setShadowEnabled: ReturnType<typeof vi.fn>
  setShadowQuality: ReturnType<typeof vi.fn>
  setShadowBias: ReturnType<typeof vi.fn>
  setShadowNormalBias: ReturnType<typeof vi.fn>
  setShadowCoverage: ReturnType<typeof vi.fn>
  setShadowMaxDistance: ReturnType<typeof vi.fn>
  setSceneObjectCastShadowByName: ReturnType<typeof vi.fn>
  setSelectionCastShadow: ReturnType<typeof vi.fn>
  setSceneObjectReceiveShadowByName: ReturnType<typeof vi.fn>
  setSelectionReceiveShadow: ReturnType<typeof vi.fn>
  clearShadowByName: ReturnType<typeof vi.fn>
  clearSelectionShadow: ReturnType<typeof vi.fn>
  clearAllShadows: ReturnType<typeof vi.fn>
  getPostProcessingState: ReturnType<typeof vi.fn>
  setPostProcessingEnabled: ReturnType<typeof vi.fn>
  applyPostProcessingPreset: ReturnType<typeof vi.fn>
  applyPostProcessingQualityProfile: ReturnType<typeof vi.fn>
  applyPostProcessingViewMode: ReturnType<typeof vi.fn>
  setPostProcessingPassOrder: ReturnType<typeof vi.fn>
  applyPostProcessingBloomStyle: ReturnType<typeof vi.fn>
  applyPostProcessingOutlineStyle: ReturnType<typeof vi.fn>
  setPostProcessingOutlineScope: ReturnType<typeof vi.fn>
  restorePostProcessingBaseSemantic: ReturnType<typeof vi.fn>
  applyPostProcessingVisualStyle: ReturnType<typeof vi.fn>
  applyPostProcessingAntiAliasingStyle: ReturnType<typeof vi.fn>
  applyPostProcessingOutputStyle: ReturnType<typeof vi.fn>
  setPostProcessingResolutionStrategy: ReturnType<typeof vi.fn>
  setPostProcessingResolutionScale: ReturnType<typeof vi.fn>
  setPostProcessingToneMapping: ReturnType<typeof vi.fn>
  setPostProcessingToneMappingExposure: ReturnType<typeof vi.fn>
  setPostProcessingOutputColorSpace: ReturnType<typeof vi.fn>
  setOutlineEnabled: ReturnType<typeof vi.fn>
  setBloomEnabled: ReturnType<typeof vi.fn>
  setFxaaEnabled: ReturnType<typeof vi.fn>
  setBloomStrength: ReturnType<typeof vi.fn>
  setBloomRadius: ReturnType<typeof vi.fn>
  setBloomThreshold: ReturnType<typeof vi.fn>
  getTimeState: ReturnType<typeof vi.fn>
  setTimeScale: ReturnType<typeof vi.fn>
  pauseTime: ReturnType<typeof vi.fn>
  resumeTime: ReturnType<typeof vi.fn>
  resetTime: ReturnType<typeof vi.fn>
  getAnimationState: ReturnType<typeof vi.fn>
  listAnimationClipsByName: ReturnType<typeof vi.fn>
  listSelectionAnimationClips: ReturnType<typeof vi.fn>
  playAnimationClipByName: ReturnType<typeof vi.fn>
  playAnimationSequenceByName: ReturnType<typeof vi.fn>
  transitionAnimationClipByName: ReturnType<typeof vi.fn>
  transitionToRandomAnimationClipByName: ReturnType<typeof vi.fn>
  playSelectionAnimationClip: ReturnType<typeof vi.fn>
  playSelectionAnimationSequence: ReturnType<typeof vi.fn>
  transitionSelectionAnimationClip: ReturnType<typeof vi.fn>
  transitionToNextSelectionAnimationClip: ReturnType<typeof vi.fn>
  transitionToPreviousSelectionAnimationClip: ReturnType<typeof vi.fn>
  transitionToRandomSelectionAnimationClip: ReturnType<typeof vi.fn>
  pauseAnimationByName: ReturnType<typeof vi.fn>
  pauseSelectionAnimation: ReturnType<typeof vi.fn>
  pauseAllAnimations: ReturnType<typeof vi.fn>
  resumeAnimationByName: ReturnType<typeof vi.fn>
  resumeSelectionAnimation: ReturnType<typeof vi.fn>
  resumeAllAnimations: ReturnType<typeof vi.fn>
  stopAnimationByName: ReturnType<typeof vi.fn>
  stopSelectionAnimation: ReturnType<typeof vi.fn>
  stopAllAnimations: ReturnType<typeof vi.fn>
  getComputeState: ReturnType<typeof vi.fn>
  registerComputeResource: ReturnType<typeof vi.fn>
  registerComputeTask: ReturnType<typeof vi.fn>
  unregisterComputeResource: ReturnType<typeof vi.fn>
  unregisterComputeTask: ReturnType<typeof vi.fn>
  runComputeTask: ReturnType<typeof vi.fn>
  getTSLState: ReturnType<typeof vi.fn>
  registerTSLGraph: ReturnType<typeof vi.fn>
  unregisterTSLGraph: ReturnType<typeof vi.fn>
  activateTSLGraph: ReturnType<typeof vi.fn>
  deactivateTSLGraph: ReturnType<typeof vi.fn>
  getWebGPUPostFXState: ReturnType<typeof vi.fn>
  registerWebGPUPostFXPipeline: ReturnType<typeof vi.fn>
  registerWebGPUPostFXEffect: ReturnType<typeof vi.fn>
  unregisterWebGPUPostFXPipeline: ReturnType<typeof vi.fn>
  unregisterWebGPUPostFXEffect: ReturnType<typeof vi.fn>
  enableWebGPUPostFXEffect: ReturnType<typeof vi.fn>
  disableWebGPUPostFXEffect: ReturnType<typeof vi.fn>
  getXRState: ReturnType<typeof vi.fn>
  registerXRCapability: ReturnType<typeof vi.fn>
  registerXRSession: ReturnType<typeof vi.fn>
  unregisterXRCapability: ReturnType<typeof vi.fn>
  unregisterXRSession: ReturnType<typeof vi.fn>
  startXRSession: ReturnType<typeof vi.fn>
  stopXRSession: ReturnType<typeof vi.fn>
  getPhysicsState: ReturnType<typeof vi.fn>
  registerPhysicsBackend: ReturnType<typeof vi.fn>
  registerPhysicsWorld: ReturnType<typeof vi.fn>
  unregisterPhysicsBackend: ReturnType<typeof vi.fn>
  unregisterPhysicsWorld: ReturnType<typeof vi.fn>
  registerPhysicsBody: ReturnType<typeof vi.fn>
  unregisterPhysicsBody: ReturnType<typeof vi.fn>
  startPhysicsWorld: ReturnType<typeof vi.fn>
  stopPhysicsWorld: ReturnType<typeof vi.fn>
  stepPhysicsWorld: ReturnType<typeof vi.fn>
  getCanvasElement: ReturnType<typeof vi.fn>
  getViewportState: ReturnType<typeof vi.fn>
  resize: ReturnType<typeof vi.fn>
  on: ReturnType<typeof vi.fn>
  off: ReturnType<typeof vi.fn>
  getDiagnosticsSnapshot: ReturnType<typeof vi.fn>
  dispose: ReturnType<typeof vi.fn>
  state: 'running'
}

function createKernelStub(): EngineKernelStub {
  const snapshot: DiagnosticsSnapshot = {
    sdkVersion: '1.0.0-test',
    backend: 'webgl',
    features: [
      'baseline-webgl',
      'feature:environment',
      'feature:environment:enabled',
      'feature:postprocessing',
      'feature:postprocessing:enabled',
      'feature:shadow:disabled',
      'feature:webgpuPostfx',
      'feature:webgpuPostfx:enabled',
      'support:webgpuPostfx:unsupported',
      'feature:xr',
      'feature:xr:enabled',
      'support:xr:unsupported',
      'feature:physics',
      'feature:physics:enabled',
      'support:physics:native',
    ],
    capabilities: {
      requestedBackend: 'auto',
      resolvedBackend: 'webgl',
      selectionMode: 'auto-default',
      selectionReason: 'auto-prefer-webgl-stable-default',
      webgl: true,
      webgpu: false,
      webgl2: true,
      antialias: true,
      precision: 'highp',
      fallbackApplied: false,
      fallbackReason: null,
    },
    featureConfig: {
      environment: {
        enabled: true,
      },
      postprocessing: {
        enabled: true,
      },
      shadow: {
        enabled: true,
      },
      webgpuPostfx: {
        enabled: true,
      },
      xr: {
        enabled: true,
      },
      physics: {
        enabled: true,
      },
    },
    resources: {
      started: 0,
      succeeded: 0,
      failed: 0,
      lastResourceUrl: null,
      lastFailureCode: null,
    },
    environment: {
      language: null,
      platform: null,
      userAgent: null,
    },
    scene: {
      rootChildren: 1,
      totalObjects: 5,
      loadedModelCount: 1,
      loadedModelNames: ['robot'],
    },
    runtime: {
      engineState: 'running',
      rendererInitialized: true,
      viewport: {
        width: 800,
        height: 600,
        pixelRatio: 2,
      },
    },
    recentDegradations: [],
    recentEvents: [],
    recentErrors: [],
  }

  return {
    loadLocalModel: vi.fn(async () => undefined),
    loadModelFromURL: vi.fn(async () => undefined),
    clearModels: vi.fn(),
    setGridVisible: vi.fn(),
    setAxesVisible: vi.fn(),
    getCapabilityState: vi.fn(() => ({
      backend: 'webgl',
      features: [
        'baseline-webgl',
        'feature:environment',
        'feature:environment:enabled',
        'support:environment:native',
        'feature:postprocessing',
        'feature:postprocessing:enabled',
        'support:postprocessing:native',
        'feature:shadow:disabled',
        'support:shadow:unsupported',
        'feature:webgpuPostfx',
        'feature:webgpuPostfx:enabled',
        'support:webgpuPostfx:unsupported',
        'feature:xr',
        'feature:xr:enabled',
        'support:xr:unsupported',
        'feature:physics',
        'feature:physics:enabled',
        'support:physics:native',
      ],
      summary: snapshot.capabilities,
    })),
    hasFeature: vi.fn(
      (feature: string) =>
        feature === 'baseline-webgl' ||
        feature === 'environment' ||
        feature === 'feature:environment' ||
        feature === 'feature:environment:enabled' ||
        feature === 'support:environment:native' ||
        feature === 'postprocessing' ||
        feature === 'feature:postprocessing' ||
        feature === 'feature:postprocessing:enabled' ||
        feature === 'support:postprocessing:native' ||
        feature === 'shadow' ||
        feature === 'feature:shadow:disabled' ||
        feature === 'support:shadow:unsupported' ||
        feature === 'feature:webgpuPostfx' ||
        feature === 'feature:webgpuPostfx:enabled' ||
        feature === 'support:webgpuPostfx:unsupported' ||
        feature === 'feature:xr' ||
        feature === 'feature:xr:enabled' ||
        feature === 'support:xr:unsupported' ||
        feature === 'physics' ||
        feature === 'feature:physics' ||
        feature === 'feature:physics:enabled' ||
        feature === 'support:physics:native'
    ),
    getSceneSummary: vi.fn(() => snapshot.scene),
    findSceneObjectByName: vi.fn((name: string) => ({
      name,
      type: 'Group',
      visible: true,
      childCount: 2,
    })),
    getSceneBoundsByName: vi.fn(() => ({
      center: [0, 0, 0],
      size: [1, 1, 1],
      maxDim: 1,
    })),
    serializeScene: vi.fn(() => ({
      schemaVersion: 1,
      sdkVersion: '1.0.0-test',
      generatedAt: 123,
      summary: snapshot.scene,
      platformState: {
        measurements: {
          count: 1,
          measurements: [],
        },
        annotations: {
          count: 1,
          visibleCount: 1,
          annotations: [],
        },
        overlays: {
          count: 2,
          visibleCount: 2,
          css3dCount: 1,
          hudCount: 1,
          overlays: [],
        },
        textures: {
          activeOverrideCount: 1,
          cachedTextureCount: 1,
          registeredTextureCount: 1,
          overrides: [],
          registeredTextures: [],
        },
        assetCache: {
          totalEntryCount: 2,
          textureEntryCount: 1,
          modelEntryCount: 1,
          environmentEntryCount: 0,
          pendingEntryCount: 0,
          failedEntryCount: 0,
          failedTextureEntryCount: 0,
          failedModelEntryCount: 0,
          failedEnvironmentEntryCount: 0,
        },
        assetPipeline: {
          supportedModelExtensions: ['gltf', 'glb', 'fbx', 'obj', 'stl', 'ply', 'dae', '3mf', 'vtk'],
          dracoPath: '/draco/gltf/',
          ktx2TranscoderPath: '/basis/',
          ktx2Configured: true,
          meshoptDecoderConfigured: true,
        },
        inspector: {
          objectCount: 2,
          materialCount: 1,
          textureCount: 1,
          objects: [],
          materials: [],
          textures: [],
        },
        performance: {
          frameCount: 120,
          renderedFrameCount: 118,
          lastDeltaSeconds: 0.016,
          averageDeltaSeconds: 0.017,
          estimatedFps: 58.8235294117647,
          lastFrameAt: 1000,
          lastRenderAt: 1016,
          renderInfo: {
            calls: 12,
            triangles: 2048,
            points: 0,
            lines: 8,
            geometries: 4,
            textures: 3,
          },
        },
      },
      objects: [
        {
          id: 'mesh-1',
          name: 'robot',
          type: 'Group',
          visible: true,
          childCount: 0,
          loadedModelRoot: true,
          transform: {
            position: [0, 0, 0],
            rotation: [0, 0, 0],
            scale: [1, 1, 1],
          },
          geometry: null,
          materials: [],
          userData: null,
          children: [],
        },
      ],
    })),
    getExporterState: vi.fn(() => ({
      supportedKinds: ['scene-json'],
      lastExport: {
        kind: 'scene-json',
        filename: 'robot.scene.json',
        mimeType: 'application/vnd.cerebro3d.scene+json',
        byteLength: 128,
        createdAt: 456,
      },
    })),
    exportSceneJson: vi.fn(() => ({
      kind: 'scene-json',
      filename: 'robot.scene.json',
      mimeType: 'application/vnd.cerebro3d.scene+json',
      text: '{"schemaVersion":1}',
      bytes: new Uint8Array([123, 125]),
      createdAt: 456,
    })),
    supportsExport: vi.fn(() => true),
    getCameraState: vi.fn(() => ({
      position: [1, 2, 3],
      aspect: 1.5,
      fov: 45,
      near: 0.1,
      far: 1000,
    })),
    getEnvironmentState: vi.fn(() => ({
      backgroundColor: '#1a1a1a',
      backgroundMapUrl: null,
      environmentMapUrl: null,
      backgroundIntensity: 1,
      environmentIntensity: 1,
      backgroundRotationDegrees: 0,
      environmentRotationDegrees: 0,
      usesPmrem: false,
      cachedEnvironmentCount: 0,
    })),
    setBackgroundColor: vi.fn(),
    setBackgroundMapFromURL: vi.fn(async () => undefined),
    setBackgroundIntensity: vi.fn(),
    setBackgroundRotationDegrees: vi.fn(),
    clearBackground: vi.fn(),
    setEnvironmentMapFromURL: vi.fn(async () => undefined),
    setEnvironmentIntensity: vi.fn(),
    setEnvironmentRotationDegrees: vi.fn(),
    clearEnvironment: vi.fn(),
    getSelectionState: vi.fn(() => ({
      objectId: 'mesh-1',
      name: 'robot',
      type: 'Mesh',
      point: [0, 0, 0],
      distance: 1,
      clientX: 100,
      clientY: 120,
    })),
    selectSceneObjectByName: vi.fn(() => true),
    clearSelection: vi.fn(),
    getGizmoState: vi.fn(() => ({
      enabled: true,
      mode: 'translate',
      space: 'world',
      attachedObjectId: 'mesh-1',
      attachedObjectName: 'robot',
      dragging: false,
    })),
    setGizmoEnabled: vi.fn(),
    setGizmoMode: vi.fn(),
    setGizmoSpace: vi.fn(),
    attachGizmoByName: vi.fn(() => true),
    attachGizmoToSelection: vi.fn(() => true),
    detachGizmo: vi.fn(),
    getMaterialState: vi.fn(() => ({
      activeOverrideCount: 1,
      overrides: [
        {
          objectId: 'mesh-1',
          name: 'robot',
          color: '#ff8800',
          wireframe: false,
        },
      ],
    })),
    applyMaterialColorByName: vi.fn(() => true),
    applyMaterialColorToSelection: vi.fn(() => true),
    setMaterialWireframeByName: vi.fn(() => true),
    setSelectionMaterialWireframe: vi.fn(() => true),
    clearMaterialByName: vi.fn(() => true),
    clearSelectionMaterial: vi.fn(() => true),
    clearAllMaterialOverrides: vi.fn(),
    getMeasurementState: vi.fn(() => ({
      count: 1,
      measurements: [
        {
          id: 'measure-1',
          kind: 'distance',
          label: 'robot span',
          from: {
            objectId: null,
            objectName: null,
            position: [0, 0, 0],
          },
          to: {
            objectId: null,
            objectName: null,
            position: [3, 4, 0],
          },
          distance: 5,
          unit: 'world',
          createdAt: 123,
        },
      ],
    })),
    measureDistanceBetweenPoints: vi.fn(() => ({
      id: 'measure-2',
      kind: 'distance',
      label: 'point span',
      from: {
        objectId: null,
        objectName: null,
        position: [0, 0, 0],
      },
      to: {
        objectId: null,
        objectName: null,
        position: [0, 0, 2],
      },
      distance: 2,
      unit: 'world',
      createdAt: 456,
    })),
    measureDistanceBetweenObjects: vi.fn(() => ({
      id: 'measure-3',
      kind: 'distance',
      label: 'object span',
      from: {
        objectId: 'mesh-1',
        objectName: 'robot',
        position: [0, 0, 0],
      },
      to: {
        objectId: 'mesh-2',
        objectName: 'target',
        position: [0, 0, 3],
      },
      distance: 3,
      unit: 'world',
      createdAt: 789,
    })),
    measureAngleBetweenPoints: vi.fn(() => ({
      id: 'measure-angle',
      kind: 'angle',
      label: 'angle',
      from: {
        objectId: null,
        objectName: null,
        position: [1, 0, 0],
      },
      vertex: {
        objectId: null,
        objectName: null,
        position: [0, 0, 0],
      },
      to: {
        objectId: null,
        objectName: null,
        position: [0, 1, 0],
      },
      angleRadians: Math.PI / 2,
      angleDegrees: 90,
      unit: 'degree',
      createdAt: 790,
    })),
    measureTriangleAreaBetweenPoints: vi.fn(() => ({
      id: 'measure-area',
      kind: 'area',
      label: 'area',
      points: [
        {
          objectId: null,
          objectName: null,
          position: [0, 0, 0],
        },
        {
          objectId: null,
          objectName: null,
          position: [4, 0, 0],
        },
        {
          objectId: null,
          objectName: null,
          position: [0, 3, 0],
        },
      ],
      area: 6,
      unit: 'world-square',
      createdAt: 791,
    })),
    clearMeasurement: vi.fn(() => true),
    clearAllMeasurements: vi.fn(),
    getAnnotationState: vi.fn(() => ({
      count: 1,
      visibleCount: 1,
      annotations: [
        {
          id: 'annotation-1',
          layer: 'css2d',
          text: 'Robot label',
          label: 'robot',
          className: 'pin-label',
          visible: true,
          anchor: {
            kind: 'object',
            objectId: 'mesh-1',
            objectName: 'robot',
            position: [1, 2, 3],
          },
          createdAt: 123,
          updatedAt: 123,
        },
      ],
    })),
    addWorldAnnotationLabel: vi.fn(() => ({
      id: 'annotation-2',
      layer: 'css2d',
      text: 'World label',
      label: 'world',
      className: null,
      visible: true,
      anchor: {
        kind: 'world',
        objectId: null,
        objectName: null,
        position: [0, 1, 2],
      },
      createdAt: 456,
      updatedAt: 456,
    })),
    addObjectAnnotationLabel: vi.fn(() => ({
      id: 'annotation-3',
      layer: 'css2d',
      text: 'Object label',
      label: 'object',
      className: null,
      visible: true,
      anchor: {
        kind: 'object',
        objectId: 'mesh-1',
        objectName: 'robot',
        position: [1, 2, 3],
      },
      createdAt: 789,
      updatedAt: 789,
    })),
    updateAnnotation: vi.fn(() => ({
      id: 'annotation-1',
      layer: 'css2d',
      text: 'Updated label',
      label: 'updated',
      className: 'selected',
      visible: false,
      anchor: {
        kind: 'world',
        objectId: null,
        objectName: null,
        position: [3, 2, 1],
      },
      createdAt: 123,
      updatedAt: 999,
    })),
    setAnnotationVisible: vi.fn(() => true),
    clearAnnotation: vi.fn(() => true),
    clearAllAnnotations: vi.fn(),
    getInspectorState: vi.fn(() => ({
      objectCount: 2,
      materialCount: 1,
      textureCount: 1,
      objects: [
        {
          id: 'scene-root',
          parentId: null,
          name: null,
          type: 'Scene',
          visible: true,
          childCount: 1,
          geometryType: null,
          materialIds: [],
        },
        {
          id: 'mesh-1',
          parentId: 'scene-root',
          name: 'robot',
          type: 'Mesh',
          visible: true,
          childCount: 0,
          geometryType: 'BoxGeometry',
          materialIds: ['material-1'],
        },
      ],
      materials: [
        {
          id: 'material-1',
          name: 'paint',
          type: 'MeshStandardMaterial',
          transparent: false,
          opacity: 1,
          textureIds: ['texture-1'],
        },
      ],
      textures: [
        {
          id: 'texture-1',
          name: 'albedo',
          type: 1009,
        },
      ],
    })),
    getPerformanceState: vi.fn(() => ({
      frameCount: 120,
      renderedFrameCount: 118,
      lastDeltaSeconds: 0.016,
      averageDeltaSeconds: 0.017,
      estimatedFps: 58.8235294117647,
      lastFrameAt: 1000,
      lastRenderAt: 1016,
      renderInfo: {
        calls: 12,
        triangles: 2048,
        points: 0,
        lines: 8,
        geometries: 4,
        textures: 3,
      },
    })),
    getDebugState: vi.fn(() => ({
      capturedAt: 1234,
      runtimeState: snapshot.runtime,
      backend: 'webgl',
      viewport: snapshot.runtime.viewport,
      capability: {
        backend: 'webgl',
        features: ['baseline-webgl'],
        summary: snapshot.capabilities,
      },
      diagnostics: snapshot,
      inspector: {
        objectCount: 2,
        materialCount: 1,
        textureCount: 1,
        objects: [],
        materials: [],
        textures: [],
      },
      performance: {
        frameCount: 120,
        renderedFrameCount: 118,
        lastDeltaSeconds: 0.016,
        averageDeltaSeconds: 0.017,
        estimatedFps: 58.8235294117647,
        lastFrameAt: 1000,
        lastRenderAt: 1016,
        renderInfo: {
          calls: 12,
          triangles: 2048,
          points: 0,
          lines: 8,
          geometries: 4,
          textures: 3,
        },
      },
      assetCache: {
        totalEntryCount: 2,
        textureEntryCount: 1,
        modelEntryCount: 1,
        environmentEntryCount: 0,
        pendingEntryCount: 0,
        failedEntryCount: 0,
        failedTextureEntryCount: 0,
        failedModelEntryCount: 0,
        failedEnvironmentEntryCount: 0,
      },
      assetPipeline: {
        supportedModelExtensions: ['gltf', 'glb', 'fbx', 'obj', 'stl', 'ply', 'dae', '3mf', 'vtk'],
        dracoPath: '/draco/gltf/',
        ktx2TranscoderPath: '/basis/',
        ktx2Configured: true,
        meshoptDecoderConfigured: true,
      },
      counters: {
        objects: 2,
        materials: 1,
        textures: 1,
        assetCacheEntries: 2,
        pendingAssetCacheEntries: 0,
        failedAssetCacheEntries: 0,
        recentEvents: 0,
        recentErrors: 0,
        recentDegradations: 0,
      },
    })),
    getOverlayState: vi.fn(() => ({
      count: 2,
      visibleCount: 2,
      css3dCount: 1,
      hudCount: 1,
      overlays: [
        {
          id: 'overlay-css3d',
          layer: 'css3d',
          content: '<div>Robot</div>',
          label: 'robot panel',
          className: 'robot-card',
          visible: true,
          anchor: {
            kind: 'object',
            objectId: 'mesh-1',
            objectName: 'robot',
            position: [1, 2, 3],
          },
          createdAt: 123,
          updatedAt: 123,
        },
        {
          id: 'overlay-hud',
          layer: 'hud',
          content: 'FPS: 60',
          label: 'fps',
          className: null,
          visible: true,
          anchor: {
            kind: 'screen',
            objectId: null,
            objectName: null,
            position: [16, 24],
          },
          createdAt: 456,
          updatedAt: 456,
        },
      ],
    })),
    addCss3DWorldOverlay: vi.fn(() => ({
      id: 'overlay-world',
      layer: 'css3d',
      content: '<div>World</div>',
      label: 'world',
      className: null,
      visible: true,
      anchor: {
        kind: 'world',
        objectId: null,
        objectName: null,
        position: [0, 1, 2],
      },
      createdAt: 789,
      updatedAt: 789,
    })),
    addCss3DObjectOverlay: vi.fn(() => ({
      id: 'overlay-object',
      layer: 'css3d',
      content: '<div>Object</div>',
      label: 'object',
      className: null,
      visible: true,
      anchor: {
        kind: 'object',
        objectId: 'mesh-1',
        objectName: 'robot',
        position: [1, 2, 3],
      },
      createdAt: 790,
      updatedAt: 790,
    })),
    addHudOverlayItem: vi.fn(() => ({
      id: 'overlay-hud-new',
      layer: 'hud',
      content: 'HUD',
      label: 'hud',
      className: null,
      visible: true,
      anchor: {
        kind: 'screen',
        objectId: null,
        objectName: null,
        position: [8, 12],
      },
      createdAt: 791,
      updatedAt: 791,
    })),
    updateOverlay: vi.fn(() => ({
      id: 'overlay-css3d',
      layer: 'css3d',
      content: '<div>Updated</div>',
      label: 'updated',
      className: 'selected',
      visible: false,
      anchor: {
        kind: 'world',
        objectId: null,
        objectName: null,
        position: [3, 2, 1],
      },
      createdAt: 123,
      updatedAt: 999,
    })),
    setOverlayVisible: vi.fn(() => true),
    clearOverlay: vi.fn(() => true),
    clearAllOverlays: vi.fn(),
    getHighlightState: vi.fn(() => ({
      hoverEnabled: true,
      selectionEnabled: true,
      hoverColor: '#7fd0ff',
      selectionColor: '#ffb84d',
      hoveredObjectId: 'mesh-1',
      selectedObjectId: 'mesh-1',
    })),
    setHoverHighlightEnabled: vi.fn(),
    setSelectionHighlightEnabled: vi.fn(),
    setHoverHighlightColor: vi.fn(),
    setSelectionHighlightColor: vi.fn(),
    clearHighlights: vi.fn(),
    getTextureState: vi.fn(() => ({
      activeOverrideCount: 1,
      cachedTextureCount: 1,
      registeredTextureCount: 1,
      overrides: [
        {
          objectId: 'mesh-1',
          name: 'robot',
          colorMapUrl: 'data:image/svg+xml;base64,test',
          normalMapUrl: null,
          roughnessMapUrl: null,
          metalnessMapUrl: null,
        },
      ],
      registeredTextures: [
        {
          id: 'data-albedo',
          kind: 'data',
          label: 'Data Albedo',
          width: 1,
          height: 1,
          format: 1023,
          colorSpace: 'srgb',
          sourceUrl: null,
          createdAt: 123,
        },
      ],
    })),
    applyColorMapByName: vi.fn(async () => true),
    applyColorMapToSelection: vi.fn(async () => true),
    applyNormalMapByName: vi.fn(async () => true),
    applyNormalMapToSelection: vi.fn(async () => true),
    applyRoughnessMapByName: vi.fn(async () => true),
    applyRoughnessMapToSelection: vi.fn(async () => true),
    applyMetalnessMapByName: vi.fn(async () => true),
    applyMetalnessMapToSelection: vi.fn(async () => true),
    registerDataTexture: vi.fn(() => ({
      id: 'data-albedo',
      kind: 'data',
      label: 'Data Albedo',
      width: 1,
      height: 1,
      format: 1023,
      colorSpace: 'srgb',
      sourceUrl: null,
      createdAt: 123,
    })),
    registerCanvasTexture: vi.fn(() => ({
      id: 'canvas-ui',
      kind: 'canvas',
      label: 'Canvas UI',
      width: 128,
      height: 64,
      format: null,
      colorSpace: 'srgb',
      sourceUrl: null,
      createdAt: 456,
    })),
    registerVideoTexture: vi.fn(() => ({
      id: 'video-feed',
      kind: 'video',
      label: 'Video Feed',
      width: 1920,
      height: 1080,
      format: null,
      colorSpace: 'srgb',
      sourceUrl: '/video/feed.mp4',
      createdAt: 789,
    })),
    clearRegisteredTexture: vi.fn(() => true),
    clearRegisteredTextures: vi.fn(),
    clearTextureChannelByName: vi.fn(() => true),
    clearSelectionTextureChannel: vi.fn(() => true),
    clearTextureByName: vi.fn(() => true),
    clearSelectionTexture: vi.fn(() => true),
    clearAllTextureOverrides: vi.fn(),
    setSceneObjectPositionByName: vi.fn(() => true),
    setSelectionPosition: vi.fn(() => true),
    setSceneObjectRotationByName: vi.fn(() => true),
    setSelectionRotation: vi.fn(() => true),
    setSceneObjectScaleByName: vi.fn(() => true),
    setSelectionScale: vi.fn(() => true),
    setSceneObjectTransformByName: vi.fn(() => true),
    setSelectionTransform: vi.fn(() => true),
    lookAtSceneObjectByName: vi.fn(() => true),
    lookAtSelection: vi.fn(() => true),
    resetSceneObjectTransformByName: vi.fn(() => true),
    resetSelectionTransform: vi.fn(() => true),
    getShadowState: vi.fn(() => ({
      enabled: true,
      quality: 'medium',
      bias: -0.0006,
      normalBias: 0.01,
      coverage: 40,
      maxDistance: 200,
      castObjectCount: 1,
      receiveObjectCount: 1,
      objects: [
        {
          objectId: 'mesh-1',
          name: 'robot',
          castShadow: true,
          receiveShadow: true,
        },
      ],
    })),
    setShadowEnabled: vi.fn(),
    setShadowQuality: vi.fn(),
    setShadowBias: vi.fn(),
    setShadowNormalBias: vi.fn(),
    setShadowCoverage: vi.fn(),
    setShadowMaxDistance: vi.fn(),
    setSceneObjectCastShadowByName: vi.fn(() => true),
    setSelectionCastShadow: vi.fn(() => true),
    setSceneObjectReceiveShadowByName: vi.fn(() => true),
    setSelectionReceiveShadow: vi.fn(() => true),
    clearShadowByName: vi.fn(() => true),
    clearSelectionShadow: vi.fn(() => true),
    clearAllShadows: vi.fn(),
    getPostProcessingState: vi.fn(() => ({
      enabled: false,
      preset: null,
      viewMode: null,
      visualStyle: null,
      qualityProfile: null,
      passOrder: 'outline-before-bloom',
      resolutionStrategy: 'manual',
      resolutionScale: 1,
      effectiveResolutionScale: 1,
      bloomStyle: null,
      outlineStyle: null,
      outlineScope: 'all',
      outputStyle: null,
      antiAliasingStyle: null,
      toneMapping: 'none',
      toneMappingExposure: 1,
      outputColorSpace: 'srgb',
      outlineEnabled: false,
      bloomEnabled: false,
      fxaaEnabled: false,
      bloomStrength: 0.8,
      bloomRadius: 0.2,
      bloomThreshold: 0.85,
      semanticBase: {
        kind: 'manual',
        label: null,
      },
      overrideKeys: [],
    })),
    setPostProcessingEnabled: vi.fn(),
    applyPostProcessingPreset: vi.fn(),
    applyPostProcessingQualityProfile: vi.fn(),
    applyPostProcessingViewMode: vi.fn(),
    setPostProcessingPassOrder: vi.fn(),
    applyPostProcessingBloomStyle: vi.fn(),
    applyPostProcessingOutlineStyle: vi.fn(),
    setPostProcessingOutlineScope: vi.fn(),
    restorePostProcessingBaseSemantic: vi.fn(),
    applyPostProcessingVisualStyle: vi.fn(),
    applyPostProcessingAntiAliasingStyle: vi.fn(),
    applyPostProcessingOutputStyle: vi.fn(),
    setPostProcessingResolutionStrategy: vi.fn(),
    setPostProcessingResolutionScale: vi.fn(),
    setPostProcessingToneMapping: vi.fn(),
    setPostProcessingToneMappingExposure: vi.fn(),
    setPostProcessingOutputColorSpace: vi.fn(),
    setOutlineEnabled: vi.fn(),
    setBloomEnabled: vi.fn(),
    setFxaaEnabled: vi.fn(),
    setBloomStrength: vi.fn(),
    setBloomRadius: vi.fn(),
    setBloomThreshold: vi.fn(),
    getTimeState: vi.fn(() => ({
      frame: 3,
      rawDeltaSeconds: 0.016,
      deltaSeconds: 0.016,
      elapsedSeconds: 0.048,
      timeScale: 1,
      paused: false,
    })),
    setTimeScale: vi.fn(),
    pauseTime: vi.fn(),
    resumeTime: vi.fn(),
    resetTime: vi.fn(),
    getAnimationState: vi.fn(() => ({
      registeredObjectCount: 1,
      playingObjectCount: 1,
      pausedObjectCount: 0,
      activeActionCount: 1,
      transitionCount: 1,
      sequenceCount: 1,
      activeClips: [
        {
          objectId: 'mesh-1',
          objectName: 'robot',
          clipName: 'Idle',
          duration: 1.2,
          timeSeconds: 0.3,
          loop: 'repeat',
          clampWhenFinished: false,
          speed: 1,
          paused: false,
        },
      ],
      activeTransitions: [
        {
          objectId: 'mesh-1',
          objectName: 'robot',
          fromClipName: 'Idle',
          toClipName: 'Run',
          remainingSeconds: 0.2,
          transitionSeconds: 0.4,
          progress: 0.5,
        },
      ],
      activeSequences: [
        {
          objectId: 'mesh-1',
          objectName: 'robot',
          clipNames: ['Idle', 'Run'],
          currentStepIndex: 0,
          currentClipName: 'Idle',
          sequenceIteration: 1,
          iterationCount: null,
          mode: 'repeat-sequence',
          clampWhenFinished: false,
        },
      ],
    })),
    listAnimationClipsByName: vi.fn(() => [
      {
        name: 'Idle',
        duration: 1.2,
        playing: true,
        paused: false,
      },
    ]),
    listSelectionAnimationClips: vi.fn(() => [
      {
        name: 'Idle',
        duration: 1.2,
        playing: true,
        paused: false,
      },
    ]),
    playAnimationClipByName: vi.fn(() => true),
    playAnimationSequenceByName: vi.fn(() => true),
    transitionAnimationClipByName: vi.fn(() => true),
    transitionToRandomAnimationClipByName: vi.fn(() => true),
    playSelectionAnimationClip: vi.fn(() => true),
    playSelectionAnimationSequence: vi.fn(() => true),
    transitionSelectionAnimationClip: vi.fn(() => true),
    transitionToNextSelectionAnimationClip: vi.fn(() => true),
    transitionToPreviousSelectionAnimationClip: vi.fn(() => true),
    transitionToRandomSelectionAnimationClip: vi.fn(() => true),
    pauseAnimationByName: vi.fn(() => true),
    pauseSelectionAnimation: vi.fn(() => true),
    pauseAllAnimations: vi.fn(),
    resumeAnimationByName: vi.fn(() => true),
    resumeSelectionAnimation: vi.fn(() => true),
    resumeAllAnimations: vi.fn(),
    stopAnimationByName: vi.fn(() => true),
    stopSelectionAnimation: vi.fn(() => true),
    stopAllAnimations: vi.fn(),
    getComputeState: vi.fn(() => ({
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
    })),
    registerComputeResource: vi.fn(() => true),
    registerComputeTask: vi.fn(() => true),
    unregisterComputeResource: vi.fn(() => true),
    unregisterComputeTask: vi.fn(() => true),
    runComputeTask: vi.fn(async () => undefined),
    getTSLState: vi.fn(() => ({
      activeBackend: 'webgl',
      tslSupported: false,
      registeredGraphCount: 1,
      activeGraphCount: 0,
      totalBoundObjectCount: 0,
      activeRuntimeBindingCount: 0,
      graphs: [
        {
          id: 'toon-surface',
          label: 'Toon Surface',
          backend: 'webgpu',
          status: 'idle',
          activationCount: 0,
          lastActivatedAt: null,
          lastDeactivatedAt: null,
          lastDurationMs: null,
          lastErrorMessage: null,
          boundObjectCount: 0,
          boundObjects: [],
          boundRuntimeBindingCount: 0,
          boundRuntimeBindings: [],
        },
      ],
    })),
    registerTSLGraph: vi.fn(() => true),
    unregisterTSLGraph: vi.fn(() => true),
    activateTSLGraph: vi.fn(async () => undefined),
    deactivateTSLGraph: vi.fn(async () => true),
    getWebGPUPostFXState: vi.fn(() => ({
      activeBackend: 'webgl',
      support: {
        activeBackend: 'webgl',
        mode: 'unsupported',
        reason:
          'WebGPUPostFXManager requires an active "webgpu" backend before WebGPU post-FX effects can be enabled.',
      },
      webgpuPostFXSupported: false,
      registeredPipelineCount: 1,
      registeredEffectCount: 1,
      enabledEffectCount: 0,
      activeBindingCount: 0,
      pipelines: [
        {
          id: 'bloom-composite',
          label: 'Bloom Composite',
          kind: 'render',
          stage: 'composite',
          activeBindingCount: 0,
          ownerEffectIds: [],
          lastAcquiredAt: null,
          lastReleasedAt: null,
          lastErrorMessage: null,
        },
      ],
      effects: [
        {
          id: 'webgpu-bloom',
          label: 'WebGPU Bloom',
          backend: 'webgpu',
          status: 'idle',
          enableCount: 0,
          lastEnabledAt: null,
          lastDisabledAt: null,
          lastDurationMs: null,
          lastErrorMessage: null,
          boundPipelineCount: 1,
          boundPipelines: [
            {
              pipelineId: 'bloom-composite',
              pipelineLabel: 'Bloom Composite',
              pipelineKind: 'render',
              stage: 'composite',
              alias: 'composite',
            },
          ],
        },
      ],
    })),
    registerWebGPUPostFXPipeline: vi.fn(() => true),
    registerWebGPUPostFXEffect: vi.fn(() => true),
    unregisterWebGPUPostFXPipeline: vi.fn(() => true),
    unregisterWebGPUPostFXEffect: vi.fn(() => true),
    enableWebGPUPostFXEffect: vi.fn(async () => undefined),
    disableWebGPUPostFXEffect: vi.fn(async () => true),
    getXRState: vi.fn(() => ({
      activeBackend: 'webgl',
      support: {
        activeBackend: 'webgl',
        mode: 'unsupported',
        reason:
          'XRManager cannot start WebXR sessions because the WebXR API is not available in the current runtime.',
      },
      xrApiAvailable: false,
      xrSupported: false,
      registeredCapabilityCount: 1,
      registeredSessionCount: 1,
      activeSessionId: null,
      activeSessionMode: null,
      activeBindingCount: 0,
      activeRuntimeBindingCount: 0,
      capabilities: [
        {
          id: 'local-floor',
          label: 'Local Floor',
          kind: 'reference-space',
          activeBindingCount: 0,
          ownerSessionIds: [],
          lastAcquiredAt: null,
          lastReleasedAt: null,
          lastErrorMessage: null,
        },
      ],
      sessions: [
        {
          id: 'showroom-vr',
          label: 'Showroom VR',
          mode: 'immersive-vr',
          status: 'idle',
          startCount: 0,
          lastStartedAt: null,
          lastStoppedAt: null,
          lastDurationMs: null,
          lastErrorMessage: null,
          boundCapabilityCount: 1,
          boundCapabilities: [
            {
              capabilityId: 'local-floor',
              capabilityLabel: 'Local Floor',
              capabilityKind: 'reference-space',
              alias: 'floorSpace',
              required: true,
            },
          ],
          boundRuntimeBindingCount: 0,
          boundRuntimeBindings: [],
        },
      ],
    })),
    registerXRCapability: vi.fn(() => true),
    registerXRSession: vi.fn(() => true),
    unregisterXRCapability: vi.fn(() => true),
    unregisterXRSession: vi.fn(() => true),
    startXRSession: vi.fn(async () => undefined),
    stopXRSession: vi.fn(async () => true),
    getPhysicsState: vi.fn(() => ({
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
          id: 'rapier-runtime',
          label: 'Rapier Runtime',
          kind: 'rigid-body',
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
          lastStartedAt: null,
          lastStoppedAt: null,
          lastSteppedAt: null,
          lastDurationMs: null,
          lastStepDeltaSeconds: null,
          lastErrorMessage: null,
          boundBackendCount: 1,
          boundBackends: [
            {
              backendId: 'rapier-runtime',
              backendLabel: 'Rapier Runtime',
              backendKind: 'rigid-body',
              alias: 'main',
              required: true,
            },
          ],
          boundRuntimeBindingCount: 0,
          boundRuntimeBindings: [],
        },
      ],
      bodies: [
        {
          id: 'robot-body',
          worldId: 'default-world',
          objectId: 'mesh-1',
          objectName: 'robot',
          bodyType: 'dynamic',
          mass: 10,
          active: false,
          runtimeBindingActive: false,
          resolvedObjectName: null,
          transform: null,
        },
      ],
    })),
    registerPhysicsBackend: vi.fn(() => true),
    registerPhysicsWorld: vi.fn(() => true),
    unregisterPhysicsBackend: vi.fn(() => true),
    unregisterPhysicsWorld: vi.fn(() => true),
    registerPhysicsBody: vi.fn(() => true),
    unregisterPhysicsBody: vi.fn(() => true),
    startPhysicsWorld: vi.fn(async () => undefined),
    stopPhysicsWorld: vi.fn(async () => true),
    stepPhysicsWorld: vi.fn(async () => undefined),
    getCanvasElement: vi.fn(() => ({ id: 'canvas' }) as HTMLCanvasElement),
    getViewportState: vi.fn(() => ({
      width: 800,
      height: 600,
      pixelRatio: 2,
    })),
    resize: vi.fn(),
    on: vi.fn((_event, _handler) => vi.fn()),
    off: vi.fn(),
    getDiagnosticsSnapshot: vi.fn(() => snapshot),
    dispose: vi.fn(async () => undefined),
    state: 'running',
  }
}

function createEngine(kernel: EngineKernelStub): CerebroEngine {
  const TestableCerebroEngine = CerebroEngine as unknown as TestableCerebroEngineConstructor
  return new TestableCerebroEngine(kernel)
}

describe('CerebroEngine facade', () => {
  it('delegates stable sub-facades to the kernel without exposing legacy flat methods', async () => {
    const kernel = createKernelStub()
    const engine = createEngine(kernel)

    await engine.assets.loadLocalModel({} as File)
    await engine.assets.loadModelFromURL('/models/robot.glb', 'glb')
    engine.assets.clear()
    engine.helpers.setGridVisible(true)
    engine.helpers.setAxesVisible(false)
    expect(engine.capabilities.state.backend).toBe('webgl')
    expect(engine.capabilities.state.features).toEqual([
      'baseline-webgl',
      'feature:environment',
      'feature:environment:enabled',
      'support:environment:native',
      'feature:postprocessing',
      'feature:postprocessing:enabled',
      'support:postprocessing:native',
      'feature:shadow:disabled',
      'support:shadow:unsupported',
      'feature:webgpuPostfx',
      'feature:webgpuPostfx:enabled',
      'support:webgpuPostfx:unsupported',
      'feature:xr',
      'feature:xr:enabled',
      'support:xr:unsupported',
      'feature:physics',
      'feature:physics:enabled',
      'support:physics:native',
    ])
    expect(engine.capabilities.hasFeature('baseline-webgl')).toBe(true)
    expect(engine.capabilities.hasFeature('environment')).toBe(true)
    expect(engine.capabilities.hasFeature('feature:environment')).toBe(true)
    expect(engine.capabilities.hasFeature('support:environment:native')).toBe(true)
    expect(engine.capabilities.hasFeature('postprocessing')).toBe(true)
    expect(engine.capabilities.hasFeature('support:postprocessing:native')).toBe(true)
    expect(engine.capabilities.hasFeature('shadow')).toBe(true)
    expect(engine.capabilities.hasFeature('feature:shadow:disabled')).toBe(true)
    expect(engine.capabilities.hasFeature('support:shadow:unsupported')).toBe(true)
    expect(engine.scene.summary.loadedModelNames).toEqual(['robot'])
    expect(engine.scene.findByName('robot')).toMatchObject({ name: 'robot' })
    expect(engine.scene.getBoundsByName('robot')).toMatchObject({ maxDim: 1 })
    expect(engine.scene.serialize()).toMatchObject({
      schemaVersion: 1,
      sdkVersion: '1.0.0-test',
      platformState: {
        measurements: {
          count: 1,
        },
        textures: {
          registeredTextureCount: 1,
        },
        assetPipeline: {
          supportedModelExtensions: ['gltf', 'glb', 'fbx', 'obj', 'stl', 'ply', 'dae', '3mf', 'vtk'],
          ktx2Configured: true,
          meshoptDecoderConfigured: true,
        },
      },
      objects: [
        {
          id: 'mesh-1',
          name: 'robot',
          loadedModelRoot: true,
        },
      ],
    })
    expect(engine.exporters.state).toMatchObject({
      supportedKinds: ['scene-json'],
      lastExport: {
        filename: 'robot.scene.json',
        byteLength: 128,
      },
    })
    expect(
      engine.exporters.exportSceneJson({
        filename: 'robot.scene.json',
        pretty: false,
        createdAt: 456,
      })
    ).toMatchObject({
      kind: 'scene-json',
      filename: 'robot.scene.json',
      text: '{"schemaVersion":1}',
    })
    expect(engine.exporters.supports('scene-json')).toBe(true)
    expect(engine.camera.state.position).toEqual([1, 2, 3])
    expect(engine.environment.state).toMatchObject({ backgroundColor: '#1a1a1a' })
    engine.environment.setBackgroundColor('#224466')
    await engine.environment.setBackgroundMapFromURL('/env/studio.hdr')
    engine.environment.setBackgroundIntensity(1.8)
    engine.environment.setBackgroundRotationDegrees(30)
    engine.environment.clearBackground()
    await engine.environment.setEnvironmentMapFromURL('/env/studio.hdr')
    engine.environment.setEnvironmentIntensity(2.2)
    engine.environment.setEnvironmentRotationDegrees(-45)
    engine.environment.clearEnvironment()
    expect(engine.selection.current).toMatchObject({ objectId: 'mesh-1' })
    expect(engine.selection.selectByName('robot')).toBe(true)
    engine.selection.clear()
    expect(engine.gizmo.state).toMatchObject({
      enabled: true,
      attachedObjectId: 'mesh-1',
    })
    engine.gizmo.setEnabled(false)
    engine.gizmo.setMode('rotate')
    engine.gizmo.setSpace('local')
    expect(engine.gizmo.attachByName('robot')).toBe(true)
    expect(engine.gizmo.attachSelection()).toBe(true)
    engine.gizmo.detach()
    expect(engine.materials.state.activeOverrideCount).toBe(1)
    expect(engine.materials.applyColorByName('robot', '#ffaa33')).toBe(true)
    expect(engine.materials.applyColorToSelection('#335577')).toBe(true)
    expect(engine.materials.setWireframeByName('robot', true)).toBe(true)
    expect(engine.materials.setWireframeOnSelection(false)).toBe(true)
    expect(engine.materials.clearByName('robot')).toBe(true)
    expect(engine.materials.clearSelection()).toBe(true)
    engine.materials.clearAll()
    expect(engine.measurements.state.count).toBe(1)
    expect(
      engine.measurements.measureDistanceBetweenPoints(
        [0, 0, 0],
        [0, 0, 2],
        { id: 'measure-2', label: 'point span', createdAt: 456 }
      )
    ).toMatchObject({
      id: 'measure-2',
      distance: 2,
    })
    expect(
      engine.measurements.measureDistanceBetweenObjects(
        'robot',
        'target',
        { id: 'measure-3', label: 'object span', createdAt: 789 }
      )
    ).toMatchObject({
      id: 'measure-3',
      distance: 3,
    })
    expect(
      engine.measurements.measureAngleBetweenPoints(
        [1, 0, 0],
        [0, 0, 0],
        [0, 1, 0],
        { id: 'measure-angle', label: 'angle', createdAt: 790 }
      )
    ).toMatchObject({
      id: 'measure-angle',
      angleDegrees: 90,
    })
    expect(
      engine.measurements.measureTriangleAreaBetweenPoints(
        [0, 0, 0],
        [4, 0, 0],
        [0, 3, 0],
        { id: 'measure-area', label: 'area', createdAt: 791 }
      )
    ).toMatchObject({
      id: 'measure-area',
      area: 6,
    })
    expect(engine.measurements.clear('measure-1')).toBe(true)
    engine.measurements.clearAll()
    expect(engine.annotations.state).toMatchObject({
      count: 1,
      visibleCount: 1,
      annotations: [
        {
          id: 'annotation-1',
          layer: 'css2d',
          text: 'Robot label',
        },
      ],
    })
    expect(
      engine.annotations.addWorldLabel('World label', [0, 1, 2], {
        id: 'annotation-2',
        label: 'world',
        createdAt: 456,
      })
    ).toMatchObject({
      id: 'annotation-2',
      anchor: {
        kind: 'world',
      },
    })
    expect(
      engine.annotations.addObjectLabel('robot', 'Object label', {
        id: 'annotation-3',
        label: 'object',
        createdAt: 789,
      })
    ).toMatchObject({
      id: 'annotation-3',
      anchor: {
        kind: 'object',
        objectName: 'robot',
      },
    })
    expect(
      engine.annotations.update('annotation-1', {
        text: 'Updated label',
        label: 'updated',
        className: 'selected',
        visible: false,
        position: [3, 2, 1],
        updatedAt: 999,
      })
    ).toMatchObject({
      id: 'annotation-1',
      text: 'Updated label',
      visible: false,
    })
    expect(engine.annotations.setVisible('annotation-1', false)).toBe(true)
    expect(engine.annotations.clear('annotation-1')).toBe(true)
    engine.annotations.clearAll()
    expect(engine.inspector.state).toMatchObject({
      objectCount: 2,
      materialCount: 1,
      textureCount: 1,
      objects: [
        {
          id: 'scene-root',
          type: 'Scene',
        },
        {
          id: 'mesh-1',
          name: 'robot',
          geometryType: 'BoxGeometry',
          materialIds: ['material-1'],
        },
      ],
      materials: [
        {
          id: 'material-1',
          textureIds: ['texture-1'],
        },
      ],
    })
    expect(engine.performance.state).toMatchObject({
      frameCount: 120,
      renderedFrameCount: 118,
      estimatedFps: 58.8235294117647,
      renderInfo: {
        calls: 12,
        triangles: 2048,
        textures: 3,
      },
    })
    expect(engine.debug.state).toMatchObject({
      backend: 'webgl',
      runtimeState: {
        engineState: 'running',
        rendererInitialized: true,
      },
      counters: {
        objects: 2,
        materials: 1,
        textures: 1,
        assetCacheEntries: 2,
      },
      assetPipeline: {
        ktx2Configured: true,
        meshoptDecoderConfigured: true,
      },
      performance: {
        frameCount: 120,
        renderedFrameCount: 118,
      },
    })
    expect(engine.overlays.state).toMatchObject({
      count: 2,
      css3dCount: 1,
      hudCount: 1,
      overlays: [
        {
          id: 'overlay-css3d',
          layer: 'css3d',
          anchor: {
            kind: 'object',
            objectName: 'robot',
          },
        },
        {
          id: 'overlay-hud',
          layer: 'hud',
          anchor: {
            kind: 'screen',
            position: [16, 24],
          },
        },
      ],
    })
    expect(
      engine.overlays.addCss3DWorld('<div>World</div>', [0, 1, 2], {
        id: 'overlay-world',
        label: 'world',
        createdAt: 789,
      })
    ).toMatchObject({
      id: 'overlay-world',
      anchor: {
        kind: 'world',
      },
    })
    expect(
      engine.overlays.addCss3DObject('robot', '<div>Object</div>', {
        id: 'overlay-object',
        label: 'object',
        createdAt: 790,
      })
    ).toMatchObject({
      id: 'overlay-object',
      anchor: {
        kind: 'object',
      },
    })
    expect(
      engine.overlays.addHudItem('HUD', [8, 12], {
        id: 'overlay-hud-new',
        label: 'hud',
        createdAt: 791,
      })
    ).toMatchObject({
      id: 'overlay-hud-new',
      anchor: {
        kind: 'screen',
      },
    })
    expect(
      engine.overlays.update('overlay-css3d', {
        content: '<div>Updated</div>',
        label: 'updated',
        className: 'selected',
        visible: false,
        position: [3, 2, 1],
        updatedAt: 999,
      })
    ).toMatchObject({
      id: 'overlay-css3d',
      visible: false,
    })
    expect(engine.overlays.setVisible('overlay-css3d', false)).toBe(true)
    expect(engine.overlays.clear('overlay-css3d')).toBe(true)
    engine.overlays.clearAll()
    expect(engine.highlight.state.hoverEnabled).toBe(true)
    engine.highlight.setHoverEnabled(false)
    engine.highlight.setSelectionEnabled(false)
    engine.highlight.setHoverColor('#66ccff')
    engine.highlight.setSelectionColor('#ffaa22')
    engine.highlight.clear()
    expect(engine.textures.state.cachedTextureCount).toBe(1)
    expect(engine.textures.state.registeredTextureCount).toBe(1)
    await expect(engine.textures.applyColorMapByName('robot', 'data:image/svg+xml;base64,test'))
      .resolves.toBe(true)
    await expect(engine.textures.applyColorMapToSelection('data:image/svg+xml;base64,test'))
      .resolves.toBe(true)
    await expect(engine.textures.applyNormalMapByName('robot', 'data:image/svg+xml;base64,normal'))
      .resolves.toBe(true)
    await expect(engine.textures.applyNormalMapToSelection('data:image/svg+xml;base64,normal'))
      .resolves.toBe(true)
    await expect(
      engine.textures.applyRoughnessMapByName('robot', 'data:image/svg+xml;base64,roughness')
    ).resolves.toBe(true)
    await expect(
      engine.textures.applyRoughnessMapToSelection('data:image/svg+xml;base64,roughness')
    ).resolves.toBe(true)
    await expect(
      engine.textures.applyMetalnessMapByName('robot', 'data:image/svg+xml;base64,metalness')
    ).resolves.toBe(true)
    await expect(
      engine.textures.applyMetalnessMapToSelection('data:image/svg+xml;base64,metalness')
    ).resolves.toBe(true)
    expect(
      engine.textures.registerDataTexture(new Uint8Array([255, 0, 0, 255]), {
        id: 'data-albedo',
        label: 'Data Albedo',
        width: 1,
        height: 1,
        createdAt: 123,
      })
    ).toMatchObject({
      id: 'data-albedo',
      kind: 'data',
    })
    expect(
      engine.textures.registerCanvasTexture({ width: 128, height: 64 } as HTMLCanvasElement, {
        id: 'canvas-ui',
        label: 'Canvas UI',
        createdAt: 456,
      })
    ).toMatchObject({
      id: 'canvas-ui',
      kind: 'canvas',
    })
    expect(
      engine.textures.registerVideoTexture({
        videoWidth: 1920,
        videoHeight: 1080,
      } as HTMLVideoElement, {
        id: 'video-feed',
        label: 'Video Feed',
        sourceUrl: '/video/feed.mp4',
        createdAt: 789,
      })
    ).toMatchObject({
      id: 'video-feed',
      kind: 'video',
    })
    expect(engine.textures.clearRegisteredTexture('data-albedo')).toBe(true)
    engine.textures.clearRegisteredTextures()
    expect(engine.textures.clearChannelByName('robot', 'normal-map')).toBe(true)
    expect(engine.textures.clearSelectionChannel('roughness-map')).toBe(true)
    expect(engine.textures.clearByName('robot')).toBe(true)
    expect(engine.textures.clearSelection()).toBe(true)
    engine.textures.clearAll()
    const transformInput: TransformInput = {
      position: [1, 2, 3],
      rotation: [0, 0.5, 0],
      scale: [2, 2, 2],
    }
    expect(engine.transform.setPositionByName('robot', [1, 2, 3])).toBe(true)
    expect(engine.transform.setPositionOnSelection([3, 4, 5])).toBe(true)
    expect(engine.transform.setRotationByName('robot', [0, 1, 0])).toBe(true)
    expect(engine.transform.setRotationOnSelection([0, 0, 1])).toBe(true)
    expect(engine.transform.setScaleByName('robot', [2, 2, 2])).toBe(true)
    expect(engine.transform.setScaleOnSelection([1.5, 1.5, 1.5])).toBe(true)
    expect(engine.transform.setByName('robot', transformInput)).toBe(true)
    expect(engine.transform.setOnSelection(transformInput)).toBe(true)
    expect(engine.transform.lookAtByName('robot', [0, 0, 0])).toBe(true)
    expect(engine.transform.lookAtSelection([1, 1, 1])).toBe(true)
    expect(engine.transform.resetByName('robot')).toBe(true)
    expect(engine.transform.resetSelection()).toBe(true)
    expect(engine.shadow.state.castObjectCount).toBe(1)
    engine.shadow.setEnabled(true)
    engine.shadow.setQuality('high')
    engine.shadow.setBias(-0.003)
    engine.shadow.setNormalBias(0.25)
    engine.shadow.setCoverage(72)
    engine.shadow.setMaxDistance(320)
    expect(engine.shadow.setCastByName('robot', true)).toBe(true)
    expect(engine.shadow.setCastOnSelection(false)).toBe(true)
    expect(engine.shadow.setReceiveByName('robot', true)).toBe(true)
    expect(engine.shadow.setReceiveOnSelection(false)).toBe(true)
    expect(engine.shadow.clearByName('robot')).toBe(true)
    expect(engine.shadow.clearSelection()).toBe(true)
    engine.shadow.clearAll()
    expect(engine.postprocessing.state.bloomStrength).toBeCloseTo(0.8)
    engine.postprocessing.setEnabled(true)
    engine.postprocessing.applyPreset('cinematic')
    engine.postprocessing.applyQualityProfile('performance')
    engine.postprocessing.applyViewMode('inspect')
    engine.postprocessing.setPassOrder('bloom-before-outline')
    engine.postprocessing.applyBloomStyle('subtle')
    engine.postprocessing.applyOutlineStyle('soft')
    engine.postprocessing.setOutlineScope('selection-only')
    engine.postprocessing.restoreBaseSemantic()
    engine.postprocessing.applyVisualStyle('balanced')
    engine.postprocessing.applyAntiAliasingStyle('balanced')
    engine.postprocessing.applyOutputStyle('vivid')
    engine.postprocessing.setResolutionStrategy('auto-quality')
    engine.postprocessing.setResolutionScale(0.85)
    engine.postprocessing.setToneMapping('aces')
    engine.postprocessing.setToneMappingExposure(1.6)
    engine.postprocessing.setOutputColorSpace('linear-srgb')
    engine.postprocessing.setOutlineEnabled(true)
    engine.postprocessing.setBloomEnabled(true)
    engine.postprocessing.setFxaaEnabled(true)
    engine.postprocessing.setBloomStrength(1.2)
    engine.postprocessing.setBloomRadius(0.4)
    engine.postprocessing.setBloomThreshold(0.7)
    expect(engine.time.state.elapsedSeconds).toBeCloseTo(0.048)
    engine.time.setTimeScale(0.5)
    engine.time.pause()
    engine.time.resume()
    engine.time.reset()
    const animationOptions: AnimationPlaybackOptions = {
      loop: 'once',
      speed: 1.5,
      clampWhenFinished: true,
      startAtSeconds: 0.2,
      fadeInSeconds: 0.1,
    }
    const animationSequenceOptions: AnimationSequenceOptions = {
      mode: 'repeat-sequence',
      speed: 1.2,
      fadeInSeconds: 0.05,
      transitionSeconds: 0.15,
      clampWhenFinished: false,
    }
    const animationTransitionOptions: AnimationTransitionOptions = {
      transitionSeconds: 0.3,
      loop: 'repeat',
      speed: 1.1,
      fadeInSeconds: 0.05,
    }
    expect(engine.animation.state.activeActionCount).toBe(1)
    expect(engine.animation.listClipsByName('robot')).toEqual([
      {
        name: 'Idle',
        duration: 1.2,
        playing: true,
        paused: false,
      },
    ])
    expect(engine.animation.listSelectionClips()).toEqual([
      {
        name: 'Idle',
        duration: 1.2,
        playing: true,
        paused: false,
      },
    ])
    expect(engine.animation.playClipByName('robot', 'Idle', animationOptions)).toBe(true)
    expect(
      engine.animation.playSequenceByName('robot', ['Idle', 'Run'], animationSequenceOptions)
    ).toBe(true)
    expect(engine.animation.playSelectionClip(undefined, animationOptions)).toBe(true)
    expect(
      engine.animation.playSelectionSequence(['Idle', 'Run'], animationSequenceOptions)
    ).toBe(true)
    expect(
      engine.animation.transitionClipByName('robot', 'Idle', animationTransitionOptions)
    ).toBe(true)
    const animationRandomTransitionOptions: AnimationRandomTransitionOptions = {
      ...animationTransitionOptions,
      mode: 'idle-only',
    }
    expect(
      engine.animation.transitionToRandomClipByName('robot', animationRandomTransitionOptions)
    ).toBe(true)
    expect(
      engine.animation.transitionSelectionClip('Idle', animationTransitionOptions)
    ).toBe(true)
    expect(engine.animation.transitionToNextSelectionClip(animationTransitionOptions)).toBe(true)
    expect(engine.animation.transitionToPreviousSelectionClip(animationTransitionOptions)).toBe(
      true
    )
    expect(
      engine.animation.transitionToRandomSelectionClip(animationRandomTransitionOptions)
    ).toBe(true)
    expect(engine.animation.pauseByName('robot')).toBe(true)
    expect(engine.animation.pauseSelection()).toBe(true)
    engine.animation.pauseAll()
    expect(engine.animation.resumeByName('robot')).toBe(true)
    expect(engine.animation.resumeSelection()).toBe(true)
    engine.animation.resumeAll()
    expect(engine.animation.stopByName('robot')).toBe(true)
    expect(engine.animation.stopSelection()).toBe(true)
    engine.animation.stopAll()
    expect(engine.render.canvas).toMatchObject({ id: 'canvas' })
    expect(engine.render.viewport).toMatchObject({ width: 800, height: 600 })
    engine.render.resize()
    expect(engine.diagnostics.getSnapshot().scene.loadedModelCount).toBe(1)
    await engine.dispose()

    expect(kernel.loadLocalModel).toHaveBeenCalled()
    expect(kernel.loadModelFromURL).toHaveBeenCalledWith('/models/robot.glb', 'glb')
    expect(kernel.clearModels).toHaveBeenCalled()
    expect(kernel.setGridVisible).toHaveBeenCalledWith(true)
    expect(kernel.setAxesVisible).toHaveBeenCalledWith(false)
    expect(kernel.hasFeature).toHaveBeenCalledWith('baseline-webgl')
    expect(kernel.hasFeature).toHaveBeenCalledWith('environment')
    expect(kernel.hasFeature).toHaveBeenCalledWith('feature:environment')
    expect(kernel.hasFeature).toHaveBeenCalledWith('support:environment:native')
    expect(kernel.hasFeature).toHaveBeenCalledWith('postprocessing')
    expect(kernel.hasFeature).toHaveBeenCalledWith('support:postprocessing:native')
    expect(kernel.hasFeature).toHaveBeenCalledWith('shadow')
    expect(kernel.hasFeature).toHaveBeenCalledWith('feature:shadow:disabled')
    expect(kernel.hasFeature).toHaveBeenCalledWith('support:shadow:unsupported')
    expect(kernel.setBackgroundColor).toHaveBeenCalledWith('#224466')
    expect(kernel.setBackgroundMapFromURL).toHaveBeenCalledWith('/env/studio.hdr')
    expect(kernel.setBackgroundIntensity).toHaveBeenCalledWith(1.8)
    expect(kernel.setBackgroundRotationDegrees).toHaveBeenCalledWith(30)
    expect(kernel.clearBackground).toHaveBeenCalled()
    expect(kernel.setEnvironmentMapFromURL).toHaveBeenCalledWith('/env/studio.hdr')
    expect(kernel.setEnvironmentIntensity).toHaveBeenCalledWith(2.2)
    expect(kernel.setEnvironmentRotationDegrees).toHaveBeenCalledWith(-45)
    expect(kernel.clearEnvironment).toHaveBeenCalled()
    expect(kernel.clearSelection).toHaveBeenCalled()
    expect(kernel.setGizmoEnabled).toHaveBeenCalledWith(false)
    expect(kernel.setGizmoMode).toHaveBeenCalledWith('rotate')
    expect(kernel.setGizmoSpace).toHaveBeenCalledWith('local')
    expect(kernel.attachGizmoByName).toHaveBeenCalledWith('robot')
    expect(kernel.attachGizmoToSelection).toHaveBeenCalled()
    expect(kernel.detachGizmo).toHaveBeenCalled()
    expect(kernel.applyMaterialColorByName).toHaveBeenCalledWith('robot', '#ffaa33')
    expect(kernel.applyMaterialColorToSelection).toHaveBeenCalledWith('#335577')
    expect(kernel.setMaterialWireframeByName).toHaveBeenCalledWith('robot', true)
    expect(kernel.setSelectionMaterialWireframe).toHaveBeenCalledWith(false)
    expect(kernel.clearMaterialByName).toHaveBeenCalledWith('robot')
    expect(kernel.clearSelectionMaterial).toHaveBeenCalled()
    expect(kernel.clearAllMaterialOverrides).toHaveBeenCalled()
    expect(kernel.setHoverHighlightEnabled).toHaveBeenCalledWith(false)
    expect(kernel.setSelectionHighlightEnabled).toHaveBeenCalledWith(false)
    expect(kernel.setHoverHighlightColor).toHaveBeenCalledWith('#66ccff')
    expect(kernel.setSelectionHighlightColor).toHaveBeenCalledWith('#ffaa22')
    expect(kernel.clearHighlights).toHaveBeenCalled()
    expect(kernel.applyColorMapByName).toHaveBeenCalledWith(
      'robot',
      'data:image/svg+xml;base64,test'
    )
    expect(kernel.applyColorMapToSelection).toHaveBeenCalledWith(
      'data:image/svg+xml;base64,test'
    )
    expect(kernel.applyNormalMapByName).toHaveBeenCalledWith(
      'robot',
      'data:image/svg+xml;base64,normal'
    )
    expect(kernel.applyNormalMapToSelection).toHaveBeenCalledWith(
      'data:image/svg+xml;base64,normal'
    )
    expect(kernel.applyRoughnessMapByName).toHaveBeenCalledWith(
      'robot',
      'data:image/svg+xml;base64,roughness'
    )
    expect(kernel.applyRoughnessMapToSelection).toHaveBeenCalledWith(
      'data:image/svg+xml;base64,roughness'
    )
    expect(kernel.applyMetalnessMapByName).toHaveBeenCalledWith(
      'robot',
      'data:image/svg+xml;base64,metalness'
    )
    expect(kernel.applyMetalnessMapToSelection).toHaveBeenCalledWith(
      'data:image/svg+xml;base64,metalness'
    )
    expect(kernel.registerDataTexture).toHaveBeenCalled()
    expect(kernel.registerCanvasTexture).toHaveBeenCalled()
    expect(kernel.registerVideoTexture).toHaveBeenCalled()
    expect(kernel.clearRegisteredTexture).toHaveBeenCalledWith('data-albedo')
    expect(kernel.clearRegisteredTextures).toHaveBeenCalled()
    expect(kernel.clearTextureChannelByName).toHaveBeenCalledWith('robot', 'normal-map')
    expect(kernel.clearSelectionTextureChannel).toHaveBeenCalledWith('roughness-map')
    expect(kernel.clearTextureByName).toHaveBeenCalledWith('robot')
    expect(kernel.clearSelectionTexture).toHaveBeenCalled()
    expect(kernel.clearAllTextureOverrides).toHaveBeenCalled()
    expect(kernel.setSceneObjectPositionByName).toHaveBeenCalledWith('robot', [1, 2, 3])
    expect(kernel.setSelectionPosition).toHaveBeenCalledWith([3, 4, 5])
    expect(kernel.setSceneObjectRotationByName).toHaveBeenCalledWith('robot', [0, 1, 0])
    expect(kernel.setSelectionRotation).toHaveBeenCalledWith([0, 0, 1])
    expect(kernel.setSceneObjectScaleByName).toHaveBeenCalledWith('robot', [2, 2, 2])
    expect(kernel.setSelectionScale).toHaveBeenCalledWith([1.5, 1.5, 1.5])
    expect(kernel.setSceneObjectTransformByName).toHaveBeenCalledWith('robot', transformInput)
    expect(kernel.setSelectionTransform).toHaveBeenCalledWith(transformInput)
    expect(kernel.lookAtSceneObjectByName).toHaveBeenCalledWith('robot', [0, 0, 0])
    expect(kernel.lookAtSelection).toHaveBeenCalledWith([1, 1, 1])
    expect(kernel.resetSceneObjectTransformByName).toHaveBeenCalledWith('robot')
    expect(kernel.resetSelectionTransform).toHaveBeenCalled()
    expect(kernel.setShadowEnabled).toHaveBeenCalledWith(true)
    expect(kernel.setShadowQuality).toHaveBeenCalledWith('high')
    expect(kernel.setShadowBias).toHaveBeenCalledWith(-0.003)
    expect(kernel.setShadowNormalBias).toHaveBeenCalledWith(0.25)
    expect(kernel.setShadowCoverage).toHaveBeenCalledWith(72)
    expect(kernel.setShadowMaxDistance).toHaveBeenCalledWith(320)
    expect(kernel.setSceneObjectCastShadowByName).toHaveBeenCalledWith('robot', true)
    expect(kernel.setSelectionCastShadow).toHaveBeenCalledWith(false)
    expect(kernel.setSceneObjectReceiveShadowByName).toHaveBeenCalledWith('robot', true)
    expect(kernel.setSelectionReceiveShadow).toHaveBeenCalledWith(false)
    expect(kernel.clearShadowByName).toHaveBeenCalledWith('robot')
    expect(kernel.clearSelectionShadow).toHaveBeenCalled()
    expect(kernel.clearAllShadows).toHaveBeenCalled()
    expect(kernel.setPostProcessingEnabled).toHaveBeenCalledWith(true)
    expect(kernel.applyPostProcessingPreset).toHaveBeenCalledWith('cinematic')
    expect(kernel.applyPostProcessingQualityProfile).toHaveBeenCalledWith('performance')
    expect(kernel.applyPostProcessingViewMode).toHaveBeenCalledWith('inspect')
    expect(kernel.setPostProcessingPassOrder).toHaveBeenCalledWith('bloom-before-outline')
    expect(kernel.applyPostProcessingBloomStyle).toHaveBeenCalledWith('subtle')
    expect(kernel.applyPostProcessingOutlineStyle).toHaveBeenCalledWith('soft')
    expect(kernel.setPostProcessingOutlineScope).toHaveBeenCalledWith('selection-only')
    expect(kernel.restorePostProcessingBaseSemantic).toHaveBeenCalled()
    expect(kernel.applyPostProcessingVisualStyle).toHaveBeenCalledWith('balanced')
    expect(kernel.applyPostProcessingAntiAliasingStyle).toHaveBeenCalledWith('balanced')
    expect(kernel.applyPostProcessingOutputStyle).toHaveBeenCalledWith('vivid')
    expect(kernel.setPostProcessingResolutionStrategy).toHaveBeenCalledWith('auto-quality')
    expect(kernel.setPostProcessingResolutionScale).toHaveBeenCalledWith(0.85)
    expect(kernel.setPostProcessingToneMapping).toHaveBeenCalledWith('aces')
    expect(kernel.setPostProcessingToneMappingExposure).toHaveBeenCalledWith(1.6)
    expect(kernel.setPostProcessingOutputColorSpace).toHaveBeenCalledWith('linear-srgb')
    expect(kernel.setOutlineEnabled).toHaveBeenCalledWith(true)
    expect(kernel.setBloomEnabled).toHaveBeenCalledWith(true)
    expect(kernel.setFxaaEnabled).toHaveBeenCalledWith(true)
    expect(kernel.setBloomStrength).toHaveBeenCalledWith(1.2)
    expect(kernel.setBloomRadius).toHaveBeenCalledWith(0.4)
    expect(kernel.setBloomThreshold).toHaveBeenCalledWith(0.7)
    expect(kernel.setTimeScale).toHaveBeenCalledWith(0.5)
    expect(kernel.pauseTime).toHaveBeenCalled()
    expect(kernel.resumeTime).toHaveBeenCalled()
    expect(kernel.resetTime).toHaveBeenCalled()
    expect(kernel.listAnimationClipsByName).toHaveBeenCalledWith('robot')
    expect(kernel.listSelectionAnimationClips).toHaveBeenCalled()
    expect(kernel.playAnimationClipByName).toHaveBeenCalledWith(
      'robot',
      'Idle',
      animationOptions
    )
    expect(kernel.playAnimationSequenceByName).toHaveBeenCalledWith(
      'robot',
      ['Idle', 'Run'],
      animationSequenceOptions
    )
    expect(kernel.playSelectionAnimationClip).toHaveBeenCalledWith(undefined, animationOptions)
    expect(kernel.playSelectionAnimationSequence).toHaveBeenCalledWith(
      ['Idle', 'Run'],
      animationSequenceOptions
    )
    expect(kernel.transitionAnimationClipByName).toHaveBeenCalledWith(
      'robot',
      'Idle',
      animationTransitionOptions
    )
    expect(kernel.transitionToRandomAnimationClipByName).toHaveBeenCalledWith(
      'robot',
      animationRandomTransitionOptions
    )
    expect(kernel.transitionSelectionAnimationClip).toHaveBeenCalledWith(
      'Idle',
      animationTransitionOptions
    )
    expect(kernel.transitionToNextSelectionAnimationClip).toHaveBeenCalledWith(
      animationTransitionOptions
    )
    expect(kernel.transitionToPreviousSelectionAnimationClip).toHaveBeenCalledWith(
      animationTransitionOptions
    )
    expect(kernel.transitionToRandomSelectionAnimationClip).toHaveBeenCalledWith(
      animationRandomTransitionOptions
    )
    expect(kernel.pauseAnimationByName).toHaveBeenCalledWith('robot')
    expect(kernel.pauseSelectionAnimation).toHaveBeenCalled()
    expect(kernel.pauseAllAnimations).toHaveBeenCalled()
    expect(kernel.resumeAnimationByName).toHaveBeenCalledWith('robot')
    expect(kernel.resumeSelectionAnimation).toHaveBeenCalled()
    expect(kernel.resumeAllAnimations).toHaveBeenCalled()
    expect(kernel.stopAnimationByName).toHaveBeenCalledWith('robot')
    expect(kernel.stopSelectionAnimation).toHaveBeenCalled()
    expect(kernel.stopAllAnimations).toHaveBeenCalled()
    expect(kernel.resize).toHaveBeenCalled()
    expect(kernel.getDiagnosticsSnapshot).toHaveBeenCalled()
    expect(kernel.dispose).toHaveBeenCalled()
    const legacyShape = engine as unknown as Record<string, unknown>

    expect(legacyShape.loadLocalModel).toBeUndefined()
    expect(legacyShape.setGridVisible).toBeUndefined()
    expect(legacyShape.clearModels).toBeUndefined()
  })

  it('bridges event subscription and engine state through the stable facade', () => {
    const kernel = createKernelStub()
    const cleanup = vi.fn()
    kernel.on.mockReturnValue(cleanup)
    const engine = createEngine(kernel)
    const handler = vi.fn()

    const unsubscribe = engine.events.on('resize', handler)
    engine.events.off('resize', handler)
    unsubscribe()

    expect(engine.state).toBe('running')
    expect(kernel.on).toHaveBeenCalledWith('resize', handler)
    expect(kernel.off).toHaveBeenCalledWith('resize', handler)
    expect(cleanup).toHaveBeenCalled()
  })

  it('keeps facade support states aligned with capability and diagnostics tokens under the webgpu matrix', () => {
    const kernel = createKernelStub()
    const baseEnvironmentState = {
      backgroundColor: '#1a1a1a',
      backgroundMapUrl: null,
      environmentMapUrl: null,
      backgroundIntensity: 1,
      environmentIntensity: 1,
      backgroundRotationDegrees: 0,
      environmentRotationDegrees: 0,
      usesPmrem: false,
      cachedEnvironmentCount: 0,
    }
    const basePostProcessingState = {
      enabled: false,
      preset: null,
      viewMode: null,
      visualStyle: null,
      qualityProfile: null,
      passOrder: 'outline-before-bloom',
      resolutionStrategy: 'manual',
      resolutionScale: 1,
      effectiveResolutionScale: 1,
      bloomStyle: null,
      outlineStyle: null,
      outlineScope: 'all',
      outputStyle: null,
      antiAliasingStyle: null,
      toneMapping: 'none',
      toneMappingExposure: 1,
      outputColorSpace: 'srgb',
      outlineEnabled: false,
      bloomEnabled: false,
      fxaaEnabled: false,
      bloomStrength: 0.8,
      bloomRadius: 0.2,
      bloomThreshold: 0.85,
      semanticBase: {
        kind: 'manual',
        label: null,
      },
      overrideKeys: [],
    }
    const baseShadowState = {
      enabled: false,
      quality: 'medium',
      bias: -0.0006,
      normalBias: 0.01,
      coverage: 40,
      maxDistance: 200,
      castObjectCount: 1,
      receiveObjectCount: 1,
      objects: [
        {
          objectId: 'mesh-1',
          name: 'robot',
          castShadow: true,
          receiveShadow: true,
        },
      ],
    }
    const diagnosticsSnapshot: DiagnosticsSnapshot = {
      sdkVersion: '1.0.0-test',
      backend: 'webgpu',
      features: [
        'feature:environment',
        'feature:environment:enabled',
        'support:environment:degraded',
        'feature:postprocessing',
        'feature:postprocessing:enabled',
        'support:postprocessing:degraded',
        'feature:shadow',
        'feature:shadow:enabled',
        'support:shadow:native',
        'backend:webgpu',
        'webgpu-async-init',
      ],
      capabilities: {
        requestedBackend: 'auto',
        resolvedBackend: 'webgpu',
        selectionMode: 'auto-fallback',
        selectionReason: 'auto-fallback-webgpu-when-webgl-unavailable',
        webgl: false,
        webgpu: true,
        webgl2: null,
        antialias: true,
        precision: null,
        fallbackApplied: true,
        fallbackReason:
          'WebGL is not available in the current environment, so the auto strategy falls back to WebGPU.',
      },
      featureConfig: {
        environment: {
          enabled: true,
        },
        postprocessing: {
          enabled: true,
        },
        shadow: {
          enabled: true,
        },
        webgpuPostfx: {
          enabled: true,
        },
        xr:
        {
          enabled: true,
        },
        physics: {
          enabled: true,
        },
      },
      resources: {
        started: 0,
        succeeded: 0,
        failed: 0,
        lastResourceUrl: null,
        lastFailureCode: null,
      },
      environment: {
        language: null,
        platform: null,
        userAgent: null,
      },
      scene: {
        rootChildren: 1,
        totalObjects: 5,
        loadedModelCount: 1,
        loadedModelNames: ['robot'],
      },
      runtime: {
        engineState: 'running',
        rendererInitialized: true,
        viewport: {
          width: 800,
          height: 600,
          pixelRatio: 2,
        },
      },
      recentDegradations: [],
      recentEvents: [],
      recentErrors: [],
    }

    kernel.getCapabilityState.mockReturnValue({
      backend: 'webgpu',
      features: diagnosticsSnapshot.features,
      summary: diagnosticsSnapshot.capabilities,
    })
    kernel.hasFeature.mockImplementation(
      (feature: string) =>
        feature === 'environment' ||
        feature === 'feature:environment' ||
        feature === 'feature:environment:enabled' ||
        feature === 'support:environment:degraded' ||
        feature === 'postprocessing' ||
        feature === 'feature:postprocessing' ||
        feature === 'feature:postprocessing:enabled' ||
        feature === 'support:postprocessing:degraded' ||
        feature === 'shadow' ||
        feature === 'feature:shadow' ||
        feature === 'feature:shadow:enabled' ||
        feature === 'support:shadow:native' ||
        feature === 'backend:webgpu'
    )
    kernel.getDiagnosticsSnapshot.mockReturnValue(diagnosticsSnapshot)
    kernel.getEnvironmentState.mockReturnValue({
      ...baseEnvironmentState,
      support: {
        activeBackend: 'webgpu',
        mode: 'degraded',
        reason:
          'EnvironmentManager falls back to direct equirectangular environment textures on the WebGPU backend because PMREM generation is not available in the current phase.',
      },
      usesPmrem: false,
    })
    kernel.getPostProcessingState.mockReturnValue({
      ...basePostProcessingState,
      enabled: true,
      support: {
        activeBackend: 'webgpu',
        mode: 'degraded',
        reason:
          'PostProcessingManager currently supports only output controls and resolution state on the WebGPU backend; composer-based bloom, outline and FXAA passes remain disabled.',
      },
      toneMapping: 'aces',
      toneMappingExposure: 1.1,
      outputColorSpace: 'srgb',
    })
    kernel.getShadowState.mockReturnValue({
      ...baseShadowState,
      enabled: true,
      support: {
        activeBackend: 'webgpu',
        mode: 'native',
        reason: null,
      },
    })

    const engine = createEngine(kernel)

    expect(engine.capabilities.state).toMatchObject({
      backend: 'webgpu',
      features: expect.arrayContaining([
        'feature:environment',
        'support:environment:degraded',
        'feature:postprocessing',
        'support:postprocessing:degraded',
        'feature:shadow',
        'support:shadow:native',
        'backend:webgpu',
      ]),
      summary: diagnosticsSnapshot.capabilities,
    })
    expect(engine.capabilities.hasFeature('environment')).toBe(true)
    expect(engine.capabilities.hasFeature('postprocessing')).toBe(true)
    expect(engine.capabilities.hasFeature('shadow')).toBe(true)
    expect(engine.capabilities.hasFeature('support:environment:degraded')).toBe(true)
    expect(engine.capabilities.hasFeature('support:postprocessing:degraded')).toBe(true)
    expect(engine.capabilities.hasFeature('support:shadow:native')).toBe(true)
    expect(engine.environment.state.support).toMatchObject({
      activeBackend: 'webgpu',
      mode: 'degraded',
    })
    expect(engine.postprocessing.state.support).toMatchObject({
      activeBackend: 'webgpu',
      mode: 'degraded',
    })
    expect(engine.shadow.state.support).toMatchObject({
      activeBackend: 'webgpu',
      mode: 'native',
    })
    expect(engine.diagnostics.getSnapshot()).toMatchObject({
      backend: 'webgpu',
      featureConfig: {
        environment: {
          enabled: true,
        },
        postprocessing: {
          enabled: true,
        },
        shadow: {
          enabled: true,
        },
        webgpuPostfx: {
          enabled: true,
        },
        xr:
        {
          enabled: true,
        },
        physics: {
          enabled: true,
        },
      },
      features: expect.arrayContaining([
        'support:environment:degraded',
        'support:postprocessing:degraded',
        'support:shadow:native',
      ]),
    })
  })

  it('exposes secondary init-failure fallback summaries through facade capabilities and diagnostics', () => {
    const kernel = createKernelStub()
    const diagnosticsSnapshot: DiagnosticsSnapshot = {
      sdkVersion: '1.0.0-test',
      backend: 'webgpu',
      features: [
        'feature:environment',
        'feature:environment:enabled',
        'support:environment:degraded',
        'feature:postprocessing',
        'feature:postprocessing:enabled',
        'support:postprocessing:degraded',
        'feature:shadow',
        'feature:shadow:enabled',
        'support:shadow:native',
        'backend:webgpu',
        'webgpu-async-init',
      ],
      capabilities: {
        requestedBackend: 'auto',
        resolvedBackend: 'webgpu',
        selectionMode: 'auto-fallback',
        selectionReason: 'auto-fallback-webgpu-when-webgl-init-failed',
        webgl: true,
        webgpu: true,
        webgl2: true,
        antialias: true,
        precision: null,
        fallbackApplied: true,
        fallbackReason:
          'The WEBGL backend failed during initialization, so the auto strategy falls back to WEBGPU. Error: webgl context creation failed',
      },
      featureConfig: {
        environment: {
          enabled: true,
        },
        postprocessing: {
          enabled: true,
        },
        shadow: {
          enabled: true,
        },
        webgpuPostfx: {
          enabled: true,
        },
        xr:
        {
          enabled: true,
        },
        physics: {
          enabled: true,
        },
      },
      resources: {
        started: 0,
        succeeded: 0,
        failed: 0,
        lastResourceUrl: null,
        lastFailureCode: null,
      },
      environment: {
        language: null,
        platform: null,
        userAgent: null,
      },
      scene: {
        rootChildren: 1,
        totalObjects: 5,
        loadedModelCount: 1,
        loadedModelNames: ['robot'],
      },
      runtime: {
        engineState: 'running',
        rendererInitialized: true,
        viewport: {
          width: 800,
          height: 600,
          pixelRatio: 2,
        },
      },
      recentDegradations: [
        {
          timestamp: 1,
          module: 'RenderBackendManager',
          target: 'renderer',
          kind: 'fallback',
          backend: 'webgpu',
          reason:
            'The WEBGL backend failed during initialization, so the auto strategy falls back to WEBGPU. Error: webgl context creation failed',
          phase: 'init',
          context: {
            requestedBackend: 'auto',
            resolvedBackend: 'webgpu',
            selectionMode: 'auto-fallback',
            selectionReason: 'auto-fallback-webgpu-when-webgl-init-failed',
            recoveredInitFailure: true,
            failedBackend: 'webgl',
            fallbackBackend: 'webgpu',
          },
        },
      ],
      recentEvents: [
        {
          timestamp: 2,
          level: 'warn',
          module: 'RenderBackendManager',
          event: 'rendererFallbackApplied',
          message:
            'The WEBGL backend failed during initialization, so the auto strategy falls back to WEBGPU. Error: webgl context creation failed',
          phase: 'init',
          context: {
            requestedBackend: 'auto',
            resolvedBackend: 'webgpu',
            selectionMode: 'auto-fallback',
            selectionReason: 'auto-fallback-webgpu-when-webgl-init-failed',
            fallbackApplied: true,
            recoveredInitFailure: true,
            failedBackend: 'webgl',
            fallbackBackend: 'webgpu',
          },
        },
        {
          timestamp: 3,
          level: 'info',
          module: 'RenderBackendManager',
          event: 'rendererInitFailureRecovered',
          message:
            'The WEBGL backend failed during initialization, so the auto strategy falls back to WEBGPU. Error: webgl context creation failed',
          phase: 'init',
          context: {
            requestedBackend: 'auto',
            failedBackend: 'webgl',
            fallbackBackend: 'webgpu',
            resolvedBackend: 'webgpu',
            selectionMode: 'auto-fallback',
            selectionReason: 'auto-fallback-webgpu-when-webgl-init-failed',
            fallbackApplied: true,
          },
        },
      ],
      recentErrors: [
        {
          timestamp: 4,
          code: 'C3D-RENDER-001',
          level: 'fatal',
          module: 'WebGLRenderBackend',
          message: 'Failed to create WebGL renderer.',
          phase: 'init',
          action: 'init',
          recovered: true,
          recoveredBy: 'RenderBackendManager',
          recoveryReason:
            'The WEBGL backend failed during initialization, so the auto strategy falls back to WEBGPU. Error: webgl context creation failed',
          fallbackApplied: true,
          fallbackTarget: 'webgpu',
        },
      ],
    }

    kernel.getCapabilityState.mockReturnValue({
      backend: 'webgpu',
      features: [
        'feature:environment',
        'feature:environment:enabled',
        'support:environment:degraded',
        'feature:postprocessing',
        'feature:postprocessing:enabled',
        'support:postprocessing:degraded',
        'feature:shadow',
        'feature:shadow:enabled',
        'support:shadow:native',
        'backend:webgpu',
      ],
      summary: diagnosticsSnapshot.capabilities,
    })
    kernel.getDiagnosticsSnapshot.mockReturnValue(diagnosticsSnapshot)

    const engine = createEngine(kernel)

    expect(engine.capabilities.state.summary).toMatchObject({
      requestedBackend: 'auto',
      resolvedBackend: 'webgpu',
      selectionMode: 'auto-fallback',
      selectionReason: 'auto-fallback-webgpu-when-webgl-init-failed',
      fallbackApplied: true,
    })
    expect(engine.capabilities.state.summary.fallbackReason).toContain(
      'webgl context creation failed'
    )
    expect(engine.diagnostics.getSnapshot()).toMatchObject({
      backend: 'webgpu',
      capabilities: {
        requestedBackend: 'auto',
        resolvedBackend: 'webgpu',
        selectionMode: 'auto-fallback',
        selectionReason: 'auto-fallback-webgpu-when-webgl-init-failed',
        fallbackApplied: true,
      },
      recentDegradations: [
        expect.objectContaining({
          module: 'RenderBackendManager',
          target: 'renderer',
          kind: 'fallback',
          backend: 'webgpu',
          context: expect.objectContaining({
            selectionMode: 'auto-fallback',
            selectionReason: 'auto-fallback-webgpu-when-webgl-init-failed',
            recoveredInitFailure: true,
            failedBackend: 'webgl',
            fallbackBackend: 'webgpu',
          }),
        }),
      ],
      recentEvents: [
        expect.objectContaining({
          event: 'rendererFallbackApplied',
        }),
        expect.objectContaining({
          event: 'rendererInitFailureRecovered',
        }),
      ],
      recentErrors: [
        expect.objectContaining({
          module: 'WebGLRenderBackend',
          action: 'init',
          recovered: true,
          recoveredBy: 'RenderBackendManager',
          fallbackApplied: true,
          fallbackTarget: 'webgpu',
        }),
      ],
    })
    expect(engine.diagnostics.getSnapshot().recentErrors[0]?.recoveryReason).toContain(
      'webgl context creation failed'
    )
    expect(
      engine.diagnostics.getSnapshot().recentEvents.some(
        (event) => event.event === 'rendererInitFailureRecovered'
      )
    ).toBe(true)
  })

  it('does not synthesize fallback or recovered diagnostics in the facade when auto-selected webgpu fails without an alternate backend', () => {
    const kernel = createKernelStub()
    const diagnosticsSnapshot: DiagnosticsSnapshot = {
      sdkVersion: '1.0.0-test',
      backend: 'unknown',
      features: [
        'feature:environment',
        'feature:environment:enabled',
        'feature:postprocessing',
        'feature:postprocessing:enabled',
        'feature:shadow',
        'feature:shadow:enabled',
        'support:environment:degraded',
        'support:postprocessing:unsupported',
        'support:shadow:unsupported',
      ],
      capabilities: {
        requestedBackend: 'auto',
        resolvedBackend: 'unknown',
        selectionMode: null,
        selectionReason: null,
        webgl: false,
        webgpu: true,
        webgl2: false,
        antialias: null,
        precision: null,
        fallbackApplied: false,
        fallbackReason: null,
      },
      featureConfig: {
        environment: {
          enabled: true,
        },
        postprocessing: {
          enabled: true,
        },
        shadow: {
          enabled: true,
        },
        webgpuPostfx: {
          enabled: true,
        },
        xr:
        {
          enabled: true,
        },
        physics: {
          enabled: true,
        },
      },
      resources: {
        started: 0,
        succeeded: 0,
        failed: 0,
        lastResourceUrl: null,
        lastFailureCode: null,
      },
      environment: {
        language: null,
        platform: null,
        userAgent: null,
      },
      scene: {
        rootChildren: 1,
        totalObjects: 5,
        loadedModelCount: 1,
        loadedModelNames: ['robot'],
      },
      runtime: {
        engineState: 'running',
        rendererInitialized: false,
        viewport: {
          width: 0,
          height: 0,
          pixelRatio: 1,
        },
      },
      recentDegradations: [],
      recentEvents: [],
      recentErrors: [
        {
          timestamp: 1,
          code: 'C3D-RENDER-001',
          level: 'fatal',
          module: 'WebGPURenderBackend',
          message: 'Failed to create WebGPU renderer.',
          phase: 'init',
          action: 'init',
          cause: new Error('webgpu device request failed'),
        },
      ],
    }

    kernel.getCapabilityState.mockReturnValue({
      backend: 'unknown',
      features: diagnosticsSnapshot.features,
      summary: diagnosticsSnapshot.capabilities,
    })
    kernel.hasFeature.mockImplementation(
      (feature: string) =>
        feature === 'environment' ||
        feature === 'feature:environment' ||
        feature === 'feature:environment:enabled' ||
        feature === 'feature:postprocessing' ||
        feature === 'feature:postprocessing:enabled' ||
        feature === 'feature:shadow' ||
        feature === 'feature:shadow:enabled' ||
        feature === 'support:environment:degraded' ||
        feature === 'support:postprocessing:unsupported' ||
        feature === 'support:shadow:unsupported'
    )
    kernel.getDiagnosticsSnapshot.mockReturnValue(diagnosticsSnapshot)
    kernel.getEnvironmentState.mockReturnValue({
      backgroundColor: null,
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
          'EnvironmentManager is running without a resolved WebGPU backend, so PMREM preprocessing is unavailable and environment textures stay on the direct texture path.',
      },
      usesPmrem: false,
      cachedEnvironmentCount: 2,
    })
    kernel.getPostProcessingState.mockReturnValue({
      enabled: false,
      support: {
        activeBackend: 'unknown',
        mode: 'unsupported',
        reason:
          'PostProcessingManager is running before a renderer backend is fully resolved, so it falls back to the raw renderer.',
      },
      preset: null,
      viewMode: null,
      visualStyle: null,
      qualityProfile: null,
      passOrder: 'outline-before-bloom',
      resolutionStrategy: 'manual',
      resolutionScale: 1,
      effectiveResolutionScale: 1,
      bloomStyle: null,
      outlineStyle: null,
      outlineScope: 'all',
      outputStyle: null,
      antiAliasingStyle: null,
      toneMapping: 'none',
      toneMappingExposure: 1,
      outputColorSpace: 'srgb',
      outlineEnabled: false,
      bloomEnabled: false,
      fxaaEnabled: false,
      bloomStrength: 0.8,
      bloomRadius: 0.2,
      bloomThreshold: 0.85,
      semanticBase: {
        kind: 'manual',
        label: null,
      },
      overrideKeys: [],
    })
    kernel.getShadowState.mockReturnValue({
      enabled: false,
      support: {
        activeBackend: 'unknown',
        mode: 'unsupported',
        reason:
          'ShadowManager is running before a renderer backend is fully resolved, so shadow controls stay disabled.',
      },
      quality: 'medium',
      bias: -0.0006,
      normalBias: 0.01,
      coverage: 40,
      maxDistance: 200,
      castObjectCount: 0,
      receiveObjectCount: 0,
      objects: [],
    })

    const engine = createEngine(kernel)
    const snapshot = engine.diagnostics.getSnapshot()
    const webgpuInitError = snapshot.recentErrors.find(
      (error) => error.module === 'WebGPURenderBackend' && error.action === 'init'
    )

    expect(engine.capabilities.state).toMatchObject({
      backend: 'unknown',
      features: expect.arrayContaining([
        'feature:environment',
        'feature:environment:enabled',
        'feature:postprocessing',
        'feature:postprocessing:enabled',
        'feature:shadow',
        'feature:shadow:enabled',
        'support:environment:degraded',
        'support:postprocessing:unsupported',
        'support:shadow:unsupported',
      ]),
      summary: {
        requestedBackend: 'auto',
        resolvedBackend: 'unknown',
        selectionMode: null,
        selectionReason: null,
        fallbackApplied: false,
        fallbackReason: null,
      },
    })
    expect(engine.capabilities.hasFeature('environment')).toBe(true)
    expect(engine.capabilities.hasFeature('postprocessing')).toBe(false)
    expect(engine.capabilities.hasFeature('shadow')).toBe(false)
    expect(engine.capabilities.hasFeature('support:environment:degraded')).toBe(true)
    expect(engine.capabilities.hasFeature('support:postprocessing:unsupported')).toBe(true)
    expect(engine.capabilities.hasFeature('support:shadow:unsupported')).toBe(true)
    expect(engine.environment.state.support).toMatchObject({
      activeBackend: 'unknown',
      mode: 'degraded',
    })
    expect(engine.postprocessing.state.support).toMatchObject({
      activeBackend: 'unknown',
      mode: 'unsupported',
    })
    expect(engine.shadow.state.support).toMatchObject({
      activeBackend: 'unknown',
      mode: 'unsupported',
    })
    expect(snapshot).toMatchObject({
      backend: 'unknown',
      capabilities: {
        requestedBackend: 'auto',
        resolvedBackend: 'unknown',
        selectionMode: null,
        selectionReason: null,
        fallbackApplied: false,
        fallbackReason: null,
      },
      features: expect.arrayContaining([
        'support:environment:degraded',
        'support:postprocessing:unsupported',
        'support:shadow:unsupported',
      ]),
    })
    expect(
      snapshot.recentDegradations.find(
        (record) => record.target === 'renderer' && record.kind === 'fallback'
      )
    ).toBeUndefined()
    expect(snapshot.recentEvents.find((event) => event.event === 'rendererFallbackApplied')).toBe(
      undefined
    )
    expect(
      snapshot.recentEvents.find((event) => event.event === 'rendererInitFailureRecovered')
    ).toBeUndefined()
    expect(webgpuInitError).toMatchObject({
      code: 'C3D-RENDER-001',
      level: 'fatal',
      module: 'WebGPURenderBackend',
      action: 'init',
    })
    expect(webgpuInitError).not.toHaveProperty('recovered')
    expect(webgpuInitError).not.toHaveProperty('recoveredBy')
    expect(webgpuInitError).not.toHaveProperty('recoveryReason')
  })

  it('refreshes facade support tokens after init-failure fallback without losing recovered diagnostics', () => {
    const kernel = createKernelStub()
    const capabilityState = {
      backend: 'webgpu' as const,
      features: [
        'feature:environment',
        'feature:environment:enabled',
        'support:environment:degraded',
        'feature:postprocessing',
        'feature:postprocessing:enabled',
        'support:postprocessing:unsupported',
        'feature:shadow',
        'feature:shadow:enabled',
        'support:shadow:unsupported',
        'backend:webgpu',
        'webgpu-async-init',
      ],
      summary: {
        requestedBackend: 'auto' as const,
        resolvedBackend: 'webgpu' as const,
        selectionMode: 'auto-fallback' as const,
        selectionReason: 'auto-fallback-webgpu-when-webgl-init-failed' as const,
        webgl: true,
        webgpu: true,
        webgl2: true,
        antialias: true,
        precision: null,
        fallbackApplied: true,
        fallbackReason:
          'The WEBGL backend failed during initialization, so the auto strategy falls back to WEBGPU. Error: webgl context creation failed',
      },
    }
    const diagnosticsSnapshot: DiagnosticsSnapshot = {
      sdkVersion: '1.0.0-test',
      backend: 'webgpu',
      features: [...capabilityState.features],
      capabilities: capabilityState.summary,
      featureConfig: {
        environment: {
          enabled: true,
        },
        postprocessing: {
          enabled: true,
        },
        shadow: {
          enabled: true,
        },
        webgpuPostfx: {
          enabled: true,
        },
        xr:
        {
          enabled: true,
        },
        physics: {
          enabled: true,
        },
      },
      resources: {
        started: 0,
        succeeded: 0,
        failed: 0,
        lastResourceUrl: null,
        lastFailureCode: null,
      },
      environment: {
        language: null,
        platform: null,
        userAgent: null,
      },
      scene: {
        rootChildren: 1,
        totalObjects: 5,
        loadedModelCount: 1,
        loadedModelNames: ['robot'],
      },
      runtime: {
        engineState: 'running',
        rendererInitialized: true,
        viewport: {
          width: 800,
          height: 600,
          pixelRatio: 2,
        },
      },
      recentDegradations: [
        {
          timestamp: 1,
          module: 'RenderBackendManager',
          target: 'renderer',
          kind: 'fallback',
          backend: 'webgpu',
          reason:
            'The WEBGL backend failed during initialization, so the auto strategy falls back to WEBGPU. Error: webgl context creation failed',
          phase: 'init',
          context: {
            requestedBackend: 'auto',
            resolvedBackend: 'webgpu',
            selectionReason: 'auto-fallback-webgpu-when-webgl-init-failed',
          },
        },
      ],
      recentEvents: [
        {
          timestamp: 2,
          level: 'warn',
          module: 'RenderBackendManager',
          event: 'rendererFallbackApplied',
          message:
            'The WEBGL backend failed during initialization, so the auto strategy falls back to WEBGPU. Error: webgl context creation failed',
          phase: 'init',
          context: {
            requestedBackend: 'auto',
            resolvedBackend: 'webgpu',
            selectionMode: 'auto-fallback',
            selectionReason: 'auto-fallback-webgpu-when-webgl-init-failed',
            fallbackApplied: true,
          },
        },
        {
          timestamp: 3,
          level: 'info',
          module: 'RenderBackendManager',
          event: 'rendererInitFailureRecovered',
          message:
            'The WEBGL backend failed during initialization, so the auto strategy falls back to WEBGPU. Error: webgl context creation failed',
          phase: 'init',
          context: {
            requestedBackend: 'auto',
            failedBackend: 'webgl',
            fallbackBackend: 'webgpu',
            resolvedBackend: 'webgpu',
            selectionMode: 'auto-fallback',
            selectionReason: 'auto-fallback-webgpu-when-webgl-init-failed',
            fallbackApplied: true,
          },
        },
      ],
      recentErrors: [
        {
          timestamp: 4,
          code: 'C3D-RENDER-001',
          level: 'fatal',
          module: 'WebGLRenderBackend',
          message: 'Failed to create WebGL renderer.',
          phase: 'init',
          action: 'init',
          recovered: true,
          recoveredBy: 'RenderBackendManager',
          recoveryReason:
            'The WEBGL backend failed during initialization, so the auto strategy falls back to WEBGPU. Error: webgl context creation failed',
          fallbackApplied: true,
          fallbackTarget: 'webgpu',
        },
      ],
    }
    const environmentState: {
      backgroundColor: string
      backgroundMapUrl: string | null
      environmentMapUrl: string | null
      backgroundIntensity: number
      environmentIntensity: number
      backgroundRotationDegrees: number
      environmentRotationDegrees: number
      support: {
        activeBackend: string
        mode: string
        reason: string | null
      }
      usesPmrem: boolean
      cachedEnvironmentCount: number
    } = {
      backgroundColor: '#1a1a1a',
      backgroundMapUrl: null,
      environmentMapUrl: null,
      backgroundIntensity: 1,
      environmentIntensity: 1,
      backgroundRotationDegrees: 0,
      environmentRotationDegrees: 0,
      support: {
        activeBackend: 'unknown',
        mode: 'degraded',
        reason:
          'EnvironmentManager is waiting for the fallback renderer to settle before PMREM-dependent environment features can be finalized.',
      },
      usesPmrem: false,
      cachedEnvironmentCount: 0,
    }
    const postProcessingState: {
      enabled: boolean
      support: {
        activeBackend: string
        mode: string
        reason: string | null
      }
      preset: null
      viewMode: null
      visualStyle: null
      qualityProfile: null
      passOrder: string
      resolutionStrategy: string
      resolutionScale: number
      effectiveResolutionScale: number
      bloomStyle: null
      outlineStyle: null
      outlineScope: string
      outputStyle: null
      antiAliasingStyle: null
      toneMapping: string
      toneMappingExposure: number
      outputColorSpace: string
      outlineEnabled: boolean
      bloomEnabled: boolean
      fxaaEnabled: boolean
      bloomStrength: number
      bloomRadius: number
      bloomThreshold: number
      semanticBase: {
        kind: string
        label: null
      }
      overrideKeys: string[]
    } = {
      enabled: false,
      support: {
        activeBackend: 'unknown',
        mode: 'unsupported',
        reason:
          'PostProcessingManager is waiting for the fallback renderer to settle before backend-specific post-processing support can be finalized.',
      },
      preset: null,
      viewMode: null,
      visualStyle: null,
      qualityProfile: null,
      passOrder: 'outline-before-bloom',
      resolutionStrategy: 'manual',
      resolutionScale: 1,
      effectiveResolutionScale: 1,
      bloomStyle: null,
      outlineStyle: null,
      outlineScope: 'all',
      outputStyle: null,
      antiAliasingStyle: null,
      toneMapping: 'none',
      toneMappingExposure: 1,
      outputColorSpace: 'srgb',
      outlineEnabled: false,
      bloomEnabled: false,
      fxaaEnabled: false,
      bloomStrength: 0.8,
      bloomRadius: 0.2,
      bloomThreshold: 0.85,
      semanticBase: {
        kind: 'manual',
        label: null,
      },
      overrideKeys: [],
    }
    const shadowState: {
      enabled: boolean
      support: {
        activeBackend: string
        mode: string
        reason: string | null
      }
      quality: string
      bias: number
      normalBias: number
      coverage: number
      maxDistance: number
      castObjectCount: number
      receiveObjectCount: number
      objects: never[]
    } = {
      enabled: false,
      support: {
        activeBackend: 'unknown',
        mode: 'unsupported',
        reason:
          'ShadowManager is waiting for the fallback renderer to settle before shadow support can be finalized.',
      },
      quality: 'medium',
      bias: -0.0006,
      normalBias: 0.01,
      coverage: 40,
      maxDistance: 200,
      castObjectCount: 0,
      receiveObjectCount: 0,
      objects: [],
    }

    kernel.getCapabilityState.mockImplementation(() => capabilityState)
    kernel.hasFeature.mockImplementation((feature: string) => {
      if (feature === 'environment') {
        return capabilityState.features.some(
          (entry) =>
            entry.startsWith('support:environment:') && entry !== 'support:environment:unsupported'
        )
      }

      if (feature === 'postprocessing') {
        return capabilityState.features.some(
          (entry) =>
            entry.startsWith('support:postprocessing:') &&
            entry !== 'support:postprocessing:unsupported'
        )
      }

      if (feature === 'shadow') {
        return capabilityState.features.some(
          (entry) => entry.startsWith('support:shadow:') && entry !== 'support:shadow:unsupported'
        )
      }

      return capabilityState.features.includes(feature)
    })
    kernel.getDiagnosticsSnapshot.mockImplementation(() => diagnosticsSnapshot)
    kernel.getEnvironmentState.mockImplementation(() => environmentState)
    kernel.getPostProcessingState.mockImplementation(() => postProcessingState)
    kernel.getShadowState.mockImplementation(() => shadowState)

    const engine = createEngine(kernel)

    expect(engine.capabilities.hasFeature('environment')).toBe(true)
    expect(engine.capabilities.hasFeature('postprocessing')).toBe(false)
    expect(engine.capabilities.hasFeature('shadow')).toBe(false)
    expect(engine.capabilities.hasFeature('support:environment:degraded')).toBe(true)
    expect(engine.capabilities.hasFeature('support:postprocessing:unsupported')).toBe(true)
    expect(engine.capabilities.hasFeature('support:shadow:unsupported')).toBe(true)
    expect(
      engine.diagnostics.getSnapshot().recentEvents.some(
        (event) => event.event === 'rendererInitFailureRecovered'
      )
    ).toBe(true)
    expect(engine.diagnostics.getSnapshot().recentErrors[0]).toMatchObject({
      module: 'WebGLRenderBackend',
      recovered: true,
      fallbackTarget: 'webgpu',
    })

    capabilityState.features = [
      'feature:environment',
      'feature:environment:enabled',
      'support:environment:degraded',
      'feature:postprocessing',
      'feature:postprocessing:enabled',
      'support:postprocessing:degraded',
      'feature:shadow',
      'feature:shadow:enabled',
      'support:shadow:native',
      'backend:webgpu',
      'webgpu-async-init',
    ]
    diagnosticsSnapshot.features = [...capabilityState.features]
    environmentState.support = {
      activeBackend: 'webgpu',
      mode: 'degraded',
      reason:
        'EnvironmentManager falls back to direct equirectangular environment textures on the WebGPU backend because PMREM generation is not available in the current phase.',
    }
    postProcessingState.support = {
      activeBackend: 'webgpu',
      mode: 'degraded',
      reason:
        'PostProcessingManager currently supports only output controls and resolution state on the WebGPU backend; composer-based bloom, outline and FXAA passes remain disabled.',
    }
    shadowState.support = {
      activeBackend: 'webgpu',
      mode: 'native',
      reason: null,
    }

    expect(engine.capabilities.state).toMatchObject({
      backend: 'webgpu',
      features: expect.arrayContaining([
        'support:environment:degraded',
        'support:postprocessing:degraded',
        'support:shadow:native',
        'backend:webgpu',
      ]),
      summary: capabilityState.summary,
    })
    expect(engine.capabilities.state.features).not.toContain('support:postprocessing:unsupported')
    expect(engine.capabilities.state.features).not.toContain('support:shadow:unsupported')
    expect(engine.capabilities.hasFeature('environment')).toBe(true)
    expect(engine.capabilities.hasFeature('postprocessing')).toBe(true)
    expect(engine.capabilities.hasFeature('shadow')).toBe(true)
    expect(engine.capabilities.hasFeature('support:postprocessing:degraded')).toBe(true)
    expect(engine.capabilities.hasFeature('support:shadow:native')).toBe(true)
    expect(engine.environment.state.support).toMatchObject({
      activeBackend: 'webgpu',
      mode: 'degraded',
    })
    expect(engine.postprocessing.state.support).toMatchObject({
      activeBackend: 'webgpu',
      mode: 'degraded',
    })
    expect(engine.shadow.state.support).toMatchObject({
      activeBackend: 'webgpu',
      mode: 'native',
    })
    expect(engine.diagnostics.getSnapshot().features).toEqual(
      expect.arrayContaining([
        'support:environment:degraded',
        'support:postprocessing:degraded',
        'support:shadow:native',
      ])
    )
    expect(engine.diagnostics.getSnapshot().features).not.toContain(
      'support:postprocessing:unsupported'
    )
    expect(engine.diagnostics.getSnapshot().features).not.toContain(
      'support:shadow:unsupported'
    )
    expect(
      engine.diagnostics.getSnapshot().recentEvents.some(
        (event) => event.event === 'rendererInitFailureRecovered'
      )
    ).toBe(true)
    expect(engine.diagnostics.getSnapshot().recentErrors[0]).toMatchObject({
      module: 'WebGLRenderBackend',
      recovered: true,
      recoveredBy: 'RenderBackendManager',
      fallbackApplied: true,
      fallbackTarget: 'webgpu',
    })
  })

  it('keeps disabled feature gates aligned across facade capability, state, and diagnostics under the webgpu matrix', () => {
    const kernel = createKernelStub()
    const diagnosticsSnapshot: DiagnosticsSnapshot = {
      sdkVersion: '1.0.0-test',
      backend: 'webgpu',
      features: [
        'feature:environment:disabled',
        'feature:postprocessing:disabled',
        'feature:shadow',
        'feature:shadow:enabled',
        'support:environment:unsupported',
        'support:postprocessing:unsupported',
        'support:shadow:native',
        'backend:webgpu',
        'webgpu-async-init',
      ],
      capabilities: {
        requestedBackend: 'webgpu',
        resolvedBackend: 'webgpu',
        selectionMode: 'explicit',
        selectionReason: 'explicit-webgpu',
        webgl: false,
        webgpu: true,
        webgl2: null,
        antialias: true,
        precision: null,
        fallbackApplied: false,
        fallbackReason: null,
      },
      featureConfig: {
        environment: {
          enabled: false,
        },
        postprocessing: {
          enabled: false,
        },
        shadow: {
          enabled: true,
        },
        webgpuPostfx: {
          enabled: true,
        },
        xr:
        {
          enabled: true,
        },
        physics: {
          enabled: true,
        },
      },
      resources: {
        started: 0,
        succeeded: 0,
        failed: 0,
        lastResourceUrl: null,
        lastFailureCode: null,
      },
      environment: {
        language: null,
        platform: null,
        userAgent: null,
      },
      scene: {
        rootChildren: 1,
        totalObjects: 5,
        loadedModelCount: 1,
        loadedModelNames: ['robot'],
      },
      runtime: {
        engineState: 'running',
        rendererInitialized: true,
        viewport: {
          width: 800,
          height: 600,
          pixelRatio: 2,
        },
      },
      recentDegradations: [],
      recentEvents: [],
      recentErrors: [],
    }

    kernel.getCapabilityState.mockReturnValue({
      backend: 'webgpu',
      features: diagnosticsSnapshot.features,
      summary: diagnosticsSnapshot.capabilities,
    })
    kernel.hasFeature.mockImplementation(
      (feature: string) =>
        feature === 'feature:environment:disabled' ||
        feature === 'feature:postprocessing:disabled' ||
        feature === 'shadow' ||
        feature === 'feature:shadow' ||
        feature === 'feature:shadow:enabled' ||
        feature === 'support:environment:unsupported' ||
        feature === 'support:postprocessing:unsupported' ||
        feature === 'support:shadow:native' ||
        feature === 'backend:webgpu'
    )
    kernel.getDiagnosticsSnapshot.mockReturnValue(diagnosticsSnapshot)
    kernel.getEnvironmentState.mockReturnValue({
      backgroundColor: '#1a1a1a',
      backgroundMapUrl: null,
      environmentMapUrl: null,
      backgroundIntensity: 1,
      environmentIntensity: 1,
      backgroundRotationDegrees: 0,
      environmentRotationDegrees: 0,
      support: {
        activeBackend: 'webgpu',
        mode: 'unsupported',
        reason: 'EnvironmentManager is disabled by config.features.environment.enabled.',
      },
      usesPmrem: false,
      cachedEnvironmentCount: 0,
    })
    kernel.getPostProcessingState.mockReturnValue({
      enabled: false,
      support: {
        activeBackend: 'webgpu',
        mode: 'unsupported',
        reason: 'PostProcessingManager is disabled by config.features.postprocessing.enabled.',
      },
      preset: null,
      viewMode: null,
      visualStyle: null,
      qualityProfile: null,
      passOrder: 'outline-before-bloom',
      resolutionStrategy: 'manual',
      resolutionScale: 1,
      effectiveResolutionScale: 1,
      bloomStyle: null,
      outlineStyle: null,
      outlineScope: 'all',
      outputStyle: null,
      antiAliasingStyle: null,
      toneMapping: 'none',
      toneMappingExposure: 1,
      outputColorSpace: 'srgb',
      outlineEnabled: false,
      bloomEnabled: false,
      fxaaEnabled: false,
      bloomStrength: 0.8,
      bloomRadius: 0.2,
      bloomThreshold: 0.85,
      semanticBase: {
        kind: 'manual',
        label: null,
      },
      overrideKeys: [],
    })
    kernel.getShadowState.mockReturnValue({
      enabled: true,
      support: {
        activeBackend: 'webgpu',
        mode: 'native',
        reason: null,
      },
      quality: 'medium',
      bias: -0.0006,
      normalBias: 0.01,
      coverage: 40,
      maxDistance: 200,
      castObjectCount: 1,
      receiveObjectCount: 1,
      objects: [
        {
          objectId: 'mesh-1',
          name: 'robot',
          castShadow: true,
          receiveShadow: true,
        },
      ],
    })

    const engine = createEngine(kernel)

    expect(engine.capabilities.state).toMatchObject({
      backend: 'webgpu',
      features: expect.arrayContaining([
        'feature:environment:disabled',
        'feature:postprocessing:disabled',
        'feature:shadow',
        'feature:shadow:enabled',
        'support:environment:unsupported',
        'support:postprocessing:unsupported',
        'support:shadow:native',
      ]),
      summary: diagnosticsSnapshot.capabilities,
    })
    expect(engine.capabilities.state.features).not.toContain('feature:environment')
    expect(engine.capabilities.state.features).not.toContain('feature:postprocessing')
    expect(engine.capabilities.hasFeature('environment')).toBe(false)
    expect(engine.capabilities.hasFeature('postprocessing')).toBe(false)
    expect(engine.capabilities.hasFeature('shadow')).toBe(true)
    expect(engine.capabilities.hasFeature('feature:environment:disabled')).toBe(true)
    expect(engine.capabilities.hasFeature('feature:postprocessing:disabled')).toBe(true)
    expect(engine.capabilities.hasFeature('feature:shadow:enabled')).toBe(true)
    expect(engine.capabilities.hasFeature('support:environment:unsupported')).toBe(true)
    expect(engine.capabilities.hasFeature('support:postprocessing:unsupported')).toBe(true)
    expect(engine.capabilities.hasFeature('support:shadow:native')).toBe(true)
    expect(engine.environment.state.support).toMatchObject({
      activeBackend: 'webgpu',
      mode: 'unsupported',
    })
    expect(engine.postprocessing.state.support).toMatchObject({
      activeBackend: 'webgpu',
      mode: 'unsupported',
    })
    expect(engine.shadow.state.support).toMatchObject({
      activeBackend: 'webgpu',
      mode: 'native',
    })
    expect(engine.diagnostics.getSnapshot()).toMatchObject({
      backend: 'webgpu',
      featureConfig: {
        environment: {
          enabled: false,
        },
        postprocessing: {
          enabled: false,
        },
        shadow: {
          enabled: true,
        },
      },
      features: expect.arrayContaining([
        'feature:environment:disabled',
        'feature:postprocessing:disabled',
        'support:environment:unsupported',
        'support:postprocessing:unsupported',
        'support:shadow:native',
      ]),
    })
  })

  it('keeps mixed feature-gate semantics aligned across facade capability, state, and diagnostics under the webgpu matrix', () => {
    const kernel = createKernelStub()
    const diagnosticsSnapshot: DiagnosticsSnapshot = {
      sdkVersion: '1.0.0-test',
      backend: 'webgpu',
      features: [
        'feature:environment:disabled',
        'feature:postprocessing',
        'feature:postprocessing:enabled',
        'feature:shadow',
        'feature:shadow:enabled',
        'support:environment:unsupported',
        'support:postprocessing:degraded',
        'support:shadow:native',
        'backend:webgpu',
        'webgpu-async-init',
      ],
      capabilities: {
        requestedBackend: 'auto',
        resolvedBackend: 'webgpu',
        selectionMode: 'auto-fallback',
        selectionReason: 'auto-fallback-webgpu-when-webgl-unavailable',
        webgl: false,
        webgpu: true,
        webgl2: null,
        antialias: true,
        precision: null,
        fallbackApplied: true,
        fallbackReason:
          'WebGL is not available in the current environment, so the auto strategy falls back to WebGPU.',
      },
      featureConfig: {
        environment: {
          enabled: false,
        },
        postprocessing: {
          enabled: true,
        },
        shadow: {
          enabled: true,
        },
        webgpuPostfx: {
          enabled: true,
        },
        xr:
        {
          enabled: true,
        },
        physics: {
          enabled: true,
        },
      },
      resources: {
        started: 0,
        succeeded: 0,
        failed: 0,
        lastResourceUrl: null,
        lastFailureCode: null,
      },
      environment: {
        language: null,
        platform: null,
        userAgent: null,
      },
      scene: {
        rootChildren: 1,
        totalObjects: 5,
        loadedModelCount: 1,
        loadedModelNames: ['robot'],
      },
      runtime: {
        engineState: 'running',
        rendererInitialized: true,
        viewport: {
          width: 800,
          height: 600,
          pixelRatio: 2,
        },
      },
      recentDegradations: [],
      recentEvents: [],
      recentErrors: [],
    }

    kernel.getCapabilityState.mockReturnValue({
      backend: 'webgpu',
      features: diagnosticsSnapshot.features,
      summary: diagnosticsSnapshot.capabilities,
    })
    kernel.hasFeature.mockImplementation(
      (feature: string) =>
        feature === 'feature:environment:disabled' ||
        feature === 'postprocessing' ||
        feature === 'feature:postprocessing' ||
        feature === 'feature:postprocessing:enabled' ||
        feature === 'shadow' ||
        feature === 'feature:shadow' ||
        feature === 'feature:shadow:enabled' ||
        feature === 'support:environment:unsupported' ||
        feature === 'support:postprocessing:degraded' ||
        feature === 'support:shadow:native' ||
        feature === 'backend:webgpu'
    )
    kernel.getDiagnosticsSnapshot.mockReturnValue(diagnosticsSnapshot)
    kernel.getEnvironmentState.mockReturnValue({
      backgroundColor: '#1a1a1a',
      backgroundMapUrl: null,
      environmentMapUrl: null,
      backgroundIntensity: 1,
      environmentIntensity: 1,
      backgroundRotationDegrees: 0,
      environmentRotationDegrees: 0,
      support: {
        activeBackend: 'webgpu',
        mode: 'unsupported',
        reason: 'EnvironmentManager is disabled by config.features.environment.enabled.',
      },
      usesPmrem: false,
      cachedEnvironmentCount: 0,
    })
    kernel.getPostProcessingState.mockReturnValue({
      enabled: true,
      support: {
        activeBackend: 'webgpu',
        mode: 'degraded',
        reason:
          'PostProcessingManager currently supports only output controls and resolution state on the WebGPU backend; composer-based bloom, outline and FXAA passes remain disabled.',
      },
      preset: null,
      viewMode: null,
      visualStyle: null,
      qualityProfile: null,
      passOrder: 'outline-before-bloom',
      resolutionStrategy: 'manual',
      resolutionScale: 1,
      effectiveResolutionScale: 1,
      bloomStyle: null,
      outlineStyle: null,
      outlineScope: 'all',
      outputStyle: null,
      antiAliasingStyle: null,
      toneMapping: 'aces',
      toneMappingExposure: 1.1,
      outputColorSpace: 'srgb',
      outlineEnabled: false,
      bloomEnabled: false,
      fxaaEnabled: false,
      bloomStrength: 0.8,
      bloomRadius: 0.2,
      bloomThreshold: 0.85,
      semanticBase: {
        kind: 'manual',
        label: null,
      },
      overrideKeys: [],
    })
    kernel.getShadowState.mockReturnValue({
      enabled: true,
      support: {
        activeBackend: 'webgpu',
        mode: 'native',
        reason: null,
      },
      quality: 'medium',
      bias: -0.0006,
      normalBias: 0.01,
      coverage: 40,
      maxDistance: 200,
      castObjectCount: 1,
      receiveObjectCount: 1,
      objects: [
        {
          objectId: 'mesh-1',
          name: 'robot',
          castShadow: true,
          receiveShadow: true,
        },
      ],
    })

    const engine = createEngine(kernel)

    expect(engine.capabilities.state).toMatchObject({
      backend: 'webgpu',
      features: expect.arrayContaining([
        'feature:environment:disabled',
        'feature:postprocessing',
        'feature:postprocessing:enabled',
        'feature:shadow',
        'feature:shadow:enabled',
        'support:environment:unsupported',
        'support:postprocessing:degraded',
        'support:shadow:native',
      ]),
      summary: diagnosticsSnapshot.capabilities,
    })
    expect(engine.capabilities.state.features).not.toContain('feature:environment')
    expect(engine.capabilities.hasFeature('environment')).toBe(false)
    expect(engine.capabilities.hasFeature('postprocessing')).toBe(true)
    expect(engine.capabilities.hasFeature('shadow')).toBe(true)
    expect(engine.capabilities.hasFeature('feature:environment:disabled')).toBe(true)
    expect(engine.capabilities.hasFeature('feature:postprocessing:enabled')).toBe(true)
    expect(engine.capabilities.hasFeature('feature:shadow:enabled')).toBe(true)
    expect(engine.capabilities.hasFeature('support:environment:unsupported')).toBe(true)
    expect(engine.capabilities.hasFeature('support:postprocessing:degraded')).toBe(true)
    expect(engine.capabilities.hasFeature('support:shadow:native')).toBe(true)
    expect(engine.environment.state.support).toMatchObject({
      activeBackend: 'webgpu',
      mode: 'unsupported',
    })
    expect(engine.postprocessing.state.support).toMatchObject({
      activeBackend: 'webgpu',
      mode: 'degraded',
    })
    expect(engine.shadow.state.support).toMatchObject({
      activeBackend: 'webgpu',
      mode: 'native',
    })
    expect(engine.diagnostics.getSnapshot()).toMatchObject({
      backend: 'webgpu',
      featureConfig: {
        environment: {
          enabled: false,
        },
        postprocessing: {
          enabled: true,
        },
        shadow: {
          enabled: true,
        },
      },
      features: expect.arrayContaining([
        'feature:environment:disabled',
        'feature:postprocessing',
        'feature:postprocessing:enabled',
        'support:environment:unsupported',
        'support:postprocessing:degraded',
        'support:shadow:native',
      ]),
    })
  })

  it('keeps the inverse mixed feature-gate semantics aligned across facade capability, state, and diagnostics under the webgpu matrix', () => {
    const kernel = createKernelStub()
    const diagnosticsSnapshot: DiagnosticsSnapshot = {
      sdkVersion: '1.0.0-test',
      backend: 'webgpu',
      features: [
        'feature:environment',
        'feature:environment:enabled',
        'feature:postprocessing:disabled',
        'feature:shadow',
        'feature:shadow:enabled',
        'support:environment:degraded',
        'support:postprocessing:unsupported',
        'support:shadow:native',
        'backend:webgpu',
        'webgpu-async-init',
      ],
      capabilities: {
        requestedBackend: 'auto',
        resolvedBackend: 'webgpu',
        selectionMode: 'auto-fallback',
        selectionReason: 'auto-fallback-webgpu-when-webgl-unavailable',
        webgl: false,
        webgpu: true,
        webgl2: null,
        antialias: true,
        precision: null,
        fallbackApplied: true,
        fallbackReason:
          'WebGL is not available in the current environment, so the auto strategy falls back to WebGPU.',
      },
      featureConfig: {
        environment: {
          enabled: true,
        },
        postprocessing: {
          enabled: false,
        },
        shadow: {
          enabled: true,
        },
        webgpuPostfx: {
          enabled: true,
        },
        xr:
        {
          enabled: true,
        },
        physics: {
          enabled: true,
        },
      },
      resources: {
        started: 0,
        succeeded: 0,
        failed: 0,
        lastResourceUrl: null,
        lastFailureCode: null,
      },
      environment: {
        language: null,
        platform: null,
        userAgent: null,
      },
      scene: {
        rootChildren: 1,
        totalObjects: 5,
        loadedModelCount: 1,
        loadedModelNames: ['robot'],
      },
      runtime: {
        engineState: 'running',
        rendererInitialized: true,
        viewport: {
          width: 800,
          height: 600,
          pixelRatio: 2,
        },
      },
      recentDegradations: [],
      recentEvents: [],
      recentErrors: [],
    }

    kernel.getCapabilityState.mockReturnValue({
      backend: 'webgpu',
      features: diagnosticsSnapshot.features,
      summary: diagnosticsSnapshot.capabilities,
    })
    kernel.hasFeature.mockImplementation(
      (feature: string) =>
        feature === 'environment' ||
        feature === 'feature:environment' ||
        feature === 'feature:environment:enabled' ||
        feature === 'feature:postprocessing:disabled' ||
        feature === 'shadow' ||
        feature === 'feature:shadow' ||
        feature === 'feature:shadow:enabled' ||
        feature === 'support:environment:degraded' ||
        feature === 'support:postprocessing:unsupported' ||
        feature === 'support:shadow:native' ||
        feature === 'backend:webgpu'
    )
    kernel.getDiagnosticsSnapshot.mockReturnValue(diagnosticsSnapshot)
    kernel.getEnvironmentState.mockReturnValue({
      backgroundColor: '#1a1a1a',
      backgroundMapUrl: null,
      environmentMapUrl: null,
      backgroundIntensity: 1,
      environmentIntensity: 1,
      backgroundRotationDegrees: 0,
      environmentRotationDegrees: 0,
      support: {
        activeBackend: 'webgpu',
        mode: 'degraded',
        reason:
          'EnvironmentManager falls back to direct equirectangular environment textures on the WebGPU backend because PMREM generation is not available in the current phase.',
      },
      usesPmrem: false,
      cachedEnvironmentCount: 0,
    })
    kernel.getPostProcessingState.mockReturnValue({
      enabled: false,
      support: {
        activeBackend: 'webgpu',
        mode: 'unsupported',
        reason: 'PostProcessingManager is disabled by config.features.postprocessing.enabled.',
      },
      preset: null,
      viewMode: null,
      visualStyle: null,
      qualityProfile: null,
      passOrder: 'outline-before-bloom',
      resolutionStrategy: 'manual',
      resolutionScale: 1,
      effectiveResolutionScale: 1,
      bloomStyle: null,
      outlineStyle: null,
      outlineScope: 'all',
      outputStyle: null,
      antiAliasingStyle: null,
      toneMapping: 'none',
      toneMappingExposure: 1,
      outputColorSpace: 'srgb',
      outlineEnabled: false,
      bloomEnabled: false,
      fxaaEnabled: false,
      bloomStrength: 0.8,
      bloomRadius: 0.2,
      bloomThreshold: 0.85,
      semanticBase: {
        kind: 'manual',
        label: null,
      },
      overrideKeys: [],
    })
    kernel.getShadowState.mockReturnValue({
      enabled: true,
      support: {
        activeBackend: 'webgpu',
        mode: 'native',
        reason: null,
      },
      quality: 'medium',
      bias: -0.0006,
      normalBias: 0.01,
      coverage: 40,
      maxDistance: 200,
      castObjectCount: 1,
      receiveObjectCount: 1,
      objects: [
        {
          objectId: 'mesh-1',
          name: 'robot',
          castShadow: true,
          receiveShadow: true,
        },
      ],
    })

    const engine = createEngine(kernel)

    expect(engine.capabilities.state).toMatchObject({
      backend: 'webgpu',
      features: expect.arrayContaining([
        'feature:environment',
        'feature:environment:enabled',
        'feature:postprocessing:disabled',
        'feature:shadow',
        'feature:shadow:enabled',
        'support:environment:degraded',
        'support:postprocessing:unsupported',
        'support:shadow:native',
      ]),
      summary: diagnosticsSnapshot.capabilities,
    })
    expect(engine.capabilities.state.features).not.toContain('feature:postprocessing')
    expect(engine.capabilities.hasFeature('environment')).toBe(true)
    expect(engine.capabilities.hasFeature('postprocessing')).toBe(false)
    expect(engine.capabilities.hasFeature('shadow')).toBe(true)
    expect(engine.capabilities.hasFeature('feature:environment:enabled')).toBe(true)
    expect(engine.capabilities.hasFeature('feature:postprocessing:disabled')).toBe(true)
    expect(engine.capabilities.hasFeature('feature:shadow:enabled')).toBe(true)
    expect(engine.capabilities.hasFeature('support:environment:degraded')).toBe(true)
    expect(engine.capabilities.hasFeature('support:postprocessing:unsupported')).toBe(true)
    expect(engine.capabilities.hasFeature('support:shadow:native')).toBe(true)
    expect(engine.environment.state.support).toMatchObject({
      activeBackend: 'webgpu',
      mode: 'degraded',
    })
    expect(engine.postprocessing.state.support).toMatchObject({
      activeBackend: 'webgpu',
      mode: 'unsupported',
    })
    expect(engine.shadow.state.support).toMatchObject({
      activeBackend: 'webgpu',
      mode: 'native',
    })
    expect(engine.diagnostics.getSnapshot()).toMatchObject({
      backend: 'webgpu',
      featureConfig: {
        environment: {
          enabled: true,
        },
        postprocessing: {
          enabled: false,
        },
        shadow: {
          enabled: true,
        },
      },
      features: expect.arrayContaining([
        'feature:environment',
        'feature:environment:enabled',
        'feature:postprocessing:disabled',
        'support:environment:degraded',
        'support:postprocessing:unsupported',
        'support:shadow:native',
      ]),
    })
  })

  it('keeps the shadow-disabled mixed feature-gate semantics aligned across facade capability, state, and diagnostics under the webgpu matrix', () => {
    const kernel = createKernelStub()
    const diagnosticsSnapshot: DiagnosticsSnapshot = {
      sdkVersion: '1.0.0-test',
      backend: 'webgpu',
      features: [
        'feature:environment',
        'feature:environment:enabled',
        'feature:postprocessing',
        'feature:postprocessing:enabled',
        'feature:shadow:disabled',
        'support:environment:degraded',
        'support:postprocessing:degraded',
        'support:shadow:unsupported',
        'backend:webgpu',
        'webgpu-async-init',
      ],
      capabilities: {
        requestedBackend: 'auto',
        resolvedBackend: 'webgpu',
        selectionMode: 'auto-fallback',
        selectionReason: 'auto-fallback-webgpu-when-webgl-unavailable',
        webgl: false,
        webgpu: true,
        webgl2: null,
        antialias: true,
        precision: null,
        fallbackApplied: true,
        fallbackReason:
          'WebGL is not available in the current environment, so the auto strategy falls back to WebGPU.',
      },
      featureConfig: {
        environment: {
          enabled: true,
        },
        postprocessing: {
          enabled: true,
        },
        shadow: {
          enabled: false,
        },
        webgpuPostfx: {
          enabled: true,
        },
        xr:
        {
          enabled: true,
        },
        physics: {
          enabled: true,
        },
      },
      resources: {
        started: 0,
        succeeded: 0,
        failed: 0,
        lastResourceUrl: null,
        lastFailureCode: null,
      },
      environment: {
        language: null,
        platform: null,
        userAgent: null,
      },
      scene: {
        rootChildren: 1,
        totalObjects: 5,
        loadedModelCount: 1,
        loadedModelNames: ['robot'],
      },
      runtime: {
        engineState: 'running',
        rendererInitialized: true,
        viewport: {
          width: 800,
          height: 600,
          pixelRatio: 2,
        },
      },
      recentDegradations: [],
      recentEvents: [],
      recentErrors: [],
    }

    kernel.getCapabilityState.mockReturnValue({
      backend: 'webgpu',
      features: diagnosticsSnapshot.features,
      summary: diagnosticsSnapshot.capabilities,
    })
    kernel.hasFeature.mockImplementation(
      (feature: string) =>
        feature === 'environment' ||
        feature === 'feature:environment' ||
        feature === 'feature:environment:enabled' ||
        feature === 'postprocessing' ||
        feature === 'feature:postprocessing' ||
        feature === 'feature:postprocessing:enabled' ||
        feature === 'feature:shadow:disabled' ||
        feature === 'support:environment:degraded' ||
        feature === 'support:postprocessing:degraded' ||
        feature === 'support:shadow:unsupported' ||
        feature === 'backend:webgpu'
    )
    kernel.getDiagnosticsSnapshot.mockReturnValue(diagnosticsSnapshot)
    kernel.getEnvironmentState.mockReturnValue({
      backgroundColor: '#1a1a1a',
      backgroundMapUrl: null,
      environmentMapUrl: null,
      backgroundIntensity: 1,
      environmentIntensity: 1,
      backgroundRotationDegrees: 0,
      environmentRotationDegrees: 0,
      support: {
        activeBackend: 'webgpu',
        mode: 'degraded',
        reason:
          'EnvironmentManager falls back to direct equirectangular environment textures on the WebGPU backend because PMREM generation is not available in the current phase.',
      },
      usesPmrem: false,
      cachedEnvironmentCount: 0,
    })
    kernel.getPostProcessingState.mockReturnValue({
      enabled: true,
      support: {
        activeBackend: 'webgpu',
        mode: 'degraded',
        reason:
          'PostProcessingManager currently supports only output controls and resolution state on the WebGPU backend; composer-based bloom, outline and FXAA passes remain disabled.',
      },
      preset: null,
      viewMode: null,
      visualStyle: null,
      qualityProfile: null,
      passOrder: 'outline-before-bloom',
      resolutionStrategy: 'manual',
      resolutionScale: 1,
      effectiveResolutionScale: 1,
      bloomStyle: null,
      outlineStyle: null,
      outlineScope: 'all',
      outputStyle: null,
      antiAliasingStyle: null,
      toneMapping: 'aces',
      toneMappingExposure: 1.1,
      outputColorSpace: 'srgb',
      outlineEnabled: false,
      bloomEnabled: false,
      fxaaEnabled: false,
      bloomStrength: 0.8,
      bloomRadius: 0.2,
      bloomThreshold: 0.85,
      semanticBase: {
        kind: 'manual',
        label: null,
      },
      overrideKeys: [],
    })
    kernel.getShadowState.mockReturnValue({
      enabled: false,
      support: {
        activeBackend: 'webgpu',
        mode: 'unsupported',
        reason: 'ShadowManager is disabled by config.features.shadow.enabled.',
      },
      quality: 'medium',
      bias: -0.0006,
      normalBias: 0.01,
      coverage: 40,
      maxDistance: 200,
      castObjectCount: 1,
      receiveObjectCount: 1,
      objects: [
        {
          objectId: 'mesh-1',
          name: 'robot',
          castShadow: true,
          receiveShadow: true,
        },
      ],
    })

    const engine = createEngine(kernel)

    expect(engine.capabilities.state).toMatchObject({
      backend: 'webgpu',
      features: expect.arrayContaining([
        'feature:environment',
        'feature:environment:enabled',
        'feature:postprocessing',
        'feature:postprocessing:enabled',
        'feature:shadow:disabled',
        'support:environment:degraded',
        'support:postprocessing:degraded',
        'support:shadow:unsupported',
      ]),
      summary: diagnosticsSnapshot.capabilities,
    })
    expect(engine.capabilities.state.features).not.toContain('feature:shadow')
    expect(engine.capabilities.hasFeature('environment')).toBe(true)
    expect(engine.capabilities.hasFeature('postprocessing')).toBe(true)
    expect(engine.capabilities.hasFeature('shadow')).toBe(false)
    expect(engine.capabilities.hasFeature('feature:environment:enabled')).toBe(true)
    expect(engine.capabilities.hasFeature('feature:postprocessing:enabled')).toBe(true)
    expect(engine.capabilities.hasFeature('feature:shadow:disabled')).toBe(true)
    expect(engine.capabilities.hasFeature('support:environment:degraded')).toBe(true)
    expect(engine.capabilities.hasFeature('support:postprocessing:degraded')).toBe(true)
    expect(engine.capabilities.hasFeature('support:shadow:unsupported')).toBe(true)
    expect(engine.environment.state.support).toMatchObject({
      activeBackend: 'webgpu',
      mode: 'degraded',
    })
    expect(engine.postprocessing.state.support).toMatchObject({
      activeBackend: 'webgpu',
      mode: 'degraded',
    })
    expect(engine.shadow.state.support).toMatchObject({
      activeBackend: 'webgpu',
      mode: 'unsupported',
    })
    expect(engine.diagnostics.getSnapshot()).toMatchObject({
      backend: 'webgpu',
      featureConfig: {
        environment: {
          enabled: true,
        },
        postprocessing: {
          enabled: true,
        },
        shadow: {
          enabled: false,
        },
      },
      features: expect.arrayContaining([
        'feature:environment',
        'feature:environment:enabled',
        'feature:postprocessing',
        'feature:postprocessing:enabled',
        'feature:shadow:disabled',
        'support:environment:degraded',
        'support:postprocessing:degraded',
        'support:shadow:unsupported',
      ]),
    })
  })

  it('keeps the fully disabled feature-gate semantics aligned across facade capability, state, and diagnostics under the webgpu matrix', () => {
    const kernel = createKernelStub()
    const diagnosticsSnapshot: DiagnosticsSnapshot = {
      sdkVersion: '1.0.0-test',
      backend: 'webgpu',
      features: [
        'feature:environment:disabled',
        'feature:postprocessing:disabled',
        'feature:shadow:disabled',
        'support:environment:unsupported',
        'support:postprocessing:unsupported',
        'support:shadow:unsupported',
        'backend:webgpu',
        'webgpu-async-init',
      ],
      capabilities: {
        requestedBackend: 'webgpu',
        resolvedBackend: 'webgpu',
        selectionMode: 'explicit',
        selectionReason: 'explicit-webgpu',
        webgl: false,
        webgpu: true,
        webgl2: null,
        antialias: true,
        precision: null,
        fallbackApplied: false,
        fallbackReason: null,
      },
      featureConfig: {
        environment: {
          enabled: false,
        },
        postprocessing: {
          enabled: false,
        },
        shadow: {
          enabled: false,
        },
        webgpuPostfx: {
          enabled: true,
        },
        xr:
        {
          enabled: true,
        },
        physics: {
          enabled: true,
        },
      },
      resources: {
        started: 0,
        succeeded: 0,
        failed: 0,
        lastResourceUrl: null,
        lastFailureCode: null,
      },
      environment: {
        language: null,
        platform: null,
        userAgent: null,
      },
      scene: {
        rootChildren: 1,
        totalObjects: 5,
        loadedModelCount: 1,
        loadedModelNames: ['robot'],
      },
      runtime: {
        engineState: 'running',
        rendererInitialized: true,
        viewport: {
          width: 800,
          height: 600,
          pixelRatio: 2,
        },
      },
      recentDegradations: [],
      recentEvents: [],
      recentErrors: [],
    }

    kernel.getCapabilityState.mockReturnValue({
      backend: 'webgpu',
      features: diagnosticsSnapshot.features,
      summary: diagnosticsSnapshot.capabilities,
    })
    kernel.hasFeature.mockImplementation(
      (feature: string) =>
        feature === 'feature:environment:disabled' ||
        feature === 'feature:postprocessing:disabled' ||
        feature === 'feature:shadow:disabled' ||
        feature === 'support:environment:unsupported' ||
        feature === 'support:postprocessing:unsupported' ||
        feature === 'support:shadow:unsupported' ||
        feature === 'backend:webgpu'
    )
    kernel.getDiagnosticsSnapshot.mockReturnValue(diagnosticsSnapshot)
    kernel.getEnvironmentState.mockReturnValue({
      backgroundColor: '#1a1a1a',
      backgroundMapUrl: null,
      environmentMapUrl: null,
      backgroundIntensity: 1,
      environmentIntensity: 1,
      backgroundRotationDegrees: 0,
      environmentRotationDegrees: 0,
      support: {
        activeBackend: 'webgpu',
        mode: 'unsupported',
        reason: 'EnvironmentManager is disabled by config.features.environment.enabled.',
      },
      usesPmrem: false,
      cachedEnvironmentCount: 0,
    })
    kernel.getPostProcessingState.mockReturnValue({
      enabled: false,
      support: {
        activeBackend: 'webgpu',
        mode: 'unsupported',
        reason: 'PostProcessingManager is disabled by config.features.postprocessing.enabled.',
      },
      preset: null,
      viewMode: null,
      visualStyle: null,
      qualityProfile: null,
      passOrder: 'outline-before-bloom',
      resolutionStrategy: 'manual',
      resolutionScale: 1,
      effectiveResolutionScale: 1,
      bloomStyle: null,
      outlineStyle: null,
      outlineScope: 'all',
      outputStyle: null,
      antiAliasingStyle: null,
      toneMapping: 'none',
      toneMappingExposure: 1,
      outputColorSpace: 'srgb',
      outlineEnabled: false,
      bloomEnabled: false,
      fxaaEnabled: false,
      bloomStrength: 0.8,
      bloomRadius: 0.2,
      bloomThreshold: 0.85,
      semanticBase: {
        kind: 'manual',
        label: null,
      },
      overrideKeys: [],
    })
    kernel.getShadowState.mockReturnValue({
      enabled: false,
      support: {
        activeBackend: 'webgpu',
        mode: 'unsupported',
        reason: 'ShadowManager is disabled by config.features.shadow.enabled.',
      },
      quality: 'medium',
      bias: -0.0006,
      normalBias: 0.01,
      coverage: 40,
      maxDistance: 200,
      castObjectCount: 1,
      receiveObjectCount: 1,
      objects: [
        {
          objectId: 'mesh-1',
          name: 'robot',
          castShadow: true,
          receiveShadow: true,
        },
      ],
    })

    const engine = createEngine(kernel)

    expect(engine.capabilities.state).toMatchObject({
      backend: 'webgpu',
      features: expect.arrayContaining([
        'feature:environment:disabled',
        'feature:postprocessing:disabled',
        'feature:shadow:disabled',
        'support:environment:unsupported',
        'support:postprocessing:unsupported',
        'support:shadow:unsupported',
      ]),
      summary: diagnosticsSnapshot.capabilities,
    })
    expect(engine.capabilities.state.features).not.toContain('feature:environment')
    expect(engine.capabilities.state.features).not.toContain('feature:postprocessing')
    expect(engine.capabilities.state.features).not.toContain('feature:shadow')
    expect(engine.capabilities.hasFeature('environment')).toBe(false)
    expect(engine.capabilities.hasFeature('postprocessing')).toBe(false)
    expect(engine.capabilities.hasFeature('shadow')).toBe(false)
    expect(engine.capabilities.hasFeature('feature:environment:disabled')).toBe(true)
    expect(engine.capabilities.hasFeature('feature:postprocessing:disabled')).toBe(true)
    expect(engine.capabilities.hasFeature('feature:shadow:disabled')).toBe(true)
    expect(engine.capabilities.hasFeature('support:environment:unsupported')).toBe(true)
    expect(engine.capabilities.hasFeature('support:postprocessing:unsupported')).toBe(true)
    expect(engine.capabilities.hasFeature('support:shadow:unsupported')).toBe(true)
    expect(engine.environment.state.support).toMatchObject({
      activeBackend: 'webgpu',
      mode: 'unsupported',
    })
    expect(engine.postprocessing.state.support).toMatchObject({
      activeBackend: 'webgpu',
      mode: 'unsupported',
    })
    expect(engine.shadow.state.support).toMatchObject({
      activeBackend: 'webgpu',
      mode: 'unsupported',
    })
    expect(engine.diagnostics.getSnapshot()).toMatchObject({
      backend: 'webgpu',
      featureConfig: {
        environment: {
          enabled: false,
        },
        postprocessing: {
          enabled: false,
        },
        shadow: {
          enabled: false,
        },
      },
      features: expect.arrayContaining([
        'feature:environment:disabled',
        'feature:postprocessing:disabled',
        'feature:shadow:disabled',
        'support:environment:unsupported',
        'support:postprocessing:unsupported',
        'support:shadow:unsupported',
      ]),
    })
  })

  it('keeps the environment-and-shadow-disabled mixed feature-gate semantics aligned across facade capability, state, and diagnostics under the webgpu matrix', () => {
    const kernel = createKernelStub()
    const diagnosticsSnapshot: DiagnosticsSnapshot = {
      sdkVersion: '1.0.0-test',
      backend: 'webgpu',
      features: [
        'feature:environment:disabled',
        'feature:postprocessing',
        'feature:postprocessing:enabled',
        'feature:shadow:disabled',
        'support:environment:unsupported',
        'support:postprocessing:degraded',
        'support:shadow:unsupported',
        'backend:webgpu',
        'webgpu-async-init',
      ],
      capabilities: {
        requestedBackend: 'auto',
        resolvedBackend: 'webgpu',
        selectionMode: 'auto-fallback',
        selectionReason: 'auto-fallback-webgpu-when-webgl-unavailable',
        webgl: false,
        webgpu: true,
        webgl2: null,
        antialias: true,
        precision: null,
        fallbackApplied: true,
        fallbackReason:
          'WebGL is not available in the current environment, so the auto strategy falls back to WebGPU.',
      },
      featureConfig: {
        environment: {
          enabled: false,
        },
        postprocessing: {
          enabled: true,
        },
        shadow: {
          enabled: false,
        },
        webgpuPostfx: {
          enabled: true,
        },
        xr:
        {
          enabled: true,
        },
        physics: {
          enabled: true,
        },
      },
      resources: {
        started: 0,
        succeeded: 0,
        failed: 0,
        lastResourceUrl: null,
        lastFailureCode: null,
      },
      environment: {
        language: null,
        platform: null,
        userAgent: null,
      },
      scene: {
        rootChildren: 1,
        totalObjects: 5,
        loadedModelCount: 1,
        loadedModelNames: ['robot'],
      },
      runtime: {
        engineState: 'running',
        rendererInitialized: true,
        viewport: {
          width: 800,
          height: 600,
          pixelRatio: 2,
        },
      },
      recentDegradations: [],
      recentEvents: [],
      recentErrors: [],
    }

    kernel.getCapabilityState.mockReturnValue({
      backend: 'webgpu',
      features: diagnosticsSnapshot.features,
      summary: diagnosticsSnapshot.capabilities,
    })
    kernel.hasFeature.mockImplementation(
      (feature: string) =>
        feature === 'postprocessing' ||
        feature === 'feature:postprocessing' ||
        feature === 'feature:environment:disabled' ||
        feature === 'feature:postprocessing:enabled' ||
        feature === 'feature:shadow:disabled' ||
        feature === 'support:environment:unsupported' ||
        feature === 'support:postprocessing:degraded' ||
        feature === 'support:shadow:unsupported' ||
        feature === 'backend:webgpu'
    )
    kernel.getDiagnosticsSnapshot.mockReturnValue(diagnosticsSnapshot)
    kernel.getEnvironmentState.mockReturnValue({
      backgroundColor: '#1a1a1a',
      backgroundMapUrl: null,
      environmentMapUrl: null,
      backgroundIntensity: 1,
      environmentIntensity: 1,
      backgroundRotationDegrees: 0,
      environmentRotationDegrees: 0,
      support: {
        activeBackend: 'webgpu',
        mode: 'unsupported',
        reason: 'EnvironmentManager is disabled by config.features.environment.enabled.',
      },
      usesPmrem: false,
      cachedEnvironmentCount: 0,
    })
    kernel.getPostProcessingState.mockReturnValue({
      enabled: true,
      support: {
        activeBackend: 'webgpu',
        mode: 'degraded',
        reason:
          'PostProcessingManager currently supports only output controls and resolution state on the WebGPU backend; composer-based bloom, outline and FXAA passes remain disabled.',
      },
      preset: null,
      viewMode: null,
      visualStyle: null,
      qualityProfile: null,
      passOrder: 'outline-before-bloom',
      resolutionStrategy: 'manual',
      resolutionScale: 1,
      effectiveResolutionScale: 1,
      bloomStyle: null,
      outlineStyle: null,
      outlineScope: 'all',
      outputStyle: null,
      antiAliasingStyle: null,
      toneMapping: 'aces',
      toneMappingExposure: 1.1,
      outputColorSpace: 'srgb',
      outlineEnabled: false,
      bloomEnabled: false,
      fxaaEnabled: false,
      bloomStrength: 0.8,
      bloomRadius: 0.2,
      bloomThreshold: 0.85,
      semanticBase: {
        kind: 'manual',
        label: null,
      },
      overrideKeys: [],
    })
    kernel.getShadowState.mockReturnValue({
      enabled: false,
      support: {
        activeBackend: 'webgpu',
        mode: 'unsupported',
        reason: 'ShadowManager is disabled by config.features.shadow.enabled.',
      },
      quality: 'medium',
      bias: -0.0006,
      normalBias: 0.01,
      coverage: 40,
      maxDistance: 200,
      castObjectCount: 1,
      receiveObjectCount: 1,
      objects: [
        {
          objectId: 'mesh-1',
          name: 'robot',
          castShadow: true,
          receiveShadow: true,
        },
      ],
    })

    const engine = createEngine(kernel)

    expect(engine.capabilities.state).toMatchObject({
      backend: 'webgpu',
      features: expect.arrayContaining([
        'feature:environment:disabled',
        'feature:postprocessing',
        'feature:postprocessing:enabled',
        'feature:shadow:disabled',
        'support:environment:unsupported',
        'support:postprocessing:degraded',
        'support:shadow:unsupported',
      ]),
      summary: diagnosticsSnapshot.capabilities,
    })
    expect(engine.capabilities.state.features).not.toContain('feature:environment')
    expect(engine.capabilities.state.features).not.toContain('feature:shadow')
    expect(engine.capabilities.hasFeature('environment')).toBe(false)
    expect(engine.capabilities.hasFeature('postprocessing')).toBe(true)
    expect(engine.capabilities.hasFeature('shadow')).toBe(false)
    expect(engine.capabilities.hasFeature('feature:environment:disabled')).toBe(true)
    expect(engine.capabilities.hasFeature('feature:postprocessing:enabled')).toBe(true)
    expect(engine.capabilities.hasFeature('feature:shadow:disabled')).toBe(true)
    expect(engine.capabilities.hasFeature('support:environment:unsupported')).toBe(true)
    expect(engine.capabilities.hasFeature('support:postprocessing:degraded')).toBe(true)
    expect(engine.capabilities.hasFeature('support:shadow:unsupported')).toBe(true)
    expect(engine.environment.state.support).toMatchObject({
      activeBackend: 'webgpu',
      mode: 'unsupported',
    })
    expect(engine.postprocessing.state.support).toMatchObject({
      activeBackend: 'webgpu',
      mode: 'degraded',
    })
    expect(engine.shadow.state.support).toMatchObject({
      activeBackend: 'webgpu',
      mode: 'unsupported',
    })
    expect(engine.diagnostics.getSnapshot()).toMatchObject({
      backend: 'webgpu',
      featureConfig: {
        environment: {
          enabled: false,
        },
        postprocessing: {
          enabled: true,
        },
        shadow: {
          enabled: false,
        },
      },
      features: expect.arrayContaining([
        'feature:environment:disabled',
        'feature:postprocessing',
        'feature:postprocessing:enabled',
        'feature:shadow:disabled',
        'support:environment:unsupported',
        'support:postprocessing:degraded',
        'support:shadow:unsupported',
      ]),
    })
  })

  it('keeps the postprocessing-and-shadow-disabled mixed feature-gate semantics aligned across facade capability, state, and diagnostics under the webgpu matrix', () => {
    const kernel = createKernelStub()
    const diagnosticsSnapshot: DiagnosticsSnapshot = {
      sdkVersion: '1.0.0-test',
      backend: 'webgpu',
      features: [
        'feature:environment',
        'feature:environment:enabled',
        'feature:postprocessing:disabled',
        'feature:shadow:disabled',
        'support:environment:degraded',
        'support:postprocessing:unsupported',
        'support:shadow:unsupported',
        'backend:webgpu',
        'webgpu-async-init',
      ],
      capabilities: {
        requestedBackend: 'auto',
        resolvedBackend: 'webgpu',
        selectionMode: 'auto-fallback',
        selectionReason: 'auto-fallback-webgpu-when-webgl-unavailable',
        webgl: false,
        webgpu: true,
        webgl2: null,
        antialias: true,
        precision: null,
        fallbackApplied: true,
        fallbackReason:
          'WebGL is not available in the current environment, so the auto strategy falls back to WebGPU.',
      },
      featureConfig: {
        environment: {
          enabled: true,
        },
        postprocessing: {
          enabled: false,
        },
        shadow: {
          enabled: false,
        },
        webgpuPostfx: {
          enabled: true,
        },
        xr:
        {
          enabled: true,
        },
        physics: {
          enabled: true,
        },
      },
      resources: {
        started: 0,
        succeeded: 0,
        failed: 0,
        lastResourceUrl: null,
        lastFailureCode: null,
      },
      environment: {
        language: null,
        platform: null,
        userAgent: null,
      },
      scene: {
        rootChildren: 1,
        totalObjects: 5,
        loadedModelCount: 1,
        loadedModelNames: ['robot'],
      },
      runtime: {
        engineState: 'running',
        rendererInitialized: true,
        viewport: {
          width: 800,
          height: 600,
          pixelRatio: 2,
        },
      },
      recentDegradations: [],
      recentEvents: [],
      recentErrors: [],
    }

    kernel.getCapabilityState.mockReturnValue({
      backend: 'webgpu',
      features: diagnosticsSnapshot.features,
      summary: diagnosticsSnapshot.capabilities,
    })
    kernel.hasFeature.mockImplementation(
      (feature: string) =>
        feature === 'environment' ||
        feature === 'feature:environment' ||
        feature === 'feature:environment:enabled' ||
        feature === 'feature:postprocessing:disabled' ||
        feature === 'feature:shadow:disabled' ||
        feature === 'support:environment:degraded' ||
        feature === 'support:postprocessing:unsupported' ||
        feature === 'support:shadow:unsupported' ||
        feature === 'backend:webgpu'
    )
    kernel.getDiagnosticsSnapshot.mockReturnValue(diagnosticsSnapshot)
    kernel.getEnvironmentState.mockReturnValue({
      backgroundColor: '#1a1a1a',
      backgroundMapUrl: null,
      environmentMapUrl: null,
      backgroundIntensity: 1,
      environmentIntensity: 1,
      backgroundRotationDegrees: 0,
      environmentRotationDegrees: 0,
      support: {
        activeBackend: 'webgpu',
        mode: 'degraded',
        reason:
          'EnvironmentManager falls back to direct equirectangular environment textures on the WebGPU backend because PMREM generation is not available in the current phase.',
      },
      usesPmrem: false,
      cachedEnvironmentCount: 0,
    })
    kernel.getPostProcessingState.mockReturnValue({
      enabled: false,
      support: {
        activeBackend: 'webgpu',
        mode: 'unsupported',
        reason: 'PostProcessingManager is disabled by config.features.postprocessing.enabled.',
      },
      preset: null,
      viewMode: null,
      visualStyle: null,
      qualityProfile: null,
      passOrder: 'outline-before-bloom',
      resolutionStrategy: 'manual',
      resolutionScale: 1,
      effectiveResolutionScale: 1,
      bloomStyle: null,
      outlineStyle: null,
      outlineScope: 'all',
      outputStyle: null,
      antiAliasingStyle: null,
      toneMapping: 'none',
      toneMappingExposure: 1,
      outputColorSpace: 'srgb',
      outlineEnabled: false,
      bloomEnabled: false,
      fxaaEnabled: false,
      bloomStrength: 0.8,
      bloomRadius: 0.2,
      bloomThreshold: 0.85,
      semanticBase: {
        kind: 'manual',
        label: null,
      },
      overrideKeys: [],
    })
    kernel.getShadowState.mockReturnValue({
      enabled: false,
      support: {
        activeBackend: 'webgpu',
        mode: 'unsupported',
        reason: 'ShadowManager is disabled by config.features.shadow.enabled.',
      },
      quality: 'medium',
      bias: -0.0006,
      normalBias: 0.01,
      coverage: 40,
      maxDistance: 200,
      castObjectCount: 1,
      receiveObjectCount: 1,
      objects: [
        {
          objectId: 'mesh-1',
          name: 'robot',
          castShadow: true,
          receiveShadow: true,
        },
      ],
    })

    const engine = createEngine(kernel)

    expect(engine.capabilities.state).toMatchObject({
      backend: 'webgpu',
      features: expect.arrayContaining([
        'feature:environment',
        'feature:environment:enabled',
        'feature:postprocessing:disabled',
        'feature:shadow:disabled',
        'support:environment:degraded',
        'support:postprocessing:unsupported',
        'support:shadow:unsupported',
      ]),
      summary: diagnosticsSnapshot.capabilities,
    })
    expect(engine.capabilities.state.features).not.toContain('feature:postprocessing')
    expect(engine.capabilities.state.features).not.toContain('feature:shadow')
    expect(engine.capabilities.hasFeature('environment')).toBe(true)
    expect(engine.capabilities.hasFeature('postprocessing')).toBe(false)
    expect(engine.capabilities.hasFeature('shadow')).toBe(false)
    expect(engine.capabilities.hasFeature('feature:environment:enabled')).toBe(true)
    expect(engine.capabilities.hasFeature('feature:postprocessing:disabled')).toBe(true)
    expect(engine.capabilities.hasFeature('feature:shadow:disabled')).toBe(true)
    expect(engine.capabilities.hasFeature('support:environment:degraded')).toBe(true)
    expect(engine.capabilities.hasFeature('support:postprocessing:unsupported')).toBe(true)
    expect(engine.capabilities.hasFeature('support:shadow:unsupported')).toBe(true)
    expect(engine.environment.state.support).toMatchObject({
      activeBackend: 'webgpu',
      mode: 'degraded',
    })
    expect(engine.postprocessing.state.support).toMatchObject({
      activeBackend: 'webgpu',
      mode: 'unsupported',
    })
    expect(engine.shadow.state.support).toMatchObject({
      activeBackend: 'webgpu',
      mode: 'unsupported',
    })
    expect(engine.diagnostics.getSnapshot()).toMatchObject({
      backend: 'webgpu',
      featureConfig: {
        environment: {
          enabled: true,
        },
        postprocessing: {
          enabled: false,
        },
        shadow: {
          enabled: false,
        },
      },
      features: expect.arrayContaining([
        'feature:environment',
        'feature:environment:enabled',
        'feature:postprocessing:disabled',
        'feature:shadow:disabled',
        'support:environment:degraded',
        'support:postprocessing:unsupported',
        'support:shadow:unsupported',
      ]),
    })
  })

  it('keeps facade post-processing state aligned with the webgpu degraded runtime boundary', () => {
    const kernel = createKernelStub()
    const diagnosticsSnapshot: DiagnosticsSnapshot = {
      sdkVersion: '1.0.0-test',
      backend: 'webgpu',
      features: [
        'feature:environment',
        'feature:environment:enabled',
        'feature:postprocessing',
        'feature:postprocessing:enabled',
        'feature:shadow',
        'feature:shadow:enabled',
        'support:environment:degraded',
        'support:postprocessing:degraded',
        'support:shadow:native',
        'backend:webgpu',
        'webgpu-async-init',
      ],
      capabilities: {
        requestedBackend: 'auto',
        resolvedBackend: 'webgpu',
        selectionMode: 'auto-fallback',
        selectionReason: 'auto-fallback-webgpu-when-webgl-unavailable',
        webgl: false,
        webgpu: true,
        webgl2: null,
        antialias: true,
        precision: null,
        fallbackApplied: true,
        fallbackReason:
          'WebGL is not available in the current environment, so the auto strategy falls back to WebGPU.',
      },
      featureConfig: {
        environment: {
          enabled: true,
        },
        postprocessing: {
          enabled: true,
        },
        shadow: {
          enabled: true,
        },
        webgpuPostfx: {
          enabled: true,
        },
        xr:
        {
          enabled: true,
        },
        physics: {
          enabled: true,
        },
      },
      resources: {
        started: 0,
        succeeded: 0,
        failed: 0,
        lastResourceUrl: null,
        lastFailureCode: null,
      },
      environment: {
        language: null,
        platform: null,
        userAgent: null,
      },
      scene: {
        rootChildren: 1,
        totalObjects: 5,
        loadedModelCount: 1,
        loadedModelNames: ['robot'],
      },
      runtime: {
        engineState: 'running',
        rendererInitialized: true,
        viewport: {
          width: 800,
          height: 600,
          pixelRatio: 2,
        },
      },
      recentDegradations: [],
      recentEvents: [],
      recentErrors: [],
    }

    kernel.getCapabilityState.mockReturnValue({
      backend: 'webgpu',
      features: diagnosticsSnapshot.features,
      summary: diagnosticsSnapshot.capabilities,
    })
    kernel.hasFeature.mockImplementation(
      (feature: string) =>
        feature === 'environment' ||
        feature === 'feature:environment' ||
        feature === 'feature:environment:enabled' ||
        feature === 'postprocessing' ||
        feature === 'feature:postprocessing' ||
        feature === 'feature:postprocessing:enabled' ||
        feature === 'shadow' ||
        feature === 'feature:shadow' ||
        feature === 'feature:shadow:enabled' ||
        feature === 'support:environment:degraded' ||
        feature === 'support:postprocessing:degraded' ||
        feature === 'support:shadow:native' ||
        feature === 'backend:webgpu'
    )
    kernel.getDiagnosticsSnapshot.mockReturnValue(diagnosticsSnapshot)
    kernel.getEnvironmentState.mockReturnValue({
      backgroundColor: '#1a1a1a',
      backgroundMapUrl: null,
      environmentMapUrl: null,
      backgroundIntensity: 1,
      environmentIntensity: 1,
      backgroundRotationDegrees: 0,
      environmentRotationDegrees: 0,
      support: {
        activeBackend: 'webgpu',
        mode: 'degraded',
        reason:
          'EnvironmentManager falls back to direct equirectangular environment textures on the WebGPU backend because PMREM generation is not available in the current phase.',
      },
      usesPmrem: false,
      cachedEnvironmentCount: 0,
    })
    kernel.getPostProcessingState.mockReturnValue({
      enabled: true,
      support: {
        activeBackend: 'webgpu',
        mode: 'degraded',
        reason:
          'PostProcessingManager currently supports only output controls and resolution state on the WebGPU backend; composer-based bloom, outline and FXAA passes remain disabled.',
      },
      preset: null,
      viewMode: null,
      visualStyle: null,
      qualityProfile: null,
      passOrder: 'outline-before-bloom',
      resolutionStrategy: 'auto-performance',
      resolutionScale: 0.75,
      effectiveResolutionScale: 0.525,
      bloomStyle: null,
      outlineStyle: null,
      outlineScope: 'all',
      outputStyle: 'filmic',
      antiAliasingStyle: null,
      toneMapping: 'aces',
      toneMappingExposure: 1.1,
      outputColorSpace: 'srgb',
      outlineEnabled: false,
      bloomEnabled: false,
      fxaaEnabled: false,
      bloomStrength: 0.8,
      bloomRadius: 0.2,
      bloomThreshold: 0.85,
      semanticBase: {
        kind: 'manual',
        label: null,
      },
      overrideKeys: [],
    })
    kernel.getShadowState.mockReturnValue({
      enabled: true,
      support: {
        activeBackend: 'webgpu',
        mode: 'native',
        reason: null,
      },
      quality: 'medium',
      bias: -0.0006,
      normalBias: 0.01,
      coverage: 40,
      maxDistance: 200,
      castObjectCount: 1,
      receiveObjectCount: 1,
      objects: [
        {
          objectId: 'mesh-1',
          name: 'robot',
          castShadow: true,
          receiveShadow: true,
        },
      ],
    })

    const engine = createEngine(kernel)

    expect(engine.capabilities.state).toMatchObject({
      backend: 'webgpu',
      features: expect.arrayContaining([
        'feature:postprocessing',
        'feature:postprocessing:enabled',
        'support:postprocessing:degraded',
      ]),
      summary: diagnosticsSnapshot.capabilities,
    })
    expect(engine.capabilities.hasFeature('postprocessing')).toBe(true)
    expect(engine.capabilities.hasFeature('support:postprocessing:degraded')).toBe(true)
    expect(engine.postprocessing.state).toMatchObject({
      support: {
        activeBackend: 'webgpu',
        mode: 'degraded',
      },
      passOrder: 'outline-before-bloom',
      resolutionStrategy: 'auto-performance',
      effectiveResolutionScale: 0.525,
      outlineScope: 'all',
      bloomStyle: null,
      outlineStyle: null,
      antiAliasingStyle: null,
      outlineEnabled: false,
      bloomEnabled: false,
      fxaaEnabled: false,
      outputStyle: 'filmic',
      toneMapping: 'aces',
      toneMappingExposure: 1.1,
      outputColorSpace: 'srgb',
    })
    expect(engine.diagnostics.getSnapshot()).toMatchObject({
      backend: 'webgpu',
      features: expect.arrayContaining([
        'feature:postprocessing',
        'feature:postprocessing:enabled',
        'support:postprocessing:degraded',
      ]),
    })
  })

  it('keeps facade post-processing state neutral while the renderer backend is unresolved', () => {
    const kernel = createKernelStub()
    const diagnosticsSnapshot: DiagnosticsSnapshot = {
      sdkVersion: '1.0.0-test',
      backend: 'unknown',
      features: [
        'feature:environment',
        'feature:environment:enabled',
        'feature:postprocessing',
        'feature:postprocessing:enabled',
        'feature:shadow',
        'feature:shadow:enabled',
        'support:environment:unsupported',
        'support:postprocessing:unsupported',
        'support:shadow:unsupported',
      ],
      capabilities: {
        requestedBackend: 'auto',
        resolvedBackend: 'unknown',
        selectionMode: null,
        selectionReason: null,
        webgl: null,
        webgpu: null,
        webgl2: null,
        antialias: null,
        precision: null,
        fallbackApplied: false,
        fallbackReason: null,
      },
      featureConfig: {
        environment: {
          enabled: true,
        },
        postprocessing: {
          enabled: true,
        },
        shadow: {
          enabled: true,
        },
        webgpuPostfx: {
          enabled: true,
        },
        xr:
        {
          enabled: true,
        },
        physics: {
          enabled: true,
        },
      },
      resources: {
        started: 0,
        succeeded: 0,
        failed: 0,
        lastResourceUrl: null,
        lastFailureCode: null,
      },
      environment: {
        language: null,
        platform: null,
        userAgent: null,
      },
      scene: {
        rootChildren: 1,
        totalObjects: 5,
        loadedModelCount: 1,
        loadedModelNames: ['robot'],
      },
      runtime: {
        engineState: 'running',
        rendererInitialized: false,
        viewport: {
          width: 0,
          height: 0,
          pixelRatio: 1,
        },
      },
      recentDegradations: [],
      recentEvents: [],
      recentErrors: [],
    }

    kernel.getCapabilityState.mockReturnValue({
      backend: 'unknown',
      features: diagnosticsSnapshot.features,
      summary: diagnosticsSnapshot.capabilities,
    })
    kernel.hasFeature.mockImplementation(
      (feature: string) =>
        feature === 'feature:environment' ||
        feature === 'feature:environment:enabled' ||
        feature === 'feature:postprocessing' ||
        feature === 'feature:postprocessing:enabled' ||
        feature === 'feature:shadow' ||
        feature === 'feature:shadow:enabled' ||
        feature === 'support:environment:unsupported' ||
        feature === 'support:postprocessing:unsupported' ||
        feature === 'support:shadow:unsupported'
    )
    kernel.getDiagnosticsSnapshot.mockReturnValue(diagnosticsSnapshot)
    kernel.getEnvironmentState.mockReturnValue({
      backgroundColor: '#1a1a1a',
      backgroundMapUrl: null,
      environmentMapUrl: null,
      backgroundIntensity: 1,
      environmentIntensity: 1,
      backgroundRotationDegrees: 0,
      environmentRotationDegrees: 0,
      support: {
        activeBackend: 'unknown',
        mode: 'unsupported',
        reason:
          'EnvironmentManager is running before a renderer backend is fully resolved, so environment textures are deferred.',
      },
      usesPmrem: false,
      cachedEnvironmentCount: 0,
    })
    kernel.getPostProcessingState.mockReturnValue({
      enabled: false,
      support: {
        activeBackend: 'unknown',
        mode: 'unsupported',
        reason:
          'PostProcessingManager is running before a renderer backend is fully resolved, so it falls back to the raw renderer.',
      },
      preset: null,
      viewMode: null,
      visualStyle: null,
      qualityProfile: null,
      passOrder: 'outline-before-bloom',
      resolutionStrategy: 'manual',
      resolutionScale: 1,
      effectiveResolutionScale: 1,
      bloomStyle: null,
      outlineStyle: null,
      outlineScope: 'all',
      outputStyle: null,
      antiAliasingStyle: null,
      toneMapping: 'none',
      toneMappingExposure: 1,
      outputColorSpace: 'srgb',
      outlineEnabled: false,
      bloomEnabled: false,
      fxaaEnabled: false,
      bloomStrength: 0.8,
      bloomRadius: 0.2,
      bloomThreshold: 0.85,
      semanticBase: {
        kind: 'manual',
        label: null,
      },
      overrideKeys: [],
    })
    kernel.getShadowState.mockReturnValue({
      enabled: false,
      support: {
        activeBackend: 'unknown',
        mode: 'unsupported',
        reason:
          'ShadowManager is running before a renderer backend is fully resolved, so shadow controls stay disabled.',
      },
      quality: 'medium',
      bias: -0.0006,
      normalBias: 0.01,
      coverage: 40,
      maxDistance: 200,
      castObjectCount: 0,
      receiveObjectCount: 0,
      objects: [],
    })

    const engine = createEngine(kernel)

    expect(engine.capabilities.state).toMatchObject({
      backend: 'unknown',
      features: expect.arrayContaining([
        'feature:postprocessing',
        'feature:postprocessing:enabled',
        'support:postprocessing:unsupported',
      ]),
      summary: diagnosticsSnapshot.capabilities,
    })
    expect(engine.capabilities.hasFeature('postprocessing')).toBe(false)
    expect(engine.capabilities.hasFeature('support:postprocessing:unsupported')).toBe(true)
    expect(engine.postprocessing.state).toMatchObject({
      support: {
        activeBackend: 'unknown',
        mode: 'unsupported',
      },
      enabled: false,
      passOrder: 'outline-before-bloom',
      resolutionStrategy: 'manual',
      resolutionScale: 1,
      effectiveResolutionScale: 1,
      outlineScope: 'all',
      bloomStyle: null,
      outlineStyle: null,
      outputStyle: null,
      antiAliasingStyle: null,
      toneMapping: 'none',
      toneMappingExposure: 1,
      outputColorSpace: 'srgb',
      outlineEnabled: false,
      bloomEnabled: false,
      fxaaEnabled: false,
    })
    expect(engine.diagnostics.getSnapshot()).toMatchObject({
      backend: 'unknown',
      features: expect.arrayContaining([
        'feature:postprocessing',
        'feature:postprocessing:enabled',
        'support:postprocessing:unsupported',
      ]),
    })
  })

  it('keeps unresolved-backend managed feature semantics aligned in the facade surface', () => {
    const kernel = createKernelStub()
    const diagnosticsSnapshot: DiagnosticsSnapshot = {
      sdkVersion: '1.0.0-test',
      backend: 'unknown',
      features: [
        'feature:environment',
        'feature:environment:enabled',
        'feature:postprocessing',
        'feature:postprocessing:enabled',
        'feature:shadow',
        'feature:shadow:enabled',
        'support:environment:degraded',
        'support:postprocessing:unsupported',
        'support:shadow:unsupported',
      ],
      capabilities: {
        requestedBackend: 'auto',
        resolvedBackend: 'unknown',
        selectionMode: null,
        selectionReason: null,
        webgl: null,
        webgpu: null,
        webgl2: null,
        antialias: null,
        precision: null,
        fallbackApplied: false,
        fallbackReason: null,
      },
      featureConfig: {
        environment: {
          enabled: true,
        },
        postprocessing: {
          enabled: true,
        },
        shadow: {
          enabled: true,
        },
        webgpuPostfx: {
          enabled: true,
        },
        xr:
        {
          enabled: true,
        },
        physics: {
          enabled: true,
        },
      },
      resources: {
        started: 0,
        succeeded: 0,
        failed: 0,
        lastResourceUrl: null,
        lastFailureCode: null,
      },
      environment: {
        language: null,
        platform: null,
        userAgent: null,
      },
      scene: {
        rootChildren: 1,
        totalObjects: 5,
        loadedModelCount: 1,
        loadedModelNames: ['robot'],
      },
      runtime: {
        engineState: 'running',
        rendererInitialized: false,
        viewport: {
          width: 0,
          height: 0,
          pixelRatio: 1,
        },
      },
      recentDegradations: [],
      recentEvents: [],
      recentErrors: [],
    }

    kernel.getCapabilityState.mockReturnValue({
      backend: 'unknown',
      features: diagnosticsSnapshot.features,
      summary: diagnosticsSnapshot.capabilities,
    })
    kernel.hasFeature.mockImplementation(
      (feature: string) =>
        feature === 'environment' ||
        feature === 'feature:environment' ||
        feature === 'feature:environment:enabled' ||
        feature === 'feature:postprocessing' ||
        feature === 'feature:postprocessing:enabled' ||
        feature === 'feature:shadow' ||
        feature === 'feature:shadow:enabled' ||
        feature === 'support:environment:degraded' ||
        feature === 'support:postprocessing:unsupported' ||
        feature === 'support:shadow:unsupported'
    )
    kernel.getDiagnosticsSnapshot.mockReturnValue(diagnosticsSnapshot)
    kernel.getEnvironmentState.mockReturnValue({
      backgroundColor: null,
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
      usesPmrem: false,
      cachedEnvironmentCount: 2,
    })
    kernel.getPostProcessingState.mockReturnValue({
      enabled: false,
      support: {
        activeBackend: 'unknown',
        mode: 'unsupported',
        reason:
          'PostProcessingManager is running before a renderer backend is fully resolved, so it falls back to the raw renderer.',
      },
      preset: null,
      viewMode: null,
      visualStyle: null,
      qualityProfile: null,
      passOrder: 'outline-before-bloom',
      resolutionStrategy: 'manual',
      resolutionScale: 1,
      effectiveResolutionScale: 1,
      bloomStyle: null,
      outlineStyle: null,
      outlineScope: 'all',
      outputStyle: null,
      antiAliasingStyle: null,
      toneMapping: 'none',
      toneMappingExposure: 1,
      outputColorSpace: 'srgb',
      outlineEnabled: false,
      bloomEnabled: false,
      fxaaEnabled: false,
      bloomStrength: 0.8,
      bloomRadius: 0.2,
      bloomThreshold: 0.85,
      semanticBase: {
        kind: 'manual',
        label: null,
      },
      overrideKeys: [],
    })
    kernel.getShadowState.mockReturnValue({
      enabled: false,
      support: {
        activeBackend: 'unknown',
        mode: 'unsupported',
        reason:
          'ShadowManager is running before a renderer backend is fully resolved, so shadow controls stay disabled.',
      },
      quality: 'medium',
      bias: -0.0006,
      normalBias: 0.01,
      coverage: 40,
      maxDistance: 200,
      castObjectCount: 0,
      receiveObjectCount: 0,
      objects: [],
    })

    const engine = createEngine(kernel)

    expect(engine.capabilities.state).toMatchObject({
      backend: 'unknown',
      features: expect.arrayContaining([
        'feature:environment',
        'feature:environment:enabled',
        'feature:postprocessing',
        'feature:postprocessing:enabled',
        'feature:shadow',
        'feature:shadow:enabled',
        'support:environment:degraded',
        'support:postprocessing:unsupported',
        'support:shadow:unsupported',
      ]),
      summary: diagnosticsSnapshot.capabilities,
    })
    expect(engine.capabilities.hasFeature('environment')).toBe(true)
    expect(engine.capabilities.hasFeature('postprocessing')).toBe(false)
    expect(engine.capabilities.hasFeature('shadow')).toBe(false)
    expect(engine.capabilities.hasFeature('support:environment:degraded')).toBe(true)
    expect(engine.capabilities.hasFeature('support:postprocessing:unsupported')).toBe(true)
    expect(engine.capabilities.hasFeature('support:shadow:unsupported')).toBe(true)
    expect(engine.environment.state).toMatchObject({
      support: {
        activeBackend: 'unknown',
        mode: 'degraded',
      },
      backgroundMapUrl: '/env/unresolved-background.hdr',
      environmentMapUrl: '/env/unresolved-environment.hdr',
      usesPmrem: false,
    })
    expect(engine.postprocessing.state.support).toMatchObject({
      activeBackend: 'unknown',
      mode: 'unsupported',
    })
    expect(engine.shadow.state.support).toMatchObject({
      activeBackend: 'unknown',
      mode: 'unsupported',
    })
    expect(engine.shadow.state).toMatchObject({
      enabled: false,
      quality: 'medium',
      bias: -0.0006,
      normalBias: 0.01,
      coverage: 40,
      maxDistance: 200,
    })
    expect(engine.diagnostics.getSnapshot()).toMatchObject({
      backend: 'unknown',
      features: expect.arrayContaining([
        'support:environment:degraded',
        'support:postprocessing:unsupported',
        'support:shadow:unsupported',
      ]),
    })
  })

  it('bridges compute task operations through the stable facade', async () => {
    const kernel = createKernelStub()
    const engine = createEngine(kernel)
    const resourceDefinition = {
      id: 'cloth-positions',
      label: 'Cloth Positions',
      kind: 'storage-buffer' as const,
      size: 4096,
    }
    const definition = {
      id: 'simulate-cloth',
      label: 'Simulate Cloth',
      backend: 'webgpu' as const,
      resourceBindings: [
        {
          resourceId: 'cloth-positions',
          access: 'read-write' as const,
          alias: 'positions',
        },
      ],
      run: vi.fn(),
    }

    expect(engine.compute.state).toEqual({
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
    expect(engine.compute.registerResource(resourceDefinition)).toBe(true)
    expect(engine.compute.registerTask(definition)).toBe(true)
    expect(engine.compute.unregisterResource('cloth-positions')).toBe(true)
    expect(engine.compute.unregisterTask('simulate-cloth')).toBe(true)
    await expect(engine.compute.runTask('simulate-cloth')).resolves.toBeUndefined()

    expect(kernel.getComputeState).toHaveBeenCalled()
    expect(kernel.registerComputeResource).toHaveBeenCalledWith(resourceDefinition)
    expect(kernel.registerComputeTask).toHaveBeenCalledWith(definition)
    expect(kernel.unregisterComputeResource).toHaveBeenCalledWith('cloth-positions')
    expect(kernel.unregisterComputeTask).toHaveBeenCalledWith('simulate-cloth')
    expect(kernel.runComputeTask).toHaveBeenCalledWith('simulate-cloth')
  })

  it('bridges tsl graph operations through the stable facade', async () => {
    const kernel = createKernelStub()
    const engine = createEngine(kernel)
    const definition = {
      id: 'toon-surface',
      label: 'Toon Surface',
      backend: 'webgpu' as const,
      activate: vi.fn(),
      deactivate: vi.fn(),
    }

    expect(engine.tsl.state).toEqual({
      activeBackend: 'webgl',
      tslSupported: false,
      registeredGraphCount: 1,
      activeGraphCount: 0,
      totalBoundObjectCount: 0,
      activeRuntimeBindingCount: 0,
      graphs: [
        {
          id: 'toon-surface',
          label: 'Toon Surface',
          backend: 'webgpu',
          status: 'idle',
          activationCount: 0,
          lastActivatedAt: null,
          lastDeactivatedAt: null,
          lastDurationMs: null,
          lastErrorMessage: null,
          boundObjectCount: 0,
          boundObjects: [],
          boundRuntimeBindingCount: 0,
          boundRuntimeBindings: [],
        },
      ],
    })
    expect(engine.tsl.registerGraph(definition)).toBe(true)
    expect(engine.tsl.unregisterGraph('toon-surface')).toBe(true)
    await expect(engine.tsl.activateGraph('toon-surface')).resolves.toBeUndefined()
    await expect(engine.tsl.deactivateGraph('toon-surface')).resolves.toBe(true)

    expect(kernel.getTSLState).toHaveBeenCalled()
    expect(kernel.registerTSLGraph).toHaveBeenCalledWith(definition)
    expect(kernel.unregisterTSLGraph).toHaveBeenCalledWith('toon-surface')
    expect(kernel.activateTSLGraph).toHaveBeenCalledWith('toon-surface')
    expect(kernel.deactivateTSLGraph).toHaveBeenCalledWith('toon-surface')
  })

  it('bridges webgpu post-fx effect operations through the stable facade', async () => {
    const kernel = createKernelStub()
    const engine = createEngine(kernel)
    const pipelineDefinition = {
      id: 'bloom-composite',
      label: 'Bloom Composite',
      kind: 'render' as const,
      stage: 'composite' as const,
    }
    const definition = {
      id: 'webgpu-bloom',
      label: 'WebGPU Bloom',
      backend: 'webgpu' as const,
      pipelineBindings: [
        {
          pipelineId: 'bloom-composite',
          stage: 'composite' as const,
          alias: 'composite',
        },
      ],
      enable: vi.fn(),
      disable: vi.fn(),
    }

    expect(engine.webgpuPostfx.state).toEqual({
      activeBackend: 'webgl',
      support: {
        activeBackend: 'webgl',
        mode: 'unsupported',
        reason:
          'WebGPUPostFXManager requires an active "webgpu" backend before WebGPU post-FX effects can be enabled.',
      },
      webgpuPostFXSupported: false,
      registeredPipelineCount: 1,
      registeredEffectCount: 1,
      enabledEffectCount: 0,
      activeBindingCount: 0,
      pipelines: [
        {
          id: 'bloom-composite',
          label: 'Bloom Composite',
          kind: 'render',
          stage: 'composite',
          activeBindingCount: 0,
          ownerEffectIds: [],
          lastAcquiredAt: null,
          lastReleasedAt: null,
          lastErrorMessage: null,
        },
      ],
      effects: [
        {
          id: 'webgpu-bloom',
          label: 'WebGPU Bloom',
          backend: 'webgpu',
          status: 'idle',
          enableCount: 0,
          lastEnabledAt: null,
          lastDisabledAt: null,
          lastDurationMs: null,
          lastErrorMessage: null,
          boundPipelineCount: 1,
          boundPipelines: [
            {
              pipelineId: 'bloom-composite',
              pipelineLabel: 'Bloom Composite',
              pipelineKind: 'render',
              stage: 'composite',
              alias: 'composite',
            },
          ],
        },
      ],
    })
    expect(engine.webgpuPostfx.registerPipeline(pipelineDefinition)).toBe(true)
    expect(engine.webgpuPostfx.registerEffect(definition)).toBe(true)
    expect(engine.webgpuPostfx.unregisterPipeline('bloom-composite')).toBe(true)
    expect(engine.webgpuPostfx.unregisterEffect('webgpu-bloom')).toBe(true)
    await expect(engine.webgpuPostfx.enableEffect('webgpu-bloom')).resolves.toBeUndefined()
    await expect(engine.webgpuPostfx.disableEffect('webgpu-bloom')).resolves.toBe(true)

    expect(kernel.getWebGPUPostFXState).toHaveBeenCalled()
    expect(kernel.registerWebGPUPostFXPipeline).toHaveBeenCalledWith(pipelineDefinition)
    expect(kernel.registerWebGPUPostFXEffect).toHaveBeenCalledWith(definition)
    expect(kernel.unregisterWebGPUPostFXPipeline).toHaveBeenCalledWith('bloom-composite')
    expect(kernel.unregisterWebGPUPostFXEffect).toHaveBeenCalledWith('webgpu-bloom')
    expect(kernel.enableWebGPUPostFXEffect).toHaveBeenCalledWith('webgpu-bloom')
    expect(kernel.disableWebGPUPostFXEffect).toHaveBeenCalledWith('webgpu-bloom')
  })

  it('bridges xr capability and session operations through the stable facade', async () => {
    const kernel = createKernelStub()
    const engine = createEngine(kernel)
    const capabilityDefinition = {
      id: 'local-floor',
      label: 'Local Floor',
      kind: 'reference-space' as const,
    }
    const definition = {
      id: 'showroom-vr',
      label: 'Showroom VR',
      mode: 'immersive-vr' as const,
      capabilityBindings: [
        {
          capabilityId: 'local-floor',
          alias: 'floorSpace',
        },
      ],
      start: vi.fn(),
      stop: vi.fn(),
    }

    expect(engine.xr.state).toEqual({
      activeBackend: 'webgl',
      support: {
        activeBackend: 'webgl',
        mode: 'unsupported',
        reason:
          'XRManager cannot start WebXR sessions because the WebXR API is not available in the current runtime.',
      },
      xrApiAvailable: false,
      xrSupported: false,
      registeredCapabilityCount: 1,
      registeredSessionCount: 1,
      activeSessionId: null,
      activeSessionMode: null,
      activeBindingCount: 0,
      activeRuntimeBindingCount: 0,
      capabilities: [
        {
          id: 'local-floor',
          label: 'Local Floor',
          kind: 'reference-space',
          activeBindingCount: 0,
          ownerSessionIds: [],
          lastAcquiredAt: null,
          lastReleasedAt: null,
          lastErrorMessage: null,
        },
      ],
      sessions: [
        {
          id: 'showroom-vr',
          label: 'Showroom VR',
          mode: 'immersive-vr',
          status: 'idle',
          startCount: 0,
          lastStartedAt: null,
          lastStoppedAt: null,
          lastDurationMs: null,
          lastErrorMessage: null,
          boundCapabilityCount: 1,
          boundCapabilities: [
            {
              capabilityId: 'local-floor',
              capabilityLabel: 'Local Floor',
              capabilityKind: 'reference-space',
              alias: 'floorSpace',
              required: true,
            },
          ],
          boundRuntimeBindingCount: 0,
          boundRuntimeBindings: [],
        },
      ],
    })
    expect(engine.xr.registerCapability(capabilityDefinition)).toBe(true)
    expect(engine.xr.registerSession(definition)).toBe(true)
    expect(engine.xr.unregisterCapability('local-floor')).toBe(true)
    expect(engine.xr.unregisterSession('showroom-vr')).toBe(true)
    await expect(engine.xr.startSession('showroom-vr')).resolves.toBeUndefined()
    await expect(engine.xr.stopSession('showroom-vr')).resolves.toBe(true)

    expect(kernel.getXRState).toHaveBeenCalled()
    expect(kernel.registerXRCapability).toHaveBeenCalledWith(capabilityDefinition)
    expect(kernel.registerXRSession).toHaveBeenCalledWith(definition)
    expect(kernel.unregisterXRCapability).toHaveBeenCalledWith('local-floor')
    expect(kernel.unregisterXRSession).toHaveBeenCalledWith('showroom-vr')
    expect(kernel.startXRSession).toHaveBeenCalledWith('showroom-vr')
    expect(kernel.stopXRSession).toHaveBeenCalledWith('showroom-vr')
  })

  it('bridges physics backend, world, and body operations through the stable facade', async () => {
    const kernel = createKernelStub()
    const engine = createEngine(kernel)
    const backendDefinition = {
      id: 'rapier-runtime',
      label: 'Rapier Runtime',
      kind: 'rigid-body' as const,
    }
    const worldDefinition = {
      id: 'default-world',
      label: 'Default World',
      backendBindings: [
        {
          backendId: 'rapier-runtime',
          alias: 'main',
        },
      ],
      start: vi.fn(),
      step: vi.fn(),
      stop: vi.fn(),
    }
    const bodyDefinition = {
      id: 'robot-body',
      worldId: 'default-world',
      objectId: 'mesh-1',
      objectName: 'robot',
      bodyType: 'dynamic' as const,
      mass: 10,
    }

    expect(engine.physics.state).toEqual({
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
          id: 'rapier-runtime',
          label: 'Rapier Runtime',
          kind: 'rigid-body',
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
          lastStartedAt: null,
          lastStoppedAt: null,
          lastSteppedAt: null,
          lastDurationMs: null,
          lastStepDeltaSeconds: null,
          lastErrorMessage: null,
          boundBackendCount: 1,
          boundBackends: [
            {
              backendId: 'rapier-runtime',
              backendLabel: 'Rapier Runtime',
              backendKind: 'rigid-body',
              alias: 'main',
              required: true,
            },
          ],
          boundRuntimeBindingCount: 0,
          boundRuntimeBindings: [],
        },
      ],
      bodies: [
        {
          id: 'robot-body',
          worldId: 'default-world',
          objectId: 'mesh-1',
          objectName: 'robot',
          bodyType: 'dynamic',
          mass: 10,
          active: false,
          runtimeBindingActive: false,
          resolvedObjectName: null,
          transform: null,
        },
      ],
    })
    expect(engine.physics.registerBackend(backendDefinition)).toBe(true)
    expect(engine.physics.registerWorld(worldDefinition)).toBe(true)
    expect(engine.physics.unregisterBackend('rapier-runtime')).toBe(true)
    expect(engine.physics.unregisterWorld('default-world')).toBe(true)
    expect(engine.physics.registerBody(bodyDefinition)).toBe(true)
    expect(engine.physics.unregisterBody('robot-body')).toBe(true)
    await expect(engine.physics.startWorld('default-world')).resolves.toBeUndefined()
    await expect(engine.physics.stepWorld('default-world', 1 / 60)).resolves.toBeUndefined()
    await expect(engine.physics.stopWorld('default-world')).resolves.toBe(true)

    expect(kernel.getPhysicsState).toHaveBeenCalled()
    expect(kernel.registerPhysicsBackend).toHaveBeenCalledWith(backendDefinition)
    expect(kernel.registerPhysicsWorld).toHaveBeenCalledWith(worldDefinition)
    expect(kernel.unregisterPhysicsBackend).toHaveBeenCalledWith('rapier-runtime')
    expect(kernel.unregisterPhysicsWorld).toHaveBeenCalledWith('default-world')
    expect(kernel.registerPhysicsBody).toHaveBeenCalledWith(bodyDefinition)
    expect(kernel.unregisterPhysicsBody).toHaveBeenCalledWith('robot-body')
    expect(kernel.startPhysicsWorld).toHaveBeenCalledWith('default-world')
    expect(kernel.stepPhysicsWorld).toHaveBeenCalledWith('default-world', 1 / 60)
    expect(kernel.stopPhysicsWorld).toHaveBeenCalledWith('default-world')
  })
})
