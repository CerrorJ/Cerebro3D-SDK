#!/usr/bin/env node

import {
  createSummaryOutput,
  readModelExtension,
  SUPPORTED_MODEL_EXTENSIONS,
} from './run-phase-f-provider-browser-smoke.mjs'
import {
  PHASE_F_PROVIDER_SMOKE_MANIFEST,
  parseCoverageMinimum,
  resolveProviderSmokeRunOutcome,
} from './evaluate-phase-f-provider-smoke.mjs'

assertEqual(parseCoverageMinimum('0'), 0, 'Expected minimum coverage 0 to parse.')
assertEqual(parseCoverageMinimum('5'), 5, 'Expected maximum coverage 5 to parse.')
assertEqual(parseCoverageMinimum('all'), 'all', 'Expected coverage "all" to parse.')
assertThrows(
  () => parseCoverageMinimum('6'),
  'Expected --min-provider-result-coverage to be an integer from 0 to 5, or "all".',
  'Expected coverage values above provider count to fail.'
)
assertThrows(
  () => parseCoverageMinimum('-1'),
  'Expected --min-provider-result-coverage to be an integer from 0 to 5, or "all".',
  'Expected negative coverage values to fail.'
)
assertEqual(
  SUPPORTED_MODEL_EXTENSIONS.join(','),
  'gltf,glb,fbx,obj,stl,ply,dae,3mf,vtk',
  'Expected provider browser smoke to expose the full alpha loader extension set.'
)
assertEqual(
  readModelExtension('PLY'),
  'ply',
  'Expected provider browser smoke to accept uppercase PLY extension input.'
)
assertEqual(
  readModelExtension('3mf'),
  '3mf',
  'Expected provider browser smoke to accept 3MF extension input.'
)
assertThrows(
  () => readModelExtension('zip'),
  'Expected --load-model-extension to be one of: gltf, glb, fbx, obj, stl, ply, dae, 3mf, vtk.',
  'Expected unsupported model extensions to fail.'
)

