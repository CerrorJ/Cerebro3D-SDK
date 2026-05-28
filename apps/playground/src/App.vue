<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue'
import {
  CerebroEngine,
  CerebroError,
  SDK_VERSION,
  type AnnotationState,
  type AnimationClipSnapshot,
  type AnimationLoopMode,
  type AnimationPlaybackOptions,
  type AnimationRandomTransitionMode,
  type AnimationRandomTransitionOptions,
  type AnimationSequenceMode,
  type AnimationSequenceOptions,
  type AnimationTransitionOptions,
  type DebugPanelState,
  type DistanceMeasurementSnapshot,
  type ExportArtifact,
  type InspectorState,
  type MeasurementState,
  type OverlayState,
  type PerformanceProfilerState,
  type PostProcessingOutputColorSpace,
  type PostProcessingPassOrder,
  type PostProcessingPreset,
  type PostProcessingAntiAliasingStyle,
  type PostProcessingBloomStyle,
  type PostProcessingOutlineScope,
  type PostProcessingOutlineStyle,
  type PostProcessingQualityProfile,
  type PostProcessingResolutionStrategy,
  type PostProcessingOutputStyle,
  type PostProcessingToneMapping,
  type PostProcessingVisualStyle,
  type PostProcessingViewMode,
  type SceneSerializationSnapshot,
  type SupportedModelExtension,
  type TextureChannel,
  type TextureState,
} from '@cerebro3d/core'
import {
  ensurePhaseEDogfoodBaseRegistrations,
  formatPhaseEDogfoodComputeLabel,
  formatPhaseEDogfoodPhysicsLabel,
  formatPhaseEDogfoodPostFXLabel,
  formatPhaseEDogfoodTSLLabel,
  formatPhaseEDogfoodXRLabel,
  PHASE_E_DOGFOOD_IDS,
  preparePhaseEDogfoodPhysicsBody,
  preparePhaseEDogfoodTSLGraph,
  type PhaseEDogfoodXRRuntimeMode,
} from './phase-e-dogfood'
import {
  getPhaseEDogfoodActionPlan,
  PHASE_E_DOGFOOD_ACTION_DEFINITIONS,
  type PhaseEDogfoodActionId,
} from './phase-e-dogfood-actions'
import {
  buildPhaseEDogfoodArtifactDisplayDefinitions,
  type PhaseEDogfoodArtifactDisplayDefinition,
} from './phase-e-dogfood-artifacts'
import { buildPhaseEDogfoodWorkflowDisplayDefinitions } from './phase-e-dogfood-workflows'
import {
  PHASE_E_SCENARIO_DEFINITIONS,
  type PhaseEScenarioId,
  type PhaseEScenarioOutcomeCounts,
  type PhaseEScenarioRunRecord,
  type PhaseEScenarioRunResult,
  type PhaseEScenarioStepResult,
  type PhaseEScenarioSummary,
} from './phase-e-scenarios'
import {
  createPhaseEDogfoodReportFileName,
  serializePhaseEDogfoodReport,
  type PhaseEDogfoodReportFormat,
  type PhaseEDogfoodReportSnapshot,
  type PhaseEDogfoodXRRuntimeKind,
} from './phase-e-report'
import {
  buildCurrentPhaseEDogfoodReport,
  createPhaseEDogfoodRuntimeContext,
  getPhaseEDogfoodScenarioRunningState,
  runPhaseEDogfoodScenarioSession,
} from './phase-e-dogfood-session'
import {
  evaluatePhaseFProviderSmokeReport,
  type PhaseFProviderSmokeEvaluation,
} from './phase-f-provider-smoke'

interface PhaseEDogfoodCard {
  id: string
  title: string
  tone: 'ready' | 'running' | 'blocked'
  status: string
  summary: string
  detail: string
}

interface PhaseEDiagnosticEntry {
  id: string
  tone: 'info' | 'warn' | 'error'
  title: string
  detail: string
  timestampLabel: string
}

interface PhaseEScenarioHistoryEntry {
  id: string
  tone: 'passed' | 'blocked' | 'failed'
  title: string
  detail: string
  countsLabel: string
  timestampLabel: string
}

interface PlaygroundAutomationSnapshot {
  bridgeVersion: 1
  engineReady: boolean
  statusMessage: string
  report: PhaseEDogfoodReportSnapshot
  sceneSerialization: SceneSerializationSnapshot | null
  sceneExport: ExportArtifact | null
  measurementState: Readonly<MeasurementState> | null
  annotationState: Readonly<AnnotationState> | null
  overlayState: Readonly<OverlayState> | null
  textureState: Readonly<TextureState> | null
  inspectorState: Readonly<InspectorState> | null
  performanceState: Readonly<PerformanceProfilerState> | null
  debugState: Readonly<DebugPanelState> | null
  providerSmokeEvaluation: PhaseFProviderSmokeEvaluation
}

interface PlaygroundAutomationProviderSmokeResult
  extends PlaygroundAutomationSnapshot {
  ok: boolean
}

interface PlaygroundAutomationMeasurementProbeResult
  extends PlaygroundAutomationSnapshot {
  ok: boolean
  measurement: DistanceMeasurementSnapshot | null
}

interface PlaygroundAutomationAnnotationOverlayProbeResult
  extends PlaygroundAutomationSnapshot {
  ok: boolean
}

interface PlaygroundAutomationProviderSmokeOptions {
  loadModelUrl?: string | null
  loadModelExtension?: SupportedModelExtension | null
  prepareSelectionName?: string | null
}

interface PlaygroundAutomationPhysicsHardeningOptions {
  loadModelUrl?: string | null
  loadModelExtension?: SupportedModelExtension | null
}

interface PlaygroundAutomationBridge {
  version: 1
  getSnapshot: () => PlaygroundAutomationSnapshot
  getSceneSerializationSnapshot: () => SceneSerializationSnapshot | null
  exportSceneJson: () => ExportArtifact | null
  getMeasurementStateSnapshot: () => Readonly<MeasurementState> | null
  getAnnotationStateSnapshot: () => Readonly<AnnotationState> | null
  getOverlayStateSnapshot: () => Readonly<OverlayState> | null
  getTextureStateSnapshot: () => Readonly<TextureState> | null
  getInspectorStateSnapshot: () => Readonly<InspectorState> | null
  getPerformanceStateSnapshot: () => Readonly<PerformanceProfilerState> | null
  runMeasurementProbe: () => Promise<PlaygroundAutomationMeasurementProbeResult>
  runAnnotationOverlayProbe: () => Promise<PlaygroundAutomationAnnotationOverlayProbeResult>
  runProviderSmoke: (
    options?: PlaygroundAutomationProviderSmokeOptions
  ) => Promise<PlaygroundAutomationProviderSmokeResult>
  runPhysicsHardening: (
    options?: PlaygroundAutomationPhysicsHardeningOptions
  ) => Promise<PlaygroundAutomationProviderSmokeResult>
  runTSLHardening: (
    options?: PlaygroundAutomationProviderSmokeOptions
  ) => Promise<PlaygroundAutomationProviderSmokeResult>
  runXRHardening: () => Promise<PlaygroundAutomationProviderSmokeResult>
  runComputeHardening: () => Promise<PlaygroundAutomationProviderSmokeResult>
  runPostFXHardening: () => Promise<PlaygroundAutomationProviderSmokeResult>
}

type PlaygroundRequestedBackend = 'auto' | 'webgl' | 'webgpu'

declare global {
  interface Window {
    __CEREBRO3D_PLAYGROUND_AUTOMATION__?: PlaygroundAutomationBridge
  }
}

const engineRef = shallowRef<CerebroEngine | null>(null)
const cleanupCallbacks: Array<() => void> = []
const requestedXRRuntimeMode = ref<PhaseEDogfoodXRRuntimeMode>('provider-smoke')

const showGrid = ref(true)
const showAxes = ref(true)
const statusMessage = ref('Ready')
const fileName = ref('')
const backendLabel = ref('-')
const featureLabel = ref('-')
const sceneLabel = ref('-')
const viewportLabel = ref('-')
const cameraLabel = ref('-')
const interactionLabel = ref('-')
const selectionLabel = ref('-')
const environmentLabel = ref('-')
const materialLabel = ref('-')
const measurementLabel = ref('-')
const highlightLabel = ref('-')
const textureLabel = ref('-')
const transformLabel = ref('-')
const shadowLabel = ref('-')
const gizmoLabel = ref('-')
const postprocessingLabel = ref('-')
const timeLabel = ref('-')
const animationLabel = ref('-')
const tslRuntimeLabel = ref('-')
const computeRuntimeLabel = ref('-')
const webgpuPostfxRuntimeLabel = ref('-')
const xrRuntimeLabel = ref('-')
const physicsRuntimeLabel = ref('-')
const tslProviderLabel = ref('-')
const computeProviderLabel = ref('-')
const webgpuPostfxProviderLabel = ref('-')
const xrProviderLabel = ref('-')
const physicsProviderLabel = ref('-')
const debugRuntimeLabel = ref('-')
const debugSceneLabel = ref('-')
const debugPerformanceLabel = ref('-')
const debugAssetLabel = ref('-')
const debugAssetPipelineLabel = ref('-')
const debugDiagnosticsLabel = ref('-')
const annotationOverlayLabel = ref('-')
const inspectorLabel = ref('-')
const performanceProfilerLabel = ref('-')
const phaseEDogfoodCards = ref<PhaseEDogfoodCard[]>([])
const phaseERecentIssueEntries = ref<PhaseEDiagnosticEntry[]>([])
const phaseERecentEventEntries = ref<PhaseEDiagnosticEntry[]>([])
const phaseEScenarioDefinitions = PHASE_E_SCENARIO_DEFINITIONS
const phaseEDogfoodActionDefinitions = PHASE_E_DOGFOOD_ACTION_DEFINITIONS
const phaseEDogfoodWorkflowDefinitions =
  buildPhaseEDogfoodWorkflowDisplayDefinitions(
    phaseEScenarioDefinitions,
    phaseEDogfoodActionDefinitions
  )
const phaseEDogfoodArtifactDefinitions =
  buildPhaseEDogfoodArtifactDisplayDefinitions(
    phaseEDogfoodWorkflowDefinitions,
    phaseEDogfoodActionDefinitions
  )
const phaseEScenarioLabel = ref('idle')
const phaseEScenarioSteps = ref<PhaseEScenarioStepResult[]>([])
const phaseEScenarioCounts = ref<PhaseEScenarioOutcomeCounts>({
  passed: 0,
  blocked: 0,
  failed: 0,
  total: 0,
})
const phaseEScenarioExpectation = ref(
  'Use a scenario to verify whether the current runtime reaches a supported path, an expected blocked path, or an unexpected failure.'
)
const phaseEScenarioSummary = ref<PhaseEScenarioSummary | null>(null)
const phaseEScenarioCurrentRecord = ref<PhaseEScenarioRunRecord | null>(null)
const phaseEScenarioHistoryRecords = ref<PhaseEScenarioRunRecord[]>([])
const useAltBackground = ref(false)
const backgroundIntensity = ref(1)
const environmentIntensity = ref(1)
const backgroundRotationDegrees = ref(0)
const environmentRotationDegrees = ref(0)
const selectionWireframe = ref(false)
const hoverHighlightEnabled = ref(true)
const selectionHighlightEnabled = ref(true)
const timePaused = ref(false)
const shadowEnabled = ref(false)
const selectionCastShadow = ref(false)
const selectionReceiveShadow = ref(false)
const shadowQuality = ref<'low' | 'medium' | 'high'>('medium')
const shadowBias = ref(-0.0006)
const shadowNormalBias = ref(0.01)
const shadowCoverage = ref(40)
const shadowMaxDistance = ref(200)
const gizmoEnabled = ref(false)
const gizmoMode = ref<'translate' | 'rotate' | 'scale'>('translate')
const gizmoSpace = ref<'world' | 'local'>('world')
const postprocessingEnabled = ref(false)
const postprocessingPreset = ref<PostProcessingPreset | 'custom'>('custom')
const postprocessingQualityProfile = ref<PostProcessingQualityProfile | 'custom'>('custom')
const postprocessingViewMode = ref<PostProcessingViewMode | 'custom'>('custom')
const postprocessingPassOrder = ref<PostProcessingPassOrder>('outline-before-bloom')
const postprocessingBloomStyle = ref<PostProcessingBloomStyle | 'custom'>('custom')
const postprocessingOutlineStyle = ref<PostProcessingOutlineStyle | 'custom'>('custom')
const postprocessingOutlineScope = ref<PostProcessingOutlineScope>('all')
const postprocessingOutputStyle = ref<PostProcessingOutputStyle | 'custom'>('custom')
const postprocessingVisualStyle = ref<PostProcessingVisualStyle | 'custom'>('custom')
const postprocessingAntiAliasingStyle = ref<PostProcessingAntiAliasingStyle | 'custom'>('custom')
const postprocessingResolutionStrategy = ref<PostProcessingResolutionStrategy>('manual')
const postprocessingResolutionScale = ref(1)
const postprocessingToneMapping = ref<PostProcessingToneMapping>('none')
const postprocessingOutputColorSpace = ref<PostProcessingOutputColorSpace>('srgb')
const postprocessingToneMappingExposure = ref(1)
const outlineEnabled = ref(false)
const bloomEnabled = ref(false)
const fxaaEnabled = ref(false)
const bloomStrength = ref(0.8)
const bloomRadius = ref(0.2)
const bloomThreshold = ref(0.85)
const animationLoop = ref<AnimationLoopMode>('repeat')
const animationSpeed = ref(1)
const animationStartAt = ref(0)
const animationFadeIn = ref(0.15)
const animationTransition = ref(0)
const animationClampWhenFinished = ref(false)
const animationRandomMode = ref<AnimationRandomTransitionMode>('avoid-current')
const animationSequenceMode = ref<AnimationSequenceMode>('once')
const animationSequenceIterationCount = ref(0)
const selectionAnimationClips = ref<AnimationClipSnapshot[]>([])
const selectedAnimationClipName = ref('')
const textureClearChannel = ref<TextureChannel>('normal-map')

const sampleColorTextureUrl = `data:image/svg+xml;utf8,${encodeURIComponent(`
<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160" viewBox="0 0 160 160">
  <rect width="160" height="160" fill="#1a2433"/>
  <rect x="0" y="0" width="80" height="80" fill="#ffd166"/>
  <rect x="80" y="80" width="80" height="80" fill="#ffd166"/>
  <circle cx="80" cy="80" r="26" fill="#5ec8ff"/>
  <path d="M18 142 L142 18" stroke="#f8fafc" stroke-width="10" stroke-linecap="round"/>
</svg>
`)}`

const sampleNormalTextureUrl = `data:image/svg+xml;utf8,${encodeURIComponent(`
<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160" viewBox="0 0 160 160">
  <rect width="160" height="160" fill="#7f7fff"/>
  <circle cx="44" cy="48" r="26" fill="#9fb8ff"/>
  <circle cx="116" cy="112" r="30" fill="#6f95ff"/>
  <path d="M24 124 C52 88 94 72 138 40" stroke="#d7f2ff" stroke-width="18" stroke-linecap="round" opacity="0.7"/>
</svg>
`)}`

const sampleRoughnessTextureUrl = `data:image/svg+xml;utf8,${encodeURIComponent(`
<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160" viewBox="0 0 160 160">
  <defs>
    <linearGradient id="roughness" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#f7f7f7"/>
      <stop offset="50%" stop-color="#7f7f7f"/>
      <stop offset="100%" stop-color="#111111"/>
    </linearGradient>
  </defs>
  <rect width="160" height="160" fill="url(#roughness)"/>
  <path d="M0 120 L160 40" stroke="#444444" stroke-width="16" opacity="0.45"/>
  <path d="M0 48 L160 132" stroke="#d9d9d9" stroke-width="12" opacity="0.35"/>
</svg>
`)}`

const sampleMetalnessTextureUrl = `data:image/svg+xml;utf8,${encodeURIComponent(`
<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160" viewBox="0 0 160 160">
  <rect width="160" height="160" fill="#101010"/>
  <rect x="18" y="18" width="52" height="52" rx="10" fill="#e8e8e8"/>
  <rect x="90" y="26" width="42" height="42" rx="8" fill="#9b9b9b"/>
  <rect x="32" y="96" width="96" height="34" rx="12" fill="#f3f3f3"/>
</svg>
`)}`

const textureChannelSamples: Record<TextureChannel, { label: string; url: string }> = {
  'color-map': {
    label: 'color map',
    url: sampleColorTextureUrl,
  },
  'normal-map': {
    label: 'normal map',
    url: sampleNormalTextureUrl,
  },
  'roughness-map': {
    label: 'roughness map',
    url: sampleRoughnessTextureUrl,
  },
  'metalness-map': {
    label: 'metalness map',
    url: sampleMetalnessTextureUrl,
  },
}

const sampleEnvironmentUrl = `data:image/svg+xml;utf8,${encodeURIComponent(`
<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="512" viewBox="0 0 1024 512">
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#7bc7ff"/>
      <stop offset="58%" stop-color="#f7d0a3"/>
      <stop offset="100%" stop-color="#28405f"/>
    </linearGradient>
  </defs>
  <rect width="1024" height="512" fill="url(#sky)"/>
  <circle cx="820" cy="118" r="56" fill="#fff3c6" opacity="0.9"/>
  <path d="M0 336 C120 292 220 348 330 324 C472 292 604 374 708 330 C804 288 904 304 1024 348 L1024 512 L0 512 Z" fill="#304764"/>
  <path d="M0 390 C140 360 250 420 382 388 C520 356 652 426 768 396 C878 368 950 376 1024 404 L1024 512 L0 512 Z" fill="#172537" opacity="0.84"/>
</svg>
`)}`

onMounted(() => {
  window.addEventListener('resize', handleWindowResize)
  publishPlaygroundAutomationBridge()
  void bootstrapEngine()
})

onBeforeUnmount(() => {
  window.removeEventListener('resize', handleWindowResize)
  delete window.__CEREBRO3D_PLAYGROUND_AUTOMATION__
  cleanupSubscriptions()

  if (engineRef.value) {
    void engineRef.value.dispose()
  }
})

const handleFileUpload = async (event: Event) => {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  const engine = engineRef.value

  if (!file || !engine) {
    return
  }

  try {
    statusMessage.value = 'Parsing...'
    fileName.value = file.name

    await engine.assets.loadLocalModel(file)
    syncRuntimeSnapshot(engine)
    statusMessage.value = 'Model Loaded Successfully'
  } catch (error) {
    statusMessage.value = resolveErrorMessage(error)
  } finally {
    input.value = ''
  }
}

const onGridToggle = () => {
  const engine = engineRef.value

  if (engine) {
    engine.helpers.setGridVisible(showGrid.value)
  }
}

const onAxesToggle = () => {
  const engine = engineRef.value

  if (engine) {
    engine.helpers.setAxesVisible(showAxes.value)
  }
}

const handleWindowResize = () => {
  const engine = engineRef.value

  if (!engine) {
    return
  }

  engine.render.resize()
  syncRuntimeSnapshot(engine)
}

const bootstrapEngine = async (): Promise<void> => {
  statusMessage.value = 'Initializing Engine...'

  try {
    const requestedBackend = resolvePlaygroundRequestedBackend()
    requestedXRRuntimeMode.value = resolvePlaygroundXRRuntimeMode()
    const engine = await CerebroEngine.create('webgl-container', {
      dracoPath: '/draco/gltf/',
      renderer: {
        backend: requestedBackend,
      },
    })

    engineRef.value = engine
    ensurePhaseEDogfoodBaseRegistrations(engine, {
      xrRuntimeMode: requestedXRRuntimeMode.value,
    })
    engine.helpers.setGridVisible(showGrid.value)
    engine.helpers.setAxesVisible(showAxes.value)
    registerEngineSubscriptions(engine)
    syncRuntimeSnapshot(engine)
    statusMessage.value = 'Engine Ready'
  } catch (error) {
    statusMessage.value = resolveErrorMessage(error)
  }
}

