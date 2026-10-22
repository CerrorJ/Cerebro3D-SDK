import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { BoxGeometry, Group, Mesh, MeshStandardMaterial } from 'three'
import { EngineKernel } from '../src/core/EngineKernel'
import { CerebroError } from '../src/diagnostics/CerebroError'
import { DiagnosticsManager } from '../src/diagnostics/DiagnosticsManager'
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
        sequenceCount: 0,
        activeClips: [],
        activeTransitions: [],
        activeSequences: [],
      },
      registerObject: vi.fn(),
      unregisterObject: vi.fn(),
      listClips: vi.fn((): Array<{ name: string; duration: number; playing: boolean; paused: boolean }> => []),
      playClip: vi.fn(() => false),
      playSequence: vi.fn(() => false),
      pause: vi.fn(() => false),
      resume: vi.fn(() => false),
      stop: vi.fn(() => false),
      pauseAll: vi.fn(),
      resumeAll: vi.fn(),
      stopAll: vi.fn(),
      clear: vi.fn(),
      dispose: vi.fn(),
    },
    annotationManager: {
      state: {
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
      },
      addWorldLabel: vi.fn(() => ({
        id: 'annotation-world',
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
      addObjectLabel: vi.fn(() => ({
        id: 'annotation-object',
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
      setVisible: vi.fn(() => true),
      clearAnnotation: vi.fn(() => true),
      clearAll: vi.fn(),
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
        pendingEntryCount: 0,
        failedEntryCount: 0,
        failedTextureEntryCount: 0,
        failedModelEntryCount: 0,
        failedEnvironmentEntryCount: 0,
      })),
    },
    capabilityManager: {
      state: {
        backend: 'webgl',
        features: [
          'webgl-available',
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
          'backend:webgl',
        ],
        summary: {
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
      },
      setManagedFeatureSupport: vi.fn(),
      hasFeature: vi.fn((feature: string) =>
        feature === 'environment' ||
        feature === 'feature:environment' ||
        feature === 'feature:environment:enabled' ||
        feature === 'support:environment:native' ||
        feature === 'feature:postprocessing' ||
        feature === 'feature:postprocessing:enabled' ||
        feature === 'support:postprocessing:native' ||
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
        feature === 'support:physics:native' ||
        feature === 'backend:webgl'
      ),
      toCurrentRendererDiagnosticsState: vi.fn(function (
        this: {
          state: {
            backend: string
            features: string[]
            summary: object
          }
        },
        initialized: boolean
      ) {
        return {
          backend: this.state.backend,
          capabilities: this.state.summary,
          features: this.state.features,
          initialized,
        }
      }),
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
    computeManager: {
      state: {
        activeBackend: 'webgl',
        computeSupported: false,
        registeredResourceCount: 0,
        registeredTaskCount: 0,
        runningTaskCount: 0,
        activeBindingCount: 0,
        activeRuntimeBindingCount: 0,
        resources: [] as Array<{
          id: string
          label: string | null
          kind: 'storage-buffer' | 'storage-texture'
          size: number | null
          format: string | null
          bufferAlignment: number | null
          textureExtent: [number, number, number] | null
          activeBindingCount: number
          ownerTaskIds: string[]
          lastAcquiredAt: number | null
          lastReleasedAt: number | null
          lastErrorMessage: string | null
        }>,
        tasks: [] as Array<{
          id: string
          label: string | null
          backend: 'webgpu'
          status: 'idle' | 'running' | 'completed' | 'failed'
          runCount: number
          lastStartedAt: number | null
          lastCompletedAt: number | null
          lastDurationMs: number | null
          lastErrorMessage: string | null
          boundResourceCount: number
          boundResources: Array<{
            resourceId: string
            resourceLabel: string | null
            resourceKind: 'storage-buffer' | 'storage-texture' | null
            access: 'read' | 'write' | 'read-write'
            alias: string | null
            size: number | null
            format: string | null
            bufferAlignment: number | null
            textureExtent: [number, number, number] | null
          }>
          boundRuntimeBindingCount: number
          boundRuntimeBindings: Array<{
            id: string
            kind: 'buffer-range' | 'texture-region'
            resourceId: string
            resourceLabel: string | null
            resourceKind: 'storage-buffer' | 'storage-texture' | null
            access: 'read' | 'write' | 'read-write'
            resourceAlias: string | null
            alias: string | null
            byteOffset: number | null
            byteLength: number | null
            origin: [number, number, number] | null
            size: [number, number, number] | null
            format: string | null
            bufferAlignment: number | null
            textureExtent: [number, number, number] | null
          }>
        }>,
      },
      registerResource: vi.fn(() => false),
      registerTask: vi.fn(() => false),
      unregisterResource: vi.fn(() => false),
      unregisterTask: vi.fn(() => false),
      runTask: vi.fn(async () => undefined),
      dispose: vi.fn(),
    },
    environmentManager: {
      state: {
        backgroundColor: '#1a1a1a',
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
        usesPmrem: false,
        cachedEnvironmentCount: 0,
      },
      setBackgroundColor: vi.fn(),
      setBackgroundMapFromURL: vi.fn(async () => undefined),
      setBackgroundIntensity: vi.fn(),
      setBackgroundRotationDegrees: vi.fn(),
      clearBackground: vi.fn(),
      setEnvironmentMapFromURL: vi.fn(async () => undefined),
      setEnvironmentIntensity: vi.fn(),
      setEnvironmentRotationDegrees: vi.fn(),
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
    inspectorManager: {
      state: {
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
      },
      dispose: vi.fn(),
    },
    performanceProfiler: {
      state: {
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
      dispose: vi.fn(),
    },
    debugManager: {
      state: {
        capturedAt: 1234,
        runtimeState: {
          engineState: 'running',
          rendererInitialized: true,
          viewport: {
            width: 800,
            height: 600,
            pixelRatio: 1,
          },
        },
        backend: 'webgl',
        viewport: {
          width: 800,
          height: 600,
          pixelRatio: 1,
        },
        capability: {
          backend: 'webgl',
          features: ['webgl-available'],
          summary: {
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
        },
        diagnostics: {
          sdkVersion: 'test-sdk',
          backend: 'webgl',
          features: ['webgl-available'],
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
            environment: { enabled: true },
            postprocessing: { enabled: true },
            shadow: { enabled: false },
            webgpuPostfx: { enabled: true },
            xr: { enabled: true },
            physics: { enabled: true },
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
            totalObjects: 2,
            loadedModelCount: 1,
            loadedModelNames: ['robot'],
          },
          runtime: {
            engineState: 'running',
            rendererInitialized: true,
            viewport: {
              width: 800,
              height: 600,
              pixelRatio: 1,
            },
          },
          recentDegradations: [],
          recentEvents: [],
          recentErrors: [],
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
        assetCache: {
          totalEntryCount: 0,
          textureEntryCount: 0,
          modelEntryCount: 0,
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
          ktx2TranscoderPath: null,
          ktx2Configured: false,
          meshoptDecoderConfigured: false,
        },
        counters: {
          objects: 2,
          materials: 1,
          textures: 1,
          assetCacheEntries: 0,
          pendingAssetCacheEntries: 0,
          failedAssetCacheEntries: 0,
          recentEvents: 0,
          recentErrors: 0,
          recentDegradations: 0,
        },
      },
      dispose: vi.fn(),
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
    measurementManager: {
      state: {
        count: 1,
        measurements: [
          {
            id: 'measure-1',
            kind: 'distance',
            label: 'fixture span',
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
      },
      measureDistanceBetweenPoints: vi.fn(() => ({
        id: 'measure-points',
        kind: 'distance',
        label: 'points',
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
        id: 'measure-objects',
        kind: 'distance',
        label: 'objects',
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
      clearAll: vi.fn(),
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
    overlayManager: {
      state: {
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
      },
      addCss3DWorld: vi.fn(() => ({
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
      addCss3DObject: vi.fn(() => ({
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
      addHudItem: vi.fn(() => ({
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
      setVisible: vi.fn(() => true),
      clearOverlay: vi.fn(() => true),
      clearAll: vi.fn(),
      dispose: vi.fn(),
    },
    postProcessingManager: {
      state: {
        enabled: false,
        support: {
          activeBackend: 'webgl',
          mode: 'native',
          reason: null,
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
      },
      setEnabled: vi.fn(),
      applyPreset: vi.fn(),
      applyQualityProfile: vi.fn(),
      applyViewMode: vi.fn(),
      setPassOrder: vi.fn(),
      applyBloomStyle: vi.fn(),
      applyOutlineStyle: vi.fn(),
      setOutlineScope: vi.fn(),
      restoreBaseSemantic: vi.fn(),
      applyVisualStyle: vi.fn(),
      applyAntiAliasingStyle: vi.fn(),
      applyOutputStyle: vi.fn(),
      setResolutionStrategy: vi.fn(),
      setResolutionScale: vi.fn(),
      setToneMapping: vi.fn(),
      setToneMappingExposure: vi.fn(),
      setOutputColorSpace: vi.fn(),
      setOutlineEnabled: vi.fn(),
      setBloomEnabled: vi.fn(),
      setFxaaEnabled: vi.fn(),
      setBloomStrength: vi.fn(),
      setBloomRadius: vi.fn(),
      setBloomThreshold: vi.fn(),
      render: vi.fn(),
      dispose: vi.fn(),
    },
    webgpuPostFXManager: {
      state: {
        activeBackend: 'webgl',
        support: {
          activeBackend: 'webgl',
          mode: 'unsupported',
          reason:
            'WebGPUPostFXManager requires an active "webgpu" backend before WebGPU post-FX effects can be enabled.',
        },
        webgpuPostFXSupported: false,
        registeredPipelineCount: 0,
        registeredEffectCount: 0,
        enabledEffectCount: 0,
        activeBindingCount: 0,
        pipelines: [] as Array<{
          id: string
          label: string | null
          kind: 'compute' | 'render'
          stage: 'setup' | 'main' | 'composite'
          activeBindingCount: number
          ownerEffectIds: string[]
          lastAcquiredAt: number | null
          lastReleasedAt: number | null
          lastErrorMessage: string | null
        }>,
        effects: [] as Array<{
          id: string
          label: string | null
          backend: 'webgpu'
          status: 'idle' | 'enabling' | 'enabled' | 'failed'
          enableCount: number
          lastEnabledAt: number | null
          lastDisabledAt: number | null
          lastDurationMs: number | null
          lastErrorMessage: string | null
          boundPipelineCount: number
          boundPipelines: Array<{
            pipelineId: string
            pipelineLabel: string | null
            pipelineKind: 'compute' | 'render' | null
            stage: 'setup' | 'main' | 'composite'
            alias: string | null
          }>
        }>,
      },
      registerPipeline: vi.fn(() => false),
      registerEffect: vi.fn(() => false),
      unregisterPipeline: vi.fn(() => false),
      unregisterEffect: vi.fn(() => false),
      enableEffect: vi.fn(async () => undefined),
      disableEffect: vi.fn(async () => false),
      dispose: vi.fn(async () => undefined),
    },
    xrManager: {
      state: {
        activeBackend: 'webgl',
        support: {
          activeBackend: 'webgl',
          mode: 'unsupported',
          reason:
            'XRManager cannot start WebXR sessions because the WebXR API is not available in the current runtime.',
        },
        xrApiAvailable: false,
        xrSupported: false,
        registeredCapabilityCount: 0,
        registeredSessionCount: 0,
        activeSessionId: null,
        activeSessionMode: null,
        activeBindingCount: 0,
        activeRuntimeBindingCount: 0,
        capabilities: [] as Array<{
          id: string
          label: string | null
          kind: 'reference-space' | 'input-source' | 'hit-test' | 'anchor' | 'layer'
          activeBindingCount: number
          ownerSessionIds: string[]
          lastAcquiredAt: number | null
          lastReleasedAt: number | null
          lastErrorMessage: string | null
        }>,
        sessions: [] as Array<{
          id: string
          label: string | null
          mode: 'inline' | 'immersive-vr' | 'immersive-ar'
          status: 'idle' | 'starting' | 'active' | 'failed'
          startCount: number
          lastStartedAt: number | null
          lastStoppedAt: number | null
          lastDurationMs: number | null
          lastErrorMessage: string | null
          boundCapabilityCount: number
          boundCapabilities: Array<{
            capabilityId: string
            capabilityLabel: string | null
            capabilityKind:
              | 'reference-space'
              | 'input-source'
              | 'hit-test'
              | 'anchor'
              | 'layer'
              | null
            alias: string | null
            required: boolean
          }>
          boundRuntimeBindingCount: number
          boundRuntimeBindings: Array<{
            id: string
            kind: 'reference-space' | 'input-source' | 'hit-test' | 'anchor' | 'layer'
            capabilityId: string
            capabilityLabel: string | null
            capabilityKind:
              | 'reference-space'
              | 'input-source'
              | 'hit-test'
              | 'anchor'
              | 'layer'
              | null
            capabilityAlias: string | null
            alias: string | null
            required: boolean
            referenceSpaceType:
              | 'viewer'
              | 'local'
              | 'local-floor'
              | 'bounded-floor'
              | 'unbounded'
              | null
            handedness: 'left' | 'right' | 'none' | 'any' | null
            targetRayMode:
              | 'tracked-pointer'
              | 'gaze'
              | 'screen'
              | 'transient-pointer'
              | 'any'
              | null
            profile: string | null
            entityTypes: Array<'point' | 'plane' | 'mesh'>
            referenceSpaceBindingId: string | null
          }>
        }>,
      },
      registerCapability: vi.fn(() => false),
      registerSession: vi.fn(() => false),
      unregisterCapability: vi.fn(() => false),
      unregisterSession: vi.fn(() => false),
      startSession: vi.fn(async () => undefined),
      stopSession: vi.fn(async () => false),
      dispose: vi.fn(async () => undefined),
    },
    physicsManager: {
      state: {
        activeBackend: 'webgl',
        support: {
          activeBackend: 'webgl',
          mode: 'native',
          reason: null,
        },
        physicsSupported: true,
        registeredBackendCount: 0,
        registeredWorldCount: 0,
        registeredBodyCount: 0,
        activeWorldId: null,
        activeBindingCount: 0,
        activeRuntimeBindingCount: 0,
        backends: [] as Array<{
          id: string
          label: string | null
          kind: 'rigid-body' | 'soft-body' | 'constraint-solver'
          activeBindingCount: number
          ownerWorldIds: string[]
          lastAcquiredAt: number | null
          lastReleasedAt: number | null
          lastErrorMessage: string | null
        }>,
        worlds: [] as Array<{
          id: string
          label: string | null
          status: 'idle' | 'starting' | 'active' | 'failed'
          startCount: number
          stepCount: number
          registeredBodyCount: number
          activeBodyCount: number
          lastStartedAt: number | null
          lastStoppedAt: number | null
          lastSteppedAt: number | null
          lastDurationMs: number | null
          lastStepDeltaSeconds: number | null
          lastErrorMessage: string | null
          boundBackendCount: number
          boundBackends: Array<{
            backendId: string
            backendLabel: string | null
            backendKind: 'rigid-body' | 'soft-body' | 'constraint-solver' | null
            alias: string | null
            required: boolean
          }>
          boundRuntimeBindingCount: number
          boundRuntimeBindings: Array<{
            bodyId: string
            objectId: string
            objectName: string | null
            resolvedObjectName: string | null
            bodyType: 'static' | 'dynamic' | 'kinematic'
            mass: number | null
            transform: {
              position: [number, number, number]
              rotation: [number, number, number]
              scale: [number, number, number]
            }
          }>
        }>,
        bodies: [] as Array<{
          id: string
          worldId: string
          objectId: string
          objectName: string | null
          bodyType: 'static' | 'dynamic' | 'kinematic'
          mass: number | null
          active: boolean
          runtimeBindingActive: boolean
          resolvedObjectName: string | null
          transform: {
            position: [number, number, number]
            rotation: [number, number, number]
            scale: [number, number, number]
          } | null
        }>,
      },
      registerBackend: vi.fn(() => false),
      registerWorld: vi.fn(() => false),
      unregisterBackend: vi.fn(() => false),
      unregisterWorld: vi.fn(() => false),
      registerBody: vi.fn(() => false),
      unregisterBody: vi.fn(() => false),
      startWorld: vi.fn(async () => undefined),
      stopWorld: vi.fn(async () => false),
      stepWorld: vi.fn(async () => undefined),
      dispose: vi.fn(async () => undefined),
    },
    selectionManager: {
      current: null,
      select: vi.fn(),
      clear: vi.fn(),
    },
    shadowManager: {
      state: {
        enabled: false,
        support: {
          activeBackend: 'webgl',
          mode: 'unsupported',
          reason: 'ShadowManager is disabled by config.features.shadow.enabled.',
        },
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
        registeredTextureCount: 0,
        overrides: [] as Array<{
          objectId: string
          name: string | null
          colorMapUrl: string | null
          normalMapUrl: string | null
          roughnessMapUrl: string | null
          metalnessMapUrl: string | null
        }>,
        registeredTextures: [] as Array<{
          id: string
          kind: 'data' | 'canvas' | 'video'
          label: string | null
          width: number | null
          height: number | null
          format: number | null
          colorSpace: string | null
          sourceUrl: string | null
          createdAt: number
        }>,
      },
      applyColorMapByName: vi.fn(async () => false),
      applyColorMapById: vi.fn(async () => false),
      applyNormalMapByName: vi.fn(async () => false),
      applyNormalMapById: vi.fn(async () => false),
      applyRoughnessMapByName: vi.fn(async () => false),
      applyRoughnessMapById: vi.fn(async () => false),
      applyMetalnessMapByName: vi.fn(async () => false),
      applyMetalnessMapById: vi.fn(async () => false),
      registerDataTexture: vi.fn(),
      registerCanvasTexture: vi.fn(),
      registerVideoTexture: vi.fn(),
      clearRegisteredTexture: vi.fn(() => false),
      clearRegisteredTextures: vi.fn(),
      clearChannelByName: vi.fn(() => false),
      clearChannelById: vi.fn(() => false),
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
    tslManager: {
      state: {
        activeBackend: 'webgl',
        tslSupported: false,
        registeredGraphCount: 0,
        activeGraphCount: 0,
        totalBoundObjectCount: 0,
        activeRuntimeBindingCount: 0,
        graphs: [] as Array<{
          id: string
          label: string | null
          backend: 'webgpu'
          status: 'idle' | 'activating' | 'active' | 'failed'
          activationCount: number
          lastActivatedAt: number | null
          lastDeactivatedAt: number | null
          lastDurationMs: number | null
          lastErrorMessage: string | null
          boundObjectCount: number
          boundObjects: Array<{
            objectId: string
            objectName: string | null
            resolvedObjectName: string | null
            transform: {
              position: [number, number, number]
              rotation: [number, number, number]
              scale: [number, number, number]
            }
          }>
          boundRuntimeBindingCount: number
          boundRuntimeBindings: Array<{
            id: string
            objectId: string
            objectName: string | null
            resolvedObjectName: string | null
            alias: string | null
            transform: {
              position: [number, number, number]
              rotation: [number, number, number]
              scale: [number, number, number]
            }
          }>
        }>,
      },
      registerGraph: vi.fn(() => false),
      unregisterGraph: vi.fn(() => false),
      activateGraph: vi.fn(async () => undefined),
      deactivateGraph: vi.fn(async () => false),
      dispose: vi.fn(async () => undefined),
    },
    renderLoopManager: { dispose: vi.fn() },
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

function createCapabilityManagerBoundaryStub(
  initialState: {
    backend: 'webgl' | 'webgpu' | 'unknown'
    features: string[]
    summary: {
      requestedBackend: 'auto' | 'webgl' | 'webgpu'
      resolvedBackend: 'webgl' | 'webgpu' | 'unknown'
      selectionMode: 'explicit' | 'auto-default' | 'auto-fallback' | null
      selectionReason:
        | 'explicit-webgl'
        | 'explicit-webgpu'
        | 'auto-prefer-webgl-stable-default'
        | 'auto-fallback-webgpu-when-webgl-unavailable'
        | 'auto-fallback-webgpu-when-webgl-init-failed'
        | 'auto-fallback-webgl-when-webgpu-init-failed'
        | null
      webgl: boolean | null
      webgpu: boolean | null
      webgl2: boolean | null
      antialias: boolean | null
      precision: 'highp' | 'mediump' | 'lowp' | null
      fallbackApplied: boolean
      fallbackReason: string | null
    }
  }
) {
  const managedSupportStates = new Map<string, { mode: 'native' | 'degraded' | 'unsupported' }>()
  const state = {
    ...initialState,
    features: [...initialState.features],
    summary: { ...initialState.summary },
  }

  const recomputeFeatures = () => {
    const nonSupportFeatures = state.features.filter((feature) => !feature.startsWith('support:'))
    const supportFeatures = [...managedSupportStates.entries()].map(
      ([featureName, support]) => `support:${featureName}:${support.mode}`
    )
    state.features = [...new Set([...nonSupportFeatures, ...supportFeatures])]
  }

  return {
    state,
    setManagedFeatureSupport: vi.fn(
      (
        featureName:
          | 'environment'
          | 'postprocessing'
          | 'shadow'
          | 'webgpuPostfx'
          | 'xr'
          | 'physics',
        supportState: {
          activeBackend: 'webgl' | 'webgpu' | 'unknown'
          mode: 'native' | 'degraded' | 'unsupported'
          reason: string | null
        }
      ) => {
        managedSupportStates.set(featureName, { mode: supportState.mode })
        recomputeFeatures()
      }
    ),
    hasFeature: vi.fn((feature: string) => {
      if (feature === 'environment') {
        return managedSupportStates.get('environment')?.mode !== 'unsupported'
      }

      if (feature === 'postprocessing') {
        return managedSupportStates.get('postprocessing')?.mode !== 'unsupported'
      }

      if (feature === 'shadow') {
        return managedSupportStates.get('shadow')?.mode !== 'unsupported'
      }

      if (feature === 'webgpuPostfx') {
        return managedSupportStates.get('webgpuPostfx')?.mode !== 'unsupported'
      }

      if (feature === 'xr') {
        return managedSupportStates.get('xr')?.mode !== 'unsupported'
      }

      if (feature === 'physics') {
        return managedSupportStates.get('physics')?.mode !== 'unsupported'
      }

      return state.features.includes(feature)
    }),
    toCurrentRendererDiagnosticsState: vi.fn((initialized: boolean) => ({
      backend: state.backend,
      capabilities: { ...state.summary },
      features: [...state.features],
      initialized,
    })),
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

  it('blocks runtime calls and late model integration throughout a shared asynchronous disposal', async () => {
    const modules = createMockModules()
    mockCreateEngineModules.mockReturnValue(modules)
    let releaseDispose!: () => void
    let resolveModel!: (model: Group) => void
    const cleanup = vi.fn(() => new Promise<void>((resolve) => { releaseDispose = resolve }))
    modules.modelLoaderManager.loadFromURL.mockImplementation(() => new Promise((resolve) => {
      resolveModel = resolve
    }))
    mockRegisterEngineLifecycle.mockImplementation((lifecycle: LifecycleManager) => {
      lifecycle.register('async cleanup', { init: () => undefined, dispose: cleanup })
    })
    const container = { innerHTML: 'host content' } as HTMLElement
    const kernel = await EngineKernel.create(container)
    const load = kernel.loadModelFromURL('/pending.glb')
    const firstDispose = kernel.dispose()
    const secondDispose = kernel.dispose()
    expect(kernel.state).toBe('disposing')
    expect(modules.renderLoopManager.dispose).toHaveBeenCalledTimes(1)
    expect(() => kernel.resize()).toThrow(/disposing/)
    await expect(EngineKernel.create(container)).rejects.toMatchObject({
      payload: { code: CORE_ERROR_CODES.ENGINE_INVALID_STATE },
    })
    await Promise.resolve()
    const model = new Group()
    resolveModel(model)
    await load
    expect(modules.objectManager.add).not.toHaveBeenCalled()
    expect(modules.modelLoaderManager.releaseLoadedModel).toHaveBeenCalledWith(model)
    releaseDispose()
    await Promise.all([firstDispose, secondDispose])
    expect(cleanup).toHaveBeenCalledTimes(1)
    expect(kernel.state).toBe('disposed')
    expect(container.innerHTML).toBe('host content')
    const remounted = await EngineKernel.create(container)
    const remountDispose = remounted.dispose()
    await Promise.resolve()
    releaseDispose()
    await remountDispose
  })

  it('invalidates pending URL and local loads when clearModels is called on an empty scene', async () => {
    const modules = createMockModules()
    let resolveURL!: (model: Group) => void
    let resolveFile!: (model: Group) => void
    modules.modelLoaderManager.loadFromURL.mockImplementation(() => new Promise((resolve) => {
      resolveURL = resolve
    }))
    modules.modelLoaderManager.loadFromFile.mockImplementation(() => new Promise((resolve) => {
      resolveFile = resolve
    }))
    mockCreateEngineModules.mockReturnValue(modules)
    const kernel = await EngineKernel.create({} as HTMLElement)
    const pendingURL = kernel.loadModelFromURL('/pending.glb')
    const pendingFile = kernel.loadLocalModel({ name: 'local.glb' } as File)
    kernel.clearModels()
    resolveURL(new Group())
    resolveFile(new Group())
    await Promise.all([pendingURL, pendingFile])
    expect(modules.objectManager.add).not.toHaveBeenCalled()
    expect(modules.modelLoaderManager.releaseLoadedModel).toHaveBeenCalledTimes(2)
    await kernel.dispose()
  })

  it('releases every model and invokes lifecycle disposal even if one cleanup fails', async () => {
    const modules = createMockModules()
    const models = [new Group(), new Group()]
    modules.modelLoaderManager.loadFromURL.mockResolvedValueOnce(models[0]).mockResolvedValueOnce(models[1])
    mockCreateEngineModules.mockReturnValue(modules)
    const cleanup = vi.fn()
    mockRegisterEngineLifecycle.mockImplementation((lifecycle: LifecycleManager) => {
      lifecycle.register('dispose only manager', { dispose: cleanup })
    })
    const kernel = await EngineKernel.create({} as HTMLElement)
    await kernel.loadModelFromURL('/one.glb')
    await kernel.loadModelFromURL('/two.glb')
    modules.objectManager.disposeObject.mockImplementationOnce(() => { throw new Error('geometry listener failed') })
    await expect(kernel.dispose()).rejects.toMatchObject({
      payload: { code: CORE_ERROR_CODES.ENGINE_DISPOSE_FAILED },
    })
    expect(modules.objectManager.disposeObject).toHaveBeenCalledTimes(2)
    expect(modules.modelLoaderManager.releaseLoadedModel).toHaveBeenCalledTimes(2)
    expect(cleanup).toHaveBeenCalledTimes(1)
    expect(kernel.state).toBe('disposed')
  })

  it('does not register an object cleared synchronously by a sceneGraphChanged listener', async () => {
    const modules = createMockModules()
    const model = new Group()
    modules.modelLoaderManager.loadFromURL.mockResolvedValue(model)
    mockCreateEngineModules.mockReturnValue(modules)
    const kernel = await EngineKernel.create({} as HTMLElement)
    modules.objectManager.add.mockImplementation(() => kernel.clearModels())
    await kernel.loadModelFromURL('/clear-during-add.glb')
    expect(modules.animationManager.registerObject).not.toHaveBeenCalled()
    expect(modules.modelLoaderManager.releaseLoadedModel).toHaveBeenCalledTimes(1)
    expect(kernel.getSceneSummary().loadedModelCount).toBe(0)
    await kernel.dispose()
  })

  it('rolls back and releases a model if integration fails after attaching it', async () => {
    const modules = createMockModules()
    const model = new Group()
    modules.modelLoaderManager.loadFromURL.mockResolvedValue(model)
    modules.animationManager.registerObject.mockImplementation(() => { throw new Error('invalid animation') })
    mockCreateEngineModules.mockReturnValue(modules)
    const kernel = await EngineKernel.create({} as HTMLElement)
    await expect(kernel.loadModelFromURL('/bad.glb')).rejects.toThrow('invalid animation')
    expect(modules.objectManager.disposeObject).toHaveBeenCalledWith(model)
    expect(modules.modelLoaderManager.releaseLoadedModel).toHaveBeenCalledTimes(1)
    expect(kernel.getSceneSummary().loadedModelCount).toBe(0)
    await kernel.dispose()
  })

  it('disposes after a render resource loss event and preserves host DOM over 100 remounts', async () => {
    const container = { innerHTML: 'application toolbar' } as HTMLElement
    let eventBus!: import('../src/events/EventBus').EventBus
    mockCreateEngineModules.mockImplementation((context) => {
      eventBus = context.eventBus
      return createMockModules()
    })
    const cleanup = vi.fn()
    mockRegisterEngineLifecycle.mockImplementation((lifecycle: LifecycleManager) => {
      lifecycle.register('constructor-owned resources', { dispose: cleanup })
    })
    for (let iteration = 0; iteration < 100; iteration += 1) {
      const kernel = await EngineKernel.create(container)
      eventBus.emit('renderContextLost', { backend: 'webgl', message: 'test loss' })
      expect(kernel.state).toBe('disposing')
      await kernel.dispose()
      expect(kernel.state).toBe('disposed')
      expect(container.innerHTML).toBe('application toolbar')
    }
    expect(cleanup).toHaveBeenCalledTimes(100)
  })

  it('rejects duplicate mounts during asynchronous initialization and releases failed reservations', async () => {
    let releaseInit!: () => void
    mockRegisterEngineLifecycle.mockImplementation((lifecycle: LifecycleManager) => {
      lifecycle.register('initialization', {
        init: () => new Promise<void>((resolve) => { releaseInit = resolve }),
        dispose: () => undefined,
      })
    })
    const container = {} as HTMLElement
    const initializing = EngineKernel.create(container)
    await Promise.resolve()
    await expect(EngineKernel.create(container)).rejects.toMatchObject({
      payload: { code: CORE_ERROR_CODES.ENGINE_INVALID_STATE },
    })
    releaseInit()
    const kernel = await initializing
    await kernel.dispose()
    mockCreateEngineModules.mockImplementationOnce(() => { throw new Error('constructor failure') })
    await expect(EngineKernel.create(container)).rejects.toThrow('constructor failure')
    const retry = EngineKernel.create(container)
    await Promise.resolve()
    releaseInit()
    await (await retry).dispose()
  })

  it('automatically disposes a running engine after the render loop fails', async () => {
    let eventBus!: import('../src/events/EventBus').EventBus
    mockCreateEngineModules.mockImplementation((context) => {
      eventBus = context.eventBus
      return createMockModules()
    })
    const cleanup = vi.fn()
    mockRegisterEngineLifecycle.mockImplementation((lifecycle: LifecycleManager) => {
      lifecycle.register('runtime resources', { dispose: cleanup })
    })
    const kernel = await EngineKernel.create({} as HTMLElement)
    const failed = vi.fn()
    kernel.on('renderLoopFailed', failed)
    eventBus.emit('renderLoopFailed', { message: 'render failure' })
    expect(kernel.state).toBe('disposing')
    expect(() => kernel.resize()).toThrow('disposing')
    await kernel.dispose()
    expect(kernel.state).toBe('disposed')
    expect(cleanup).toHaveBeenCalledTimes(1)
    expect(failed).toHaveBeenCalledExactlyOnceWith({ message: 'render failure' })
  })

  it('rejects create when the initial frame fails during the start phase', async () => {
    let eventBus!: import('../src/events/EventBus').EventBus
    mockCreateEngineModules.mockImplementation((context) => {
      eventBus = context.eventBus
      return createMockModules()
    })
    const cleanup = vi.fn()
    mockRegisterEngineLifecycle.mockImplementation((lifecycle: LifecycleManager) => {
      lifecycle.register('render loop', {
        start: () => eventBus.emit('renderLoopFailed', { message: 'first frame failure' }),
        dispose: cleanup,
      })
    })
    await expect(EngineKernel.create({} as HTMLElement)).rejects.toMatchObject({
      payload: { code: CORE_ERROR_CODES.ENGINE_INIT_FAILED, message: expect.stringContaining('first frame failure') },
    })
    expect(cleanup).toHaveBeenCalledTimes(1)
  })

  it('cleans up and rejects initialization if rendering resources are lost before create resolves', async () => {
    const container = { innerHTML: 'host' } as HTMLElement
    let eventBus!: import('../src/events/EventBus').EventBus
    const cleanup = vi.fn()
    mockCreateEngineModules.mockImplementation((context) => {
      eventBus = context.eventBus
      return createMockModules()
    })
    mockRegisterEngineLifecycle.mockImplementation((lifecycle: LifecycleManager) => {
      lifecycle.register('loses context', {
        init: () => eventBus.emit('renderContextLost', { backend: 'webgpu', message: 'device reset during init' }),
        dispose: cleanup,
      })
    })
    await expect(EngineKernel.create(container)).rejects.toMatchObject({
      payload: { code: CORE_ERROR_CODES.ENGINE_INIT_FAILED },
    })
    expect(cleanup).toHaveBeenCalledTimes(1)
    expect(container.innerHTML).toBe('host')
    mockRegisterEngineLifecycle.mockImplementation(() => undefined)
    await (await EngineKernel.create(container)).dispose()
  })

  it('does not recursively clear or double-release when a cleanup event calls clearModels again', async () => {
    const modules = createMockModules()
    const model = new Group()
    modules.modelLoaderManager.loadFromURL.mockResolvedValue(model)
    mockCreateEngineModules.mockReturnValue(modules)
    const kernel = await EngineKernel.create({} as HTMLElement)
    await kernel.loadModelFromURL('/model.glb')
    modules.selectionManager.clear.mockImplementation(() => kernel.clearModels())
    kernel.clearModels()
    expect(modules.modelLoaderManager.releaseLoadedModel).toHaveBeenCalledTimes(1)
    expect(modules.objectManager.disposeObject).toHaveBeenCalledTimes(1)
    modules.selectionManager.clear.mockReset()
    await kernel.dispose()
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
    expect(container.innerHTML).toBe('booting')
  })

  it('records cleanup fallback errors without classifying them as recovered runtime failures', async () => {
    let capturedDiagnosticsManager: DiagnosticsManager | null = null
    const initCause = new Error('init failed')
    const cleanupCause = new Error('cleanup failed')
    const container = { innerHTML: 'booting' } as HTMLElement

    mockCreateEngineModules.mockImplementation((context) => {
      capturedDiagnosticsManager = context.diagnosticsManager
      return createMockModules()
    })
    mockRegisterEngineLifecycle.mockImplementation(
      (lifecycleManager: LifecycleManager) => {
        lifecycleManager.register('failingModule', {
          register: async () => undefined,
          init: async () => {
            throw initCause
          },
          dispose: async () => {
            throw cleanupCause
          },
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

    expect(capturedDiagnosticsManager).not.toBeNull()

    const snapshot = capturedDiagnosticsManager!.getSnapshot()
    const cleanupError = snapshot.recentErrors.find(
      (error: { code: string }) => error.code === CORE_ERROR_CODES.ENGINE_CLEANUP_FAILED
    )

    expect(cleanupError).toMatchObject({
      code: CORE_ERROR_CODES.ENGINE_CLEANUP_FAILED,
      level: 'error',
      module: 'EngineKernel',
      phase: 'dispose',
      action: 'safeCleanupAfterInitializationFailure',
      fallbackApplied: true,
      fallbackTarget: 'eventBus.clear',
    })
    expect(cleanupError?.cause).toBeInstanceOf(Error)
    expect(cleanupError).not.toHaveProperty('recovered')
    expect(cleanupError).not.toHaveProperty('recoveredBy')
    expect(cleanupError).not.toHaveProperty('recoveryReason')
    expect(container.innerHTML).toBe('booting')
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

  it('serializes integrated scene models through a stable json snapshot', async () => {
    const container = { innerHTML: 'active' } as HTMLElement
    const modules = createMockModules()
    const sceneRoot = new Group()
    const model = new Group()
    model.name = 'robot'
    model.position.set(1, 2, 3)
    model.userData = {
      role: 'fixture',
      ignored: () => undefined,
    }
    const material = new MeshStandardMaterial({
      color: '#336699',
      wireframe: true,
    })
    const mesh = new Mesh(new BoxGeometry(), material)
    mesh.name = 'body'
    model.add(mesh)

    ;(modules.sceneManager as unknown as { sceneGraph: Group }).sceneGraph = sceneRoot
    modules.objectManager.add = vi.fn((object) => sceneRoot.add(object))
    modules.objectManager.disposeObject = vi.fn((object) => object.removeFromParent())
    mockCreateEngineModules.mockImplementation(() => ({
      ...modules,
      modelLoaderManager: {
        ...modules.modelLoaderManager,
        loadFromURL: vi.fn(async () => model),
      },
    }))

    const kernel = await EngineKernel.create(container)
    await kernel.loadModelFromURL('/models/robot.glb')

    const snapshot = kernel.serializeScene()

    expect(snapshot).toMatchObject({
      schemaVersion: 1,
      summary: {
        rootChildren: 1,
        loadedModelCount: 1,
        loadedModelNames: ['robot'],
      },
      platformState: {
        measurements: {
          count: 1,
        },
        annotations: {
          count: 1,
          visibleCount: 1,
        },
        overlays: {
          count: 2,
          css3dCount: 1,
          hudCount: 1,
        },
        textures: {
          activeOverrideCount: 0,
          registeredTextureCount: 0,
        },
        assetCache: {
          totalEntryCount: 0,
          failedEntryCount: 0,
        },
        assetPipeline: {
          supportedModelExtensions: ['gltf', 'glb', 'fbx', 'obj', 'stl', 'ply', 'dae', '3mf', 'vtk'],
          dracoPath: '/draco/gltf/',
          ktx2Configured: false,
          meshoptDecoderConfigured: false,
        },
        inspector: {
          objectCount: 2,
          materialCount: 1,
          textureCount: 1,
        },
        performance: {
          frameCount: 120,
          renderInfo: {
            calls: 12,
          },
        },
      },
      objects: [
        {
          id: model.uuid,
          name: 'robot',
          type: 'Group',
          loadedModelRoot: true,
          transform: {
            position: [1, 2, 3],
          },
          userData: {
            role: 'fixture',
          },
          children: [
            {
              id: mesh.uuid,
              name: 'body',
              type: 'Mesh',
              geometry: {
                type: 'BoxGeometry',
                attributeNames: expect.arrayContaining(['normal', 'position', 'uv']),
              },
              materials: [
                {
                  type: 'MeshStandardMaterial',
                  color: '#336699',
                  wireframe: true,
                },
              ],
            },
          ],
        },
      ],
    })
    expect(JSON.stringify(snapshot)).not.toContain('ignored')
    expect(JSON.stringify(snapshot)).not.toContain('geometry":{"uuid"')
  })

  it('exports scene snapshots as json artifacts through the exporter manager', async () => {
    const container = { innerHTML: 'active' } as HTMLElement
    const modules = createMockModules()
    const sceneRoot = new Group()
    const model = new Group()
    model.name = 'robot'
    sceneRoot.add(model)

    ;(modules.sceneManager as unknown as { sceneGraph: Group }).sceneGraph = sceneRoot
    mockCreateEngineModules.mockImplementation(() => modules)

    const kernel = await EngineKernel.create(container)

    expect(kernel.getExporterState()).toEqual({
      supportedKinds: ['scene-json'],
      lastExport: null,
    })
    expect(kernel.supportsExport('scene-json')).toBe(true)

    const artifact = kernel.exportSceneJson({
      filename: 'robot.scene.json',
      pretty: false,
      createdAt: 456,
    })

    expect(artifact).toMatchObject({
      kind: 'scene-json',
      filename: 'robot.scene.json',
      mimeType: 'application/vnd.cerebro3d.scene+json',
      createdAt: 456,
    })
    expect(JSON.parse(artifact.text)).toMatchObject({
      schemaVersion: 1,
      sdkVersion: '1.0.0-alpha.0',
      summary: {
        rootChildren: 1,
        totalObjects: 2,
        loadedModelCount: 0,
        loadedModelNames: [],
      },
      platformState: {
        measurements: {
          count: 1,
        },
        annotations: {
          count: 1,
        },
        overlays: {
          count: 2,
        },
        textures: {
          cachedTextureCount: 0,
        },
        assetCache: {
          totalEntryCount: 0,
        },
        assetPipeline: {
          supportedModelExtensions: ['gltf', 'glb', 'fbx', 'obj', 'stl', 'ply', 'dae', '3mf', 'vtk'],
          ktx2Configured: false,
          meshoptDecoderConfigured: false,
        },
      },
      objects: [
        {
          id: model.uuid,
          name: 'robot',
        },
      ],
    })
    expect(kernel.getExporterState().lastExport).toMatchObject({
      kind: 'scene-json',
      filename: 'robot.scene.json',
      byteLength: artifact.bytes.byteLength,
      createdAt: 456,
    })
  })

  it('drops late model loads after dispose instead of integrating them back into the scene', async () => {
    const container = { innerHTML: 'active' } as HTMLElement
    const modules = createMockModules()
    let resolveModel: ((model: object) => void) | null = null
    const model = {
      name: 'robot',
      children: [],
      visible: true,
      type: 'Group',
      traverse: vi.fn(),
      removeFromParent: vi.fn(),
      userData: {
        __cerebroModelCacheUrl: '/models/robot.glb',
      },
    }

    mockCreateEngineModules.mockImplementation(() => ({
      ...modules,
      modelLoaderManager: {
        ...modules.modelLoaderManager,
        loadFromURL: vi.fn(
          () =>
            new Promise<object>((resolve) => {
              resolveModel = resolve
            })
        ),
      },
    }))

    const kernel = await EngineKernel.create(container)
    const pendingLoad = kernel.loadModelFromURL('/models/robot.glb')

    await Promise.resolve()
    await kernel.dispose()
    expect(resolveModel).not.toBeNull()
    resolveModel!(model)
    await pendingLoad

    expect(modules.objectManager.add).not.toHaveBeenCalled()
    expect(modules.animationManager.registerObject).not.toHaveBeenCalled()
    expect(modules.modelLoaderManager.releaseLoadedModel).toHaveBeenCalledWith(model)
    expect(modules.objectManager.disposeObject).toHaveBeenCalledWith(model)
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

  it('selects scene objects by name through the selection manager', async () => {
    const container = { innerHTML: 'active' } as HTMLElement
    const modules = createMockModules()
    const selectedObject = {
      name: 'robot',
      uuid: 'mesh-1',
      type: 'Mesh',
      position: { x: 1, y: 2, z: 3 },
    }

    modules.objectManager.findByName = vi.fn(() => selectedObject as never)
    mockCreateEngineModules.mockImplementation(() => modules)

    const kernel = await EngineKernel.create(container)

    expect(kernel.selectSceneObjectByName('robot')).toBe(true)
    expect(modules.selectionManager.select).toHaveBeenCalledWith({
      objectId: 'mesh-1',
      name: 'robot',
      type: 'Mesh',
      point: [1, 2, 3],
      distance: 0,
      clientX: 0,
      clientY: 0,
    })
  })

  it('returns false when selecting a missing scene object by name', async () => {
    const container = { innerHTML: 'active' } as HTMLElement
    const modules = createMockModules()

    modules.objectManager.findByName = vi.fn(() => null)
    mockCreateEngineModules.mockImplementation(() => modules)

    const kernel = await EngineKernel.create(container)

    expect(kernel.selectSceneObjectByName('missing')).toBe(false)
    expect(modules.selectionManager.select).not.toHaveBeenCalled()
  })

  it('bridges environment background and environment-map operations through the environment manager', async () => {
    const container = { innerHTML: 'active' } as HTMLElement
    const modules = createMockModules()
    mockCreateEngineModules.mockImplementation(() => modules)

    const kernel = await EngineKernel.create(container)

    expect(kernel.getEnvironmentState()).toMatchObject({
      backgroundColor: '#1a1a1a',
      environmentMapUrl: null,
      backgroundIntensity: 1,
      environmentIntensity: 1,
    })

    kernel.setBackgroundColor('#224466')
    await kernel.setBackgroundMapFromURL('/env/studio.hdr')
    kernel.setBackgroundIntensity(1.8)
    kernel.setBackgroundRotationDegrees(30)
    kernel.clearBackground()
    await kernel.setEnvironmentMapFromURL('/env/studio.hdr')
    kernel.setEnvironmentIntensity(2.2)
    kernel.setEnvironmentRotationDegrees(-45)
    kernel.clearEnvironment()

    expect(modules.environmentManager.setBackgroundColor).toHaveBeenCalledWith('#224466')
    expect(modules.environmentManager.setBackgroundMapFromURL).toHaveBeenCalledWith(
      '/env/studio.hdr'
    )
    expect(modules.environmentManager.setBackgroundIntensity).toHaveBeenCalledWith(1.8)
    expect(modules.environmentManager.setBackgroundRotationDegrees).toHaveBeenCalledWith(30)
    expect(modules.environmentManager.clearBackground).toHaveBeenCalled()
    expect(modules.environmentManager.setEnvironmentMapFromURL).toHaveBeenCalledWith(
      '/env/studio.hdr'
    )
    expect(modules.environmentManager.setEnvironmentIntensity).toHaveBeenCalledWith(2.2)
    expect(modules.environmentManager.setEnvironmentRotationDegrees).toHaveBeenCalledWith(-45)
    expect(modules.environmentManager.clearEnvironment).toHaveBeenCalled()
  })

  it('reads capability state and feature switches from the capability manager boundary', async () => {
    const container = { innerHTML: 'active' } as HTMLElement
    const modules = createMockModules()
    mockCreateEngineModules.mockImplementation(() => modules)

    const kernel = await EngineKernel.create(container)
    const diagnosticsSnapshot = kernel.getDiagnosticsSnapshot()

    expect(kernel.getCapabilityState()).toEqual(modules.capabilityManager.state)
    expect(kernel.hasFeature('environment')).toBe(true)
    expect(kernel.hasFeature('shadow')).toBe(false)
    expect(diagnosticsSnapshot.features).toEqual(
      expect.arrayContaining([
        'feature:environment',
        'support:environment:native',
        'feature:postprocessing',
        'support:postprocessing:native',
        'feature:shadow:disabled',
        'support:shadow:unsupported',
        'feature:webgpuPostfx',
        'support:webgpuPostfx:unsupported',
        'feature:physics',
        'support:physics:native',
      ])
    )
    expect(modules.capabilityManager.setManagedFeatureSupport).toHaveBeenCalledWith(
      'environment',
      modules.environmentManager.state.support
    )
    expect(modules.capabilityManager.setManagedFeatureSupport).toHaveBeenCalledWith(
      'postprocessing',
      modules.postProcessingManager.state.support
    )
    expect(modules.capabilityManager.setManagedFeatureSupport).toHaveBeenCalledWith(
      'shadow',
      modules.shadowManager.state.support
    )
    expect(modules.capabilityManager.setManagedFeatureSupport).toHaveBeenCalledWith(
      'webgpuPostfx',
      modules.webgpuPostFXManager.state.support
    )
    expect(modules.capabilityManager.setManagedFeatureSupport).toHaveBeenCalledWith(
      'physics',
      modules.physicsManager.state.support
    )
    expect(modules.capabilityManager.hasFeature).toHaveBeenNthCalledWith(1, 'environment')
    expect(modules.capabilityManager.hasFeature).toHaveBeenNthCalledWith(2, 'shadow')
  })

  it('keeps webgpu support tokens aligned across capability state and diagnostics snapshots', async () => {
    const container = { innerHTML: 'active' } as HTMLElement
    const modules = createMockModules()
    modules.capabilityManager = createCapabilityManagerBoundaryStub({
      backend: 'webgpu',
      features: [
        'feature:environment',
        'feature:environment:enabled',
        'feature:postprocessing',
        'feature:postprocessing:enabled',
        'feature:shadow',
        'feature:shadow:enabled',
        'feature:webgpuPostfx',
        'feature:webgpuPostfx:enabled',
        'backend:webgpu',
        'webgpu-async-init',
      ],
      summary: {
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
    }) as never
    ;(modules.environmentManager.state as { support: unknown }).support = {
      activeBackend: 'webgpu',
      mode: 'degraded',
      reason:
        'EnvironmentManager falls back to direct equirectangular environment textures on the WebGPU backend because PMREM generation is not available in the current phase.',
    }
    ;(modules.postProcessingManager.state as { support: unknown }).support = {
      activeBackend: 'webgpu',
      mode: 'degraded',
      reason:
        'PostProcessingManager currently supports only output controls and resolution state on the WebGPU backend; composer-based bloom, outline and FXAA passes remain disabled.',
    }
    ;(modules.shadowManager.state as { support: unknown }).support = {
      activeBackend: 'webgpu',
      mode: 'native',
      reason: null,
    }
    ;(modules.webgpuPostFXManager.state as { support: unknown }).support = {
      activeBackend: 'webgpu',
      mode: 'native',
      reason: null,
    }
    ;(modules.webgpuPostFXManager.state as { webgpuPostFXSupported: boolean }).webgpuPostFXSupported =
      true
    mockCreateEngineModules.mockImplementation(() => modules)

    const kernel = await EngineKernel.create(container)
    const capabilityState = kernel.getCapabilityState()
    const diagnosticsSnapshot = kernel.getDiagnosticsSnapshot()

    expect(capabilityState.backend).toBe('webgpu')
    expect(capabilityState.features).toEqual(
      expect.arrayContaining([
        'feature:environment',
        'feature:postprocessing',
        'feature:shadow',
        'feature:webgpuPostfx',
        'support:environment:degraded',
        'support:postprocessing:degraded',
        'support:shadow:native',
        'support:webgpuPostfx:native',
        'support:xr:unsupported',
        'support:physics:native',
        'backend:webgpu',
      ])
    )
    expect(kernel.hasFeature('environment')).toBe(true)
    expect(kernel.hasFeature('postprocessing')).toBe(true)
    expect(kernel.hasFeature('shadow')).toBe(true)
    expect(kernel.hasFeature('webgpuPostfx')).toBe(true)
    expect(kernel.hasFeature('physics')).toBe(true)
    expect(kernel.hasFeature('support:environment:degraded')).toBe(true)
    expect(kernel.hasFeature('support:postprocessing:degraded')).toBe(true)
    expect(kernel.hasFeature('support:shadow:native')).toBe(true)
    expect(kernel.hasFeature('support:webgpuPostfx:native')).toBe(true)
    expect(diagnosticsSnapshot.backend).toBe('webgpu')
    expect(diagnosticsSnapshot.features).toEqual(
      expect.arrayContaining([
        'support:environment:degraded',
        'support:postprocessing:degraded',
        'support:shadow:native',
        'support:webgpuPostfx:native',
        'support:physics:native',
      ])
    )
    expect(modules.capabilityManager.setManagedFeatureSupport).toHaveBeenCalledWith(
      'environment',
      modules.environmentManager.state.support
    )
    expect(modules.capabilityManager.setManagedFeatureSupport).toHaveBeenCalledWith(
      'postprocessing',
      modules.postProcessingManager.state.support
    )
    expect(modules.capabilityManager.setManagedFeatureSupport).toHaveBeenCalledWith(
      'shadow',
      modules.shadowManager.state.support
    )
    expect(modules.capabilityManager.setManagedFeatureSupport).toHaveBeenCalledWith(
      'webgpuPostfx',
      modules.webgpuPostFXManager.state.support
    )
    expect(modules.capabilityManager.setManagedFeatureSupport).toHaveBeenCalledWith(
      'physics',
      modules.physicsManager.state.support
    )
  })

  it('surfaces secondary init-failure fallback semantics through capability state and diagnostics', async () => {
    const container = { innerHTML: 'active' } as HTMLElement
    const modules = createMockModules()
    modules.capabilityManager = createCapabilityManagerBoundaryStub({
      backend: 'webgpu',
      features: [
        'feature:environment',
        'feature:environment:enabled',
        'feature:postprocessing',
        'feature:postprocessing:enabled',
        'feature:shadow',
        'feature:shadow:enabled',
        'backend:webgpu',
        'webgpu-async-init',
      ],
      summary: {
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
    }) as never
    ;(modules.environmentManager.state as { support: unknown }).support = {
      activeBackend: 'webgpu',
      mode: 'degraded',
      reason:
        'EnvironmentManager falls back to direct equirectangular environment textures on the WebGPU backend because PMREM generation is not available in the current phase.',
    }
    ;(modules.postProcessingManager.state as { support: unknown }).support = {
      activeBackend: 'webgpu',
      mode: 'degraded',
      reason:
        'PostProcessingManager currently supports only output controls and resolution state on the WebGPU backend; composer-based bloom, outline and FXAA passes remain disabled.',
    }
    ;(modules.shadowManager.state as { support: unknown }).support = {
      activeBackend: 'webgpu',
      mode: 'native',
      reason: null,
    }
    mockCreateEngineModules.mockImplementation(() => modules)

    const kernel = await EngineKernel.create(container)
    const capabilityState = kernel.getCapabilityState()
    const diagnosticsSnapshot = kernel.getDiagnosticsSnapshot()

    expect(capabilityState.summary).toMatchObject({
      requestedBackend: 'auto',
      resolvedBackend: 'webgpu',
      selectionMode: 'auto-fallback',
      selectionReason: 'auto-fallback-webgpu-when-webgl-init-failed',
      fallbackApplied: true,
    })
    expect(capabilityState.summary.fallbackReason).toContain('WEBGL')
    expect(capabilityState.summary.fallbackReason).toContain('WEBGPU')
    expect(capabilityState.summary.fallbackReason).toContain('webgl context creation failed')
    expect(diagnosticsSnapshot.capabilities).toMatchObject({
      requestedBackend: 'auto',
      resolvedBackend: 'webgpu',
      selectionMode: 'auto-fallback',
      selectionReason: 'auto-fallback-webgpu-when-webgl-init-failed',
      fallbackApplied: true,
    })
    expect(diagnosticsSnapshot.capabilities.fallbackReason).toContain(
      'webgl context creation failed'
    )
    expect(diagnosticsSnapshot.features).toEqual(
      expect.arrayContaining([
        'support:environment:degraded',
        'support:postprocessing:degraded',
        'support:shadow:native',
        'backend:webgpu',
      ])
    )
    expect(capabilityState.features).toEqual(
      expect.arrayContaining([
        'support:environment:degraded',
        'support:postprocessing:degraded',
        'support:shadow:native',
        'backend:webgpu',
      ])
    )
    expect(kernel.hasFeature('environment')).toBe(true)
    expect(kernel.hasFeature('postprocessing')).toBe(true)
    expect(kernel.hasFeature('shadow')).toBe(true)
    expect(kernel.hasFeature('support:environment:degraded')).toBe(true)
    expect(kernel.hasFeature('support:postprocessing:degraded')).toBe(true)
    expect(kernel.hasFeature('support:shadow:native')).toBe(true)
    expect(modules.capabilityManager.setManagedFeatureSupport).toHaveBeenCalledWith(
      'environment',
      modules.environmentManager.state.support
    )
    expect(modules.capabilityManager.setManagedFeatureSupport).toHaveBeenCalledWith(
      'postprocessing',
      modules.postProcessingManager.state.support
    )
    expect(modules.capabilityManager.setManagedFeatureSupport).toHaveBeenCalledWith(
      'shadow',
      modules.shadowManager.state.support
    )
  })

  it('refreshes managed support tokens after runtime support transitions before reading diagnostics', async () => {
    const container = { innerHTML: 'active' } as HTMLElement
    const modules = createMockModules()
    modules.capabilityManager = createCapabilityManagerBoundaryStub({
      backend: 'webgpu',
      features: [
        'feature:environment',
        'feature:environment:enabled',
        'feature:postprocessing',
        'feature:postprocessing:enabled',
        'feature:shadow',
        'feature:shadow:enabled',
        'backend:webgpu',
        'webgpu-async-init',
      ],
      summary: {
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
    }) as never
    ;(modules.environmentManager.state as { support: unknown }).support = {
      activeBackend: 'unknown',
      mode: 'degraded',
      reason:
        'EnvironmentManager is running without a resolved WebGL backend, so PMREM preprocessing is unavailable and environment textures stay on the direct texture path.',
    }
    ;(modules.postProcessingManager.state as { support: unknown }).support = {
      activeBackend: 'unknown',
      mode: 'unsupported',
      reason:
        'PostProcessingManager is running before a renderer backend is fully resolved, so it falls back to the raw renderer.',
    }
    ;(modules.shadowManager.state as { support: unknown }).support = {
      activeBackend: 'unknown',
      mode: 'unsupported',
      reason:
        'ShadowManager is running before a shadow-capable renderer is resolved, so shadow rendering stays disabled.',
    }
    mockCreateEngineModules.mockImplementation(() => modules)

    const kernel = await EngineKernel.create(container)
    const initialSnapshot = kernel.getDiagnosticsSnapshot()

    expect(initialSnapshot.features).toEqual(
      expect.arrayContaining([
        'support:environment:degraded',
        'support:postprocessing:unsupported',
        'support:shadow:unsupported',
      ])
    )

    ;(modules.environmentManager.state as { support: unknown }).support = {
      activeBackend: 'webgpu',
      mode: 'native',
      reason: null,
    }
    ;(modules.postProcessingManager.state as { support: unknown }).support = {
      activeBackend: 'webgpu',
      mode: 'degraded',
      reason:
        'PostProcessingManager currently supports only output controls and resolution state on the WebGPU backend; composer-based bloom, outline and FXAA passes remain disabled.',
    }
    ;(modules.shadowManager.state as { support: unknown }).support = {
      activeBackend: 'webgpu',
      mode: 'native',
      reason: null,
    }

    const refreshedCapabilityState = kernel.getCapabilityState()
    const refreshedSnapshot = kernel.getDiagnosticsSnapshot()

    expect(refreshedCapabilityState.features).toEqual(
      expect.arrayContaining([
        'support:environment:native',
        'support:postprocessing:degraded',
        'support:shadow:native',
      ])
    )
    expect(refreshedCapabilityState.features).not.toContain('support:postprocessing:unsupported')
    expect(refreshedCapabilityState.features).not.toContain('support:shadow:unsupported')
    expect(refreshedSnapshot.features).toEqual(
      expect.arrayContaining([
        'support:environment:native',
        'support:postprocessing:degraded',
        'support:shadow:native',
      ])
    )
    expect(refreshedSnapshot.features).not.toContain('support:postprocessing:unsupported')
    expect(refreshedSnapshot.features).not.toContain('support:shadow:unsupported')
    expect(kernel.hasFeature('environment')).toBe(true)
    expect(kernel.hasFeature('postprocessing')).toBe(true)
    expect(kernel.hasFeature('shadow')).toBe(true)
    expect(kernel.hasFeature('support:environment:native')).toBe(true)
    expect(kernel.hasFeature('support:postprocessing:degraded')).toBe(true)
    expect(kernel.hasFeature('support:shadow:native')).toBe(true)
  })

  it('preserves recovered fallback diagnostics while managed support tokens refresh after init-failure fallback', async () => {
    const container = { innerHTML: 'active' } as HTMLElement
    const modules = createMockModules()
    modules.capabilityManager = createCapabilityManagerBoundaryStub({
      backend: 'webgpu',
      features: [
        'feature:environment',
        'feature:environment:enabled',
        'feature:postprocessing',
        'feature:postprocessing:enabled',
        'feature:shadow',
        'feature:shadow:enabled',
        'backend:webgpu',
        'webgpu-async-init',
      ],
      summary: {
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
    }) as never
    ;(modules.environmentManager.state as { support: unknown }).support = {
      activeBackend: 'unknown',
      mode: 'degraded',
      reason:
        'EnvironmentManager is waiting for the fallback renderer to settle before PMREM-dependent environment features can be finalized.',
    }
    ;(modules.postProcessingManager.state as { support: unknown }).support = {
      activeBackend: 'unknown',
      mode: 'unsupported',
      reason:
        'PostProcessingManager is waiting for the fallback renderer to settle before backend-specific post-processing support can be finalized.',
    }
    ;(modules.shadowManager.state as { support: unknown }).support = {
      activeBackend: 'unknown',
      mode: 'unsupported',
      reason:
        'ShadowManager is waiting for the fallback renderer to settle before shadow support can be finalized.',
    }
    mockCreateEngineModules.mockImplementation((context) => {
      context.diagnosticsManager.recordDegradation({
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
      })
      context.diagnosticsManager.recordEvent({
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
      })
      context.diagnosticsManager.recordEvent({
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
      })
      context.diagnosticsManager.recordError({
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
      })

      return modules
    })

    const kernel = await EngineKernel.create(container)
    const initialSnapshot = kernel.getDiagnosticsSnapshot()

    expect(initialSnapshot.features).toEqual(
      expect.arrayContaining([
        'support:environment:degraded',
        'support:postprocessing:unsupported',
        'support:shadow:unsupported',
      ])
    )
    expect(initialSnapshot.recentDegradations[0]).toMatchObject({
      context: {
        requestedBackend: 'auto',
        resolvedBackend: 'webgpu',
        selectionMode: 'auto-fallback',
        selectionReason: 'auto-fallback-webgpu-when-webgl-init-failed',
        recoveredInitFailure: true,
        failedBackend: 'webgl',
        fallbackBackend: 'webgpu',
      },
    })
    expect(
      initialSnapshot.recentEvents.some((event) => event.event === 'rendererInitFailureRecovered')
    ).toBe(true)
    expect(initialSnapshot.recentErrors[0]).toMatchObject({
      module: 'WebGLRenderBackend',
      action: 'init',
      recovered: true,
      fallbackApplied: true,
      fallbackTarget: 'webgpu',
    })

    ;(modules.environmentManager.state as { support: unknown }).support = {
      activeBackend: 'webgpu',
      mode: 'degraded',
      reason:
        'EnvironmentManager falls back to direct equirectangular environment textures on the WebGPU backend because PMREM generation is not available in the current phase.',
    }
    ;(modules.postProcessingManager.state as { support: unknown }).support = {
      activeBackend: 'webgpu',
      mode: 'degraded',
      reason:
        'PostProcessingManager currently supports only output controls and resolution state on the WebGPU backend; composer-based bloom, outline and FXAA passes remain disabled.',
    }
    ;(modules.shadowManager.state as { support: unknown }).support = {
      activeBackend: 'webgpu',
      mode: 'native',
      reason: null,
    }

    const refreshedCapabilityState = kernel.getCapabilityState()
    const refreshedSnapshot = kernel.getDiagnosticsSnapshot()

    expect(refreshedCapabilityState.features).toEqual(
      expect.arrayContaining([
        'support:environment:degraded',
        'support:postprocessing:degraded',
        'support:shadow:native',
        'backend:webgpu',
      ])
    )
    expect(refreshedCapabilityState.features).not.toContain('support:postprocessing:unsupported')
    expect(refreshedCapabilityState.features).not.toContain('support:shadow:unsupported')
    expect(refreshedSnapshot.features).toEqual(
      expect.arrayContaining([
        'support:environment:degraded',
        'support:postprocessing:degraded',
        'support:shadow:native',
        'backend:webgpu',
      ])
    )
    expect(refreshedSnapshot.features).not.toContain('support:postprocessing:unsupported')
    expect(refreshedSnapshot.features).not.toContain('support:shadow:unsupported')
    expect(refreshedSnapshot.recentDegradations[0]).toMatchObject({
      context: {
        requestedBackend: 'auto',
        resolvedBackend: 'webgpu',
        selectionMode: 'auto-fallback',
        selectionReason: 'auto-fallback-webgpu-when-webgl-init-failed',
        recoveredInitFailure: true,
        failedBackend: 'webgl',
        fallbackBackend: 'webgpu',
      },
    })
    expect(
      refreshedSnapshot.recentEvents.some(
        (event) => event.event === 'rendererInitFailureRecovered'
      )
    ).toBe(true)
    expect(refreshedSnapshot.recentErrors[0]).toMatchObject({
      module: 'WebGLRenderBackend',
      action: 'init',
      recovered: true,
      recoveredBy: 'RenderBackendManager',
      fallbackApplied: true,
      fallbackTarget: 'webgpu',
    })
    expect(kernel.hasFeature('environment')).toBe(true)
    expect(kernel.hasFeature('postprocessing')).toBe(true)
    expect(kernel.hasFeature('shadow')).toBe(true)
    expect(kernel.hasFeature('support:environment:degraded')).toBe(true)
    expect(kernel.hasFeature('support:postprocessing:degraded')).toBe(true)
    expect(kernel.hasFeature('support:shadow:native')).toBe(true)
  })

  it('does not synthesize fallback or recovered diagnostics while unresolved support is synced after an unrecovered init failure', async () => {
    const container = { innerHTML: 'active' } as HTMLElement
    const modules = createMockModules()
    const initFailure = new Error('webgpu device request failed')

    modules.capabilityManager = createCapabilityManagerBoundaryStub({
      backend: 'unknown',
      features: [
        'feature:environment',
        'feature:environment:enabled',
        'feature:postprocessing',
        'feature:postprocessing:enabled',
        'feature:shadow',
        'feature:shadow:enabled',
      ],
      summary: {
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
    }) as never
    ;(modules.environmentManager.state as { support: unknown }).support = {
      activeBackend: 'unknown',
      mode: 'degraded',
      reason:
        'EnvironmentManager is running without a resolved WebGPU backend, so PMREM preprocessing is unavailable and environment textures stay on the direct texture path.',
    }
    ;(modules.postProcessingManager.state as { support: unknown }).support = {
      activeBackend: 'unknown',
      mode: 'unsupported',
      reason:
        'PostProcessingManager is running before a renderer backend is fully resolved, so it falls back to the raw renderer.',
    }
    ;(modules.shadowManager.state as { support: unknown }).support = {
      activeBackend: 'unknown',
      mode: 'unsupported',
      reason:
        'ShadowManager is running before a renderer backend is fully resolved, so shadow controls stay disabled.',
    }
    mockCreateEngineModules.mockImplementation((context) => {
      context.diagnosticsManager.recordError({
        code: 'C3D-RENDER-001',
        level: 'fatal',
        module: 'WebGPURenderBackend',
        message: 'Failed to create WebGPU renderer.',
        phase: 'init',
        action: 'init',
        cause: initFailure,
      })

      return modules
    })

    const kernel = await EngineKernel.create(container, {
      features: {
        environment: {
          enabled: true,
        },
        postprocessing: {
          enabled: true,
        },
        shadow: {
          enabled: true,
        },
      },
    })

    const capabilityState = kernel.getCapabilityState()
    const snapshot = kernel.getDiagnosticsSnapshot()
    const webgpuInitError = snapshot.recentErrors.find(
      (error) => error.module === 'WebGPURenderBackend' && error.action === 'init'
    )

    expect(capabilityState).toMatchObject({
      backend: 'unknown',
      summary: {
        requestedBackend: 'auto',
        resolvedBackend: 'unknown',
        selectionMode: null,
        selectionReason: null,
        fallbackApplied: false,
        fallbackReason: null,
      },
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
      cause: initFailure,
    })
    expect(webgpuInitError).not.toHaveProperty('recovered')
    expect(webgpuInitError).not.toHaveProperty('recoveredBy')
    expect(webgpuInitError).not.toHaveProperty('recoveryReason')
    expect(kernel.hasFeature('environment')).toBe(true)
    expect(kernel.hasFeature('postprocessing')).toBe(false)
    expect(kernel.hasFeature('shadow')).toBe(false)
    expect(kernel.hasFeature('support:environment:degraded')).toBe(true)
    expect(kernel.hasFeature('support:postprocessing:unsupported')).toBe(true)
    expect(kernel.hasFeature('support:shadow:unsupported')).toBe(true)
  })

  it('keeps disabled feature gates aligned with runtime support and diagnostics under the webgpu matrix', async () => {
    const container = { innerHTML: 'active' } as HTMLElement
    const modules = createMockModules()
    modules.capabilityManager = createCapabilityManagerBoundaryStub({
      backend: 'webgpu',
      features: [
        'feature:environment:disabled',
        'feature:postprocessing:disabled',
        'feature:shadow',
        'feature:shadow:enabled',
        'backend:webgpu',
        'webgpu-async-init',
      ],
      summary: {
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
    }) as never
    ;(modules.environmentManager.state as { support: unknown }).support = {
      activeBackend: 'webgpu',
      mode: 'unsupported',
      reason: 'EnvironmentManager is disabled by config.features.environment.enabled.',
    }
    ;(modules.postProcessingManager.state as { support: unknown }).support = {
      activeBackend: 'webgpu',
      mode: 'unsupported',
      reason: 'PostProcessingManager is disabled by config.features.postprocessing.enabled.',
    }
    ;(modules.shadowManager.state as { support: unknown }).support = {
      activeBackend: 'webgpu',
      mode: 'native',
      reason: null,
    }
    mockCreateEngineModules.mockImplementation(() => modules)

    const kernel = await EngineKernel.create(container, {
      renderer: {
        backend: 'webgpu',
      },
      features: {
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
    })
    const capabilityState = kernel.getCapabilityState()
    const diagnosticsSnapshot = kernel.getDiagnosticsSnapshot()

    expect(capabilityState.backend).toBe('webgpu')
    expect(capabilityState.features).toEqual(
      expect.arrayContaining([
        'feature:environment:disabled',
        'feature:postprocessing:disabled',
        'feature:shadow',
        'feature:shadow:enabled',
        'support:environment:unsupported',
        'support:postprocessing:unsupported',
        'support:shadow:native',
        'backend:webgpu',
      ])
    )
    expect(capabilityState.features).not.toContain('feature:environment')
    expect(capabilityState.features).not.toContain('feature:postprocessing')
    expect(kernel.hasFeature('environment')).toBe(false)
    expect(kernel.hasFeature('postprocessing')).toBe(false)
    expect(kernel.hasFeature('shadow')).toBe(true)
    expect(kernel.hasFeature('feature:environment:disabled')).toBe(true)
    expect(kernel.hasFeature('feature:postprocessing:disabled')).toBe(true)
    expect(kernel.hasFeature('feature:shadow:enabled')).toBe(true)
    expect(kernel.hasFeature('support:environment:unsupported')).toBe(true)
    expect(kernel.hasFeature('support:postprocessing:unsupported')).toBe(true)
    expect(kernel.hasFeature('support:shadow:native')).toBe(true)
    expect(diagnosticsSnapshot.backend).toBe('webgpu')
    expect(diagnosticsSnapshot.featureConfig).toEqual({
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
    })
    expect(diagnosticsSnapshot.features).toEqual(
      expect.arrayContaining([
        'feature:environment:disabled',
        'feature:postprocessing:disabled',
        'feature:shadow',
        'feature:shadow:enabled',
        'support:environment:unsupported',
        'support:postprocessing:unsupported',
        'support:shadow:native',
      ])
    )
  })

  it('keeps mixed feature-gate semantics aligned with runtime support and diagnostics under the webgpu matrix', async () => {
    const container = { innerHTML: 'active' } as HTMLElement
    const modules = createMockModules()
    modules.capabilityManager = createCapabilityManagerBoundaryStub({
      backend: 'webgpu',
      features: [
        'feature:environment:disabled',
        'feature:postprocessing',
        'feature:postprocessing:enabled',
        'feature:shadow',
        'feature:shadow:enabled',
        'backend:webgpu',
        'webgpu-async-init',
      ],
      summary: {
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
    }) as never
    ;(modules.environmentManager.state as { support: unknown }).support = {
      activeBackend: 'webgpu',
      mode: 'unsupported',
      reason: 'EnvironmentManager is disabled by config.features.environment.enabled.',
    }
    ;(modules.postProcessingManager.state as { support: unknown }).support = {
      activeBackend: 'webgpu',
      mode: 'degraded',
      reason:
        'PostProcessingManager currently supports only output controls and resolution state on the WebGPU backend; composer-based bloom, outline and FXAA passes remain disabled.',
    }
    ;(modules.shadowManager.state as { support: unknown }).support = {
      activeBackend: 'webgpu',
      mode: 'native',
      reason: null,
    }
    mockCreateEngineModules.mockImplementation(() => modules)

    const kernel = await EngineKernel.create(container, {
      features: {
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
    })
    const capabilityState = kernel.getCapabilityState()
    const diagnosticsSnapshot = kernel.getDiagnosticsSnapshot()

    expect(capabilityState.backend).toBe('webgpu')
    expect(capabilityState.features).toEqual(
      expect.arrayContaining([
        'feature:environment:disabled',
        'feature:postprocessing',
        'feature:postprocessing:enabled',
        'feature:shadow',
        'feature:shadow:enabled',
        'support:environment:unsupported',
        'support:postprocessing:degraded',
        'support:shadow:native',
        'backend:webgpu',
      ])
    )
    expect(capabilityState.features).not.toContain('feature:environment')
    expect(kernel.hasFeature('environment')).toBe(false)
    expect(kernel.hasFeature('postprocessing')).toBe(true)
    expect(kernel.hasFeature('shadow')).toBe(true)
    expect(kernel.hasFeature('feature:environment:disabled')).toBe(true)
    expect(kernel.hasFeature('feature:postprocessing:enabled')).toBe(true)
    expect(kernel.hasFeature('feature:shadow:enabled')).toBe(true)
    expect(kernel.hasFeature('support:environment:unsupported')).toBe(true)
    expect(kernel.hasFeature('support:postprocessing:degraded')).toBe(true)
    expect(kernel.hasFeature('support:shadow:native')).toBe(true)
    expect(diagnosticsSnapshot.featureConfig).toEqual({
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
    })
    expect(diagnosticsSnapshot.features).toEqual(
      expect.arrayContaining([
        'feature:environment:disabled',
        'feature:postprocessing',
        'feature:postprocessing:enabled',
        'feature:shadow',
        'feature:shadow:enabled',
        'support:environment:unsupported',
        'support:postprocessing:degraded',
        'support:shadow:native',
      ])
    )
  })

  it('keeps the inverse mixed feature-gate semantics aligned with runtime support and diagnostics under the webgpu matrix', async () => {
    const container = { innerHTML: 'active' } as HTMLElement
    const modules = createMockModules()
    modules.capabilityManager = createCapabilityManagerBoundaryStub({
      backend: 'webgpu',
      features: [
        'feature:environment',
        'feature:environment:enabled',
        'feature:postprocessing:disabled',
        'feature:shadow',
        'feature:shadow:enabled',
        'backend:webgpu',
        'webgpu-async-init',
      ],
      summary: {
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
    }) as never
    ;(modules.environmentManager.state as { support: unknown }).support = {
      activeBackend: 'webgpu',
      mode: 'degraded',
      reason:
        'EnvironmentManager falls back to direct equirectangular environment textures on the WebGPU backend because PMREM generation is not available in the current phase.',
    }
    ;(modules.postProcessingManager.state as { support: unknown }).support = {
      activeBackend: 'webgpu',
      mode: 'unsupported',
      reason: 'PostProcessingManager is disabled by config.features.postprocessing.enabled.',
    }
    ;(modules.shadowManager.state as { support: unknown }).support = {
      activeBackend: 'webgpu',
      mode: 'native',
      reason: null,
    }
    mockCreateEngineModules.mockImplementation(() => modules)

    const kernel = await EngineKernel.create(container, {
      features: {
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
    })
    const capabilityState = kernel.getCapabilityState()
    const diagnosticsSnapshot = kernel.getDiagnosticsSnapshot()

    expect(capabilityState.backend).toBe('webgpu')
    expect(capabilityState.features).toEqual(
      expect.arrayContaining([
        'feature:environment',
        'feature:environment:enabled',
        'feature:postprocessing:disabled',
        'feature:shadow',
        'feature:shadow:enabled',
        'support:environment:degraded',
        'support:postprocessing:unsupported',
        'support:shadow:native',
        'backend:webgpu',
      ])
    )
    expect(capabilityState.features).not.toContain('feature:postprocessing')
    expect(kernel.hasFeature('environment')).toBe(true)
    expect(kernel.hasFeature('postprocessing')).toBe(false)
    expect(kernel.hasFeature('shadow')).toBe(true)
    expect(kernel.hasFeature('feature:environment:enabled')).toBe(true)
    expect(kernel.hasFeature('feature:postprocessing:disabled')).toBe(true)
    expect(kernel.hasFeature('feature:shadow:enabled')).toBe(true)
    expect(kernel.hasFeature('support:environment:degraded')).toBe(true)
    expect(kernel.hasFeature('support:postprocessing:unsupported')).toBe(true)
    expect(kernel.hasFeature('support:shadow:native')).toBe(true)
    expect(diagnosticsSnapshot.featureConfig).toEqual({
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
    })
    expect(diagnosticsSnapshot.features).toEqual(
      expect.arrayContaining([
        'feature:environment',
        'feature:environment:enabled',
        'feature:postprocessing:disabled',
        'feature:shadow',
        'feature:shadow:enabled',
        'support:environment:degraded',
        'support:postprocessing:unsupported',
        'support:shadow:native',
      ])
    )
  })

  it('keeps the shadow-disabled mixed feature-gate semantics aligned with runtime support and diagnostics under the webgpu matrix', async () => {
    const container = { innerHTML: 'active' } as HTMLElement
    const modules = createMockModules()
    modules.capabilityManager = createCapabilityManagerBoundaryStub({
      backend: 'webgpu',
      features: [
        'feature:environment',
        'feature:environment:enabled',
        'feature:postprocessing',
        'feature:postprocessing:enabled',
        'feature:shadow:disabled',
        'backend:webgpu',
        'webgpu-async-init',
      ],
      summary: {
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
    }) as never
    ;(modules.environmentManager.state as { support: unknown }).support = {
      activeBackend: 'webgpu',
      mode: 'degraded',
      reason:
        'EnvironmentManager falls back to direct equirectangular environment textures on the WebGPU backend because PMREM generation is not available in the current phase.',
    }
    ;(modules.postProcessingManager.state as { support: unknown }).support = {
      activeBackend: 'webgpu',
      mode: 'degraded',
      reason:
        'PostProcessingManager currently supports only output controls and resolution state on the WebGPU backend; composer-based bloom, outline and FXAA passes remain disabled.',
    }
    ;(modules.shadowManager.state as { support: unknown }).support = {
      activeBackend: 'webgpu',
      mode: 'unsupported',
      reason: 'ShadowManager is disabled by config.features.shadow.enabled.',
    }
    mockCreateEngineModules.mockImplementation(() => modules)

    const kernel = await EngineKernel.create(container, {
      features: {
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
    })
    const capabilityState = kernel.getCapabilityState()
    const diagnosticsSnapshot = kernel.getDiagnosticsSnapshot()

    expect(capabilityState.backend).toBe('webgpu')
    expect(capabilityState.features).toEqual(
      expect.arrayContaining([
        'feature:environment',
        'feature:environment:enabled',
        'feature:postprocessing',
        'feature:postprocessing:enabled',
        'feature:shadow:disabled',
        'support:environment:degraded',
        'support:postprocessing:degraded',
        'support:shadow:unsupported',
        'backend:webgpu',
      ])
    )
    expect(capabilityState.features).not.toContain('feature:shadow')
    expect(kernel.hasFeature('environment')).toBe(true)
    expect(kernel.hasFeature('postprocessing')).toBe(true)
    expect(kernel.hasFeature('shadow')).toBe(false)
    expect(kernel.hasFeature('feature:environment:enabled')).toBe(true)
    expect(kernel.hasFeature('feature:postprocessing:enabled')).toBe(true)
    expect(kernel.hasFeature('feature:shadow:disabled')).toBe(true)
    expect(kernel.hasFeature('support:environment:degraded')).toBe(true)
    expect(kernel.hasFeature('support:postprocessing:degraded')).toBe(true)
    expect(kernel.hasFeature('support:shadow:unsupported')).toBe(true)
    expect(diagnosticsSnapshot.featureConfig).toEqual({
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
    })
    expect(diagnosticsSnapshot.features).toEqual(
      expect.arrayContaining([
        'feature:environment',
        'feature:environment:enabled',
        'feature:postprocessing',
        'feature:postprocessing:enabled',
        'feature:shadow:disabled',
        'support:environment:degraded',
        'support:postprocessing:degraded',
        'support:shadow:unsupported',
      ])
    )
  })

  it('keeps the fully disabled feature-gate semantics aligned with runtime support and diagnostics under the webgpu matrix', async () => {
    const container = { innerHTML: 'active' } as HTMLElement
    const modules = createMockModules()
    modules.capabilityManager = createCapabilityManagerBoundaryStub({
      backend: 'webgpu',
      features: [
        'feature:environment:disabled',
        'feature:postprocessing:disabled',
        'feature:shadow:disabled',
        'backend:webgpu',
        'webgpu-async-init',
      ],
      summary: {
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
    }) as never
    ;(modules.environmentManager.state as { support: unknown }).support = {
      activeBackend: 'webgpu',
      mode: 'unsupported',
      reason: 'EnvironmentManager is disabled by config.features.environment.enabled.',
    }
    ;(modules.postProcessingManager.state as { support: unknown }).support = {
      activeBackend: 'webgpu',
      mode: 'unsupported',
      reason: 'PostProcessingManager is disabled by config.features.postprocessing.enabled.',
    }
    ;(modules.shadowManager.state as { support: unknown }).support = {
      activeBackend: 'webgpu',
      mode: 'unsupported',
      reason: 'ShadowManager is disabled by config.features.shadow.enabled.',
    }
    mockCreateEngineModules.mockImplementation(() => modules)

    const kernel = await EngineKernel.create(container, {
      features: {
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
    })
    const capabilityState = kernel.getCapabilityState()
    const diagnosticsSnapshot = kernel.getDiagnosticsSnapshot()

    expect(capabilityState.backend).toBe('webgpu')
    expect(capabilityState.features).toEqual(
      expect.arrayContaining([
        'feature:environment:disabled',
        'feature:postprocessing:disabled',
        'feature:shadow:disabled',
        'support:environment:unsupported',
        'support:postprocessing:unsupported',
        'support:shadow:unsupported',
        'backend:webgpu',
      ])
    )
    expect(capabilityState.features).not.toContain('feature:environment')
    expect(capabilityState.features).not.toContain('feature:postprocessing')
    expect(capabilityState.features).not.toContain('feature:shadow')
    expect(kernel.hasFeature('environment')).toBe(false)
    expect(kernel.hasFeature('postprocessing')).toBe(false)
    expect(kernel.hasFeature('shadow')).toBe(false)
    expect(kernel.hasFeature('feature:environment:disabled')).toBe(true)
    expect(kernel.hasFeature('feature:postprocessing:disabled')).toBe(true)
    expect(kernel.hasFeature('feature:shadow:disabled')).toBe(true)
    expect(kernel.hasFeature('support:environment:unsupported')).toBe(true)
    expect(kernel.hasFeature('support:postprocessing:unsupported')).toBe(true)
    expect(kernel.hasFeature('support:shadow:unsupported')).toBe(true)
    expect(diagnosticsSnapshot.featureConfig).toEqual({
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
    })
    expect(diagnosticsSnapshot.features).toEqual(
      expect.arrayContaining([
        'feature:environment:disabled',
        'feature:postprocessing:disabled',
        'feature:shadow:disabled',
        'support:environment:unsupported',
        'support:postprocessing:unsupported',
        'support:shadow:unsupported',
      ])
    )
  })

  it('keeps the environment-and-shadow-disabled mixed feature-gate semantics aligned with runtime support and diagnostics under the webgpu matrix', async () => {
    const container = { innerHTML: 'active' } as HTMLElement
    const modules = createMockModules()
    modules.capabilityManager = createCapabilityManagerBoundaryStub({
      backend: 'webgpu',
      features: [
        'feature:environment:disabled',
        'feature:postprocessing',
        'feature:postprocessing:enabled',
        'feature:shadow:disabled',
        'backend:webgpu',
        'webgpu-async-init',
      ],
      summary: {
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
    }) as never
    ;(modules.environmentManager.state as { support: unknown }).support = {
      activeBackend: 'webgpu',
      mode: 'unsupported',
      reason: 'EnvironmentManager is disabled by config.features.environment.enabled.',
    }
    ;(modules.postProcessingManager.state as { support: unknown }).support = {
      activeBackend: 'webgpu',
      mode: 'degraded',
      reason:
        'PostProcessingManager currently supports only output controls and resolution state on the WebGPU backend; composer-based bloom, outline and FXAA passes remain disabled.',
    }
    ;(modules.shadowManager.state as { support: unknown }).support = {
      activeBackend: 'webgpu',
      mode: 'unsupported',
      reason: 'ShadowManager is disabled by config.features.shadow.enabled.',
    }
    mockCreateEngineModules.mockImplementation(() => modules)

    const kernel = await EngineKernel.create(container, {
      features: {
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
    })
    const capabilityState = kernel.getCapabilityState()
    const diagnosticsSnapshot = kernel.getDiagnosticsSnapshot()

    expect(capabilityState.backend).toBe('webgpu')
    expect(capabilityState.features).toEqual(
      expect.arrayContaining([
        'feature:environment:disabled',
        'feature:postprocessing',
        'feature:postprocessing:enabled',
        'feature:shadow:disabled',
        'support:environment:unsupported',
        'support:postprocessing:degraded',
        'support:shadow:unsupported',
        'backend:webgpu',
      ])
    )
    expect(capabilityState.features).not.toContain('feature:environment')
    expect(capabilityState.features).not.toContain('feature:shadow')
    expect(kernel.hasFeature('environment')).toBe(false)
    expect(kernel.hasFeature('postprocessing')).toBe(true)
    expect(kernel.hasFeature('shadow')).toBe(false)
    expect(kernel.hasFeature('feature:environment:disabled')).toBe(true)
    expect(kernel.hasFeature('feature:postprocessing:enabled')).toBe(true)
    expect(kernel.hasFeature('feature:shadow:disabled')).toBe(true)
    expect(kernel.hasFeature('support:environment:unsupported')).toBe(true)
    expect(kernel.hasFeature('support:postprocessing:degraded')).toBe(true)
    expect(kernel.hasFeature('support:shadow:unsupported')).toBe(true)
    expect(diagnosticsSnapshot.featureConfig).toEqual({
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
    })
    expect(diagnosticsSnapshot.features).toEqual(
      expect.arrayContaining([
        'feature:environment:disabled',
        'feature:postprocessing',
        'feature:postprocessing:enabled',
        'feature:shadow:disabled',
        'support:environment:unsupported',
        'support:postprocessing:degraded',
        'support:shadow:unsupported',
      ])
    )
  })

  it('keeps the postprocessing-and-shadow-disabled mixed feature-gate semantics aligned with runtime support and diagnostics under the webgpu matrix', async () => {
    const container = { innerHTML: 'active' } as HTMLElement
    const modules = createMockModules()
    modules.capabilityManager = createCapabilityManagerBoundaryStub({
      backend: 'webgpu',
      features: [
        'feature:environment',
        'feature:environment:enabled',
        'feature:postprocessing:disabled',
        'feature:shadow:disabled',
        'backend:webgpu',
        'webgpu-async-init',
      ],
      summary: {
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
    }) as never
    ;(modules.environmentManager.state as { support: unknown }).support = {
      activeBackend: 'webgpu',
      mode: 'degraded',
      reason:
        'EnvironmentManager falls back to direct equirectangular environment textures on the WebGPU backend because PMREM generation is not available in the current phase.',
    }
    ;(modules.postProcessingManager.state as { support: unknown }).support = {
      activeBackend: 'webgpu',
      mode: 'unsupported',
      reason: 'PostProcessingManager is disabled by config.features.postprocessing.enabled.',
    }
    ;(modules.shadowManager.state as { support: unknown }).support = {
      activeBackend: 'webgpu',
      mode: 'unsupported',
      reason: 'ShadowManager is disabled by config.features.shadow.enabled.',
    }
    mockCreateEngineModules.mockImplementation(() => modules)

    const kernel = await EngineKernel.create(container, {
      features: {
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
    })
    const capabilityState = kernel.getCapabilityState()
    const diagnosticsSnapshot = kernel.getDiagnosticsSnapshot()

    expect(capabilityState.backend).toBe('webgpu')
    expect(capabilityState.features).toEqual(
      expect.arrayContaining([
        'feature:environment',
        'feature:environment:enabled',
        'feature:postprocessing:disabled',
        'feature:shadow:disabled',
        'support:environment:degraded',
        'support:postprocessing:unsupported',
        'support:shadow:unsupported',
        'backend:webgpu',
      ])
    )
    expect(capabilityState.features).not.toContain('feature:postprocessing')
    expect(capabilityState.features).not.toContain('feature:shadow')
    expect(kernel.hasFeature('environment')).toBe(true)
    expect(kernel.hasFeature('postprocessing')).toBe(false)
    expect(kernel.hasFeature('shadow')).toBe(false)
    expect(kernel.hasFeature('feature:environment:enabled')).toBe(true)
    expect(kernel.hasFeature('feature:postprocessing:disabled')).toBe(true)
    expect(kernel.hasFeature('feature:shadow:disabled')).toBe(true)
    expect(kernel.hasFeature('support:environment:degraded')).toBe(true)
    expect(kernel.hasFeature('support:postprocessing:unsupported')).toBe(true)
    expect(kernel.hasFeature('support:shadow:unsupported')).toBe(true)
    expect(diagnosticsSnapshot.featureConfig).toEqual({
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
    })
    expect(diagnosticsSnapshot.features).toEqual(
      expect.arrayContaining([
        'feature:environment',
        'feature:environment:enabled',
        'feature:postprocessing:disabled',
        'feature:shadow:disabled',
        'support:environment:degraded',
        'support:postprocessing:unsupported',
        'support:shadow:unsupported',
      ])
    )
  })

  it('keeps composer-only post-processing fields neutralized in the webgpu degraded runtime state', async () => {
    const container = { innerHTML: 'active' } as HTMLElement
    const modules = createMockModules()
    modules.capabilityManager = createCapabilityManagerBoundaryStub({
      backend: 'webgpu',
      features: [
        'feature:environment',
        'feature:environment:enabled',
        'feature:postprocessing',
        'feature:postprocessing:enabled',
        'feature:shadow',
        'feature:shadow:enabled',
        'backend:webgpu',
        'webgpu-async-init',
      ],
      summary: {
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
    }) as never
    ;(modules.postProcessingManager.state as { support: unknown }).support = {
      activeBackend: 'webgpu',
      mode: 'degraded',
      reason:
        'PostProcessingManager currently supports only output controls and resolution state on the WebGPU backend; composer-based bloom, outline and FXAA passes remain disabled.',
    }
    const degradedPostProcessingState = modules.postProcessingManager.state as {
      passOrder: 'outline-before-bloom' | 'bloom-before-outline'
      outlineScope: 'all' | 'hover-only' | 'selection-only'
      bloomStyle: string | null
      outlineStyle: string | null
      antiAliasingStyle: string | null
      outlineEnabled: boolean
      bloomEnabled: boolean
      fxaaEnabled: boolean
      outputStyle: string | null
      toneMapping: string
      toneMappingExposure: number
      outputColorSpace: string
      resolutionStrategy: string
      effectiveResolutionScale: number
    }
    degradedPostProcessingState.passOrder = 'outline-before-bloom'
    degradedPostProcessingState.outlineScope = 'all'
    degradedPostProcessingState.bloomStyle = null
    degradedPostProcessingState.outlineStyle = null
    degradedPostProcessingState.antiAliasingStyle = null
    degradedPostProcessingState.outlineEnabled = false
    degradedPostProcessingState.bloomEnabled = false
    degradedPostProcessingState.fxaaEnabled = false
    degradedPostProcessingState.outputStyle = 'filmic'
    degradedPostProcessingState.toneMapping = 'aces'
    degradedPostProcessingState.toneMappingExposure = 1.1
    degradedPostProcessingState.outputColorSpace = 'srgb'
    degradedPostProcessingState.resolutionStrategy = 'auto-performance'
    degradedPostProcessingState.effectiveResolutionScale = 0.525
    mockCreateEngineModules.mockImplementation(() => modules)

    const kernel = await EngineKernel.create(container, {
      features: {
        environment: {
          enabled: true,
        },
        postprocessing: {
          enabled: true,
        },
        shadow: {
          enabled: true,
        },
      },
    })

    expect(kernel.getPostProcessingState()).toMatchObject({
      support: {
        activeBackend: 'webgpu',
        mode: 'degraded',
      },
      passOrder: 'outline-before-bloom',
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
      resolutionStrategy: 'auto-performance',
      effectiveResolutionScale: 0.525,
    })
  })

  it('keeps post-processing neutral while the renderer backend remains unresolved', async () => {
    const container = { innerHTML: 'active' } as HTMLElement
    const modules = createMockModules()
    modules.capabilityManager = createCapabilityManagerBoundaryStub({
      backend: 'unknown',
      features: [
        'feature:environment',
        'feature:environment:enabled',
        'feature:postprocessing',
        'feature:postprocessing:enabled',
        'feature:shadow',
        'feature:shadow:enabled',
      ],
      summary: {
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
    }) as never
    ;(modules.postProcessingManager.state as { support: unknown }).support = {
      activeBackend: 'unknown',
      mode: 'unsupported',
      reason:
        'PostProcessingManager is running before a renderer backend is fully resolved, so it falls back to the raw renderer.',
    }
    const unresolvedPostProcessingState = modules.postProcessingManager.state as {
      enabled: boolean
      passOrder: 'outline-before-bloom' | 'bloom-before-outline'
      resolutionStrategy: string
      resolutionScale: number
      effectiveResolutionScale: number
      bloomStyle: string | null
      outlineStyle: string | null
      outlineScope: 'all' | 'hover-only' | 'selection-only'
      outputStyle: string | null
      antiAliasingStyle: string | null
      toneMapping: string
      toneMappingExposure: number
      outputColorSpace: string
      outlineEnabled: boolean
      bloomEnabled: boolean
      fxaaEnabled: boolean
      semanticBase: { kind: string; label: string | null }
      overrideKeys: string[]
    }
    unresolvedPostProcessingState.enabled = false
    unresolvedPostProcessingState.passOrder = 'outline-before-bloom'
    unresolvedPostProcessingState.resolutionStrategy = 'manual'
    unresolvedPostProcessingState.resolutionScale = 1
    unresolvedPostProcessingState.effectiveResolutionScale = 1
    unresolvedPostProcessingState.bloomStyle = null
    unresolvedPostProcessingState.outlineStyle = null
    unresolvedPostProcessingState.outlineScope = 'all'
    unresolvedPostProcessingState.outputStyle = null
    unresolvedPostProcessingState.antiAliasingStyle = null
    unresolvedPostProcessingState.toneMapping = 'none'
    unresolvedPostProcessingState.toneMappingExposure = 1
    unresolvedPostProcessingState.outputColorSpace = 'srgb'
    unresolvedPostProcessingState.outlineEnabled = false
    unresolvedPostProcessingState.bloomEnabled = false
    unresolvedPostProcessingState.fxaaEnabled = false
    unresolvedPostProcessingState.semanticBase = {
      kind: 'manual',
      label: null,
    }
    unresolvedPostProcessingState.overrideKeys = []
    mockCreateEngineModules.mockImplementation(() => modules)

    const kernel = await EngineKernel.create(container, {
      features: {
        environment: {
          enabled: true,
        },
        postprocessing: {
          enabled: true,
        },
        shadow: {
          enabled: true,
        },
      },
    })

    expect(kernel.hasFeature('postprocessing')).toBe(false)
    expect(kernel.hasFeature('support:postprocessing:unsupported')).toBe(true)
    expect(kernel.getPostProcessingState()).toMatchObject({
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
      semanticBase: {
        kind: 'manual',
        label: null,
      },
      overrideKeys: [],
    })
    expect(kernel.getCapabilityState()).toMatchObject({
      backend: 'unknown',
      features: expect.arrayContaining([
        'feature:postprocessing',
        'feature:postprocessing:enabled',
        'support:postprocessing:unsupported',
      ]),
    })
    expect(kernel.getDiagnosticsSnapshot().features).toEqual(
      expect.arrayContaining([
        'feature:postprocessing',
        'feature:postprocessing:enabled',
        'support:postprocessing:unsupported',
      ])
    )
  })

  it('keeps unresolved-backend managed feature support aligned across capability state and runtime snapshots', async () => {
    const container = { innerHTML: 'active' } as HTMLElement
    const modules = createMockModules()
    modules.capabilityManager = createCapabilityManagerBoundaryStub({
      backend: 'unknown',
      features: [
        'feature:environment',
        'feature:environment:enabled',
        'feature:postprocessing',
        'feature:postprocessing:enabled',
        'feature:shadow',
        'feature:shadow:enabled',
      ],
      summary: {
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
    }) as never
    ;(modules.environmentManager.state as { support: unknown }).support = {
      activeBackend: 'unknown',
      mode: 'degraded',
      reason:
        'EnvironmentManager is running without a resolved WebGL backend, so PMREM preprocessing is unavailable and environment textures stay on the direct texture path.',
    }
    ;(modules.postProcessingManager.state as { support: unknown }).support = {
      activeBackend: 'unknown',
      mode: 'unsupported',
      reason:
        'PostProcessingManager is running before a renderer backend is fully resolved, so it falls back to the raw renderer.',
    }
    ;(modules.shadowManager.state as { support: unknown }).support = {
      activeBackend: 'unknown',
      mode: 'unsupported',
      reason:
        'ShadowManager is running before a renderer backend is fully resolved, so shadow controls stay disabled.',
    }
    mockCreateEngineModules.mockImplementation(() => modules)

    const kernel = await EngineKernel.create(container, {
      features: {
        environment: {
          enabled: true,
        },
        postprocessing: {
          enabled: true,
        },
        shadow: {
          enabled: true,
        },
      },
    })

    expect(kernel.getCapabilityState()).toMatchObject({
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
    })
    expect(kernel.hasFeature('environment')).toBe(true)
    expect(kernel.hasFeature('postprocessing')).toBe(false)
    expect(kernel.hasFeature('shadow')).toBe(false)
    expect(kernel.hasFeature('support:environment:degraded')).toBe(true)
    expect(kernel.hasFeature('support:postprocessing:unsupported')).toBe(true)
    expect(kernel.hasFeature('support:shadow:unsupported')).toBe(true)
    expect(kernel.getEnvironmentState()).toMatchObject({
      support: {
        activeBackend: 'unknown',
        mode: 'degraded',
      },
    })
    expect(kernel.getPostProcessingState()).toMatchObject({
      support: {
        activeBackend: 'unknown',
        mode: 'unsupported',
      },
    })
    expect(kernel.getShadowState()).toMatchObject({
      enabled: false,
      support: {
        activeBackend: 'unknown',
        mode: 'unsupported',
      },
      quality: 'medium',
      bias: -0.0006,
      normalBias: 0.01,
      coverage: 40,
      maxDistance: 200,
    })
    expect(kernel.getDiagnosticsSnapshot()).toMatchObject({
      backend: 'unknown',
      features: expect.arrayContaining([
        'support:environment:degraded',
        'support:postprocessing:unsupported',
        'support:shadow:unsupported',
      ]),
    })
  })

  it('bridges semantic multi-channel texture operations through the texture manager', async () => {
    const container = { innerHTML: 'active' } as HTMLElement
    const modules = createMockModules()
    modules.textureManager.state = {
      activeOverrideCount: 1,
      cachedTextureCount: 2,
      registeredTextureCount: 1,
      overrides: [
        {
          objectId: 'mesh-1',
          name: 'robot',
          colorMapUrl: '/textures/color.png',
          normalMapUrl: '/textures/normal.png',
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
    }
    modules.textureManager.applyColorMapByName = vi.fn(async () => true)
    modules.textureManager.applyColorMapById = vi.fn(async () => true)
    modules.textureManager.applyNormalMapByName = vi.fn(async () => true)
    modules.textureManager.applyNormalMapById = vi.fn(async () => true)
    modules.textureManager.applyRoughnessMapByName = vi.fn(async () => true)
    modules.textureManager.applyRoughnessMapById = vi.fn(async () => true)
    modules.textureManager.applyMetalnessMapByName = vi.fn(async () => true)
    modules.textureManager.applyMetalnessMapById = vi.fn(async () => true)
    modules.textureManager.registerDataTexture = vi.fn(() => ({
      id: 'data-albedo',
      kind: 'data',
      label: 'Data Albedo',
      width: 1,
      height: 1,
      format: 1023,
      colorSpace: 'srgb',
      sourceUrl: null,
      createdAt: 123,
    }))
    modules.textureManager.registerCanvasTexture = vi.fn(() => ({
      id: 'canvas-ui',
      kind: 'canvas',
      label: 'Canvas UI',
      width: 128,
      height: 64,
      format: null,
      colorSpace: 'srgb',
      sourceUrl: null,
      createdAt: 456,
    }))
    modules.textureManager.registerVideoTexture = vi.fn(() => ({
      id: 'video-feed',
      kind: 'video',
      label: 'Video Feed',
      width: 1920,
      height: 1080,
      format: null,
      colorSpace: 'srgb',
      sourceUrl: '/video/feed.mp4',
      createdAt: 789,
    }))
    modules.textureManager.clearRegisteredTexture = vi.fn(() => true)
    modules.textureManager.clearRegisteredTextures = vi.fn()
    modules.textureManager.clearChannelByName = vi.fn(() => true)
    modules.textureManager.clearChannelById = vi.fn(() => true)
    modules.textureManager.clearByName = vi.fn(() => true)
    modules.textureManager.clearById = vi.fn(() => true)
    ;(modules.selectionManager as { current: unknown }).current = {
      objectId: 'mesh-1',
      name: 'robot',
      type: 'Mesh',
      point: [0, 0, 0],
      distance: 1,
      clientX: 12,
      clientY: 18,
    }
    mockCreateEngineModules.mockImplementation(() => modules)

    const kernel = await EngineKernel.create(container)

    expect(kernel.getTextureState()).toEqual({
      activeOverrideCount: 1,
      cachedTextureCount: 2,
      registeredTextureCount: 1,
      overrides: [
        {
          objectId: 'mesh-1',
          name: 'robot',
          colorMapUrl: '/textures/color.png',
          normalMapUrl: '/textures/normal.png',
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
    })
    await expect(kernel.applyColorMapByName('robot', '/textures/color.png')).resolves.toBe(true)
    await expect(kernel.applyColorMapToSelection('/textures/color.png')).resolves.toBe(true)
    await expect(kernel.applyNormalMapByName('robot', '/textures/normal.png')).resolves.toBe(
      true
    )
    await expect(kernel.applyNormalMapToSelection('/textures/normal.png')).resolves.toBe(true)
    await expect(
      kernel.applyRoughnessMapByName('robot', '/textures/roughness.png')
    ).resolves.toBe(true)
    await expect(
      kernel.applyRoughnessMapToSelection('/textures/roughness.png')
    ).resolves.toBe(true)
    await expect(
      kernel.applyMetalnessMapByName('robot', '/textures/metalness.png')
    ).resolves.toBe(true)
    await expect(
      kernel.applyMetalnessMapToSelection('/textures/metalness.png')
    ).resolves.toBe(true)
    expect(
      kernel.registerDataTexture(new Uint8Array([255, 0, 0, 255]), {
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
      kernel.registerCanvasTexture({ width: 128, height: 64 } as HTMLCanvasElement, {
        id: 'canvas-ui',
        label: 'Canvas UI',
        createdAt: 456,
      })
    ).toMatchObject({
      id: 'canvas-ui',
      kind: 'canvas',
    })
    expect(
      kernel.registerVideoTexture({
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
    expect(kernel.clearRegisteredTexture('data-albedo')).toBe(true)
    kernel.clearRegisteredTextures()
    expect(kernel.clearTextureChannelByName('robot', 'normal-map')).toBe(true)
    expect(kernel.clearSelectionTextureChannel('roughness-map')).toBe(true)
    expect(kernel.clearTextureByName('robot')).toBe(true)
    expect(kernel.clearSelectionTexture()).toBe(true)
    kernel.clearAllTextureOverrides()

    expect(modules.textureManager.applyColorMapByName).toHaveBeenCalledWith(
      'robot',
      '/textures/color.png'
    )
    expect(modules.textureManager.applyColorMapById).toHaveBeenCalledWith(
      'mesh-1',
      '/textures/color.png'
    )
    expect(modules.textureManager.applyNormalMapByName).toHaveBeenCalledWith(
      'robot',
      '/textures/normal.png'
    )
    expect(modules.textureManager.applyNormalMapById).toHaveBeenCalledWith(
      'mesh-1',
      '/textures/normal.png'
    )
    expect(modules.textureManager.applyRoughnessMapByName).toHaveBeenCalledWith(
      'robot',
      '/textures/roughness.png'
    )
    expect(modules.textureManager.applyRoughnessMapById).toHaveBeenCalledWith(
      'mesh-1',
      '/textures/roughness.png'
    )
    expect(modules.textureManager.applyMetalnessMapByName).toHaveBeenCalledWith(
      'robot',
      '/textures/metalness.png'
    )
    expect(modules.textureManager.applyMetalnessMapById).toHaveBeenCalledWith(
      'mesh-1',
      '/textures/metalness.png'
    )
    expect(modules.textureManager.registerDataTexture).toHaveBeenCalled()
    expect(modules.textureManager.registerCanvasTexture).toHaveBeenCalled()
    expect(modules.textureManager.registerVideoTexture).toHaveBeenCalled()
    expect(modules.textureManager.clearRegisteredTexture).toHaveBeenCalledWith(
      'data-albedo'
    )
    expect(modules.textureManager.clearRegisteredTextures).toHaveBeenCalled()
    expect(modules.textureManager.clearChannelByName).toHaveBeenCalledWith(
      'robot',
      'normal-map'
    )
    expect(modules.textureManager.clearChannelById).toHaveBeenCalledWith(
      'mesh-1',
      'roughness-map'
    )
    expect(modules.textureManager.clearByName).toHaveBeenCalledWith('robot')
    expect(modules.textureManager.clearById).toHaveBeenCalledWith('mesh-1')
    expect(modules.textureManager.clearAll).toHaveBeenCalled()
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

  it('bridges measurement operations through the measurement manager', async () => {
    const container = { innerHTML: 'active' } as HTMLElement
    const modules = createMockModules()
    mockCreateEngineModules.mockImplementation(() => modules)

    const kernel = await EngineKernel.create(container)

    expect(kernel.getMeasurementState()).toMatchObject({
      count: 1,
      measurements: [
        {
          id: 'measure-1',
          distance: 5,
        },
      ],
    })
    expect(
      kernel.measureDistanceBetweenPoints([0, 0, 0], [0, 0, 2], {
        id: 'measure-points',
        label: 'points',
        createdAt: 456,
      })
    ).toMatchObject({
      id: 'measure-points',
      distance: 2,
    })
    expect(
      kernel.measureDistanceBetweenObjects('robot', 'target', {
        id: 'measure-objects',
        label: 'objects',
        createdAt: 789,
      })
    ).toMatchObject({
      id: 'measure-objects',
      distance: 3,
    })
    expect(
      kernel.measureAngleBetweenPoints(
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
      kernel.measureTriangleAreaBetweenPoints(
        [0, 0, 0],
        [4, 0, 0],
        [0, 3, 0],
        { id: 'measure-area', label: 'area', createdAt: 791 }
      )
    ).toMatchObject({
      id: 'measure-area',
      area: 6,
    })
    expect(kernel.clearMeasurement('measure-1')).toBe(true)
    kernel.clearAllMeasurements()

    expect(modules.measurementManager.measureDistanceBetweenPoints).toHaveBeenCalledWith(
      [0, 0, 0],
      [0, 0, 2],
      {
        id: 'measure-points',
        label: 'points',
        createdAt: 456,
      }
    )
    expect(modules.measurementManager.measureDistanceBetweenObjects).toHaveBeenCalledWith(
      'robot',
      'target',
      {
        id: 'measure-objects',
        label: 'objects',
        createdAt: 789,
      }
    )
    expect(modules.measurementManager.measureAngleBetweenPoints).toHaveBeenCalledWith(
      [1, 0, 0],
      [0, 0, 0],
      [0, 1, 0],
      {
        id: 'measure-angle',
        label: 'angle',
        createdAt: 790,
      }
    )
    expect(
      modules.measurementManager.measureTriangleAreaBetweenPoints
    ).toHaveBeenCalledWith(
      [0, 0, 0],
      [4, 0, 0],
      [0, 3, 0],
      {
        id: 'measure-area',
        label: 'area',
        createdAt: 791,
      }
    )
    expect(modules.measurementManager.clearMeasurement).toHaveBeenCalledWith('measure-1')
    expect(modules.measurementManager.clearAll).toHaveBeenCalled()
  })

  it('bridges annotation operations through the annotation manager', async () => {
    const container = { innerHTML: 'active' } as HTMLElement
    const modules = createMockModules()
    mockCreateEngineModules.mockImplementation(() => modules)

    const kernel = await EngineKernel.create(container)

    expect(kernel.getAnnotationState()).toMatchObject({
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
      kernel.addWorldAnnotationLabel('World label', [0, 1, 2], {
        id: 'annotation-world',
        label: 'world',
        createdAt: 456,
      })
    ).toMatchObject({
      id: 'annotation-world',
      anchor: {
        kind: 'world',
      },
    })
    expect(
      kernel.addObjectAnnotationLabel('robot', 'Object label', {
        id: 'annotation-object',
        label: 'object',
        createdAt: 789,
      })
    ).toMatchObject({
      id: 'annotation-object',
      anchor: {
        kind: 'object',
        objectName: 'robot',
      },
    })
    expect(
      kernel.updateAnnotation('annotation-1', {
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
    expect(kernel.setAnnotationVisible('annotation-1', false)).toBe(true)
    expect(kernel.clearAnnotation('annotation-1')).toBe(true)
    kernel.clearAllAnnotations()

    expect(modules.annotationManager.addWorldLabel).toHaveBeenCalledWith(
      'World label',
      [0, 1, 2],
      {
        id: 'annotation-world',
        label: 'world',
        createdAt: 456,
      }
    )
    expect(modules.annotationManager.addObjectLabel).toHaveBeenCalledWith(
      'robot',
      'Object label',
      {
        id: 'annotation-object',
        label: 'object',
        createdAt: 789,
      }
    )
    expect(modules.annotationManager.updateAnnotation).toHaveBeenCalledWith(
      'annotation-1',
      {
        text: 'Updated label',
        label: 'updated',
        className: 'selected',
        visible: false,
        position: [3, 2, 1],
        updatedAt: 999,
      }
    )
    expect(modules.annotationManager.setVisible).toHaveBeenCalledWith(
      'annotation-1',
      false
    )
    expect(modules.annotationManager.clearAnnotation).toHaveBeenCalledWith(
      'annotation-1'
    )
    expect(modules.annotationManager.clearAll).toHaveBeenCalled()
  })

  it('bridges inspector state through the inspector manager', async () => {
    const container = { innerHTML: 'active' } as HTMLElement
    const modules = createMockModules()
    mockCreateEngineModules.mockImplementation(() => modules)

    const kernel = await EngineKernel.create(container)

    expect(kernel.getInspectorState()).toMatchObject({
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
  })

  it('bridges performance profiler state through the performance profiler', async () => {
    const container = { innerHTML: 'active' } as HTMLElement
    const modules = createMockModules()
    mockCreateEngineModules.mockImplementation(() => modules)

    const kernel = await EngineKernel.create(container)

    expect(kernel.getPerformanceState()).toMatchObject({
      frameCount: 120,
      renderedFrameCount: 118,
      estimatedFps: 58.8235294117647,
      renderInfo: {
        calls: 12,
        triangles: 2048,
        textures: 3,
      },
    })
  })

  it('bridges debug panel state through the debug manager', async () => {
    const container = { innerHTML: 'active' } as HTMLElement
    const modules = createMockModules()
    mockCreateEngineModules.mockImplementation(() => modules)

    const kernel = await EngineKernel.create(container)

    expect(kernel.getDebugState()).toMatchObject({
      backend: 'webgl',
      runtimeState: {
        engineState: 'running',
        rendererInitialized: true,
      },
      counters: {
        objects: 2,
        materials: 1,
        textures: 1,
      },
      assetPipeline: {
        supportedModelExtensions: ['gltf', 'glb', 'fbx', 'obj', 'stl', 'ply', 'dae', '3mf', 'vtk'],
        ktx2Configured: false,
        meshoptDecoderConfigured: false,
      },
      performance: {
        frameCount: 120,
        renderedFrameCount: 118,
      },
      inspector: {
        objectCount: 2,
      },
    })
  })

  it('bridges overlay operations through the overlay manager', async () => {
    const container = { innerHTML: 'active' } as HTMLElement
    const modules = createMockModules()
    mockCreateEngineModules.mockImplementation(() => modules)

    const kernel = await EngineKernel.create(container)

    expect(kernel.getOverlayState()).toMatchObject({
      count: 2,
      visibleCount: 2,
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
      kernel.addCss3DWorldOverlay('<div>World</div>', [0, 1, 2], {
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
      kernel.addCss3DObjectOverlay('robot', '<div>Object</div>', {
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
      kernel.addHudOverlayItem('HUD', [8, 12], {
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
      kernel.updateOverlay('overlay-css3d', {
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
    expect(kernel.setOverlayVisible('overlay-css3d', false)).toBe(true)
    expect(kernel.clearOverlay('overlay-css3d')).toBe(true)
    kernel.clearAllOverlays()

    expect(modules.overlayManager.addCss3DWorld).toHaveBeenCalledWith(
      '<div>World</div>',
      [0, 1, 2],
      {
        id: 'overlay-world',
        label: 'world',
        createdAt: 789,
      }
    )
    expect(modules.overlayManager.addCss3DObject).toHaveBeenCalledWith(
      'robot',
      '<div>Object</div>',
      {
        id: 'overlay-object',
        label: 'object',
        createdAt: 790,
      }
    )
    expect(modules.overlayManager.addHudItem).toHaveBeenCalledWith('HUD', [8, 12], {
      id: 'overlay-hud-new',
      label: 'hud',
      createdAt: 791,
    })
    expect(modules.overlayManager.updateOverlay).toHaveBeenCalledWith(
      'overlay-css3d',
      {
        content: '<div>Updated</div>',
        label: 'updated',
        className: 'selected',
        visible: false,
        position: [3, 2, 1],
        updatedAt: 999,
      }
    )
    expect(modules.overlayManager.setVisible).toHaveBeenCalledWith(
      'overlay-css3d',
      false
    )
    expect(modules.overlayManager.clearOverlay).toHaveBeenCalledWith(
      'overlay-css3d'
    )
    expect(modules.overlayManager.clearAll).toHaveBeenCalled()
  })

  it('bridges post-processing controls through the post-processing manager', async () => {
    const container = { innerHTML: 'active' } as HTMLElement
    const modules = createMockModules()
    mockCreateEngineModules.mockImplementation(() => modules)

    const kernel = await EngineKernel.create(container)

    expect(kernel.getPostProcessingState()).toMatchObject({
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
      semanticBase: {
        kind: 'manual',
        label: null,
      },
      overrideKeys: [],
    })
    kernel.setPostProcessingEnabled(true)
    kernel.applyPostProcessingPreset('clarity')
    kernel.applyPostProcessingQualityProfile('quality')
    kernel.applyPostProcessingViewMode('inspect')
    kernel.setPostProcessingPassOrder('bloom-before-outline')
    kernel.applyPostProcessingBloomStyle('dramatic')
    kernel.applyPostProcessingOutlineStyle('bold')
    kernel.setPostProcessingOutlineScope('selection-only')
    kernel.restorePostProcessingBaseSemantic()
    kernel.applyPostProcessingVisualStyle('cinematic')
    kernel.applyPostProcessingAntiAliasingStyle('refined')
    kernel.applyPostProcessingOutputStyle('filmic')
    kernel.setPostProcessingResolutionStrategy('auto-quality')
    kernel.setPostProcessingResolutionScale(1.3)
    kernel.setPostProcessingToneMapping('aces')
    kernel.setPostProcessingToneMappingExposure(1.8)
    kernel.setPostProcessingOutputColorSpace('linear-srgb')
    kernel.setOutlineEnabled(true)
    kernel.setBloomEnabled(true)
    kernel.setFxaaEnabled(true)
    kernel.setBloomStrength(1.5)
    kernel.setBloomRadius(0.4)
    kernel.setBloomThreshold(0.7)

    expect(modules.postProcessingManager.setEnabled).toHaveBeenCalledWith(true)
    expect(modules.postProcessingManager.applyPreset).toHaveBeenCalledWith('clarity')
    expect(modules.postProcessingManager.applyQualityProfile).toHaveBeenCalledWith('quality')
    expect(modules.postProcessingManager.applyViewMode).toHaveBeenCalledWith('inspect')
    expect(modules.postProcessingManager.setPassOrder).toHaveBeenCalledWith(
      'bloom-before-outline'
    )
    expect(modules.postProcessingManager.applyBloomStyle).toHaveBeenCalledWith('dramatic')
    expect(modules.postProcessingManager.applyOutlineStyle).toHaveBeenCalledWith('bold')
    expect(modules.postProcessingManager.setOutlineScope).toHaveBeenCalledWith(
      'selection-only'
    )
    expect(modules.postProcessingManager.restoreBaseSemantic).toHaveBeenCalled()
    expect(modules.postProcessingManager.applyVisualStyle).toHaveBeenCalledWith('cinematic')
    expect(modules.postProcessingManager.applyAntiAliasingStyle).toHaveBeenCalledWith('refined')
    expect(modules.postProcessingManager.applyOutputStyle).toHaveBeenCalledWith('filmic')
    expect(modules.postProcessingManager.setResolutionStrategy).toHaveBeenCalledWith(
      'auto-quality'
    )
    expect(modules.postProcessingManager.setResolutionScale).toHaveBeenCalledWith(1.3)
    expect(modules.postProcessingManager.setToneMapping).toHaveBeenCalledWith('aces')
    expect(modules.postProcessingManager.setToneMappingExposure).toHaveBeenCalledWith(1.8)
    expect(modules.postProcessingManager.setOutputColorSpace).toHaveBeenCalledWith(
      'linear-srgb'
    )
    expect(modules.postProcessingManager.setOutlineEnabled).toHaveBeenCalledWith(true)
    expect(modules.postProcessingManager.setBloomEnabled).toHaveBeenCalledWith(true)
    expect(modules.postProcessingManager.setFxaaEnabled).toHaveBeenCalledWith(true)
    expect(modules.postProcessingManager.setBloomStrength).toHaveBeenCalledWith(1.5)
    expect(modules.postProcessingManager.setBloomRadius).toHaveBeenCalledWith(0.4)
    expect(modules.postProcessingManager.setBloomThreshold).toHaveBeenCalledWith(0.7)
  })

  it('bridges compute task operations through the compute manager', async () => {
    const container = { innerHTML: 'active' } as HTMLElement
    const modules = createMockModules()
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

    modules.computeManager.state = {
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
    }
    modules.computeManager.registerResource = vi.fn(() => true)
    modules.computeManager.registerTask = vi.fn(() => true)
    modules.computeManager.unregisterResource = vi.fn(() => true)
    modules.computeManager.unregisterTask = vi.fn(() => true)
    modules.computeManager.runTask = vi.fn(async () => undefined)
    mockCreateEngineModules.mockImplementation(() => modules)

    const kernel = await EngineKernel.create(container)

    expect(kernel.getComputeState()).toEqual(modules.computeManager.state)
    expect(kernel.registerComputeResource(resourceDefinition)).toBe(true)
    expect(kernel.registerComputeTask(definition)).toBe(true)
    expect(kernel.unregisterComputeResource('cloth-positions')).toBe(true)
    expect(kernel.unregisterComputeTask('simulate-cloth')).toBe(true)
    await expect(kernel.runComputeTask('simulate-cloth')).resolves.toBeUndefined()

    expect(modules.computeManager.registerResource).toHaveBeenCalledWith(resourceDefinition)
    expect(modules.computeManager.registerTask).toHaveBeenCalledWith(definition)
    expect(modules.computeManager.unregisterResource).toHaveBeenCalledWith('cloth-positions')
    expect(modules.computeManager.unregisterTask).toHaveBeenCalledWith('simulate-cloth')
    expect(modules.computeManager.runTask).toHaveBeenCalledWith('simulate-cloth')
  })

  it('bridges tsl graph operations through the tsl manager', async () => {
    const container = { innerHTML: 'active' } as HTMLElement
    const modules = createMockModules()
    const definition = {
      id: 'toon-surface',
      label: 'Toon Surface',
      backend: 'webgpu' as const,
      activate: vi.fn(),
      deactivate: vi.fn(),
    }

    modules.tslManager.state = {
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
    }
    modules.tslManager.registerGraph = vi.fn(() => true)
    modules.tslManager.unregisterGraph = vi.fn(() => true)
    modules.tslManager.activateGraph = vi.fn(async () => undefined)
    modules.tslManager.deactivateGraph = vi.fn(async () => true)
    mockCreateEngineModules.mockImplementation(() => modules)

    const kernel = await EngineKernel.create(container)

    expect(kernel.getTSLState()).toEqual(modules.tslManager.state)
    expect(kernel.registerTSLGraph(definition)).toBe(true)
    expect(kernel.unregisterTSLGraph('toon-surface')).toBe(true)
    await expect(kernel.activateTSLGraph('toon-surface')).resolves.toBeUndefined()
    await expect(kernel.deactivateTSLGraph('toon-surface')).resolves.toBe(true)

    expect(modules.tslManager.registerGraph).toHaveBeenCalledWith(definition)
    expect(modules.tslManager.unregisterGraph).toHaveBeenCalledWith('toon-surface')
    expect(modules.tslManager.activateGraph).toHaveBeenCalledWith('toon-surface')
    expect(modules.tslManager.deactivateGraph).toHaveBeenCalledWith('toon-surface')
  })

  it('bridges webgpu post-fx pipeline and effect operations through the webgpu post-fx manager', async () => {
    const container = { innerHTML: 'active' } as HTMLElement
    const modules = createMockModules()
    const pipelineDefinition = {
      id: 'bloom-composite',
      label: 'Bloom Composite',
      kind: 'render' as const,
      stage: 'composite' as const,
    }
    const effectDefinition = {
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

    modules.webgpuPostFXManager.state = {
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
    }
    modules.webgpuPostFXManager.registerPipeline = vi.fn(() => true)
    modules.webgpuPostFXManager.registerEffect = vi.fn(() => true)
    modules.webgpuPostFXManager.unregisterPipeline = vi.fn(() => true)
    modules.webgpuPostFXManager.unregisterEffect = vi.fn(() => true)
    modules.webgpuPostFXManager.enableEffect = vi.fn(async () => undefined)
    modules.webgpuPostFXManager.disableEffect = vi.fn(async () => true)
    mockCreateEngineModules.mockImplementation(() => modules)

    const kernel = await EngineKernel.create(container)

    expect(kernel.getWebGPUPostFXState()).toEqual(modules.webgpuPostFXManager.state)
    expect(kernel.registerWebGPUPostFXPipeline(pipelineDefinition)).toBe(true)
    expect(kernel.registerWebGPUPostFXEffect(effectDefinition)).toBe(true)
    expect(kernel.unregisterWebGPUPostFXPipeline('bloom-composite')).toBe(true)
    expect(kernel.unregisterWebGPUPostFXEffect('webgpu-bloom')).toBe(true)
    await expect(kernel.enableWebGPUPostFXEffect('webgpu-bloom')).resolves.toBeUndefined()
    await expect(kernel.disableWebGPUPostFXEffect('webgpu-bloom')).resolves.toBe(true)

    expect(modules.webgpuPostFXManager.registerPipeline).toHaveBeenCalledWith(
      pipelineDefinition
    )
    expect(modules.webgpuPostFXManager.registerEffect).toHaveBeenCalledWith(effectDefinition)
    expect(modules.webgpuPostFXManager.unregisterPipeline).toHaveBeenCalledWith(
      'bloom-composite'
    )
    expect(modules.webgpuPostFXManager.unregisterEffect).toHaveBeenCalledWith(
      'webgpu-bloom'
    )
    expect(modules.webgpuPostFXManager.enableEffect).toHaveBeenCalledWith('webgpu-bloom')
    expect(modules.webgpuPostFXManager.disableEffect).toHaveBeenCalledWith('webgpu-bloom')
  })

  it('bridges xr capability and session operations through the xr manager', async () => {
    const container = { innerHTML: 'active' } as HTMLElement
    const modules = createMockModules()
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

    modules.xrManager.state = {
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
    }
    modules.xrManager.registerCapability = vi.fn(() => true)
    modules.xrManager.registerSession = vi.fn(() => true)
    modules.xrManager.unregisterCapability = vi.fn(() => true)
    modules.xrManager.unregisterSession = vi.fn(() => true)
    modules.xrManager.startSession = vi.fn(async () => undefined)
    modules.xrManager.stopSession = vi.fn(async () => true)
    mockCreateEngineModules.mockImplementation(() => modules)

    const kernel = await EngineKernel.create(container)

    expect(kernel.getXRState()).toEqual(modules.xrManager.state)
    expect(kernel.registerXRCapability(capabilityDefinition)).toBe(true)
    expect(kernel.registerXRSession(definition)).toBe(true)
    expect(kernel.unregisterXRCapability('local-floor')).toBe(true)
    expect(kernel.unregisterXRSession('showroom-vr')).toBe(true)
    await expect(kernel.startXRSession('showroom-vr')).resolves.toBeUndefined()
    await expect(kernel.stopXRSession('showroom-vr')).resolves.toBe(true)

    expect(modules.xrManager.registerCapability).toHaveBeenCalledWith(
      capabilityDefinition
    )
    expect(modules.xrManager.registerSession).toHaveBeenCalledWith(definition)
    expect(modules.xrManager.unregisterCapability).toHaveBeenCalledWith(
      'local-floor'
    )
    expect(modules.xrManager.unregisterSession).toHaveBeenCalledWith('showroom-vr')
    expect(modules.xrManager.startSession).toHaveBeenCalledWith('showroom-vr')
    expect(modules.xrManager.stopSession).toHaveBeenCalledWith('showroom-vr')
  })

  it('bridges physics backend, world, and body operations through the physics manager', async () => {
    const container = { innerHTML: 'active' } as HTMLElement
    const modules = createMockModules()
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

    modules.physicsManager.state = {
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
    }
    modules.physicsManager.registerBackend = vi.fn(() => true)
    modules.physicsManager.registerWorld = vi.fn(() => true)
    modules.physicsManager.unregisterBackend = vi.fn(() => true)
    modules.physicsManager.unregisterWorld = vi.fn(() => true)
    modules.physicsManager.registerBody = vi.fn(() => true)
    modules.physicsManager.unregisterBody = vi.fn(() => true)
    modules.physicsManager.startWorld = vi.fn(async () => undefined)
    modules.physicsManager.stopWorld = vi.fn(async () => true)
    modules.physicsManager.stepWorld = vi.fn(async () => undefined)
    mockCreateEngineModules.mockImplementation(() => modules)

    const kernel = await EngineKernel.create(container)

    expect(kernel.getPhysicsState()).toEqual(modules.physicsManager.state)
    expect(kernel.registerPhysicsBackend(backendDefinition)).toBe(true)
    expect(kernel.registerPhysicsWorld(worldDefinition)).toBe(true)
    expect(kernel.unregisterPhysicsBackend('rapier-runtime')).toBe(true)
    expect(kernel.unregisterPhysicsWorld('default-world')).toBe(true)
    expect(kernel.registerPhysicsBody(bodyDefinition)).toBe(true)
    expect(kernel.unregisterPhysicsBody('robot-body')).toBe(true)
    await expect(kernel.startPhysicsWorld('default-world')).resolves.toBeUndefined()
    await expect(kernel.stepPhysicsWorld('default-world', 1 / 60)).resolves.toBeUndefined()
    await expect(kernel.stopPhysicsWorld('default-world')).resolves.toBe(true)

    expect(modules.physicsManager.registerBackend).toHaveBeenCalledWith(
      backendDefinition
    )
    expect(modules.physicsManager.registerWorld).toHaveBeenCalledWith(worldDefinition)
    expect(modules.physicsManager.unregisterBackend).toHaveBeenCalledWith(
      'rapier-runtime'
    )
    expect(modules.physicsManager.unregisterWorld).toHaveBeenCalledWith('default-world')
    expect(modules.physicsManager.registerBody).toHaveBeenCalledWith(bodyDefinition)
    expect(modules.physicsManager.unregisterBody).toHaveBeenCalledWith('robot-body')
    expect(modules.physicsManager.startWorld).toHaveBeenCalledWith('default-world')
    expect(modules.physicsManager.stepWorld).toHaveBeenCalledWith('default-world', 1 / 60)
    expect(modules.physicsManager.stopWorld).toHaveBeenCalledWith('default-world')
  })

  it('bridges time and animation operations through dedicated managers', async () => {
    const container = { innerHTML: 'active' } as HTMLElement
    const modules = createMockModules()
    vi.spyOn(Math, 'random').mockReturnValueOnce(0.6).mockReturnValueOnce(0.5)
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
    const animationSequenceOptions = {
      mode: 'repeat-sequence' as const,
      speed: 1.2,
      fadeInSeconds: 0.05,
      transitionSeconds: 0.15,
      clampWhenFinished: false,
    }
    const animationTransitionOptions = {
      transitionSeconds: 0.3,
      speed: 1.1,
      fadeInSeconds: 0.05,
    }
    const animationRandomTransitionOptions = {
      ...animationTransitionOptions,
      mode: 'idle-only' as const,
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
        paused: true,
      },
      {
        name: 'Jump',
        duration: 0.9,
        playing: false,
        paused: false,
      },
    ])
    modules.animationManager.playClip = vi.fn(() => true)
    modules.animationManager.playSequence = vi.fn(() => true)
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
      sequenceCount: 0,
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
        paused: true,
      },
      {
        name: 'Jump',
        duration: 0.9,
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
        paused: true,
      },
      {
        name: 'Jump',
        duration: 0.9,
        playing: false,
        paused: false,
      },
    ])
    expect(kernel.playAnimationClipByName('robot', 'Idle', animationOptions)).toBe(true)
    expect(
      kernel.playAnimationSequenceByName('robot', ['Idle', 'Run'], animationSequenceOptions)
    ).toBe(true)
    expect(kernel.playSelectionAnimationClip(undefined, animationOptions)).toBe(true)
    expect(
      kernel.playSelectionAnimationSequence(['Idle', 'Jump'], animationSequenceOptions)
    ).toBe(true)
    expect(kernel.transitionAnimationClipByName('robot', 'Idle', animationTransitionOptions)).toBe(true)
    expect(
      kernel.transitionToRandomAnimationClipByName('robot', animationRandomTransitionOptions)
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
    expect(modules.animationManager.playSequence).toHaveBeenNthCalledWith(
      1,
      selectedObject,
      ['Idle', 'Run'],
      animationSequenceOptions
    )
    expect(modules.animationManager.playClip).toHaveBeenNthCalledWith(
      2,
      selectedObject,
      undefined,
      animationOptions
    )
    expect(modules.animationManager.playSequence).toHaveBeenNthCalledWith(
      2,
      selectedObject,
      ['Idle', 'Jump'],
      animationSequenceOptions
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
      'Jump',
      animationRandomTransitionOptions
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
      'Jump',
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