const smokeOutput = {
  url: 'http://127.0.0.1:5173/?backend=webgpu',
  requestedBackend: 'webgpu',
  outputSchemaVersion: 1,
  bridgeVersion: 1,
  statusMessage: 'Completed the Phase F provider smoke path with expected blocked paths',
  sceneSerialization: {
    schemaVersion: 1,
    sdkVersion: '1.0.0-test',
    generatedAt: 123,
    summary: {
      rootChildren: 1,
      totalObjects: 2,
      loadedModelCount: 1,
      loadedModelNames: ['PhaseFProviderSmokeFixture'],
    },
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
        totalEntryCount: 1,
        textureEntryCount: 1,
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
        ktx2TranscoderPath: '/basis/',
        ktx2Configured: true,
        meshoptDecoderConfigured: true,
      },
    },
    objects: [
      {
        id: 'fixture-root',
        name: 'PhaseFProviderSmokeFixture',
      },
    ],
  },
  sceneExport: {
    kind: 'scene-json',
    filename: 'cerebro3d-playground-scene.json',
    mimeType: 'application/vnd.cerebro3d.scene+json',
    text: JSON.stringify({
      schemaVersion: 1,
      sdkVersion: '1.0.0-test',
      generatedAt: 123,
      summary: {
        rootChildren: 1,
        totalObjects: 2,
        loadedModelCount: 1,
        loadedModelNames: ['PhaseFProviderSmokeFixture'],
      },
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
          totalEntryCount: 1,
          textureEntryCount: 1,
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
          ktx2TranscoderPath: '/basis/',
          ktx2Configured: true,
          meshoptDecoderConfigured: true,
        },
      },
      objects: [
        {
          id: 'fixture-root',
          name: 'PhaseFProviderSmokeFixture',
        },
      ],
    }),
    bytes: {
      byteLength: 256,
    },
    createdAt: 123,
  },
  measurementState: {
    count: 1,
    measurements: [
      {
        id: 'playground-measurement-probe',
        kind: 'distance',
        label: 'Playground measurement probe',
        from: {
          objectId: null,
          objectName: null,
          position: [0, 0, 0],
        },
        to: {
          objectId: null,
          objectName: null,
          position: [1, 1, 1],
        },
        distance: Math.sqrt(3),
        unit: 'world',
        createdAt: 123,
      },
    ],
  },
  annotationState: {
    count: 1,
    visibleCount: 1,
    annotations: [
      {
        id: 'playground-annotation-probe',
        layer: 'css2d',
        text: 'Playground CSS2D annotation probe',
        label: 'Annotation probe',
        className: 'playground-annotation-probe',
        visible: true,
        anchor: {
          kind: 'world',
          objectId: null,
          objectName: null,
          position: [0, 1.25, 0],
        },
        createdAt: 123,
        updatedAt: 123,
      },
    ],
  },
  overlayState: {
    count: 2,
    visibleCount: 2,
    css3dCount: 1,
    hudCount: 1,
    overlays: [
      {
        id: 'playground-hud-overlay-probe',
        layer: 'hud',
        content: 'Playground HUD overlay probe',
        label: 'HUD overlay probe',
        className: 'playground-hud-overlay-probe',
        visible: true,
        anchor: {
          kind: 'screen',
          objectId: null,
          objectName: null,
          position: [24, 24],
        },
        createdAt: 123,
        updatedAt: 123,
      },
      {
        id: 'playground-css3d-overlay-probe',
        layer: 'css3d',
        content: 'Playground CSS3D overlay probe',
        label: 'CSS3D overlay probe',
        className: 'playground-css3d-overlay-probe',
        visible: true,
        anchor: {
          kind: 'world',
          objectId: null,
          objectName: null,
          position: [0.75, 1, 0],
        },
        createdAt: 123,
        updatedAt: 123,
      },
    ],
  },
  textureState: {
    activeOverrideCount: 1,
    cachedTextureCount: 1,
    registeredTextureCount: 1,
    overrides: [
      {
        objectId: 'fixture-root',
        name: 'PhaseFProviderSmokeFixture',
        colorMapUrl: '/textures/color.png',
        normalMapUrl: null,
        roughnessMapUrl: null,
        metalnessMapUrl: null,
      },
    ],
    registeredTextures: [
      {
        id: 'data-albedo',
        kind: 'data',
        label: 'Data albedo',
        width: 1,
        height: 1,
        format: 1023,
        colorSpace: 'srgb',
        sourceUrl: null,
        createdAt: 123,
      },
    ],
  },
  inspectorState: {
    objectCount: 2,
    materialCount: 1,
    textureCount: 1,
    objects: [
      {
        id: 'fixture-root',
        parentId: null,
        name: 'PhaseFProviderSmokeFixture',
        type: 'Group',
        visible: true,
        childCount: 1,
        geometryType: null,
        materialIds: [],
      },
    ],
    materials: [
      {
        id: 'material-1',
        name: 'FixtureMaterial',
        type: 'MeshStandardMaterial',
        transparent: false,
        opacity: 1,
        textureIds: ['texture-1'],
      },
    ],
    textures: [
      {
        id: 'texture-1',
        name: 'FixtureTexture',
        type: 1009,
      },
    ],
  },
  performanceState: {
    frameCount: 12,
    renderedFrameCount: 11,
    lastDeltaSeconds: 0.016,
    averageDeltaSeconds: 0.017,
    estimatedFps: 59.5,
    lastFrameAt: 456,
    lastRenderAt: 456,
    renderInfo: {
      calls: 3,
      triangles: 128,
      points: 0,
      lines: 0,
      geometries: 1,
      textures: 1,
    },
  },
  debugState: {
    capturedAt: 456,
    runtimeState: {
      engineState: 'running',
      rendererInitialized: true,
      viewport: {
        width: 800,
        height: 600,
        pixelRatio: 1,
      },
    },
    backend: 'webgpu',
    counters: {
      objects: 2,
      materials: 1,
      textures: 1,
      assetCacheEntries: 1,
      pendingAssetCacheEntries: 0,
      failedAssetCacheEntries: 0,
      recentEvents: 3,
      recentErrors: 0,
      recentDegradations: 1,
    },
    performance: {
      frameCount: 12,
      renderedFrameCount: 11,
      estimatedFps: 59.5,
    },
    assetPipeline: {
      supportedModelExtensions: ['gltf', 'glb', 'fbx', 'obj', 'stl', 'ply', 'dae', '3mf', 'vtk'],
      dracoPath: '/draco/gltf/',
      ktx2TranscoderPath: '/basis/',
      ktx2Configured: true,
      meshoptDecoderConfigured: true,
    },
  },
  providerResultCoverage: {
    covered: 5,
    missing: 0,
    total: 5,
    summary: '5/5 provider result signals covered',
  },
  providerResultCoverageGate: {
    enabled: true,
    minimum: 3,
    passed: true,
    summary: 'Provider result coverage gate passed: 5/5 >= 3.',
  },
  evaluation: {
    scenarioMatched: true,
    automationReady: true,
    status: 'blocked',
    passed: 22,
    blocked: 1,
    failed: 0,
    total: 23,
    providerResultSignals: {
      tsl: 'activation:applied',
      compute: 'dispatch:completed',
      webgpuPostfx: 'apply:applied',
      xr: 'start:started',
      physics: 'step metrics',
    },
    missingProviderResultSignals: [],
    unexpectedFailedSteps: [],
    unexpectedBlockedSteps: [],
  },
  report: {
    shouldNotLeakIntoSummary: true,
  },
}
const summary = createSummaryOutput(smokeOutput)
const runOutcome = resolveProviderSmokeRunOutcome(summary, summary.providerResultCoverageGate)