const registerEngineSubscriptions = (engine: CerebroEngine) => {
  cleanupSubscriptions()

  cleanupCallbacks.push(
    engine.events.on('modelLoadStart', ({ url }) => {
      statusMessage.value = `Loading ${getResourceLabel(url)}...`
    })
  )

  cleanupCallbacks.push(
    engine.events.on('modelLoadProgress', ({ progress, url }) => {
      statusMessage.value = `Loading ${getResourceLabel(url)}... ${Math.round(progress)}%`
    })
  )

  cleanupCallbacks.push(
    engine.events.on('modelBoundsCalculated', () => {
      syncRuntimeSnapshot(engine)
    })
  )

  cleanupCallbacks.push(
    engine.events.on('resize', () => {
      syncRuntimeSnapshot(engine)
    })
  )

  cleanupCallbacks.push(
    engine.events.on('modelLoadError', ({ error }) => {
      statusMessage.value = resolveErrorMessage(error)
      syncRuntimeSnapshot(engine)
    })
  )

  cleanupCallbacks.push(
    engine.events.on('objectHovered', (payload) => {
      interactionLabel.value = payload ? (payload.name ?? payload.type) : 'none'
    })
  )

  cleanupCallbacks.push(
    engine.events.on('objectClicked', (payload) => {
      if (!payload) {
        statusMessage.value = 'Clicked empty space'
        return
      }

      const label = payload.name ?? payload.type
      statusMessage.value = `Picked ${label}`
    })
  )

  cleanupCallbacks.push(
    engine.events.on('selectionChanged', (payload) => {
      selectionLabel.value = payload ? (payload.name ?? payload.type) : 'none'
      syncSelectionAnimationOptions(engine)
      syncRuntimeSnapshot(engine)
    })
  )

  cleanupCallbacks.push(
    engine.events.on('animationStarted', (payload) => {
      selectedAnimationClipName.value = payload.clipName
      statusMessage.value = `Started ${payload.clipName} on ${payload.objectName ?? payload.objectId}`
      syncRuntimeSnapshot(engine)
    })
  )

  cleanupCallbacks.push(
    engine.events.on('animationTransitionStarted', (payload) => {
      statusMessage.value = `Transition ${payload.fromClipName} -> ${payload.toClipName} (${payload.transitionSeconds.toFixed(2)}s)`
      syncRuntimeSnapshot(engine)
    })
  )

  cleanupCallbacks.push(
    engine.events.on('animationTransitionCompleted', (payload) => {
      statusMessage.value = `Transition complete ${payload.fromClipName} -> ${payload.toClipName}`
      syncRuntimeSnapshot(engine)
    })
  )

  cleanupCallbacks.push(
    engine.events.on('animationPaused', (payload) => {
      statusMessage.value = `Paused ${payload.clipName} at ${payload.timeSeconds.toFixed(2)}s`
      syncRuntimeSnapshot(engine)
    })
  )

  cleanupCallbacks.push(
    engine.events.on('animationResumed', (payload) => {
      statusMessage.value = `Resumed ${payload.clipName}`
      syncRuntimeSnapshot(engine)
    })
  )

  cleanupCallbacks.push(
    engine.events.on('animationStopped', (payload) => {
      statusMessage.value = `Stopped ${payload.clipName}`
      syncRuntimeSnapshot(engine)
    })
  )

  cleanupCallbacks.push(
    engine.events.on('animationFinished', (payload) => {
      statusMessage.value = `Finished ${payload.clipName}`
      syncRuntimeSnapshot(engine)
    })
  )

  cleanupCallbacks.push(
    engine.events.on('animationSequenceStarted', (payload) => {
      selectedAnimationClipName.value = payload.currentClipName
      statusMessage.value = `Sequence started ${payload.currentStepIndex + 1}/${payload.clipNames.length} on ${payload.objectName ?? payload.objectId} (${getSequenceIterationLabel(payload.sequenceIteration, payload.iterationCount)})`
      syncRuntimeSnapshot(engine)
    })
  )

  cleanupCallbacks.push(
    engine.events.on('animationSequenceStepChanged', (payload) => {
      selectedAnimationClipName.value = payload.currentClipName
      statusMessage.value = `Sequence step ${payload.currentStepIndex + 1}/${payload.clipNames.length}: ${payload.currentClipName} (${getSequenceIterationLabel(payload.sequenceIteration, payload.iterationCount)})`
      syncRuntimeSnapshot(engine)
    })
  )

  cleanupCallbacks.push(
    engine.events.on('animationSequenceCompleted', (payload) => {
      selectedAnimationClipName.value = payload.currentClipName
      statusMessage.value = `Sequence completed ${getSequenceIterationLabel(payload.sequenceIteration, payload.iterationCount)}: ${payload.currentClipName}`
      syncRuntimeSnapshot(engine)
    })
  )
}

const onEnvironmentToggle = () => {
  const engine = engineRef.value

  if (!engine) {
    return
  }

  if (useAltBackground.value) {
    engine.environment.setBackgroundColor('#f3efe4')
  } else {
    engine.environment.setBackgroundColor('#07111f')
  }

  syncRuntimeSnapshot(engine)
}

const applyBackgroundPanorama = async () => {
  const engine = engineRef.value

  if (!engine) {
    return
  }

  try {
    await engine.environment.setBackgroundMapFromURL(sampleEnvironmentUrl)
    statusMessage.value = 'Applied background panorama'
    syncRuntimeSnapshot(engine)
  } catch (error) {
    statusMessage.value = resolveErrorMessage(error)
  }
}

const applyEnvironmentMap = async () => {
  const engine = engineRef.value

  if (!engine) {
    return
  }

  try {
    await engine.environment.setEnvironmentMapFromURL(sampleEnvironmentUrl)
    statusMessage.value = 'Applied environment map'
    syncRuntimeSnapshot(engine)
  } catch (error) {
    statusMessage.value = resolveErrorMessage(error)
  }
}

const clearEnvironmentLayers = () => {
  const engine = engineRef.value

  if (!engine) {
    return
  }

  engine.environment.clearBackground()
  engine.environment.clearEnvironment()
  useAltBackground.value = false
  statusMessage.value = 'Cleared background and environment maps'
  syncRuntimeSnapshot(engine)
}

const applyEnvironmentTuning = () => {
  const engine = engineRef.value

  if (!engine) {
    return
  }

  engine.environment.setBackgroundIntensity(backgroundIntensity.value)
  engine.environment.setBackgroundRotationDegrees(backgroundRotationDegrees.value)
  engine.environment.setEnvironmentIntensity(environmentIntensity.value)
  engine.environment.setEnvironmentRotationDegrees(environmentRotationDegrees.value)
  statusMessage.value = 'Updated environment tuning'
  syncRuntimeSnapshot(engine)
}

const applySelectionHighlight = () => {
  const engine = engineRef.value

  if (!engine) {
    return
  }

  const applied = engine.materials.applyColorToSelection('#ffb84d')
  statusMessage.value = applied ? 'Applied selection highlight' : 'Select an object first'
  syncRuntimeSnapshot(engine)
}

const onSelectionWireframeToggle = () => {
  const engine = engineRef.value

  if (!engine) {
    return
  }

  const applied = engine.materials.setWireframeOnSelection(selectionWireframe.value)

  if (!applied) {
    selectionWireframe.value = false
    statusMessage.value = 'Select an object first'
    return
  }

  statusMessage.value = selectionWireframe.value
    ? 'Enabled selection wireframe'
    : 'Disabled selection wireframe'
  syncRuntimeSnapshot(engine)
}

const clearMaterialOverrides = () => {
  const engine = engineRef.value

  if (!engine) {
    return
  }

  engine.materials.clearAll()
  selectionWireframe.value = false
  statusMessage.value = 'Cleared material overrides'
  syncRuntimeSnapshot(engine)
}

const getTextureChannelLabel = (channel: TextureChannel): string => {
  switch (channel) {
    case 'normal-map':
      return 'normal map'
    case 'roughness-map':
      return 'roughness map'
    case 'metalness-map':
      return 'metalness map'
    case 'color-map':
    default:
      return 'color map'
  }
}

const getTextureOverrideChannels = (override: {
  colorMapUrl: string | null
  normalMapUrl: string | null
  roughnessMapUrl: string | null
  metalnessMapUrl: string | null
}): string => {
  const channels: string[] = []

  if (override.colorMapUrl) {
    channels.push('color')
  }

  if (override.normalMapUrl) {
    channels.push('normal')
  }

  if (override.roughnessMapUrl) {
    channels.push('roughness')
  }

  if (override.metalnessMapUrl) {
    channels.push('metalness')
  }

  return channels.length > 0 ? channels.join('+') : 'none'
}

const applySelectionTextureChannel = async (channel: TextureChannel) => {
  const engine = engineRef.value

  if (!engine) {
    return
  }

  try {
    const sample = textureChannelSamples[channel]
    const applied =
      channel === 'normal-map'
        ? await engine.textures.applyNormalMapToSelection(sample.url)
        : channel === 'roughness-map'
          ? await engine.textures.applyRoughnessMapToSelection(sample.url)
          : channel === 'metalness-map'
            ? await engine.textures.applyMetalnessMapToSelection(sample.url)
            : await engine.textures.applyColorMapToSelection(sample.url)
    statusMessage.value = applied
      ? `Applied ${sample.label} to selection`
      : 'Select an object first'
    syncRuntimeSnapshot(engine)
  } catch (error) {
    statusMessage.value = resolveErrorMessage(error)
  }
}

const applySelectionColorTexture = async () => {
  await applySelectionTextureChannel('color-map')
}

const applySelectionNormalTexture = async () => {
  await applySelectionTextureChannel('normal-map')
}

const applySelectionRoughnessTexture = async () => {
  await applySelectionTextureChannel('roughness-map')
}

const applySelectionMetalnessTexture = async () => {
  await applySelectionTextureChannel('metalness-map')
}

const clearSelectionTextureChannel = () => {
  const engine = engineRef.value

  if (!engine) {
    return
  }

  const cleared = engine.textures.clearSelectionChannel(textureClearChannel.value)
  statusMessage.value = cleared
    ? `Cleared selection ${getTextureChannelLabel(textureClearChannel.value)}`
    : 'Select an object first or apply that channel before clearing'
  syncRuntimeSnapshot(engine)
}

const clearTextureOverrides = () => {
  const engine = engineRef.value

  if (!engine) {
    return
  }

  engine.textures.clearAll()
  statusMessage.value = 'Cleared texture overrides'
  syncRuntimeSnapshot(engine)
}

const liftSelection = () => {
  const engine = engineRef.value

  if (!engine) {
    return
  }

  const applied = engine.transform.setOnSelection({
    position: [0, 1.5, 0],
  })

  statusMessage.value = applied ? 'Moved selection upward' : 'Select an object first'
  syncRuntimeSnapshot(engine)
}

const enlargeSelection = () => {
  const engine = engineRef.value

  if (!engine) {
    return
  }

  const applied = engine.transform.setScaleOnSelection([1.6, 1.6, 1.6])

  statusMessage.value = applied ? 'Scaled selection up' : 'Select an object first'
  syncRuntimeSnapshot(engine)
}

const resetSelectionTransform = () => {
  const engine = engineRef.value

  if (!engine) {
    return
  }

  const applied = engine.transform.resetSelection()

  statusMessage.value = applied ? 'Reset selection transform' : 'Select an object first'
  syncRuntimeSnapshot(engine)
}

const onHoverHighlightToggle = () => {
  const engine = engineRef.value

  if (!engine) {
    return
  }

  engine.highlight.setHoverEnabled(hoverHighlightEnabled.value)
  statusMessage.value = hoverHighlightEnabled.value
    ? 'Enabled hover highlight'
    : 'Disabled hover highlight'
  syncRuntimeSnapshot(engine)
}

const onSelectionHighlightToggle = () => {
  const engine = engineRef.value

  if (!engine) {
    return
  }

  engine.highlight.setSelectionEnabled(selectionHighlightEnabled.value)
  statusMessage.value = selectionHighlightEnabled.value
    ? 'Enabled selection highlight'
    : 'Disabled selection highlight'
  syncRuntimeSnapshot(engine)
}

const onShadowEnabledToggle = () => {
  const engine = engineRef.value

  if (!engine) {
    return
  }

  engine.shadow.setEnabled(shadowEnabled.value)
  statusMessage.value = shadowEnabled.value ? 'Enabled shadows' : 'Disabled shadows'
  syncRuntimeSnapshot(engine)
}

const onShadowQualityChange = () => {
  const engine = engineRef.value

  if (!engine) {
    return
  }

  engine.shadow.setQuality(shadowQuality.value)
  statusMessage.value = `Shadow quality: ${shadowQuality.value}`
  syncRuntimeSnapshot(engine)
}

const applyShadowSettings = () => {
  const engine = engineRef.value

  if (!engine) {
    return
  }

  engine.shadow.setBias(shadowBias.value)
  engine.shadow.setNormalBias(shadowNormalBias.value)
  engine.shadow.setCoverage(shadowCoverage.value)
  engine.shadow.setMaxDistance(shadowMaxDistance.value)
  statusMessage.value = 'Updated shadow tuning'
  syncRuntimeSnapshot(engine)
}

const onSelectionCastShadowToggle = () => {
  const engine = engineRef.value

  if (!engine) {
    return
  }

  const applied = engine.shadow.setCastOnSelection(selectionCastShadow.value)

  if (!applied) {
    selectionCastShadow.value = false
    statusMessage.value = 'Select an object first'
    return
  }

  statusMessage.value = selectionCastShadow.value
    ? 'Enabled selection cast shadow'
    : 'Disabled selection cast shadow'
  syncRuntimeSnapshot(engine)
}

const onSelectionReceiveShadowToggle = () => {
  const engine = engineRef.value

  if (!engine) {
    return
  }

  const applied = engine.shadow.setReceiveOnSelection(selectionReceiveShadow.value)

  if (!applied) {
    selectionReceiveShadow.value = false
    statusMessage.value = 'Select an object first'
    return
  }

  statusMessage.value = selectionReceiveShadow.value
    ? 'Enabled selection receive shadow'
    : 'Disabled selection receive shadow'
  syncRuntimeSnapshot(engine)
}

const clearShadowOverrides = () => {
  const engine = engineRef.value

  if (!engine) {
    return
  }

  engine.shadow.clearAll()
  selectionCastShadow.value = false
  selectionReceiveShadow.value = false
  statusMessage.value = 'Cleared shadow object states'
  syncRuntimeSnapshot(engine)
}

const onGizmoEnabledToggle = () => {
  const engine = engineRef.value

  if (!engine) {
    return
  }

  engine.gizmo.setEnabled(gizmoEnabled.value)
  statusMessage.value = gizmoEnabled.value ? 'Enabled gizmo' : 'Disabled gizmo'
  syncRuntimeSnapshot(engine)
}

const onGizmoModeChange = () => {
  const engine = engineRef.value

  if (!engine) {
    return
  }

  engine.gizmo.setMode(gizmoMode.value)
  statusMessage.value = `Gizmo mode: ${gizmoMode.value}`
  syncRuntimeSnapshot(engine)
}

const onGizmoSpaceChange = () => {
  const engine = engineRef.value

  if (!engine) {
    return
  }

  engine.gizmo.setSpace(gizmoSpace.value)
  statusMessage.value = `Gizmo space: ${gizmoSpace.value}`
  syncRuntimeSnapshot(engine)
}

const attachGizmoToSelection = () => {
  const engine = engineRef.value

  if (!engine) {
    return
  }

  const attached = engine.gizmo.attachSelection()
  statusMessage.value = attached ? 'Attached gizmo to selection' : 'Select an object first'
  syncRuntimeSnapshot(engine)
}

const detachGizmo = () => {
  const engine = engineRef.value

  if (!engine) {
    return
  }

  engine.gizmo.detach()
  statusMessage.value = 'Detached gizmo'
  syncRuntimeSnapshot(engine)
}

const onPostProcessingEnabledToggle = () => {
  const engine = engineRef.value

  if (!engine) {
    return
  }

  engine.postprocessing.setEnabled(postprocessingEnabled.value)
  statusMessage.value = postprocessingEnabled.value
    ? 'Enabled post-processing'
    : 'Disabled post-processing'
  syncRuntimeSnapshot(engine)
}

const applyPostProcessingPreset = () => {
  const engine = engineRef.value

  if (!engine) {
    return
  }

  if (postprocessingPreset.value === 'custom') {
    statusMessage.value = 'Custom preset reflects current manual post-processing settings'
    syncRuntimeSnapshot(engine)
    return
  }

  engine.postprocessing.applyPreset(postprocessingPreset.value)
  statusMessage.value = `Applied post-processing preset: ${postprocessingPreset.value}`
  syncRuntimeSnapshot(engine)
}

const applyPostProcessingQualityProfile = () => {
  const engine = engineRef.value

  if (!engine) {
    return
  }

  if (postprocessingQualityProfile.value === 'custom') {
    statusMessage.value = 'Custom quality profile reflects current manual resolution scale'
    syncRuntimeSnapshot(engine)
    return
  }

  engine.postprocessing.applyQualityProfile(postprocessingQualityProfile.value)
  statusMessage.value = `Applied post-processing quality profile: ${postprocessingQualityProfile.value}`
  syncRuntimeSnapshot(engine)
}

const applyPostProcessingViewMode = () => {
  const engine = engineRef.value

  if (!engine) {
    return
  }

  if (postprocessingViewMode.value === 'custom') {
    statusMessage.value = 'Custom view mode reflects current manual post-processing settings'
    syncRuntimeSnapshot(engine)
    return
  }

  engine.postprocessing.applyViewMode(postprocessingViewMode.value)
  statusMessage.value = `Applied post-processing view mode: ${postprocessingViewMode.value}`
  syncRuntimeSnapshot(engine)
}

const applyPostProcessingResolutionScale = () => {
  const engine = engineRef.value

  if (!engine) {
    return
  }

  engine.postprocessing.setResolutionScale(postprocessingResolutionScale.value)
  statusMessage.value = 'Updated post-processing resolution scale (manual)'
  syncRuntimeSnapshot(engine)
}

const applyPostProcessingResolutionStrategy = () => {
  const engine = engineRef.value

  if (!engine) {
    return
  }

  engine.postprocessing.setResolutionStrategy(postprocessingResolutionStrategy.value)
  statusMessage.value = `Updated post-processing resolution strategy: ${postprocessingResolutionStrategy.value}`
  syncRuntimeSnapshot(engine)
}

const applyPostProcessingPassOrder = () => {
  const engine = engineRef.value

  if (!engine) {
    return
  }

  engine.postprocessing.setPassOrder(postprocessingPassOrder.value)
  statusMessage.value = `Updated post-processing pass order: ${postprocessingPassOrder.value}`
  syncRuntimeSnapshot(engine)
}

const applyPostProcessingBloomStyle = () => {
  const engine = engineRef.value

  if (!engine) {
    return
  }

  if (postprocessingBloomStyle.value === 'custom') {
    statusMessage.value = 'Custom bloom style reflects current manual bloom settings'
    syncRuntimeSnapshot(engine)
    return
  }

  engine.postprocessing.applyBloomStyle(postprocessingBloomStyle.value)
  statusMessage.value = `Applied bloom style: ${postprocessingBloomStyle.value}`
  syncRuntimeSnapshot(engine)
}