assertEqual(summary.automationReady, true, 'Expected summary to preserve automationReady.')
assertEqual(
  summary.outputSchemaVersion,
  1,
  'Expected summary to preserve output schema version.'
)
assertEqual(summary.counts.passed, 22, 'Expected summary to preserve passed count.')
assertEqual(summary.providerResultCoverage.covered, 5, 'Expected summary to preserve coverage.')
assertEqual(
  summary.sceneSerializationSummary.available,
  true,
  'Expected summary to report scene serialization availability.'
)
assertEqual(
  summary.sceneSerializationSummary.schemaVersion,
  1,
  'Expected summary to preserve scene serialization schema version.'
)
assertEqual(
  summary.sceneSerializationSummary.loadedModelCount,
  1,
  'Expected summary to preserve serialized loaded model count.'
)
assertEqual(
  summary.sceneSerializationSummary.hasPlatformState,
  true,
  'Expected summary to report serialized platform state availability.'
)
assertEqual(
  summary.sceneSerializationSummary.measurementCount,
  1,
  'Expected summary to parse serialized measurement count.'
)
assertEqual(
  summary.sceneSerializationSummary.registeredTextureCount,
  1,
  'Expected summary to parse serialized registered texture count.'
)
assertEqual(
  summary.sceneSerializationSummary.supportedModelExtensions.join(','),
  'gltf,glb,fbx,obj,stl,ply,dae,3mf,vtk',
  'Expected summary to parse serialized model extension support.'
)
assertEqual(
  summary.sceneExportSummary.available,
  true,
  'Expected summary to report scene export artifact availability.'
)
assertEqual(
  summary.sceneExportSummary.kind,
  'scene-json',
  'Expected summary to preserve scene export artifact kind.'
)
assertEqual(
  summary.sceneExportSummary.filename,
  'cerebro3d-playground-scene.json',
  'Expected summary to preserve scene export artifact filename.'
)
assertEqual(
  summary.sceneExportSummary.objectCount,
  1,
  'Expected summary to parse exported scene object count.'
)
assertEqual(
  summary.sceneExportSummary.hasPlatformState,
  true,
  'Expected summary to report exported platform state availability.'
)
assertEqual(
  summary.sceneExportSummary.measurementCount,
  1,
  'Expected summary to parse exported measurement count.'
)
assertEqual(
  summary.sceneExportSummary.annotationCount,
  1,
  'Expected summary to parse exported annotation count.'
)
assertEqual(
  summary.sceneExportSummary.overlayCount,
  2,
  'Expected summary to parse exported overlay count.'
)
assertEqual(
  summary.sceneExportSummary.textureOverrideCount,
  1,
  'Expected summary to parse exported texture override count.'
)
assertEqual(
  summary.sceneExportSummary.registeredTextureCount,
  1,
  'Expected summary to parse exported registered texture count.'
)
assertEqual(
  summary.sceneExportSummary.assetCacheEntries,
  1,
  'Expected summary to parse exported asset cache entry count.'
)
assertEqual(
  summary.sceneExportSummary.supportedModelExtensions.join(','),
  'gltf,glb,fbx,obj,stl,ply,dae,3mf,vtk',
  'Expected summary to parse exported asset pipeline model extensions.'
)
assertEqual(
  summary.sceneExportSummary.ktx2Configured,
  true,
  'Expected summary to parse exported KTX2 configuration state.'
)
assertEqual(
  summary.sceneExportSummary.meshoptDecoderConfigured,
  true,
  'Expected summary to parse exported Meshopt configuration state.'
)
assertEqual(
  summary.measurementSummary.available,
  true,
  'Expected summary to report measurement availability.'
)
assertEqual(
  summary.measurementSummary.count,
  1,
  'Expected summary to preserve measurement count.'
)
assertEqual(
  summary.measurementSummary.latestId,
  'playground-measurement-probe',
  'Expected summary to preserve latest measurement id.'
)
assertEqual(
  summary.measurementSummary.latestDistance,
  Math.sqrt(3),
  'Expected summary to preserve latest measurement distance.'
)
assertEqual(
  summary.measurementSummary.latestKind,
  'distance',
  'Expected summary to preserve latest measurement kind.'
)
assertEqual(
  summary.measurementSummary.latestValue,
  Math.sqrt(3),
  'Expected summary to preserve generic latest measurement value.'
)
assertEqual(
  summary.annotationSummary.available,
  true,
  'Expected summary to report annotation availability.'
)
assertEqual(
  summary.annotationSummary.count,
  1,
  'Expected summary to preserve annotation count.'
)
assertEqual(
  summary.annotationSummary.latestId,
  'playground-annotation-probe',
  'Expected summary to preserve latest annotation id.'
)
assertEqual(
  summary.annotationSummary.latestLayer,
  'css2d',
  'Expected summary to preserve latest annotation layer.'
)
assertEqual(
  summary.overlaySummary.available,
  true,
  'Expected summary to report overlay availability.'
)
assertEqual(
  summary.overlaySummary.count,
  2,
  'Expected summary to preserve overlay count.'
)
assertEqual(
  summary.overlaySummary.css3dCount,
  1,
  'Expected summary to preserve CSS3D overlay count.'
)
assertEqual(
  summary.overlaySummary.hudCount,
  1,
  'Expected summary to preserve HUD overlay count.'
)
assertEqual(
  summary.overlaySummary.latestId,
  'playground-css3d-overlay-probe',
  'Expected summary to preserve latest overlay id.'
)
assertEqual(
  summary.textureSummary.available,
  true,
  'Expected summary to report texture availability.'
)
assertEqual(
  summary.textureSummary.activeOverrideCount,
  1,
  'Expected summary to preserve texture override count.'
)
assertEqual(
  summary.textureSummary.registeredTextureCount,
  1,
  'Expected summary to preserve registered texture count.'
)
assertEqual(
  summary.textureSummary.firstRegisteredKind,
  'data',
  'Expected summary to preserve first registered texture kind.'
)
assertEqual(
  summary.inspectorSummary.available,
  true,
  'Expected summary to report inspector availability.'
)
assertEqual(
  summary.inspectorSummary.objectCount,
  2,
  'Expected summary to preserve inspector object count.'
)
assertEqual(
  summary.inspectorSummary.firstObjectName,
  'PhaseFProviderSmokeFixture',
  'Expected summary to preserve first inspector object name.'
)
assertEqual(
  summary.performanceSummary.available,
  true,
  'Expected summary to report performance profiler availability.'
)
assertEqual(
  summary.performanceSummary.frameCount,
  12,
  'Expected summary to preserve profiler frame count.'
)
assertEqual(
  summary.performanceSummary.renderCalls,
  3,
  'Expected summary to preserve profiler render calls.'
)
assertEqual(
  summary.debugSummary.available,
  true,
  'Expected summary to report debug snapshot availability.'
)
assertEqual(
  summary.debugSummary.backend,
  'webgpu',
  'Expected summary to preserve debug backend.'
)
assertEqual(
  summary.debugSummary.engineState,
  'running',
  'Expected summary to preserve debug engine state.'
)
assertEqual(
  summary.debugSummary.objectCount,
  2,
  'Expected summary to preserve debug object count.'
)
assertEqual(
  summary.debugSummary.frameCount,
  12,
  'Expected summary to preserve debug frame count.'
)
assertEqual(
  summary.debugSummary.supportedModelExtensions.join(','),
  'gltf,glb,fbx,obj,stl,ply,dae,3mf,vtk',
  'Expected summary to preserve debug asset pipeline model extensions.'
)
assertEqual(
  summary.debugSummary.ktx2Configured,
  true,
  'Expected summary to preserve KTX2 configuration state.'
)
assertEqual(
  summary.debugSummary.meshoptDecoderConfigured,
  true,
  'Expected summary to preserve Meshopt configuration state.'
)
assertEqual(
  summary.providerResultCoverageGate.passed,
  true,
  'Expected summary to preserve coverage gate.'
)
assertEqual(summary.ok, true, 'Expected summary to preserve ok flag.')
assertEqual(
  summary.suggestedExitCode,
  0,
  'Expected summary to preserve suggested exit code.'
)
assertEqual(
  Array.isArray(summary.reasons) && summary.reasons.length === 0,
  true,
  'Expected summary to preserve empty reasons for success.'
)
assertEqual(
  Array.isArray(PHASE_F_PROVIDER_SMOKE_MANIFEST.browserSummaryFields) &&
    PHASE_F_PROVIDER_SMOKE_MANIFEST.browserSummaryFields.includes('ok') &&
    PHASE_F_PROVIDER_SMOKE_MANIFEST.browserSummaryFields.includes('reasons') &&
    PHASE_F_PROVIDER_SMOKE_MANIFEST.browserSummaryFields.includes(
      'sceneSerializationSummary'
    ) &&
    PHASE_F_PROVIDER_SMOKE_MANIFEST.browserSummaryFields.includes(
      'sceneExportSummary'
    ) &&
    PHASE_F_PROVIDER_SMOKE_MANIFEST.browserSummaryFields.includes(
      'measurementSummary'
    ) &&
    PHASE_F_PROVIDER_SMOKE_MANIFEST.browserSummaryFields.includes(
      'annotationSummary'
    ) &&
    PHASE_F_PROVIDER_SMOKE_MANIFEST.browserSummaryFields.includes(
      'overlaySummary'
    ) &&
    PHASE_F_PROVIDER_SMOKE_MANIFEST.browserSummaryFields.includes(
      'textureSummary'
    ) &&
    PHASE_F_PROVIDER_SMOKE_MANIFEST.browserSummaryFields.includes(
      'inspectorSummary'
    ) &&
    PHASE_F_PROVIDER_SMOKE_MANIFEST.browserSummaryFields.includes(
      'performanceSummary'
    ) &&
    PHASE_F_PROVIDER_SMOKE_MANIFEST.browserSummaryFields.includes(
      'debugSummary'
    ),
  true,
  'Expected manifest to declare browser summary fields.'
)
assertEqual(runOutcome.ok, true, 'Expected shared run outcome to report success.')
assertEqual(
  runOutcome.suggestedExitCode,
  0,
  'Expected shared run outcome to report zero exit code.'
)

if ('report' in summary || 'evaluation' in summary) {
  console.error('Expected compact summary to omit full report and nested evaluation.')
  console.error(JSON.stringify(summary, null, 2))
  process.exit(1)
}

console.log('Phase F provider browser smoke selftest passed.')

function assertEqual(actual, expected, message) {
  if (actual !== expected) {
    console.error(message)
    console.error(`Expected: ${JSON.stringify(expected)}`)
    console.error(`Actual: ${JSON.stringify(actual)}`)
    process.exit(1)
  }
}

function assertThrows(callback, expectedMessage, message) {
  try {
    callback()
  } catch (error) {
    const actualMessage = error instanceof Error ? error.message : String(error)

    if (actualMessage === expectedMessage) {
      return
    }

    console.error(message)
    console.error(`Expected error: ${expectedMessage}`)
    console.error(`Actual error: ${actualMessage}`)
    process.exit(1)
  }

  console.error(message)
  console.error('Expected callback to throw.')
  process.exit(1)
}