const applyPostProcessingOutlineStyle = () => {
  const engine = engineRef.value

  if (!engine) {
    return
  }

  if (postprocessingOutlineStyle.value === 'custom') {
    statusMessage.value = 'Custom outline style reflects current outline settings'
    syncRuntimeSnapshot(engine)
    return
  }

  engine.postprocessing.applyOutlineStyle(postprocessingOutlineStyle.value)
  statusMessage.value = `Applied outline style: ${postprocessingOutlineStyle.value}`
  syncRuntimeSnapshot(engine)
}

const applyPostProcessingOutlineScope = () => {
  const engine = engineRef.value

  if (!engine) {
    return
  }

  engine.postprocessing.setOutlineScope(postprocessingOutlineScope.value)
  statusMessage.value = `Applied outline scope: ${postprocessingOutlineScope.value}`
  syncRuntimeSnapshot(engine)
}

const restorePostProcessingBaseSemantic = () => {
  const engine = engineRef.value

  if (!engine) {
    return
  }

  engine.postprocessing.restoreBaseSemantic()
  statusMessage.value = 'Restored post-processing base semantic'
  syncRuntimeSnapshot(engine)
}

const applyPostProcessingOutputStyle = () => {
  const engine = engineRef.value

  if (!engine) {
    return
  }

  if (postprocessingOutputStyle.value === 'custom') {
    statusMessage.value = 'Custom output style reflects current manual output settings'
    syncRuntimeSnapshot(engine)
    return
  }

  engine.postprocessing.applyOutputStyle(postprocessingOutputStyle.value)
  statusMessage.value = `Applied output style: ${postprocessingOutputStyle.value}`
  syncRuntimeSnapshot(engine)
}

const applyPostProcessingVisualStyle = () => {
  const engine = engineRef.value

  if (!engine) {
    return
  }

  if (postprocessingVisualStyle.value === 'custom') {
    statusMessage.value = 'Custom visual style reflects current manual visual settings'
    syncRuntimeSnapshot(engine)
    return
  }

  engine.postprocessing.applyVisualStyle(postprocessingVisualStyle.value)
  statusMessage.value = `Applied visual style: ${postprocessingVisualStyle.value}`
  syncRuntimeSnapshot(engine)
}

const applyPostProcessingAntiAliasingStyle = () => {
  const engine = engineRef.value

  if (!engine) {
    return
  }

  if (postprocessingAntiAliasingStyle.value === 'custom') {
    statusMessage.value = 'Custom anti-aliasing style reflects current manual edge settings'
    syncRuntimeSnapshot(engine)
    return
  }

  engine.postprocessing.applyAntiAliasingStyle(postprocessingAntiAliasingStyle.value)
  statusMessage.value = `Applied anti-aliasing style: ${postprocessingAntiAliasingStyle.value}`
  syncRuntimeSnapshot(engine)
}

const applyPostProcessingOutputSettings = () => {
  const engine = engineRef.value

  if (!engine) {
    return
  }

  engine.postprocessing.setToneMapping(postprocessingToneMapping.value)
  engine.postprocessing.setOutputColorSpace(postprocessingOutputColorSpace.value)
  engine.postprocessing.setToneMappingExposure(postprocessingToneMappingExposure.value)
  statusMessage.value = 'Updated post-processing output settings'
  syncRuntimeSnapshot(engine)
}

const onOutlineEnabledToggle = () => {
  const engine = engineRef.value

  if (!engine) {
    return
  }

  engine.postprocessing.setOutlineEnabled(outlineEnabled.value)
  statusMessage.value = outlineEnabled.value ? 'Enabled outline' : 'Disabled outline'
  syncRuntimeSnapshot(engine)
}

const onBloomEnabledToggle = () => {
  const engine = engineRef.value

  if (!engine) {
    return
  }

  engine.postprocessing.setBloomEnabled(bloomEnabled.value)
  statusMessage.value = bloomEnabled.value ? 'Enabled bloom' : 'Disabled bloom'
  syncRuntimeSnapshot(engine)
}

const onFxaaEnabledToggle = () => {
  const engine = engineRef.value

  if (!engine) {
    return
  }

  engine.postprocessing.setFxaaEnabled(fxaaEnabled.value)
  statusMessage.value = fxaaEnabled.value ? 'Enabled FXAA' : 'Disabled FXAA'
  syncRuntimeSnapshot(engine)
}

const applyBloomSettings = () => {
  const engine = engineRef.value

  if (!engine) {
    return
  }

  engine.postprocessing.setBloomStrength(bloomStrength.value)
  engine.postprocessing.setBloomRadius(bloomRadius.value)
  engine.postprocessing.setBloomThreshold(bloomThreshold.value)
  statusMessage.value = 'Updated bloom settings'
  syncRuntimeSnapshot(engine)
}

const onTimePauseToggle = () => {
  const engine = engineRef.value

  if (!engine) {
    return
  }

  if (timePaused.value) {
    engine.time.pause()
    statusMessage.value = 'Paused engine time'
  } else {
    engine.time.resume()
    statusMessage.value = 'Resumed engine time'
  }

  syncRuntimeSnapshot(engine)
}

const playSelectionAnimation = () => {
  const engine = engineRef.value

  if (!engine) {
    return
  }

  const clips = engine.animation.listSelectionClips()
  syncSelectionAnimationOptions(engine, clips)

  if (clips.length === 0) {
    statusMessage.value = 'Selected object has no animation clips'
    syncRuntimeSnapshot(engine)
    return
  }

  const preferredClip =
    clips.find((clip) => clip.name === selectedAnimationClipName.value) ?? clips[0]

  if (!preferredClip) {
    statusMessage.value = 'Selected object has no animation clips'
    syncRuntimeSnapshot(engine)
    return
  }

  const playbackOptions = createAnimationPlaybackOptions()
  const transitionSeconds = playbackOptions.transitionSeconds ?? 0
  selectedAnimationClipName.value = preferredClip.name
  const played = transitionSeconds > 0
    ? engine.animation.transitionSelectionClip(
        preferredClip.name,
        createAnimationTransitionOptions(playbackOptions)
      )
    : engine.animation.playSelectionClip(preferredClip.name, playbackOptions)
  statusMessage.value = played
    ? `Playing ${preferredClip.name} (${playbackOptions.loop}, x${playbackOptions.speed}, transition ${transitionSeconds}s)`
    : 'Failed to play selection animation'
  syncRuntimeSnapshot(engine)
}

const playSelectionAnimationSequence = () => {
  const engine = engineRef.value

  if (!engine) {
    return
  }

  const clips = engine.animation.listSelectionClips()
  syncSelectionAnimationOptions(engine, clips)

  if (clips.length === 0) {
    statusMessage.value = 'Selected object has no animation clips'
    syncRuntimeSnapshot(engine)
    return
  }

  const selectedClipIndex = clips.findIndex((clip) => clip.name === selectedAnimationClipName.value)
  const clipNames =
    selectedClipIndex > 0
      ? [
          ...clips.slice(selectedClipIndex).map((clip) => clip.name),
          ...clips.slice(0, selectedClipIndex).map((clip) => clip.name),
        ]
      : clips.map((clip) => clip.name)
  const played = engine.animation.playSelectionSequence(
    clipNames,
    createAnimationSequenceOptions()
  )
  statusMessage.value = played
    ? `Playing selection sequence (${animationSequenceMode.value})`
    : 'Failed to play selection sequence'
  syncRuntimeSnapshot(engine)
}

const pauseSelectionAnimation = () => {
  const engine = engineRef.value

  if (!engine) {
    return
  }

  const paused = engine.animation.pauseSelection()
  statusMessage.value = paused ? 'Paused selection animation' : 'No active selection animation'
  syncRuntimeSnapshot(engine)
}

const resumeSelectionAnimation = () => {
  const engine = engineRef.value

  if (!engine) {
    return
  }

  const resumed = engine.animation.resumeSelection()
  statusMessage.value = resumed ? 'Resumed selection animation' : 'No paused selection animation'
  syncRuntimeSnapshot(engine)
}

const stopAllAnimations = () => {
  const engine = engineRef.value

  if (!engine) {
    return
  }

  engine.animation.stopAll()
  statusMessage.value = 'Stopped all animations'
  syncRuntimeSnapshot(engine)
}

const transitionToNextSelectionAnimation = () => {
  const engine = engineRef.value

  if (!engine) {
    return
  }

  const transitioned = engine.animation.transitionToNextSelectionClip(
    createAnimationTransitionOptions(createAnimationPlaybackOptions())
  )
  statusMessage.value = transitioned
    ? 'Transitioned to next selection clip'
    : 'Unable to transition to next selection clip'
  syncRuntimeSnapshot(engine)
}

const transitionToPreviousSelectionAnimation = () => {
  const engine = engineRef.value

  if (!engine) {
    return
  }

  const transitioned = engine.animation.transitionToPreviousSelectionClip(
    createAnimationTransitionOptions(createAnimationPlaybackOptions())
  )
  statusMessage.value = transitioned
    ? 'Transitioned to previous selection clip'
    : 'Unable to transition to previous selection clip'
  syncRuntimeSnapshot(engine)
}

const transitionToRandomSelectionAnimation = () => {
  const engine = engineRef.value

  if (!engine) {
    return
  }

  const transitioned = engine.animation.transitionToRandomSelectionClip(
    createAnimationRandomTransitionOptions(createAnimationPlaybackOptions())
  )
  statusMessage.value = transitioned
    ? animationRandomMode.value === 'allow-current'
      ? 'Transitioned to random selection clip (including current)'
      : animationRandomMode.value === 'idle-only'
        ? 'Transitioned to random idle selection clip'
        : 'Transitioned to random selection clip'
    : 'Unable to transition to random selection clip'
  syncRuntimeSnapshot(engine)
}

const activatePhaseEDogfoodTSL = async () => {
  const engine = engineRef.value

  if (!engine) {
    return
  }

  try {
    const prepared = await preparePhaseEDogfoodTSLGraph(engine, engine.selection.current)

    if (!prepared) {
      statusMessage.value = 'Select an object before activating the Phase E TSL graph'
      syncRuntimeSnapshot(engine)
      return
    }

    await engine.tsl.activateGraph(PHASE_E_DOGFOOD_IDS.tslGraph)
    statusMessage.value = 'Activated the Phase E TSL sample graph'
  } catch (error) {
    statusMessage.value = resolveErrorMessage(error)
  }

  syncRuntimeSnapshot(engine)
}

const deactivatePhaseEDogfoodTSL = async () => {
  const engine = engineRef.value

  if (!engine) {
    return
  }

  try {
    const deactivated = await engine.tsl.deactivateGraph(PHASE_E_DOGFOOD_IDS.tslGraph)
    statusMessage.value = deactivated
      ? 'Deactivated the Phase E TSL sample graph'
      : 'Phase E TSL sample graph is already idle'
  } catch (error) {
    statusMessage.value = resolveErrorMessage(error)
  }

  syncRuntimeSnapshot(engine)
}

const runPhaseEDogfoodCompute = async () => {
  const engine = engineRef.value

  if (!engine) {
    return
  }

  try {
    await engine.compute.runTask(PHASE_E_DOGFOOD_IDS.computeTask)
    statusMessage.value = 'Ran the Phase E compute sample task'
  } catch (error) {
    statusMessage.value = resolveErrorMessage(error)
  }

  syncRuntimeSnapshot(engine)
}

const enablePhaseEDogfoodWebGPUPostFX = async () => {
  const engine = engineRef.value

  if (!engine) {
    return
  }

  try {
    await engine.webgpuPostfx.enableEffect(PHASE_E_DOGFOOD_IDS.webgpuEffect)
    statusMessage.value = 'Enabled the Phase E WebGPU post-FX sample effect'
  } catch (error) {
    statusMessage.value = resolveErrorMessage(error)
  }

  syncRuntimeSnapshot(engine)
}

const disablePhaseEDogfoodWebGPUPostFX = async () => {
  const engine = engineRef.value

  if (!engine) {
    return
  }

  try {
    const disabled = await engine.webgpuPostfx.disableEffect(
      PHASE_E_DOGFOOD_IDS.webgpuEffect
    )
    statusMessage.value = disabled
      ? 'Disabled the Phase E WebGPU post-FX sample effect'
      : 'Phase E WebGPU post-FX sample effect is already idle'
  } catch (error) {
    statusMessage.value = resolveErrorMessage(error)
  }

  syncRuntimeSnapshot(engine)
}

const startPhaseEDogfoodXR = async () => {
  const engine = engineRef.value

  if (!engine) {
    return
  }

  try {
    await engine.xr.startSession(PHASE_E_DOGFOOD_IDS.xrSession)
    statusMessage.value = 'Started the Phase E XR sample session'
  } catch (error) {
    statusMessage.value = resolveErrorMessage(error)
  }

  syncRuntimeSnapshot(engine)
}

const stopPhaseEDogfoodXR = async () => {
  const engine = engineRef.value

  if (!engine) {
    return
  }

  try {
    const stopped = await engine.xr.stopSession(PHASE_E_DOGFOOD_IDS.xrSession)
    statusMessage.value = stopped
      ? 'Stopped the Phase E XR sample session'
      : 'Phase E XR sample session is already idle'
  } catch (error) {
    statusMessage.value = resolveErrorMessage(error)
  }

  syncRuntimeSnapshot(engine)
}

const startPhaseEDogfoodPhysics = async () => {
  const engine = engineRef.value

  if (!engine) {
    return
  }

  const prepared = preparePhaseEDogfoodPhysicsBody(engine, engine.selection.current)

  if (!prepared.ok) {
    statusMessage.value = prepared.reason ?? 'Unable to prepare the Phase E physics sample'
    syncRuntimeSnapshot(engine)
    return
  }

  try {
    await engine.physics.startWorld(PHASE_E_DOGFOOD_IDS.physicsWorld)
    statusMessage.value = 'Started the Phase E physics sample world'
  } catch (error) {
    statusMessage.value = resolveErrorMessage(error)
  }

  syncRuntimeSnapshot(engine)
}

const stepPhaseEDogfoodPhysics = async () => {
  const engine = engineRef.value

  if (!engine) {
    return
  }

  try {
    await engine.physics.stepWorld(PHASE_E_DOGFOOD_IDS.physicsWorld, 1 / 60)
    statusMessage.value = 'Stepped the Phase E physics sample world'
  } catch (error) {
    statusMessage.value = resolveErrorMessage(error)
  }

  syncRuntimeSnapshot(engine)
}

const stopPhaseEDogfoodPhysics = async () => {
  const engine = engineRef.value

  if (!engine) {
    return
  }

  try {
    const stopped = await engine.physics.stopWorld(PHASE_E_DOGFOOD_IDS.physicsWorld)
    statusMessage.value = stopped
      ? 'Stopped the Phase E physics sample world'
      : 'Phase E physics sample world is already idle'
  } catch (error) {
    statusMessage.value = resolveErrorMessage(error)
  }

  syncRuntimeSnapshot(engine)
}

const applyPhaseEScenarioResult = (result: PhaseEScenarioRunResult) => {
  phaseEScenarioLabel.value = result.label
  phaseEScenarioExpectation.value = result.expectation
  phaseEScenarioSteps.value = result.steps
  phaseEScenarioCounts.value = result.counts
  phaseEScenarioSummary.value = result.summary
  statusMessage.value = result.statusMessage
}

const preparePhaseEScenarioRun = (
  label: string,
  expectation: string
) => {
  phaseEScenarioLabel.value = label
  phaseEScenarioSteps.value = []
  phaseEScenarioCounts.value = {
    passed: 0,
    blocked: 0,
    failed: 0,
    total: 0,
  }
  phaseEScenarioExpectation.value = expectation
  phaseEScenarioSummary.value = null
}

const phaseEScenarioHistoryEntries = computed<PhaseEScenarioHistoryEntry[]>(() =>
  phaseEScenarioHistoryRecords.value.map((record) => ({
    id: `${record.scenarioId}-${record.timestamp}`,
    tone: record.summary.tone,
    title: record.scenarioTitle,
    detail: record.summary.detail,
    countsLabel: [
      `${record.counts.passed} passed`,
      `${record.counts.blocked} blocked`,
      `${record.counts.failed} failed`,
      `${record.counts.total} total`,
    ].join(' / '),
    timestampLabel: formatDiagnosticTime(record.timestamp),
  }))
)

const phaseEDogfoodRuntimeContext = computed(() => {
  const xrState = engineRef.value?.xr.state ?? null
  const sampleXRSession =
    xrState?.sessions.find((session) => session.id === PHASE_E_DOGFOOD_IDS.xrSession) ??
    null
  const providerBacked = sampleXRSession?.providerAttached === true
  const xrApiAvailable = xrState?.xrApiAvailable === true
  const secureContext = window.isSecureContext === true
  const runtimeKind: PhaseEDogfoodXRRuntimeKind = providerBacked
    ? requestedXRRuntimeMode.value === 'webxr'
      ? 'webxr-api'
      : 'provider-smoke'
    : xrApiAvailable
      ? 'webxr-api'
      : 'unknown'

  return createPhaseEDogfoodRuntimeContext({
    backend: backendLabel.value,
    features: featureLabel.value,
    scene: sceneLabel.value,
    viewport: viewportLabel.value,
    selection: selectionLabel.value,
    runtimes: {
      tsl: tslRuntimeLabel.value,
      compute: computeRuntimeLabel.value,
      webgpuPostfx: webgpuPostfxRuntimeLabel.value,
      xr: xrRuntimeLabel.value,
      physics: physicsRuntimeLabel.value,
    },
    providers: {
      tsl: tslProviderLabel.value,
      compute: computeProviderLabel.value,
      webgpuPostfx: webgpuPostfxProviderLabel.value,
      xr: xrProviderLabel.value,
      physics: physicsProviderLabel.value,
    },
    xrEnvironment: {
      secureContext,
      xrApiAvailable,
      providerBacked,
      runtimeKind,
    },
    diagnostics: {
      recentIssueCount: phaseERecentIssueEntries.value.length,
      recentEventCount: phaseERecentEventEntries.value.length,
      latestIssueTitle: phaseERecentIssueEntries.value[0]?.title ?? null,
      latestEventTitle: phaseERecentEventEntries.value[0]?.title ?? null,
    },
  })
})

const phaseEDogfoodReportSnapshot = computed(() =>
  buildCurrentPhaseEDogfoodReport(
    phaseEScenarioCurrentRecord.value,
    phaseEScenarioHistoryRecords.value,
    phaseEDogfoodRuntimeContext.value
  )
)

const phaseFProviderSmokeEvaluation = computed(() =>
  evaluatePhaseFProviderSmokeReport(phaseEDogfoodReportSnapshot.value)
)

const phaseEDogfoodReportPreview = computed(() =>
  serializePhaseEDogfoodReport(phaseEDogfoodReportSnapshot.value, 'json').content
)

const createSceneSerializationSnapshot = (): SceneSerializationSnapshot | null => {
  const engine = engineRef.value

  if (!engine) {
    return null
  }

  const artifact = engine.exporters.exportSceneJson({
    filename: 'cerebro3d-playground-scene.json',
    pretty: true,
  })

  return JSON.parse(artifact.text) as SceneSerializationSnapshot
}

const createSceneExportArtifact = (): ExportArtifact | null => {
  const engine = engineRef.value

  if (!engine) {
    return null
  }

  return engine.exporters.exportSceneJson({
    filename: 'cerebro3d-playground-scene.json',
    pretty: true,
  })
}

const createMeasurementStateSnapshot = (): Readonly<MeasurementState> | null => {
  const engine = engineRef.value

  if (!engine) {
    return null
  }

  return engine.measurements.state
}

const createAnnotationStateSnapshot = (): Readonly<AnnotationState> | null => {
  const engine = engineRef.value

  if (!engine) {
    return null
  }

  return engine.annotations.state
}

const createOverlayStateSnapshot = (): Readonly<OverlayState> | null => {
  const engine = engineRef.value

  if (!engine) {
    return null
  }

  return engine.overlays.state
}

const createTextureStateSnapshot = (): Readonly<TextureState> | null => {
  const engine = engineRef.value

  if (!engine) {
    return null
  }

  return engine.textures.state
}

const createInspectorStateSnapshot = (): Readonly<InspectorState> | null => {
  const engine = engineRef.value

  if (!engine) {
    return null
  }

  return engine.inspector.state
}

const createPerformanceStateSnapshot =
  (): Readonly<PerformanceProfilerState> | null => {
    const engine = engineRef.value

    if (!engine) {
      return null
    }

    return engine.performance.state
  }

const createDebugStateSnapshot = (): Readonly<DebugPanelState> | null => {
  const engine = engineRef.value

  if (!engine) {
    return null
  }

  return engine.debug.state
}

const runSampleMeasurementProbe = async (): Promise<PlaygroundAutomationMeasurementProbeResult> => {
  const engine = engineRef.value

  if (!engine) {
    return {
      ok: false,
      measurement: null,
      ...createPlaygroundAutomationSnapshot(),
    }
  }

  const measurement = engine.measurements.measureDistanceBetweenPoints(
    [0, 0, 0],
    [1, 1, 1],
    {
      id: 'playground-measurement-probe',
      label: 'Playground measurement probe',
    }
  )

  statusMessage.value = `Measured sample distance ${measurement.distance.toFixed(3)} ${measurement.unit}`
  syncRuntimeSnapshot(engine)
  await nextTick()

  return {
    ok: true,
    measurement,
    ...createPlaygroundAutomationSnapshot(),
  }
}

const runAnnotationOverlayProbe = async (): Promise<PlaygroundAutomationAnnotationOverlayProbeResult> => {
  const engine = engineRef.value

  if (!engine) {
    return {
      ok: false,
      ...createPlaygroundAutomationSnapshot(),
    }
  }

  engine.annotations.addWorldLabel('Playground CSS2D annotation probe', [0, 1.25, 0], {
    id: 'playground-annotation-probe',
    label: 'Annotation probe',
    className: 'playground-annotation-probe',
  })
  engine.overlays.addHudItem('Playground HUD overlay probe', [24, 24], {
    id: 'playground-hud-overlay-probe',
    label: 'HUD overlay probe',
    className: 'playground-hud-overlay-probe',
  })
  engine.overlays.addCss3DWorld('Playground CSS3D overlay probe', [0.75, 1, 0], {
    id: 'playground-css3d-overlay-probe',
    label: 'CSS3D overlay probe',
    className: 'playground-css3d-overlay-probe',
  })

  const annotationState = engine.annotations.state
  const overlayState = engine.overlays.state

  statusMessage.value = `Created annotation/overlay probes (${annotationState.count} annotations / ${overlayState.count} overlays)`
  syncRuntimeSnapshot(engine)
  await nextTick()

  return {
    ok: true,
    ...createPlaygroundAutomationSnapshot(),
  }
}

const createPlaygroundAutomationSnapshot = (): PlaygroundAutomationSnapshot => ({
  bridgeVersion: 1,
  engineReady: engineRef.value !== null,
  statusMessage: statusMessage.value,
  report: phaseEDogfoodReportSnapshot.value,
  sceneSerialization: createSceneSerializationSnapshot(),
  sceneExport: createSceneExportArtifact(),
  measurementState: createMeasurementStateSnapshot(),
  annotationState: createAnnotationStateSnapshot(),
  overlayState: createOverlayStateSnapshot(),
  textureState: createTextureStateSnapshot(),
  inspectorState: createInspectorStateSnapshot(),
  performanceState: createPerformanceStateSnapshot(),
  debugState: createDebugStateSnapshot(),
  providerSmokeEvaluation: phaseFProviderSmokeEvaluation.value,
})

const publishPlaygroundAutomationBridge = () => {
  window.__CEREBRO3D_PLAYGROUND_AUTOMATION__ = {
    version: 1,
    getSnapshot: createPlaygroundAutomationSnapshot,
    getSceneSerializationSnapshot: createSceneSerializationSnapshot,
    exportSceneJson: createSceneExportArtifact,
    getMeasurementStateSnapshot: createMeasurementStateSnapshot,
    getAnnotationStateSnapshot: createAnnotationStateSnapshot,
    getOverlayStateSnapshot: createOverlayStateSnapshot,
    getTextureStateSnapshot: createTextureStateSnapshot,
    getInspectorStateSnapshot: createInspectorStateSnapshot,
    getPerformanceStateSnapshot: createPerformanceStateSnapshot,
    runMeasurementProbe: runSampleMeasurementProbe,
    runAnnotationOverlayProbe,
    runProviderSmoke: async (options = {}) => {
      if (!engineRef.value) {
        return {
          ok: false,
          ...createPlaygroundAutomationSnapshot(),
        }
      }

      const loadModelUrl = options.loadModelUrl?.trim()

      if (loadModelUrl) {
        await engineRef.value.assets.loadModelFromURL(
          loadModelUrl,
          options.loadModelExtension ?? undefined
        )
        statusMessage.value = `Loaded automation model ${loadModelUrl}`
        syncRuntimeSnapshot(engineRef.value)
        await nextTick()
      }

      const prepareSelectionName = options.prepareSelectionName?.trim()

      if (prepareSelectionName) {
        const selected = engineRef.value.selection.selectByName(prepareSelectionName)

        if (selected) {
          statusMessage.value = `Prepared automation selection ${prepareSelectionName}`
          syncRuntimeSnapshot(engineRef.value)
          await nextTick()
        }
      }

      await runPhaseEScenario('provider-smoke-suite')
      await nextTick()

      return {
        ok: true,
        ...createPlaygroundAutomationSnapshot(),
      }
    },
    runPhysicsHardening: async (options = {}) => {
      if (!engineRef.value) {
        return {
          ok: false,
          ...createPlaygroundAutomationSnapshot(),
        }
      }

      const loadModelUrl = options.loadModelUrl?.trim()

      if (loadModelUrl) {
        await engineRef.value.assets.loadModelFromURL(
          loadModelUrl,
          options.loadModelExtension ?? undefined
        )
        statusMessage.value = `Loaded physics hardening model ${loadModelUrl}`
        syncRuntimeSnapshot(engineRef.value)
        await nextTick()
      }

      await runPhaseEScenario('phase-g-physics-hardening')
      await nextTick()

      return {
        ok: true,
        ...createPlaygroundAutomationSnapshot(),
      }
    },
    runComputeHardening: async () => {
      if (!engineRef.value) {
        return {
          ok: false,
          ...createPlaygroundAutomationSnapshot(),
        }
      }

      await runPhaseEScenario('phase-g-compute-hardening')
      await nextTick()

      return {
        ok: true,
        ...createPlaygroundAutomationSnapshot(),
      }
    },
    runPostFXHardening: async () => {
      if (!engineRef.value) {
        return {
          ok: false,
          ...createPlaygroundAutomationSnapshot(),
        }
      }

      await runPhaseEScenario('phase-g-postfx-hardening')
      await nextTick()

      return {
        ok: true,
        ...createPlaygroundAutomationSnapshot(),
      }
    },
    runXRHardening: async () => {
      if (!engineRef.value) {
        return {
          ok: false,
          ...createPlaygroundAutomationSnapshot(),
        }
      }

      await runPhaseEScenario('phase-g-xr-hardening')
      await nextTick()

      return {
        ok: true,
        ...createPlaygroundAutomationSnapshot(),
      }
    },
    runTSLHardening: async (options = {}) => {
      if (!engineRef.value) {
        return {
          ok: false,
          ...createPlaygroundAutomationSnapshot(),
        }
      }

      const loadModelUrl = options.loadModelUrl?.trim()

      if (loadModelUrl) {
        await engineRef.value.assets.loadModelFromURL(
          loadModelUrl,
          options.loadModelExtension ?? undefined
        )
        statusMessage.value = `Loaded TSL hardening model ${loadModelUrl}`
        syncRuntimeSnapshot(engineRef.value)
        await nextTick()
      }

      const prepareSelectionName = options.prepareSelectionName?.trim()

      if (prepareSelectionName) {
        const selected = engineRef.value.selection.selectByName(prepareSelectionName)

        if (selected) {
          statusMessage.value = `Prepared TSL hardening selection ${prepareSelectionName}`
          syncRuntimeSnapshot(engineRef.value)
          await nextTick()
        }
      }

      await runPhaseEScenario('phase-g-tsl-hardening')
      await nextTick()

      return {
        ok: true,
        ...createPlaygroundAutomationSnapshot(),
      }
    },
  }
}

const resolvePlaygroundRequestedBackend = (): PlaygroundRequestedBackend => {
  const value = new URLSearchParams(window.location.search).get('backend')

  return value === 'webgl' || value === 'webgpu' || value === 'auto'
    ? value
    : 'auto'
}

const resolvePlaygroundXRRuntimeMode = (): PhaseEDogfoodXRRuntimeMode => {
  const value = new URLSearchParams(window.location.search).get('xr-runtime')

  return value === 'webxr' ? 'webxr' : 'provider-smoke'
}

const copyPhaseEDogfoodReport = async (format: PhaseEDogfoodReportFormat) => {
  if (!navigator.clipboard) {
    statusMessage.value = 'Clipboard API is not available in this browser context'
    return
  }

  const payload = serializePhaseEDogfoodReport(
    phaseEDogfoodReportSnapshot.value,
    format
  )

  await navigator.clipboard.writeText(payload.content)
  statusMessage.value =
    format === 'json'
      ? 'Copied Phase E dogfood report JSON'
      : format === 'markdown'
        ? 'Copied Phase E dogfood report markdown'
        : 'Copied Phase E dogfood report summary'
}

const downloadPhaseEDogfoodReport = (format: PhaseEDogfoodReportFormat) => {
  const payload = serializePhaseEDogfoodReport(
    phaseEDogfoodReportSnapshot.value,
    format
  )
  const blob = new Blob([payload.content], {
    type: payload.contentType,
  })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')

  link.href = url
  link.download = createPhaseEDogfoodReportFileName(
    phaseEDogfoodReportSnapshot.value.generatedAt,
    format
  )
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
  statusMessage.value =
    format === 'json'
      ? 'Downloaded Phase E dogfood report JSON'
      : format === 'markdown'
        ? 'Downloaded Phase E dogfood report markdown'
        : 'Downloaded Phase E dogfood report summary'
}

const downloadSceneSerializationSnapshot = () => {
  const artifact = createSceneExportArtifact()

  if (!artifact) {
    statusMessage.value = 'Engine is not ready yet'
    return
  }

  const snapshot = JSON.parse(artifact.text) as SceneSerializationSnapshot
  const blob = new Blob([artifact.text], {
    type: artifact.mimeType,
  })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')

  link.href = url
  link.download = artifact.filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
  statusMessage.value = `Downloaded scene export JSON (${snapshot.summary.totalObjects} objects / ${artifact.bytes.byteLength} bytes)`
}

const runPlaygroundMeasurementProbe = async () => {
  await runSampleMeasurementProbe()
}

const clearPlaygroundMeasurements = () => {
  const engine = engineRef.value

  if (!engine) {
    statusMessage.value = 'Engine is not ready yet'
    return
  }

  engine.measurements.clearAll()
  statusMessage.value = 'Cleared measurement snapshots'
  syncRuntimeSnapshot(engine)
}

const runPlaygroundAnnotationOverlayProbe = async () => {
  await runAnnotationOverlayProbe()
}

const clearPlaygroundAnnotationOverlayProbes = () => {
  const engine = engineRef.value

  if (!engine) {
    statusMessage.value = 'Engine is not ready yet'
    return
  }

  engine.annotations.clear('playground-annotation-probe')
  engine.overlays.clear('playground-hud-overlay-probe')
  engine.overlays.clear('playground-css3d-overlay-probe')
  statusMessage.value = 'Cleared annotation/overlay probes'
  syncRuntimeSnapshot(engine)
}

const executePhaseEDogfoodAction = async (actionId: PhaseEDogfoodActionId) => {
  const plan = getPhaseEDogfoodActionPlan(actionId)

  if (plan.runScenarioId) {
    if (!engineRef.value) {
      statusMessage.value = 'Engine is not ready yet'
      return
    }

    await runPhaseEScenario(plan.runScenarioId)
    await nextTick()
  }

  if (plan.operation === 'copy-report') {
    await copyPhaseEDogfoodReport(plan.format)
    return
  }

  downloadPhaseEDogfoodReport(plan.format)
}

const executePhaseEDogfoodWorkflow = async (
  workflow: (typeof phaseEDogfoodWorkflowDefinitions)[number]
) => {
  if (workflow.primaryActionId) {
    await executePhaseEDogfoodAction(workflow.primaryActionId)
    return
  }

  if (workflow.primaryScenarioId) {
    await runPhaseEScenario(workflow.primaryScenarioId)
  }
}

const executePhaseEDogfoodArtifact = async (
  artifact: PhaseEDogfoodArtifactDisplayDefinition
) => {
  await executePhaseEDogfoodAction(artifact.actionId)
}

const runPhaseEScenario = async (scenarioId: PhaseEScenarioId) => {
  const engine = engineRef.value

  if (!engine) {
    return
  }

  const runningState = getPhaseEDogfoodScenarioRunningState(scenarioId)
  preparePhaseEScenarioRun(runningState.label, runningState.expectation)

  try {
    const session = await runPhaseEDogfoodScenarioSession(engine, scenarioId, {
      existingHistory: phaseEScenarioHistoryRecords.value,
      getRuntimeContext: () => phaseEDogfoodRuntimeContext.value,
      onAfterRun: () => {
        syncRuntimeSnapshot(engine)
      },
    })
    applyPhaseEScenarioResult(session.result)
    phaseEScenarioCurrentRecord.value = session.record
    phaseEScenarioHistoryRecords.value = session.history
  } finally {
    syncRuntimeSnapshot(engine)
  }
}

const toPhaseEDogfoodCardTone = (
  status: string,
  reason?: string | null
): PhaseEDogfoodCard['tone'] => {
  if (reason) {
    return 'blocked'
  }

  if (
    status.includes('active') ||
    status.includes('enabled') ||
    status.includes('running') ||
    status.includes('completed')
  ) {
    return 'running'
  }

  return 'ready'
}

const formatPhaseESupportLabel = (
  mode: 'native' | 'degraded' | 'unsupported',
  reason: string | null
): string => {
  if (mode === 'native') {
    return 'native'
  }

  return reason ? `${mode}: ${reason}` : mode
}

const formatProviderModeLabel = (
  providerAttached: boolean | null | undefined,
  status: string | null | undefined,
  result: string | null | undefined = null
): string => {
  const mode = providerAttached ? 'adapter' : 'none'
  const parts = [mode]

  if (status) {
    parts.push(status)
  }

  if (result) {
    parts.push(result)
  }

  return parts.join(' / ')
}

const formatMeasurementSnapshotLabel = (
  measurement: Readonly<MeasurementState>['measurements'][number]
): string => {
  if (measurement.kind === 'distance') {
    return `last:${measurement.distance.toFixed(3)} ${measurement.unit}`
  }

  if (measurement.kind === 'angle') {
    return `last:${measurement.angleDegrees.toFixed(1)} ${measurement.unit}`
  }

  return `last:${measurement.area.toFixed(3)} ${measurement.unit}`
}

const buildPhaseEDogfoodCards = (engine: CerebroEngine): PhaseEDogfoodCard[] => {
  const tslState = engine.tsl.state
  const computeState = engine.compute.state
  const webgpuPostfxState = engine.webgpuPostfx.state
  const xrState = engine.xr.state
  const physicsState = engine.physics.state
  const sampleGraph =
    tslState.graphs.find((graph) => graph.id === PHASE_E_DOGFOOD_IDS.tslGraph) ?? null
  const sampleTask =
    computeState.tasks.find((task) => task.id === PHASE_E_DOGFOOD_IDS.computeTask) ?? null
  const sampleEffect =
    webgpuPostfxState.effects.find(
      (effect) => effect.id === PHASE_E_DOGFOOD_IDS.webgpuEffect
    ) ?? null
  const sampleSession =
    xrState.sessions.find((session) => session.id === PHASE_E_DOGFOOD_IDS.xrSession) ?? null
  const sampleWorld =
    physicsState.worlds.find(
      (world) => world.id === PHASE_E_DOGFOOD_IDS.physicsWorld
    ) ?? null
  const sampleBody =
    physicsState.bodies.find((body) => body.id === PHASE_E_DOGFOOD_IDS.physicsBody) ?? null

  return [
    {
      id: 'tsl',
      title: 'TSL',
      tone: toPhaseEDogfoodCardTone(
        sampleGraph?.status ?? 'idle',
        tslState.tslSupported ? null : `requires webgpu backend, current ${tslState.activeBackend}`
      ),
      status: sampleGraph?.status ?? 'idle',
      summary: sampleGraph
        ? `${sampleGraph.boundRuntimeBindingCount} runtime bindings / ${sampleGraph.boundObjectCount} material bindings`
        : 'sample graph registered on demand from current selection',
      detail: sampleGraph
        ? sampleGraph.lastErrorMessage ??
          `support ${tslState.tslSupported ? 'native' : `blocked by ${tslState.activeBackend}`}`
        : `support ${tslState.tslSupported ? 'native' : `blocked by ${tslState.activeBackend}`}`,
    },
    {
      id: 'compute',
      title: 'Compute',
      tone: toPhaseEDogfoodCardTone(
        sampleTask?.status ?? 'idle',
        computeState.computeSupported
          ? null
          : `requires webgpu backend, current ${computeState.activeBackend}`
      ),
      status: sampleTask?.status ?? 'idle',
      summary: sampleTask
        ? `${sampleTask.boundResourceCount} resources / ${sampleTask.boundRuntimeBindingCount} runtime bindings`
        : `${computeState.registeredResourceCount} resources / ${computeState.registeredTaskCount} tasks`,
      detail: sampleTask?.lastErrorMessage ??
        `support ${computeState.computeSupported ? 'native' : `blocked by ${computeState.activeBackend}`}`,
    },
    {
      id: 'webgpu-postfx',
      title: 'WebGPU PostFX',
      tone: toPhaseEDogfoodCardTone(
        sampleEffect?.status ?? 'idle',
        webgpuPostfxState.support.reason
      ),
      status: sampleEffect?.status ?? 'idle',
      summary: sampleEffect
        ? `${sampleEffect.boundPipelineCount} pipelines / ${sampleEffect.boundPostProcessingCount} post bindings`
        : `${webgpuPostfxState.registeredPipelineCount} pipelines / ${webgpuPostfxState.registeredEffectCount} effects`,
      detail:
        sampleEffect?.lastErrorMessage ??
        formatPhaseESupportLabel(
          webgpuPostfxState.support.mode,
          webgpuPostfxState.support.reason
        ),
    },
    {
      id: 'xr',
      title: 'XR',
      tone: toPhaseEDogfoodCardTone(sampleSession?.status ?? 'idle', xrState.support.reason),
      status: sampleSession?.status ?? 'idle',
      summary: sampleSession
        ? `${sampleSession.boundCapabilityCount} capabilities / ${sampleSession.boundRuntimeBindingCount} runtime bindings`
        : `${xrState.registeredCapabilityCount} capabilities / ${xrState.registeredSessionCount} sessions`,
      detail:
        sampleSession?.lastErrorMessage ??
        `${formatPhaseESupportLabel(xrState.support.mode, xrState.support.reason)} / webxr api ${xrState.xrApiAvailable ? 'available' : 'missing'}`,
    },
    {
      id: 'physics',
      title: 'Physics',
      tone: toPhaseEDogfoodCardTone(sampleWorld?.status ?? 'idle', physicsState.support.reason),
      status: sampleWorld?.status ?? 'idle',
      summary: sampleWorld
        ? `${sampleWorld.boundBackendCount} backends / ${sampleWorld.boundRuntimeBindingCount} runtime bindings / ${sampleWorld.stepCount} steps`
        : `${physicsState.registeredBackendCount} backends / ${physicsState.registeredWorldCount} worlds`,
      detail:
        sampleWorld?.lastErrorMessage ??
        sampleBody?.resolvedObjectName ??
        sampleBody?.objectName ??
        formatPhaseESupportLabel(
          physicsState.support.mode,
          physicsState.support.reason
        ),
    },
  ]
}

const PHASE_E_DIAGNOSTIC_MODULES = new Set([
  'TSLManager',
  'ComputeManager',
  'WebGPUPostFXManager',
  'XRManager',
  'PhysicsManager',
])

const formatDiagnosticTime = (timestamp: number): string =>
  new Date(timestamp).toLocaleTimeString('zh-CN', {
    hour12: false,
  })

const formatDiagnosticContext = (context: Record<string, unknown> | undefined): string => {
  if (!context) {
    return ''
  }

  const entries = Object.entries(context).slice(0, 3)

  if (entries.length === 0) {
    return ''
  }

  return entries
    .map(([key, value]) => {
      if (Array.isArray(value)) {
        return `${key}=${value.join(',')}`
      }

      if (value === null || value === undefined) {
        return `${key}=null`
      }

      if (typeof value === 'object') {
        return `${key}=[object]`
      }

      return `${key}=${String(value)}`
    })
    .join(' / ')
}

const buildPhaseERecentIssueEntries = (
  diagnosticsSnapshot: ReturnType<CerebroEngine['diagnostics']['getSnapshot']>
): PhaseEDiagnosticEntry[] => {
  const degradationEntries = diagnosticsSnapshot.recentDegradations
    .filter((entry) => PHASE_E_DIAGNOSTIC_MODULES.has(entry.module))
    .map((entry) => ({
      id: `degradation-${entry.timestamp}-${entry.module}-${entry.target}`,
      tone:
        entry.kind === 'fallback' || entry.kind === 'degraded'
          ? ('warn' as const)
          : ('error' as const),
      title: `${entry.module} / ${entry.kind}`,
      detail: [entry.reason, formatDiagnosticContext(entry.context)]
        .filter((item) => item.length > 0)
        .join(' / '),
      timestampLabel: formatDiagnosticTime(entry.timestamp),
      timestamp: entry.timestamp,
    }))

  const errorEntries = diagnosticsSnapshot.recentErrors
    .filter((entry) => PHASE_E_DIAGNOSTIC_MODULES.has(entry.module))
    .map((entry) => ({
      id: `error-${entry.timestamp}-${entry.code}`,
      tone: 'error' as const,
      title: `${entry.module} / ${entry.code}`,
      detail: [entry.message, formatDiagnosticContext(entry.context)]
        .filter((item) => item.length > 0)
        .join(' / '),
      timestampLabel: formatDiagnosticTime(entry.timestamp),
      timestamp: entry.timestamp,
    }))

  return [...degradationEntries, ...errorEntries]
    .sort((left, right) => right.timestamp - left.timestamp)
    .slice(0, 6)
    .map(({ timestamp, ...entry }) => entry)
}

const buildPhaseERecentEventEntries = (
  diagnosticsSnapshot: ReturnType<CerebroEngine['diagnostics']['getSnapshot']>
): PhaseEDiagnosticEntry[] =>
  diagnosticsSnapshot.recentEvents
    .filter((entry) => PHASE_E_DIAGNOSTIC_MODULES.has(entry.module))
    .slice()
    .reverse()
    .slice(0, 6)
    .map((entry) => ({
      id: `event-${entry.timestamp}-${entry.event}`,
      tone:
        entry.level === 'error' || entry.level === 'fatal'
          ? 'error'
          : entry.level === 'warn'
            ? 'warn'
            : 'info',
      title: `${entry.module} / ${entry.event}`,
      detail: [entry.message, formatDiagnosticContext(entry.context)]
        .filter((item) => item.length > 0)
        .join(' / '),
      timestampLabel: formatDiagnosticTime(entry.timestamp),
    }))

const cleanupSubscriptions = () => {
  while (cleanupCallbacks.length > 0) {
    const cleanup = cleanupCallbacks.pop()
    cleanup?.()
  }
}

const syncRuntimeSnapshot = (engine: CerebroEngine) => {
  const diagnosticsSnapshot = engine.diagnostics.getSnapshot()
  const debugState = engine.debug.state
  const cameraState = engine.camera.state
  const environmentState = engine.environment.state
  const materialState = engine.materials.state
  const highlightState = engine.highlight.state
  const textureState = engine.textures.state
  const selectionState = engine.selection.current
  const shadowState = engine.shadow.state
  const gizmoState = engine.gizmo.state
  const postProcessingState = engine.postprocessing.state
  const timeState = engine.time.state
  const animationState = engine.animation.state
  const measurementState = engine.measurements.state
  const annotationState = engine.annotations.state
  const overlayState = engine.overlays.state
  const inspectorState = engine.inspector.state
  const performanceState = engine.performance.state
  syncSelectionAnimationOptions(engine)
  const firstActiveSequence = animationState.activeSequences[0]
  const latestMeasurement =
    measurementState.measurements[measurementState.measurements.length - 1]

  backendLabel.value = diagnosticsSnapshot.backend.toUpperCase()
  featureLabel.value = diagnosticsSnapshot.features.length > 0
    ? diagnosticsSnapshot.features.join(', ')
    : 'baseline-webgl'
  sceneLabel.value = `${diagnosticsSnapshot.scene.loadedModelCount} models / ${diagnosticsSnapshot.scene.rootChildren} roots`
  viewportLabel.value = diagnosticsSnapshot.runtime.viewport
    ? `${diagnosticsSnapshot.runtime.viewport.width} x ${diagnosticsSnapshot.runtime.viewport.height} @ ${diagnosticsSnapshot.runtime.viewport.pixelRatio.toFixed(2)}`
    : '-'
  cameraLabel.value = cameraState.position.map((value) => value.toFixed(2)).join(', ')
  environmentLabel.value = [
    environmentState.backgroundColor ? `bg:${environmentState.backgroundColor}` : 'bg:none',
    environmentState.backgroundMapUrl ? 'bg-map:on' : 'bg-map:off',
    environmentState.environmentMapUrl ? 'env:on' : 'env:off',
    `bg-int:${environmentState.backgroundIntensity.toFixed(2)}`,
    `env-int:${environmentState.environmentIntensity.toFixed(2)}`,
    `bg-rot:${environmentState.backgroundRotationDegrees.toFixed(0)}`,
    `env-rot:${environmentState.environmentRotationDegrees.toFixed(0)}`,
    `cached:${environmentState.cachedEnvironmentCount}`,
  ].join(' / ')
  useAltBackground.value = environmentState.backgroundColor === '#f3efe4'
  backgroundIntensity.value = environmentState.backgroundIntensity
  environmentIntensity.value = environmentState.environmentIntensity
  backgroundRotationDegrees.value = environmentState.backgroundRotationDegrees
  environmentRotationDegrees.value = environmentState.environmentRotationDegrees
  materialLabel.value = materialState.activeOverrideCount > 0
    ? `${materialState.activeOverrideCount} overrides`
    : 'none'
  measurementLabel.value = latestMeasurement
    ? `${measurementState.count} measurements / ${formatMeasurementSnapshotLabel(latestMeasurement)}`
    : 'none'
  annotationOverlayLabel.value = [
    `${annotationState.count} annotations`,
    `${annotationState.visibleCount} visible`,
    `${overlayState.count} overlays`,
    `css3d:${overlayState.css3dCount}`,
    `hud:${overlayState.hudCount}`,
  ].join(' / ')
  inspectorLabel.value = [
    `${inspectorState.objectCount} objects`,
    `${inspectorState.materialCount} materials`,
    `${inspectorState.textureCount} textures`,
  ].join(' / ')
  performanceProfilerLabel.value = [
    `${performanceState.frameCount} frames`,
    `${performanceState.renderedFrameCount} rendered`,
    performanceState.estimatedFps !== null
      ? `${performanceState.estimatedFps.toFixed(1)} fps`
      : 'fps:n/a',
  ].join(' / ')
  highlightLabel.value = [
    highlightState.hoverEnabled ? 'hover:on' : 'hover:off',
    highlightState.selectionEnabled ? 'selection:on' : 'selection:off',
  ].join(' / ')
  textureLabel.value = textureState.activeOverrideCount > 0
    ? [
        `${textureState.activeOverrideCount} overrides`,
        `${textureState.cachedTextureCount} cached`,
        textureState.overrides[0]
          ? `${textureState.overrides[0].name ?? textureState.overrides[0].objectId}:${getTextureOverrideChannels(textureState.overrides[0])}`
          : null,
      ]
        .filter((item): item is string => item !== null)
        .join(' / ')
    : `${textureState.cachedTextureCount} cached`
  transformLabel.value = selectionState
    ? `selection:${selectionState.name ?? selectionState.type}`
    : 'selection:none'
  shadowEnabled.value = shadowState.enabled
  shadowQuality.value = shadowState.quality
  shadowBias.value = shadowState.bias
  shadowNormalBias.value = shadowState.normalBias
  shadowCoverage.value = shadowState.coverage
  shadowMaxDistance.value = shadowState.maxDistance
  const selectedShadowState = selectionState
    ? shadowState.objects.find((item) => item.objectId === selectionState.objectId) ?? null
    : null
  selectionCastShadow.value = selectedShadowState?.castShadow ?? false
  selectionReceiveShadow.value = selectedShadowState?.receiveShadow ?? false
  shadowLabel.value = [
    shadowState.enabled ? 'enabled' : 'disabled',
    `quality:${shadowState.quality}`,
    `bias:${shadowState.bias.toFixed(4)}`,
    `normal:${shadowState.normalBias.toFixed(2)}`,
    `coverage:${shadowState.coverage}`,
    `far:${shadowState.maxDistance}`,
    `cast:${shadowState.castObjectCount}`,
    `receive:${shadowState.receiveObjectCount}`,
  ].join(' / ')
  gizmoEnabled.value = gizmoState.enabled
  gizmoMode.value = gizmoState.mode
  gizmoSpace.value = gizmoState.space
  gizmoLabel.value = [
    gizmoState.enabled ? 'enabled' : 'disabled',
    `mode:${gizmoState.mode}`,
    `space:${gizmoState.space}`,
    gizmoState.attachedObjectName
      ? `attached:${gizmoState.attachedObjectName}`
      : 'attached:none',
    gizmoState.dragging ? 'dragging' : 'idle',
  ].join(' / ')
  postprocessingEnabled.value = postProcessingState.enabled
  postprocessingPreset.value = postProcessingState.preset ?? 'custom'
  postprocessingQualityProfile.value = postProcessingState.qualityProfile ?? 'custom'
  postprocessingViewMode.value = postProcessingState.viewMode ?? 'custom'
  postprocessingPassOrder.value = postProcessingState.passOrder
  postprocessingBloomStyle.value = postProcessingState.bloomStyle ?? 'custom'
  postprocessingOutlineStyle.value = postProcessingState.outlineStyle ?? 'custom'
  postprocessingOutlineScope.value = postProcessingState.outlineScope
  postprocessingOutputStyle.value = postProcessingState.outputStyle ?? 'custom'
  postprocessingVisualStyle.value = postProcessingState.visualStyle ?? 'custom'
  postprocessingAntiAliasingStyle.value = postProcessingState.antiAliasingStyle ?? 'custom'
  postprocessingResolutionStrategy.value = postProcessingState.resolutionStrategy
  postprocessingResolutionScale.value = postProcessingState.resolutionScale
  postprocessingToneMapping.value = postProcessingState.toneMapping
  postprocessingOutputColorSpace.value = postProcessingState.outputColorSpace
  postprocessingToneMappingExposure.value = postProcessingState.toneMappingExposure
  outlineEnabled.value = postProcessingState.outlineEnabled
  bloomEnabled.value = postProcessingState.bloomEnabled
  fxaaEnabled.value = postProcessingState.fxaaEnabled
  bloomStrength.value = postProcessingState.bloomStrength
  bloomRadius.value = postProcessingState.bloomRadius
  bloomThreshold.value = postProcessingState.bloomThreshold
  postprocessingLabel.value = [
    postProcessingState.enabled ? 'enabled' : 'disabled',
    `preset:${postProcessingState.preset ?? 'custom'}`,
    `view:${postProcessingState.viewMode ?? 'custom'}`,
    `base:${postProcessingState.semanticBase.kind}:${postProcessingState.semanticBase.label ?? 'manual'}`,
    `overrides:${postProcessingState.overrideKeys.length > 0 ? postProcessingState.overrideKeys.join('+') : 'none'}`,
    `quality:${postProcessingState.qualityProfile ?? 'custom'}`,
    `order:${postProcessingState.passOrder}`,
    `bloom-style:${postProcessingState.bloomStyle ?? 'custom'}`,
    `outline-style:${postProcessingState.outlineStyle ?? 'custom'}`,
    `outline-scope:${postProcessingState.outlineScope}`,
    `output-style:${postProcessingState.outputStyle ?? 'custom'}`,
    `visual-style:${postProcessingState.visualStyle ?? 'custom'}`,
    `aa-style:${postProcessingState.antiAliasingStyle ?? 'custom'}`,
    `strategy:${postProcessingState.resolutionStrategy}`,
    `scale:${postProcessingState.resolutionScale.toFixed(2)}`,
    `effective:${postProcessingState.effectiveResolutionScale.toFixed(2)}`,
    `tone:${postProcessingState.toneMapping}`,
    `output:${postProcessingState.outputColorSpace}`,
    `exposure:${postProcessingState.toneMappingExposure.toFixed(2)}`,
    postProcessingState.outlineEnabled ? 'outline:on' : 'outline:off',
    postProcessingState.bloomEnabled ? 'bloom:on' : 'bloom:off',
    postProcessingState.fxaaEnabled ? 'fxaa:on' : 'fxaa:off',
    `strength:${postProcessingState.bloomStrength.toFixed(2)}`,
    `radius:${postProcessingState.bloomRadius.toFixed(2)}`,
    `threshold:${postProcessingState.bloomThreshold.toFixed(2)}`,
  ].join(' / ')
  tslRuntimeLabel.value = formatPhaseEDogfoodTSLLabel(engine.tsl.state)
  computeRuntimeLabel.value = formatPhaseEDogfoodComputeLabel(engine.compute.state)
  webgpuPostfxRuntimeLabel.value = formatPhaseEDogfoodPostFXLabel(
    engine.webgpuPostfx.state
  )
  xrRuntimeLabel.value = formatPhaseEDogfoodXRLabel(engine.xr.state)
  physicsRuntimeLabel.value = formatPhaseEDogfoodPhysicsLabel(engine.physics.state)
  const sampleTSLGraph = engine.tsl.state.graphs.find(
    (graph) => graph.id === PHASE_E_DOGFOOD_IDS.tslGraph
  )
  const sampleComputeTask = engine.compute.state.tasks.find(
    (task) => task.id === PHASE_E_DOGFOOD_IDS.computeTask
  )
  const samplePostFXEffect = engine.webgpuPostfx.state.effects.find(
    (effect) => effect.id === PHASE_E_DOGFOOD_IDS.webgpuEffect
  )
  const sampleXRSession = engine.xr.state.sessions.find(
    (session) => session.id === PHASE_E_DOGFOOD_IDS.xrSession
  )
  tslProviderLabel.value = formatProviderModeLabel(
    sampleTSLGraph?.providerAttached,
    sampleTSLGraph?.status,
    sampleTSLGraph?.lastActivationResult
      ? `activation:${sampleTSLGraph.lastActivationResult.status}`
      : null
  )
  computeProviderLabel.value = formatProviderModeLabel(
    sampleComputeTask?.providerAttached,
    sampleComputeTask?.status,
    sampleComputeTask?.lastDispatchResult
      ? `dispatch:${sampleComputeTask.lastDispatchResult.status}`
      : null
  )
  webgpuPostfxProviderLabel.value = formatProviderModeLabel(
    samplePostFXEffect?.providerAttached,
    samplePostFXEffect?.status,
    samplePostFXEffect?.lastApplyResult
      ? `apply:${samplePostFXEffect.lastApplyResult.status}`
      : null
  )
  xrProviderLabel.value = formatProviderModeLabel(
    sampleXRSession?.providerAttached,
    sampleXRSession?.status,
    sampleXRSession?.lastStartResult
      ? `start:${sampleXRSession.lastStartResult.status}`
      : null
  )
  physicsProviderLabel.value = formatProviderModeLabel(
    engine.physics.state.backends.find(
      (backend) => backend.id === PHASE_E_DOGFOOD_IDS.physicsBackend
    )?.providerAttached,
    engine.physics.state.worlds.find((world) => world.id === PHASE_E_DOGFOOD_IDS.physicsWorld)
      ?.status
  )
  debugRuntimeLabel.value = [
    debugState.runtimeState.engineState,
    debugState.runtimeState.rendererInitialized ? 'renderer:on' : 'renderer:off',
    `backend:${debugState.backend}`,
  ].join(' / ')
  debugSceneLabel.value = [
    `${debugState.counters.objects} objects`,
    `${debugState.counters.materials} materials`,
    `${debugState.counters.textures} textures`,
  ].join(' / ')
  debugPerformanceLabel.value = [
    `${debugState.performance.frameCount} frames`,
    `${debugState.performance.renderedFrameCount} rendered`,
    debugState.performance.estimatedFps !== null
      ? `${debugState.performance.estimatedFps.toFixed(1)} fps`
      : 'fps:n/a',
    debugState.performance.renderInfo.calls !== null
      ? `${debugState.performance.renderInfo.calls} calls`
      : 'calls:n/a',
  ].join(' / ')
  debugAssetLabel.value = [
    `${debugState.counters.assetCacheEntries} cached`,
    `${debugState.counters.pendingAssetCacheEntries} pending`,
    `${debugState.counters.failedAssetCacheEntries} failed`,
  ].join(' / ')
  debugAssetPipelineLabel.value = [
    `formats:${debugState.assetPipeline.supportedModelExtensions.join(',')}`,
    `ktx2:${debugState.assetPipeline.ktx2Configured ? 'on' : 'off'}`,
    `meshopt:${debugState.assetPipeline.meshoptDecoderConfigured ? 'on' : 'off'}`,
  ].join(' / ')
  debugDiagnosticsLabel.value = [
    `${debugState.counters.recentEvents} events`,
    `${debugState.counters.recentErrors} errors`,
    `${debugState.counters.recentDegradations} degradations`,
  ].join(' / ')
  phaseEDogfoodCards.value = buildPhaseEDogfoodCards(engine)
  phaseERecentIssueEntries.value =
    buildPhaseERecentIssueEntries(diagnosticsSnapshot)
  phaseERecentEventEntries.value =
    buildPhaseERecentEventEntries(diagnosticsSnapshot)
  timePaused.value = timeState.paused
  timeLabel.value = `${timeState.paused ? 'paused' : 'running'} / ${timeState.elapsedSeconds.toFixed(2)}s`
  const firstActiveClip = animationState.activeClips[0]
  const firstActiveTransition = animationState.activeTransitions[0]
  animationLabel.value = animationState.activeActionCount > 0 && firstActiveClip
    ? [
        `${animationState.activeActionCount} active`,
        `${animationState.transitionCount} transitions`,
        `${animationState.sequenceCount} sequences`,
        `${animationState.pausedObjectCount} paused`,
        `${animationState.registeredObjectCount} animated`,
        `clip:${firstActiveClip.clipName}`,
        `time:${firstActiveClip.timeSeconds.toFixed(2)}/${firstActiveClip.duration.toFixed(2)}s`,
        `loop:${firstActiveClip.loop}`,
        `speed:${firstActiveClip.speed.toFixed(2)}`,
        firstActiveSequence
          ? `sequence:${firstActiveSequence.currentStepIndex + 1}/${firstActiveSequence.clipNames.length} ${firstActiveSequence.mode} ${getSequenceIterationLabel(firstActiveSequence.sequenceIteration, firstActiveSequence.iterationCount)}`
          : 'sequence:none',
        firstActiveTransition
          ? `blend:${firstActiveTransition.fromClipName}->${firstActiveTransition.toClipName} ${Math.round(firstActiveTransition.progress * 100)}% (${firstActiveTransition.remainingSeconds.toFixed(2)}s left)`
          : 'blend:none',
      ].join(' / ')
    : [
        `${animationState.registeredObjectCount} animated`,
        `${animationState.transitionCount} transitions`,
        `${animationState.sequenceCount} sequences`,
        selectionAnimationClips.value.length > 0
          ? `selected:${selectedAnimationClipName.value || selectionAnimationClips.value[0]?.name || '-'}`
          : 'selected:none',
      ].join(' / ')
}

const createAnimationPlaybackOptions = (): AnimationPlaybackOptions => ({
  loop: animationLoop.value,
  speed: Math.max(animationSpeed.value, 0.1),
  clampWhenFinished: animationClampWhenFinished.value,
  startAtSeconds: Math.max(animationStartAt.value, 0),
  fadeInSeconds: Math.max(animationFadeIn.value, 0),
  transitionSeconds: Math.max(animationTransition.value, 0),
})

const createAnimationTransitionOptions = (
  playbackOptions: AnimationPlaybackOptions
): AnimationTransitionOptions => ({
  ...playbackOptions,
  transitionSeconds: Math.max(playbackOptions.transitionSeconds ?? 0.01, 0.01),
})

const createAnimationRandomTransitionOptions = (
  playbackOptions: AnimationPlaybackOptions
): AnimationRandomTransitionOptions => ({
  ...createAnimationTransitionOptions(playbackOptions),
  mode: animationRandomMode.value,
})

const createAnimationSequenceOptions = (): AnimationSequenceOptions => ({
  mode: animationSequenceMode.value,
  speed: Math.max(animationSpeed.value, 0.1),
  fadeInSeconds: Math.max(animationFadeIn.value, 0),
  transitionSeconds: Math.max(animationTransition.value, 0),
  clampWhenFinished: animationClampWhenFinished.value,
  startAtSeconds: Math.max(animationStartAt.value, 0),
  iterationCount:
    animationSequenceIterationCount.value > 0
      ? Math.max(1, Math.floor(animationSequenceIterationCount.value))
      : undefined,
})

const getSequenceIterationLabel = (
  sequenceIteration: number,
  iterationCount: number | null
): string =>
  iterationCount === null
    ? `iteration ${sequenceIteration}`
    : `iteration ${sequenceIteration}/${iterationCount}`

const syncSelectionAnimationOptions = (
  engine: CerebroEngine,
  clips = engine.animation.listSelectionClips()
) => {
  selectionAnimationClips.value = clips

  if (clips.length === 0) {
    selectedAnimationClipName.value = ''
    return
  }

  const stillExists = clips.some((clip) => clip.name === selectedAnimationClipName.value)

  if (!stillExists) {
    selectedAnimationClipName.value = clips[0]?.name ?? ''
  }
}

const getResourceLabel = (url: string) => {
  const parts = url.split('/')
  return parts[parts.length - 1] || url
}

const resolveErrorMessage = (error: unknown): string => {
  if (error instanceof CerebroError) {
    return error.message
  }

  if (error instanceof Error) {
    return error.message
  }

  return 'Unexpected Error'
}
</script>

<template>
  <div id="webgl-container"></div>

  <div class="ui-layer">
    <div class="ui-scroll-panel">
      <div class="upload-card">
      <header>
        <h2>Cerebro3D Engine</h2>
        <span class="version">v{{ SDK_VERSION }}</span>
      </header>

      <p class="description">
        该示例只使用稳定 facade：assets、helpers、scene、capabilities、render、events、camera、selection、environment、materials、highlight、textures、transform、shadow、postprocessing、time、animation、tsl、compute、webgpuPostfx、xr 和 physics。
      </p>

      <div class="input-section">
        <label class="custom-file-upload">
          <input type="file" accept=".glb,.gltf,.fbx,.obj,.stl,.ply,.dae,.3mf,.vtk" @change="handleFileUpload" />
          选择本地模型
        </label>
        <div v-if="fileName" class="file-info">
          {{ fileName }}
        </div>
      </div>

      <hr class="divider" />

      <div class="controls-section">
        <label class="checkbox-item"><input v-model="showGrid" type="checkbox" @change="onGridToggle" /><span>显示网格辅助线</span></label>
        <label class="checkbox-item"><input v-model="showAxes" type="checkbox" @change="onAxesToggle" /><span>显示坐标轴辅助线</span></label>
        <label class="checkbox-item"><input v-model="useAltBackground" type="checkbox" @change="onEnvironmentToggle" /><span>切换浅色背景</span></label>
        <button class="action-button" type="button" @click="applyBackgroundPanorama">应用背景全景图</button>
        <button class="action-button" type="button" @click="applyEnvironmentMap">应用环境贴图</button>
        <button class="secondary-button" type="button" @click="clearEnvironmentLayers">清空环境层</button>
        <label class="field-item"><span>背景强度</span><input v-model.number="backgroundIntensity" type="number" min="0" max="5" step="0.05" /></label>
        <label class="field-item"><span>环境强度</span><input v-model.number="environmentIntensity" type="number" min="0" max="5" step="0.05" /></label>
        <label class="field-item"><span>背景旋转</span><input v-model.number="backgroundRotationDegrees" type="number" min="-360" max="360" step="1" /></label>
        <label class="field-item"><span>环境旋转</span><input v-model.number="environmentRotationDegrees" type="number" min="-360" max="360" step="1" /></label>
        <button class="secondary-button" type="button" @click="applyEnvironmentTuning">应用环境参数</button>
        <label class="checkbox-item"><input v-model="shadowEnabled" type="checkbox" @change="onShadowEnabledToggle" /><span>启用阴影</span></label>
        <label class="field-item">
          <span>阴影质量</span>
          <select v-model="shadowQuality" @change="onShadowQualityChange">
            <option value="low">low</option>
            <option value="medium">medium</option>
            <option value="high">high</option>
          </select>
        </label>
        <label class="checkbox-item"><input v-model="selectionCastShadow" type="checkbox" @change="onSelectionCastShadowToggle" /><span>当前选中投射阴影</span></label>
        <label class="checkbox-item"><input v-model="selectionReceiveShadow" type="checkbox" @change="onSelectionReceiveShadowToggle" /><span>当前选中接收阴影</span></label>
        <button class="secondary-button" type="button" @click="clearShadowOverrides">清空阴影状态</button>
        <label class="field-item"><span>阴影 Bias</span><input v-model.number="shadowBias" type="number" min="-0.05" max="0.05" step="0.0001" /></label>
        <label class="field-item"><span>阴影 Normal Bias</span><input v-model.number="shadowNormalBias" type="number" min="0" max="5" step="0.01" /></label>
        <label class="field-item"><span>阴影覆盖范围</span><input v-model.number="shadowCoverage" type="number" min="1" max="500" step="1" /></label>
        <label class="field-item"><span>阴影最大距离</span><input v-model.number="shadowMaxDistance" type="number" min="1" max="1000" step="1" /></label>
        <button class="secondary-button" type="button" @click="applyShadowSettings">应用阴影参数</button>
        <label class="checkbox-item"><input v-model="postprocessingEnabled" type="checkbox" @change="onPostProcessingEnabledToggle" /><span>启用后处理</span></label>
        <label class="field-item">
          <span>后处理预设</span>
          <select v-model="postprocessingPreset">
            <option value="performance">performance</option>
            <option value="clarity">clarity</option>
            <option value="cinematic">cinematic</option>
            <option value="custom">custom</option>
          </select>
        </label>
        <button class="secondary-button" type="button" @click="applyPostProcessingPreset">应用后处理预设</button>
        <label class="field-item">
          <span>后处理质量档位</span>
          <select v-model="postprocessingQualityProfile">
            <option value="performance">performance</option>
            <option value="balanced">balanced</option>
            <option value="quality">quality</option>
            <option value="custom">custom</option>
          </select>
        </label>
        <button class="secondary-button" type="button" @click="applyPostProcessingQualityProfile">应用质量档位</button>
        <label class="field-item">
          <span>后处理视图模式</span>
          <select v-model="postprocessingViewMode">
            <option value="browse">browse</option>
            <option value="inspect">inspect</option>
            <option value="present">present</option>
            <option value="custom">custom</option>
          </select>
        </label>
        <button class="secondary-button" type="button" @click="applyPostProcessingViewMode">应用视图模式</button>
        <label class="field-item">
          <span>Pass 排序</span>
          <select v-model="postprocessingPassOrder">
            <option value="outline-before-bloom">outline-before-bloom</option>
            <option value="bloom-before-outline">bloom-before-outline</option>
          </select>
        </label>
        <button class="secondary-button" type="button" @click="applyPostProcessingPassOrder">应用 Pass 排序</button>
        <label class="field-item">
          <span>Bloom 风格</span>
          <select v-model="postprocessingBloomStyle">
            <option value="subtle">subtle</option>
            <option value="balanced">balanced</option>
            <option value="dramatic">dramatic</option>
            <option value="custom">custom</option>
          </select>
        </label>
        <button class="secondary-button" type="button" @click="applyPostProcessingBloomStyle">应用 Bloom 风格</button>
        <label class="field-item">
          <span>Outline 风格</span>
          <select v-model="postprocessingOutlineStyle">
            <option value="soft">soft</option>
            <option value="balanced">balanced</option>
            <option value="bold">bold</option>
            <option value="custom">custom</option>
          </select>
        </label>
        <button class="secondary-button" type="button" @click="applyPostProcessingOutlineStyle">应用 Outline 风格</button>
        <label class="field-item">
          <span>Outline 作用域</span>
          <select v-model="postprocessingOutlineScope">
            <option value="all">all</option>
            <option value="hover-only">hover-only</option>
            <option value="selection-only">selection-only</option>
          </select>
        </label>
        <button class="secondary-button" type="button" @click="applyPostProcessingOutlineScope">应用 Outline 作用域</button>
        <button class="secondary-button" type="button" @click="restorePostProcessingBaseSemantic">恢复基础后处理语义</button>
        <label class="field-item">
          <span>输出风格</span>
          <select v-model="postprocessingOutputStyle">
            <option value="neutral">neutral</option>
            <option value="vivid">vivid</option>
            <option value="filmic">filmic</option>
            <option value="custom">custom</option>
          </select>
        </label>
        <button class="secondary-button" type="button" @click="applyPostProcessingOutputStyle">应用输出风格</button>
        <label class="field-item">
          <span>视觉风格</span>
          <select v-model="postprocessingVisualStyle">
            <option value="technical">technical</option>
            <option value="balanced">balanced</option>
            <option value="cinematic">cinematic</option>
            <option value="custom">custom</option>
          </select>
        </label>
        <button class="secondary-button" type="button" @click="applyPostProcessingVisualStyle">应用视觉风格</button>
        <label class="field-item">
          <span>抗锯齿风格</span>
          <select v-model="postprocessingAntiAliasingStyle">
            <option value="disabled">disabled</option>
            <option value="balanced">balanced</option>
            <option value="refined">refined</option>
            <option value="custom">custom</option>
          </select>
        </label>
        <button class="secondary-button" type="button" @click="applyPostProcessingAntiAliasingStyle">应用抗锯齿风格</button>
        <label class="field-item">
          <span>分辨率策略</span>
          <select v-model="postprocessingResolutionStrategy">
            <option value="manual">manual</option>
            <option value="auto-performance">auto-performance</option>
            <option value="auto-balanced">auto-balanced</option>
            <option value="auto-quality">auto-quality</option>
          </select>
        </label>
        <button class="secondary-button" type="button" @click="applyPostProcessingResolutionStrategy">应用分辨率策略</button>
        <label class="field-item"><span>内部渲染缩放</span><input v-model.number="postprocessingResolutionScale" type="number" min="0.5" max="1.5" step="0.05" /></label>
        <button class="secondary-button" type="button" @click="applyPostProcessingResolutionScale">应用渲染缩放</button>
        <label class="field-item">
          <span>Tone Mapping</span>
          <select v-model="postprocessingToneMapping">
            <option value="none">none</option>
            <option value="linear">linear</option>
            <option value="aces">aces</option>
          </select>
        </label>
        <label class="field-item">
          <span>输出色彩空间</span>
          <select v-model="postprocessingOutputColorSpace">
            <option value="srgb">srgb</option>
            <option value="linear-srgb">linear-srgb</option>
          </select>
        </label>
        <label class="field-item"><span>曝光</span><input v-model.number="postprocessingToneMappingExposure" type="number" min="0" max="5" step="0.05" /></label>
        <button class="secondary-button" type="button" @click="applyPostProcessingOutputSettings">应用输出参数</button>
        <label class="checkbox-item"><input v-model="outlineEnabled" type="checkbox" @change="onOutlineEnabledToggle" /><span>启用轮廓高亮</span></label>
        <label class="checkbox-item"><input v-model="bloomEnabled" type="checkbox" @change="onBloomEnabledToggle" /><span>启用 Bloom</span></label>
        <label class="checkbox-item"><input v-model="fxaaEnabled" type="checkbox" @change="onFxaaEnabledToggle" /><span>启用 FXAA</span></label>
        <label class="field-item"><span>Bloom Strength</span><input v-model.number="bloomStrength" type="number" min="0" max="3" step="0.1" /></label>
        <label class="field-item"><span>Bloom Radius</span><input v-model.number="bloomRadius" type="number" min="0" max="1" step="0.05" /></label>
        <label class="field-item"><span>Bloom Threshold</span><input v-model.number="bloomThreshold" type="number" min="0" max="1" step="0.05" /></label>
        <button class="secondary-button" type="button" @click="applyBloomSettings">应用 Bloom 参数</button>
        <label class="checkbox-item"><input v-model="hoverHighlightEnabled" type="checkbox" @change="onHoverHighlightToggle" /><span>启用悬停高亮</span></label>
        <label class="checkbox-item"><input v-model="selectionHighlightEnabled" type="checkbox" @change="onSelectionHighlightToggle" /><span>启用选中高亮</span></label>
        <button class="action-button" type="button" @click="applySelectionHighlight">高亮当前选中</button>
        <label class="checkbox-item"><input v-model="selectionWireframe" type="checkbox" @change="onSelectionWireframeToggle" /><span>当前选中线框</span></label>
        <button class="secondary-button" type="button" @click="clearMaterialOverrides">清空材质覆盖</button>
        <button class="action-button" type="button" @click="applySelectionColorTexture">给当前选中应用颜色贴图</button>
        <button class="secondary-button" type="button" @click="applySelectionNormalTexture">给当前选中应用法线贴图</button>
        <button class="secondary-button" type="button" @click="applySelectionRoughnessTexture">给当前选中应用粗糙度贴图</button>
        <button class="secondary-button" type="button" @click="applySelectionMetalnessTexture">给当前选中应用金属度贴图</button>
        <label class="field-item">
          <span>纹理清理通道</span>
          <select v-model="textureClearChannel">
            <option value="color-map">color-map</option>
            <option value="normal-map">normal-map</option>
            <option value="roughness-map">roughness-map</option>
            <option value="metalness-map">metalness-map</option>
          </select>
        </label>
        <button class="secondary-button" type="button" @click="clearSelectionTextureChannel">清空当前选中纹理通道</button>
        <button class="secondary-button" type="button" @click="clearTextureOverrides">清空纹理覆盖</button>
        <button class="action-button" type="button" @click="liftSelection">抬起当前选中</button>
        <button class="action-button" type="button" @click="enlargeSelection">放大当前选中</button>
        <button class="secondary-button" type="button" @click="resetSelectionTransform">重置当前选中变换</button>
        <label class="checkbox-item"><input v-model="gizmoEnabled" type="checkbox" @change="onGizmoEnabledToggle" /><span>启用 Gizmo</span></label>
        <label class="field-item">
          <span>Gizmo 模式</span>
          <select v-model="gizmoMode" @change="onGizmoModeChange">
            <option value="translate">translate</option>
            <option value="rotate">rotate</option>
            <option value="scale">scale</option>
          </select>
        </label>
        <label class="field-item">
          <span>Gizmo 空间</span>
          <select v-model="gizmoSpace" @change="onGizmoSpaceChange">
            <option value="world">world</option>
            <option value="local">local</option>
          </select>
        </label>
        <button class="action-button" type="button" @click="attachGizmoToSelection">将 Gizmo 附着到选中对象</button>
        <button class="secondary-button" type="button" @click="detachGizmo">解除 Gizmo</button>
        <label class="checkbox-item"><input v-model="timePaused" type="checkbox" @change="onTimePauseToggle" /><span>暂停时间推进</span></label>
        <label class="field-item">
          <span>动画 Loop</span>
          <select v-model="animationLoop">
            <option value="repeat">repeat</option>
            <option value="once">once</option>
            <option value="pingpong">pingpong</option>
          </select>
        </label>
        <label class="field-item">
          <span>动画 Clip</span>
          <select v-model="selectedAnimationClipName" :disabled="selectionAnimationClips.length === 0">
            <option v-if="selectionAnimationClips.length === 0" value="">none</option>
            <option v-for="clip in selectionAnimationClips" :key="clip.name" :value="clip.name">
              {{ clip.name }}
            </option>
          </select>
        </label>
        <label class="field-item"><span>动画 Speed</span><input v-model.number="animationSpeed" type="number" min="0.1" max="4" step="0.1" /></label>
        <label class="field-item"><span>动画 Start</span><input v-model.number="animationStartAt" type="number" min="0" max="10" step="0.1" /></label>
        <label class="field-item"><span>动画 Fade In</span><input v-model.number="animationFadeIn" type="number" min="0" max="3" step="0.05" /></label>
        <label class="field-item"><span>动画 Transition</span><input v-model.number="animationTransition" type="number" min="0" max="3" step="0.05" /></label>
        <label class="checkbox-item"><input v-model="animationClampWhenFinished" type="checkbox" /><span>结束后保持末帧</span></label>
        <label class="field-item">
          <span>序列模式</span>
          <select v-model="animationSequenceMode">
            <option value="once">once</option>
            <option value="repeat-sequence">repeat-sequence</option>
          </select>
        </label>
        <label class="field-item">
          <span>序列轮数</span>
          <input v-model.number="animationSequenceIterationCount" type="number" min="0" max="20" step="1" />
        </label>
        <label class="field-item">
          <span>随机过渡策略</span>
          <select v-model="animationRandomMode">
            <option value="avoid-current">avoid-current</option>
            <option value="allow-current">allow-current</option>
            <option value="idle-only">idle-only</option>
          </select>
        </label>
        <button class="action-button" type="button" @click="playSelectionAnimation">播放当前选中动画</button>
        <button class="secondary-button" type="button" @click="playSelectionAnimationSequence">按当前列表播放动画序列</button>
        <button class="secondary-button" type="button" @click="transitionToPreviousSelectionAnimation">过渡到上一个动画</button>
        <button class="secondary-button" type="button" @click="transitionToNextSelectionAnimation">过渡到下一个动画</button>
        <button class="secondary-button" type="button" @click="transitionToRandomSelectionAnimation">随机过渡到其他动画</button>
        <button class="secondary-button" type="button" @click="pauseSelectionAnimation">暂停当前选中动画</button>
        <button class="secondary-button" type="button" @click="resumeSelectionAnimation">恢复当前选中动画</button>
        <button class="secondary-button" type="button" @click="stopAllAnimations">停止全部动画</button>
        <div class="subsection-title">Phase E Dogfood</div>
        <p class="subsection-description">
          用这组按钮在 playground 里直接消费 `TSL`、`Compute`、`WebGPU PostFX`、`XR` 和 `Physics` facade。选中对象后可以试 `TSL` 和 `Physics`，其余能力会根据 backend 和 feature gate 给出可观察的成功或退化结果。
        </p>
        <div class="phase-e-card-list">
          <article
            v-for="card in phaseEDogfoodCards"
            :key="card.id"
            class="phase-e-card"
            :data-tone="card.tone"
          >
            <div class="phase-e-card-header">
              <span class="phase-e-card-title">{{ card.title }}</span>
              <span class="phase-e-card-status">{{ card.status }}</span>
            </div>
            <p class="phase-e-card-summary">{{ card.summary }}</p>
            <p class="phase-e-card-detail">{{ card.detail }}</p>
          </article>
        </div>
        <div class="subsection-title">Phase E Diagnostics</div>
        <div class="phase-e-diagnostic-guide">
          <article class="phase-e-diagnostic-note" data-tone="info">
            <div class="phase-e-diagnostic-note-title">blocked</div>
            <p class="phase-e-diagnostic-note-detail">
              Precondition, backend, API, or feature gate is not satisfied. This is often an expected result on the current runtime.
            </p>
          </article>
          <article class="phase-e-diagnostic-note" data-tone="warn">
            <div class="phase-e-diagnostic-note-title">degraded</div>
            <p class="phase-e-diagnostic-note-detail">
              The manager stayed on a structured fallback path. Check Recent Issues and Recent Events to understand which capability was reduced.
            </p>
          </article>
          <article class="phase-e-diagnostic-note" data-tone="error">
            <div class="phase-e-diagnostic-note-title">failed</div>
            <p class="phase-e-diagnostic-note-detail">
              An unexpected runtime or contract failure occurred. This path needs investigation rather than simple capability interpretation.
            </p>
          </article>
        </div>
        <div class="phase-e-log-grid">
          <section class="phase-e-log-panel">
            <div class="phase-e-log-header">
              <span>Recent Issues</span>
              <span>{{ phaseERecentIssueEntries.length }}</span>
            </div>
            <div v-if="phaseERecentIssueEntries.length === 0" class="phase-e-log-empty">
              No recent Phase E degradations or errors.
            </div>
            <article
              v-for="entry in phaseERecentIssueEntries"
              :key="entry.id"
              class="phase-e-log-entry"
              :data-tone="entry.tone"
            >
              <div class="phase-e-log-meta">
                <span class="phase-e-log-title">{{ entry.title }}</span>
                <span class="phase-e-log-time">{{ entry.timestampLabel }}</span>
              </div>
              <p class="phase-e-log-detail">{{ entry.detail }}</p>
            </article>
          </section>
          <section class="phase-e-log-panel">
            <div class="phase-e-log-header">
              <span>Recent Events</span>
              <span>{{ phaseERecentEventEntries.length }}</span>
            </div>
            <div v-if="phaseERecentEventEntries.length === 0" class="phase-e-log-empty">
              No recent Phase E runtime events yet.
            </div>
            <article
              v-for="entry in phaseERecentEventEntries"
              :key="entry.id"
              class="phase-e-log-entry"
              :data-tone="entry.tone"
            >
              <div class="phase-e-log-meta">
                <span class="phase-e-log-title">{{ entry.title }}</span>
                <span class="phase-e-log-time">{{ entry.timestampLabel }}</span>
              </div>
              <p class="phase-e-log-detail">{{ entry.detail }}</p>
            </article>
          </section>
        </div>
        <div class="subsection-title">Phase E Scenarios</div>
        <p class="subsection-description">
          用预设流快速复现阶段 E 的两类核心状态：一类是 WebGL / API 不满足时的退化路径，一类是选中对象参与的 runtime lifecycle。
        </p>
        <div class="subsection-title">Workflow Manifest</div>
        <p class="subsection-description">
          这些 workflow 代表当前 Phase E dogfood 已沉淀出的标准消费路径，适合作为后续 example、demo 或 handoff 的统一入口。
        </p>
        <div class="phase-e-scenario-actions">
          <article
            v-for="workflow in phaseEDogfoodWorkflowDefinitions"
            :key="workflow.id"
            class="phase-e-scenario-action-card"
          >
            <div class="phase-e-scenario-action-title-row">
              <div class="phase-e-scenario-action-title">{{ workflow.title }}</div>
              <span
                class="phase-e-scenario-action-badge"
                :data-tone="workflow.recommended ? 'recommended' : 'neutral'"
              >
                {{ workflow.badge }}
              </span>
            </div>
            <p class="phase-e-scenario-action-detail">{{ workflow.description }}</p>
            <p class="phase-e-scenario-step-expectation">{{ workflow.expectation }}</p>
            <div class="phase-e-workflow-steps">
              <article
                v-for="step in workflow.steps"
                :key="`${workflow.id}-${step.label}`"
                class="phase-e-workflow-step"
              >
                <div class="phase-e-workflow-step-label">{{ step.label }}</div>
                <p class="phase-e-workflow-step-detail">{{ step.detail }}</p>
              </article>
            </div>
            <button
              :class="workflow.recommended ? 'action-button' : 'secondary-button'"
              type="button"
              @click="executePhaseEDogfoodWorkflow(workflow)"
            >
              {{ workflow.primaryButtonLabel }}
            </button>
          </article>
        </div>
        <div class="phase-e-scenario-header">
          <span class="phase-e-scenario-label">{{ phaseEScenarioLabel }}</span>
          <span class="phase-e-scenario-count">{{ phaseEScenarioSteps.length }} steps</span>
        </div>
        <div class="phase-e-scenario-counts">
          <span class="phase-e-scenario-count-chip" data-tone="passed">
            {{ phaseEScenarioCounts.passed }} passed
          </span>
          <span class="phase-e-scenario-count-chip" data-tone="blocked">
            {{ phaseEScenarioCounts.blocked }} blocked
          </span>
          <span class="phase-e-scenario-count-chip" data-tone="failed">
            {{ phaseEScenarioCounts.failed }} failed
          </span>
          <span class="phase-e-scenario-count-chip" data-tone="neutral">
            {{ phaseEScenarioCounts.total }} total
          </span>
        </div>
        <article class="phase-e-scenario-summary" data-tone="info">
          <div class="phase-e-scenario-summary-title">Scenario expectation</div>
          <p class="phase-e-scenario-summary-detail">{{ phaseEScenarioExpectation }}</p>
        </article>
        <article
          v-if="phaseEScenarioSummary"
          class="phase-e-scenario-summary"
          :data-tone="phaseEScenarioSummary.tone"
        >
          <div class="phase-e-scenario-summary-title">{{ phaseEScenarioSummary.title }}</div>
          <p class="phase-e-scenario-summary-detail">{{ phaseEScenarioSummary.detail }}</p>
        </article>
        <div class="phase-e-scenario-actions">
          <article
            v-for="scenario in phaseEScenarioDefinitions"
            :key="scenario.id"
            class="phase-e-scenario-action-card"
          >
            <div class="phase-e-scenario-action-title-row">
              <div class="phase-e-scenario-action-title">{{ scenario.title }}</div>
              <span
                v-if="scenario.recommended"
                class="phase-e-scenario-action-badge"
              >
                Recommended
              </span>
            </div>
            <p class="phase-e-scenario-action-detail">{{ scenario.description }}</p>
            <button
              class="action-button"
              type="button"
              @click="runPhaseEScenario(scenario.id)"
            >
              {{ scenario.buttonLabel }}
            </button>
          </article>
        </div>
        <div v-if="phaseEScenarioSteps.length > 0" class="phase-e-scenario-list">
          <article
            v-for="step in phaseEScenarioSteps"
            :key="step.id"
            class="phase-e-scenario-step"
            :data-outcome="step.outcome"
          >
            <div class="phase-e-scenario-step-header">
              <span class="phase-e-scenario-step-label">{{ step.label }}</span>
              <span class="phase-e-scenario-step-outcome">{{ step.outcome }}</span>
            </div>
            <p class="phase-e-scenario-step-detail">{{ step.detail }}</p>
            <p class="phase-e-scenario-step-expectation">{{ step.expectation }}</p>
          </article>
        </div>
        <div class="subsection-title">Scenario History</div>
        <div class="phase-e-scenario-history">
          <div
            v-if="phaseEScenarioHistoryEntries.length === 0"
            class="phase-e-log-empty"
          >
            No scenario runs recorded yet.
          </div>
          <article
            v-for="entry in phaseEScenarioHistoryEntries"
            :key="entry.id"
            class="phase-e-scenario-history-entry"
            :data-tone="entry.tone"
          >
            <div class="phase-e-scenario-step-header">
              <span class="phase-e-scenario-step-label">{{ entry.title }}</span>
              <span class="phase-e-scenario-step-outcome">{{ entry.timestampLabel }}</span>
            </div>
            <p class="phase-e-scenario-step-detail">{{ entry.detail }}</p>
            <p class="phase-e-scenario-step-expectation">{{ entry.countsLabel }}</p>
          </article>
        </div>
        <div class="subsection-title">Dogfood Report</div>
        <article class="phase-e-scenario-report">
          <div class="phase-e-scenario-summary-title">Runtime + scenario snapshot</div>
          <p class="phase-e-scenario-step-expectation">
            Use the suite shortcut when you want a single “run -> summarize -> export” dogfood path.
          </p>
          <article
            class="phase-e-scenario-summary"
            :data-tone="phaseFProviderSmokeEvaluation.status === 'failed' ? 'failed' : phaseFProviderSmokeEvaluation.status === 'not-run' ? 'blocked' : phaseFProviderSmokeEvaluation.status"
          >
            <div class="phase-e-scenario-summary-title">Provider smoke automation signal</div>
            <p class="phase-e-scenario-summary-detail">{{ phaseFProviderSmokeEvaluation.summary }}</p>
            <p class="phase-e-scenario-step-expectation">
              {{ phaseFProviderSmokeEvaluation.automationReady ? 'automation-ready' : 'needs provider smoke run or follow-up' }}
              / {{ phaseFProviderSmokeEvaluation.passed }} passed
              / {{ phaseFProviderSmokeEvaluation.blocked }} blocked
              / {{ phaseFProviderSmokeEvaluation.failed }} failed
              / {{ phaseFProviderSmokeEvaluation.providerResultCoverage.summary }}
            </p>
          </article>
          <div class="phase-e-scenario-report-actions">
            <article
              v-for="action in phaseEDogfoodActionDefinitions"
              :key="action.id"
              class="phase-e-scenario-action-card"
            >
              <div class="phase-e-scenario-action-title-row">
                <div class="phase-e-scenario-action-title">{{ action.title }}</div>
                <span
                  v-if="action.recommended"
                  class="phase-e-scenario-action-badge"
                >
                  Recommended
                </span>
              </div>
              <p class="phase-e-scenario-action-detail">{{ action.description }}</p>
              <button
                :class="action.tone === 'primary' ? 'action-button' : 'secondary-button'"
                type="button"
                @click="executePhaseEDogfoodAction(action.id)"
              >
                {{ action.buttonLabel }}
              </button>
            </article>
          </div>
          <pre class="phase-e-scenario-report-preview">{{ phaseEDogfoodReportPreview }}</pre>
        </article>
        <div class="subsection-title">Scene Export</div>
        <article class="phase-e-scenario-action-card">
          <div class="phase-e-scenario-action-title-row">
            <div class="phase-e-scenario-action-title">Exporter Scene JSON</div>
            <span class="phase-e-scenario-action-badge" data-tone="neutral">
              P2
            </span>
          </div>
          <p class="phase-e-scenario-action-detail">
            Export the current scene tree through the stable exporter facade with transforms, geometry summaries, material summaries, and sanitized userData.
          </p>
          <button
            class="secondary-button"
            type="button"
            @click="downloadSceneSerializationSnapshot"
          >
            Download Exporter Scene JSON
          </button>
        </article>
        <div class="subsection-title">Measurement Snapshot</div>
        <article class="phase-e-scenario-action-card">
          <div class="phase-e-scenario-action-title-row">
            <div class="phase-e-scenario-action-title">Distance Measurement Probe</div>
            <span class="phase-e-scenario-action-badge" data-tone="neutral">
              P2
            </span>
          </div>
          <p class="phase-e-scenario-action-detail">
            Create a deterministic point-to-point distance snapshot so playground telemetry and automation can verify the measurement facade.
          </p>
          <div class="phase-e-scenario-action-stack">
            <button
              class="secondary-button"
              type="button"
              @click="runPlaygroundMeasurementProbe"
            >
              Run Measurement Probe
            </button>
            <button
              class="secondary-button"
              type="button"
              @click="clearPlaygroundMeasurements"
            >
              Clear Measurements
            </button>
          </div>
        </article>
        <div class="subsection-title">Annotation / Overlay Snapshot</div>
        <article class="phase-e-scenario-action-card">
          <div class="phase-e-scenario-action-title-row">
            <div class="phase-e-scenario-action-title">CSS2D / CSS3D Overlay Probe</div>
            <span class="phase-e-scenario-action-badge" data-tone="neutral">
              P2
            </span>
          </div>
          <p class="phase-e-scenario-action-detail">
            Create deterministic annotation, HUD, and CSS3D overlay snapshots so playground telemetry and automation can verify overlay facades.
          </p>
          <div class="phase-e-scenario-action-stack">
            <button
              class="secondary-button"
              type="button"
              @click="runPlaygroundAnnotationOverlayProbe"
            >
              Run Overlay Probe
            </button>
            <button
              class="secondary-button"
              type="button"
              @click="clearPlaygroundAnnotationOverlayProbes"
            >
              Clear Overlay Probes
            </button>
          </div>
        </article>
        <div class="subsection-title">Debug Snapshot</div>
        <article class="debug-panel-card">
          <div class="phase-e-scenario-action-title-row">
            <div class="phase-e-scenario-action-title">Runtime Debug Panel</div>
            <span class="phase-e-scenario-action-badge" data-tone="neutral">
              P2
            </span>
          </div>
          <div class="debug-metric-grid">
            <div class="debug-metric">
              <span class="debug-metric-label">Runtime</span>
              <span class="debug-metric-value">{{ debugRuntimeLabel }}</span>
            </div>
            <div class="debug-metric">
              <span class="debug-metric-label">Scene</span>
              <span class="debug-metric-value">{{ debugSceneLabel }}</span>
            </div>
            <div class="debug-metric">
              <span class="debug-metric-label">Performance</span>
              <span class="debug-metric-value">{{ debugPerformanceLabel }}</span>
            </div>
            <div class="debug-metric">
              <span class="debug-metric-label">Assets</span>
              <span class="debug-metric-value">{{ debugAssetLabel }}</span>
            </div>
            <div class="debug-metric">
              <span class="debug-metric-label">Asset Pipeline</span>
              <span class="debug-metric-value">{{ debugAssetPipelineLabel }}</span>
            </div>
            <div class="debug-metric">
              <span class="debug-metric-label">Diagnostics</span>
              <span class="debug-metric-value">{{ debugDiagnosticsLabel }}</span>
            </div>
          </div>
        </article>
        <div class="subsection-title">Example Artifacts</div>
        <p class="subsection-description">
          这些 artifact 把 workflow、导出动作与目标受众绑定在一起，适合作为 example、demo、handoff 或自动化消费的明确入口。
        </p>
        <div class="phase-e-scenario-actions">
          <article
            v-for="artifact in phaseEDogfoodArtifactDefinitions"
            :key="artifact.id"
            class="phase-e-scenario-action-card"
          >
            <div class="phase-e-scenario-action-title-row">
              <div class="phase-e-scenario-action-title">{{ artifact.title }}</div>
              <span
                class="phase-e-scenario-action-badge"
                :data-tone="artifact.recommended ? 'recommended' : 'neutral'"
              >
                {{ artifact.audience }}
              </span>
            </div>
            <p class="phase-e-scenario-action-detail">{{ artifact.description }}</p>
            <p class="phase-e-scenario-step-expectation">{{ artifact.whenToUse }}</p>
            <div class="phase-e-artifact-meta">
              <span>{{ artifact.workflowTitle }}</span>
              <span>{{ artifact.actionButtonLabel }}</span>
            </div>
            <div class="phase-e-artifact-contents">
              <span
                v-for="content in artifact.contents"
                :key="`${artifact.id}-${content}`"
                class="phase-e-artifact-chip"
              >
                {{ content }}
              </span>
            </div>
            <button
              :class="artifact.recommended ? 'action-button' : 'secondary-button'"
              type="button"
              @click="executePhaseEDogfoodArtifact(artifact)"
            >
              {{ artifact.actionButtonLabel }}
            </button>
          </article>
        </div>
        <button class="action-button" type="button" @click="activatePhaseEDogfoodTSL">Activate Phase E TSL Graph</button>
        <button class="secondary-button" type="button" @click="deactivatePhaseEDogfoodTSL">Deactivate Phase E TSL Graph</button>
        <button class="action-button" type="button" @click="runPhaseEDogfoodCompute">Run Phase E Compute Task</button>
        <button class="action-button" type="button" @click="enablePhaseEDogfoodWebGPUPostFX">Enable Phase E WebGPU PostFX</button>
        <button class="secondary-button" type="button" @click="disablePhaseEDogfoodWebGPUPostFX">Disable Phase E WebGPU PostFX</button>
        <button class="action-button" type="button" @click="startPhaseEDogfoodXR">Start Phase E XR Session</button>
        <button class="secondary-button" type="button" @click="stopPhaseEDogfoodXR">Stop Phase E XR Session</button>
        <button class="action-button" type="button" @click="startPhaseEDogfoodPhysics">Start Phase E Physics World</button>
        <button class="secondary-button" type="button" @click="stepPhaseEDogfoodPhysics">Step Phase E Physics World</button>
        <button class="secondary-button" type="button" @click="stopPhaseEDogfoodPhysics">Stop Phase E Physics World</button>
      </div>

      <div class="telemetry-card">
        <div class="telemetry-row"><span class="telemetry-label">Backend</span><span>{{ backendLabel }}</span></div>
        <div class="telemetry-row"><span class="telemetry-label">Features</span><span>{{ featureLabel }}</span></div>
        <div class="telemetry-row"><span class="telemetry-label">Scene</span><span>{{ sceneLabel }}</span></div>
        <div class="telemetry-row"><span class="telemetry-label">Viewport</span><span>{{ viewportLabel }}</span></div>
        <div class="telemetry-row"><span class="telemetry-label">Camera</span><span>{{ cameraLabel }}</span></div>
        <div class="telemetry-row"><span class="telemetry-label">Interaction</span><span>{{ interactionLabel }}</span></div>
        <div class="telemetry-row"><span class="telemetry-label">Selection</span><span>{{ selectionLabel }}</span></div>
        <div class="telemetry-row"><span class="telemetry-label">Environment</span><span>{{ environmentLabel }}</span></div>
        <div class="telemetry-row"><span class="telemetry-label">Materials</span><span>{{ materialLabel }}</span></div>
        <div class="telemetry-row"><span class="telemetry-label">Measure</span><span>{{ measurementLabel }}</span></div>
        <div class="telemetry-row"><span class="telemetry-label">Overlay</span><span>{{ annotationOverlayLabel }}</span></div>
        <div class="telemetry-row"><span class="telemetry-label">Inspector</span><span>{{ inspectorLabel }}</span></div>
        <div class="telemetry-row"><span class="telemetry-label">Profiler</span><span>{{ performanceProfilerLabel }}</span></div>
        <div class="telemetry-row"><span class="telemetry-label">Highlight</span><span>{{ highlightLabel }}</span></div>
        <div class="telemetry-row"><span class="telemetry-label">Textures</span><span>{{ textureLabel }}</span></div>
        <div class="telemetry-row"><span class="telemetry-label">Transform</span><span>{{ transformLabel }}</span></div>
        <div class="telemetry-row"><span class="telemetry-label">Shadow</span><span>{{ shadowLabel }}</span></div>
        <div class="telemetry-row"><span class="telemetry-label">Gizmo</span><span>{{ gizmoLabel }}</span></div>
        <div class="telemetry-row"><span class="telemetry-label">PostFX</span><span>{{ postprocessingLabel }}</span></div>
        <div class="telemetry-row"><span class="telemetry-label">TSL</span><span>{{ tslRuntimeLabel }}</span></div>
        <div class="telemetry-row"><span class="telemetry-label">Compute</span><span>{{ computeRuntimeLabel }}</span></div>
        <div class="telemetry-row"><span class="telemetry-label">WebGPU PostFX</span><span>{{ webgpuPostfxRuntimeLabel }}</span></div>
        <div class="telemetry-row"><span class="telemetry-label">XR</span><span>{{ xrRuntimeLabel }}</span></div>
        <div class="telemetry-row"><span class="telemetry-label">Physics</span><span>{{ physicsRuntimeLabel }}</span></div>
        <div class="telemetry-row"><span class="telemetry-label">TSL Provider</span><span>{{ tslProviderLabel }}</span></div>
        <div class="telemetry-row"><span class="telemetry-label">Compute Provider</span><span>{{ computeProviderLabel }}</span></div>
        <div class="telemetry-row"><span class="telemetry-label">PostFX Provider</span><span>{{ webgpuPostfxProviderLabel }}</span></div>
        <div class="telemetry-row"><span class="telemetry-label">XR Provider</span><span>{{ xrProviderLabel }}</span></div>
        <div class="telemetry-row"><span class="telemetry-label">Physics Provider</span><span>{{ physicsProviderLabel }}</span></div>
        <div class="telemetry-row"><span class="telemetry-label">Time</span><span>{{ timeLabel }}</span></div>
        <div class="telemetry-row"><span class="telemetry-label">Animation</span><span>{{ animationLabel }}</span></div>
      </div>

        <footer class="status-bar">
          <span class="status-indicator"></span>
          {{ statusMessage }}
        </footer>
      </div>
    </div>
  </div>
</template>

<style scoped>
#webgl-container {
  position: fixed;
  top: 0;
  left: 0;
  width: 100vw;
  height: 100vh;
  z-index: 1;
  background:
    radial-gradient(circle at top, rgba(72, 157, 255, 0.24), transparent 36%),
    linear-gradient(180deg, #07111f 0%, #03070d 100%);
  outline: none;
}

.ui-layer {
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  z-index: 10;
  padding: 30px;
  pointer-events: none;
  display: flex;
  flex-direction: column;
  justify-content: flex-start;
  align-items: flex-start;
}

.ui-scroll-panel {
  pointer-events: auto;
  width: min(380px, calc(100vw - 32px));
  max-height: calc(100vh - 60px);
  overflow-y: auto;
  padding-right: 8px;
}

.upload-card {
  width: 100%;
  padding: 24px;
  background: rgba(8, 14, 24, 0.84);
  backdrop-filter: blur(15px);
  -webkit-backdrop-filter: blur(15px);
  border: 1px solid rgba(129, 190, 255, 0.2);
  border-radius: 18px;
  box-shadow: 0 18px 50px rgba(0, 0, 0, 0.35);
  color: #f2f7ff;
  font-family: 'Segoe UI', 'PingFang SC', sans-serif;
}

.ui-scroll-panel::-webkit-scrollbar {
  width: 10px;
}

.ui-scroll-panel::-webkit-scrollbar-thumb {
  background: rgba(139, 211, 255, 0.26);
  border-radius: 999px;
  border: 2px solid transparent;
  background-clip: padding-box;
}

header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 12px;
}

h2 {
  margin: 0;
  font-size: 1.3rem;
  color: #8bd3ff;
  font-weight: 700;
  letter-spacing: -0.3px;
}

.version {
  font-size: 0.7rem;
  background: rgba(139, 211, 255, 0.1);
  color: #8bd3ff;
  padding: 3px 8px;
  border-radius: 10px;
  border: 1px solid rgba(139, 211, 255, 0.2);
}

.description {
  font-size: 0.86rem;
  color: #a8bdd1;
  line-height: 1.6;
  margin-bottom: 20px;
}

.custom-file-upload {
  display: block;
  width: 100%;
  padding: 12px;
  background: linear-gradient(135deg, #8bd3ff 0%, #5eb6ff 100%);
  color: #05101c;
  text-align: center;
  border-radius: 10px;
  font-weight: 700;
  cursor: pointer;
  transition: transform 0.2s ease, box-shadow 0.2s ease;
}

.custom-file-upload:hover {
  transform: translateY(-2px);
  box-shadow: 0 10px 24px rgba(94, 182, 255, 0.28);
}

.custom-file-upload input[type="file"] {
  display: none;
}

.file-info {
  margin-top: 10px;
  font-size: 0.78rem;
  color: #87a0b7;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.divider {
  border: 0;
  border-top: 1px solid rgba(255, 255, 255, 0.08);
  margin: 20px 0;
}

.controls-section {
  display: grid;
  gap: 12px;
}

.subsection-title {
  margin-top: 8px;
  font-size: 0.82rem;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: #8bd3ff;
}

.subsection-description {
  margin: 0;
  font-size: 0.8rem;
  line-height: 1.6;
  color: #9fb7cb;
}

.phase-e-card-list {
  display: grid;
  gap: 10px;
}

.phase-e-card {
  padding: 12px;
  border-radius: 12px;
  border: 1px solid rgba(139, 211, 255, 0.12);
  background:
    linear-gradient(180deg, rgba(255, 255, 255, 0.05), rgba(255, 255, 255, 0.02)),
    rgba(4, 11, 19, 0.82);
}

.phase-e-card[data-tone='running'] {
  border-color: rgba(255, 196, 107, 0.34);
  box-shadow: inset 0 0 0 1px rgba(255, 196, 107, 0.08);
}

.phase-e-card[data-tone='blocked'] {
  border-color: rgba(255, 127, 127, 0.26);
  box-shadow: inset 0 0 0 1px rgba(255, 127, 127, 0.06);
}

.phase-e-card-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.phase-e-card-title,
.phase-e-card-status {
  font-size: 0.76rem;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.phase-e-card-title {
  color: #f4f8fc;
}

.phase-e-card-status {
  color: #8bd3ff;
}

.phase-e-card-summary,
.phase-e-card-detail {
  margin: 8px 0 0;
  font-size: 0.78rem;
  line-height: 1.55;
}

.phase-e-card-summary {
  color: #dce8f4;
}

.phase-e-card-detail {
  color: #9fb7cb;
}

.phase-e-log-grid {
  display: grid;
  gap: 10px;
}

.phase-e-diagnostic-guide {
  display: grid;
  gap: 10px;
}

.phase-e-diagnostic-note,
.phase-e-scenario-summary {
  padding: 12px;
  border-radius: 12px;
  border: 1px solid rgba(139, 211, 255, 0.12);
  background: rgba(4, 11, 19, 0.74);
}

.phase-e-diagnostic-note[data-tone='warn'],
.phase-e-scenario-summary[data-tone='blocked'] {
  border-color: rgba(255, 196, 107, 0.24);
}

.phase-e-diagnostic-note[data-tone='error'],
.phase-e-scenario-summary[data-tone='failed'] {
  border-color: rgba(255, 127, 127, 0.22);
}

.phase-e-scenario-summary[data-tone='passed'] {
  border-color: rgba(110, 216, 170, 0.22);
}

.phase-e-diagnostic-note-title,
.phase-e-scenario-summary-title {
  font-size: 0.76rem;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: #eff6fc;
}

.phase-e-diagnostic-note-detail,
.phase-e-scenario-summary-detail,
.phase-e-scenario-step-expectation {
  margin: 8px 0 0;
  font-size: 0.77rem;
  line-height: 1.55;
  color: #a9bfd0;
}

.phase-e-log-panel {
  padding: 12px;
  border-radius: 12px;
  border: 1px solid rgba(139, 211, 255, 0.12);
  background: rgba(4, 11, 19, 0.74);
  display: grid;
  gap: 10px;
}

.phase-e-log-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  font-size: 0.76rem;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: #8bd3ff;
}

.phase-e-log-empty {
  font-size: 0.78rem;
  line-height: 1.55;
  color: #89a1b5;
}

.phase-e-log-entry {
  padding: 10px;
  border-radius: 10px;
  border: 1px solid rgba(255, 255, 255, 0.06);
  background: rgba(255, 255, 255, 0.03);
}

.phase-e-log-entry[data-tone='warn'] {
  border-color: rgba(255, 196, 107, 0.2);
}

.phase-e-log-entry[data-tone='error'] {
  border-color: rgba(255, 127, 127, 0.22);
}

.phase-e-log-meta {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 10px;
}

.phase-e-log-title,
.phase-e-log-time {
  font-size: 0.75rem;
}

.phase-e-log-title {
  font-weight: 700;
  color: #eff6fc;
}

.phase-e-log-time {
  color: #89a1b5;
  white-space: nowrap;
}

.phase-e-log-detail {
  margin: 8px 0 0;
  font-size: 0.77rem;
  line-height: 1.55;
  color: #a9bfd0;
  overflow-wrap: anywhere;
}

.phase-e-scenario-header,
.phase-e-scenario-step-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 10px;
}

.phase-e-scenario-header {
  padding: 10px 12px;
  border-radius: 12px;
  border: 1px solid rgba(139, 211, 255, 0.12);
  background: rgba(4, 11, 19, 0.68);
}

.phase-e-scenario-label,
.phase-e-scenario-count,
.phase-e-scenario-step-label,
.phase-e-scenario-step-outcome {
  font-size: 0.76rem;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.phase-e-scenario-label,
.phase-e-scenario-step-label {
  font-weight: 700;
  color: #eff6fc;
}

.phase-e-scenario-count,
.phase-e-scenario-step-outcome {
  color: #8bd3ff;
  white-space: nowrap;
}

.phase-e-scenario-actions,
.phase-e-scenario-list,
.phase-e-scenario-history {
  display: grid;
  gap: 10px;
}

.phase-e-workflow-steps {
  display: grid;
  gap: 8px;
}

.phase-e-workflow-step {
  padding: 10px;
  border-radius: 10px;
  border: 1px solid rgba(255, 255, 255, 0.06);
  background: rgba(255, 255, 255, 0.03);
}

.phase-e-workflow-step-label {
  font-size: 0.74rem;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: #eff6fc;
}

.phase-e-workflow-step-detail {
  margin: 8px 0 0;
  font-size: 0.77rem;
  line-height: 1.55;
  color: #a9bfd0;
}

.phase-e-scenario-history-entry {
  padding: 10px;
  border-radius: 10px;
  border: 1px solid rgba(255, 255, 255, 0.06);
  background: rgba(255, 255, 255, 0.03);
}

.phase-e-scenario-history-entry[data-tone='passed'] {
  border-color: rgba(110, 216, 170, 0.22);
}

.phase-e-scenario-history-entry[data-tone='blocked'] {
  border-color: rgba(255, 196, 107, 0.22);
}

.phase-e-scenario-history-entry[data-tone='failed'] {
  border-color: rgba(255, 127, 127, 0.22);
}

.phase-e-scenario-report {
  padding: 12px;
  border-radius: 12px;
  border: 1px solid rgba(139, 211, 255, 0.12);
  background: rgba(4, 11, 19, 0.74);
}

.phase-e-scenario-report-actions {
  display: grid;
  gap: 10px;
  margin-top: 10px;
}

.phase-e-scenario-action-stack {
  display: grid;
  gap: 8px;
}

.phase-e-scenario-report-preview {
  margin: 10px 0 0;
  padding: 10px;
  border-radius: 10px;
  background: rgba(255, 255, 255, 0.03);
  border: 1px solid rgba(255, 255, 255, 0.06);
  color: #dce8f4;
  font-size: 0.72rem;
  line-height: 1.55;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.phase-e-artifact-meta,
.phase-e-artifact-contents {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.phase-e-artifact-meta {
  margin-top: 10px;
  color: #8bd3ff;
  font-size: 0.72rem;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}

.phase-e-artifact-contents {
  margin-top: 8px;
}

.phase-e-artifact-chip {
  display: inline-flex;
  align-items: center;
  min-height: 24px;
  padding: 3px 8px;
  border-radius: 999px;
  border: 1px solid rgba(139, 211, 255, 0.12);
  background: rgba(255, 255, 255, 0.04);
  color: #a9bfd0;
  font-size: 0.72rem;
  line-height: 1.35;
}

.phase-e-scenario-counts {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.phase-e-scenario-count-chip {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 4px 9px;
  border-radius: 999px;
  border: 1px solid rgba(139, 211, 255, 0.12);
  background: rgba(255, 255, 255, 0.04);
  color: #dce8f4;
  font-size: 0.72rem;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}

.phase-e-scenario-count-chip[data-tone='passed'] {
  border-color: rgba(110, 216, 170, 0.24);
  color: #96efc3;
}

.phase-e-scenario-count-chip[data-tone='blocked'] {
  border-color: rgba(255, 196, 107, 0.24);
  color: #ffd38f;
}

.phase-e-scenario-count-chip[data-tone='failed'] {
  border-color: rgba(255, 127, 127, 0.24);
  color: #ffb1b1;
}

.phase-e-scenario-count-chip[data-tone='neutral'] {
  color: #a9bfd0;
}

.phase-e-scenario-action-card {
  padding: 12px;
  border-radius: 12px;
  border: 1px solid rgba(139, 211, 255, 0.12);
  background: rgba(4, 11, 19, 0.68);
  display: grid;
  gap: 10px;
}

.debug-panel-card {
  padding: 12px;
  border-radius: 12px;
  border: 1px solid rgba(139, 211, 255, 0.12);
  background: rgba(4, 11, 19, 0.68);
  display: grid;
  gap: 12px;
}

.debug-metric-grid {
  display: grid;
  gap: 8px;
}

.debug-metric {
  display: grid;
  gap: 4px;
  padding: 10px;
  border-radius: 10px;
  border: 1px solid rgba(255, 255, 255, 0.06);
  background: rgba(255, 255, 255, 0.03);
}

.debug-metric-label {
  color: #7f97ae;
  font-size: 0.68rem;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.debug-metric-value {
  color: #dce8f4;
  font-size: 0.78rem;
  line-height: 1.45;
  overflow-wrap: anywhere;
}

.phase-e-scenario-action-title-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
}

.phase-e-scenario-action-title {
  font-size: 0.78rem;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: #eff6fc;
}

.phase-e-scenario-action-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 3px 8px;
  border-radius: 999px;
  border: 1px solid rgba(255, 196, 107, 0.28);
  background: rgba(255, 196, 107, 0.12);
  color: #ffd38f;
  font-size: 0.68rem;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  white-space: nowrap;
}

.phase-e-scenario-action-badge[data-tone='neutral'] {
  border-color: rgba(139, 211, 255, 0.24);
  background: rgba(139, 211, 255, 0.08);
  color: #8bd3ff;
}

.phase-e-scenario-action-detail {
  margin: 0;
  font-size: 0.77rem;
  line-height: 1.55;
  color: #a9bfd0;
}

.phase-e-scenario-step {
  padding: 10px;
  border-radius: 10px;
  border: 1px solid rgba(255, 255, 255, 0.06);
  background: rgba(255, 255, 255, 0.03);
}

.phase-e-scenario-step[data-outcome='passed'] {
  border-color: rgba(110, 216, 170, 0.22);
}

.phase-e-scenario-step[data-outcome='blocked'] {
  border-color: rgba(255, 196, 107, 0.22);
}

.phase-e-scenario-step[data-outcome='failed'] {
  border-color: rgba(255, 127, 127, 0.22);
}

.phase-e-scenario-step-detail {
  margin: 8px 0 0;
  font-size: 0.77rem;
  line-height: 1.55;
  color: #a9bfd0;
  overflow-wrap: anywhere;
}

.checkbox-item {
  display: flex;
  align-items: center;
  gap: 12px;
  cursor: pointer;
  font-size: 0.9rem;
  color: #d9e7f3;
}

.checkbox-item input[type="checkbox"] {
  accent-color: #73c6ff;
  width: 18px;
  height: 18px;
  cursor: pointer;
}

.field-item {
  display: grid;
  gap: 8px;
  font-size: 0.9rem;
  color: #d9e7f3;
}

.field-item select {
  width: 100%;
  padding: 10px 12px;
  border-radius: 10px;
  border: 1px solid rgba(139, 211, 255, 0.2);
  background: rgba(255, 255, 255, 0.04);
  color: #d9e7f3;
}

.field-item input[type="number"] {
  width: 100%;
  padding: 10px 12px;
  border-radius: 10px;
  border: 1px solid rgba(139, 211, 255, 0.2);
  background: rgba(255, 255, 255, 0.04);
  color: #d9e7f3;
}

.action-button,
.secondary-button {
  width: 100%;
  padding: 11px 12px;
  border-radius: 10px;
  border: 1px solid rgba(139, 211, 255, 0.2);
  font-weight: 700;
  cursor: pointer;
  transition: transform 0.2s ease, box-shadow 0.2s ease, border-color 0.2s ease;
}

.action-button {
  background: linear-gradient(135deg, #ffc46b 0%, #ffb84d 100%);
  color: #2a1500;
}

.secondary-button {
  background: rgba(255, 255, 255, 0.04);
  color: #d9e7f3;
}

.action-button:hover,
.secondary-button:hover {
  transform: translateY(-1px);
  box-shadow: 0 8px 20px rgba(0, 0, 0, 0.22);
}

.secondary-button:hover {
  border-color: rgba(139, 211, 255, 0.34);
}

.telemetry-card {
  margin-top: 18px;
  padding: 14px;
  border-radius: 12px;
  background: rgba(255, 255, 255, 0.04);
  border: 1px solid rgba(255, 255, 255, 0.06);
  display: grid;
  gap: 10px;
}

.telemetry-row {
  display: flex;
  justify-content: space-between;
  gap: 16px;
  align-items: flex-start;
  font-size: 0.78rem;
  color: #dbe7f3;
}

.telemetry-label {
  color: #7f97ae;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  flex: 0 0 96px;
}

.telemetry-row span:last-child {
  flex: 1 1 auto;
  text-align: right;
  overflow-wrap: anywhere;
}

.status-bar {
  margin-top: 18px;
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 0.76rem;
  color: #9db2c6;
}

.status-indicator {
  width: 6px;
  height: 6px;
  background: #8bd3ff;
  border-radius: 50%;
  box-shadow: 0 0 8px rgba(139, 211, 255, 0.9);
}
</style>
