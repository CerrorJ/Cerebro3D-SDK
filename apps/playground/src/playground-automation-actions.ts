import type { Ref, ShallowRef } from 'vue'
import { nextTick } from 'vue'
import type { CerebroEngine } from '@cerebro3d/core'
import type { PhaseEScenarioId } from './phase-e-scenarios'
import type {
  PlaygroundAutomationAnnotationOverlayProbeResult,
  PlaygroundAutomationBridge,
  PlaygroundAutomationBridgeActions,
  PlaygroundAutomationMeasurementProbeResult,
  PlaygroundAutomationProviderSmokeResult,
  PlaygroundAutomationSnapshot,
} from './playground-automation'

export interface PlaygroundAutomationActionDependencies {
  engineRef: ShallowRef<CerebroEngine | null>
  statusMessage: Ref<string>
  createSnapshot: () => PlaygroundAutomationSnapshot
  syncRuntimeSnapshot: (engine: CerebroEngine) => void
  runPhaseEScenario: (scenarioId: PhaseEScenarioId) => Promise<void>
  getSceneSerializationSnapshot: PlaygroundAutomationBridgeActions['getSceneSerializationSnapshot']
  exportSceneJson: PlaygroundAutomationBridgeActions['exportSceneJson']
  getMeasurementStateSnapshot: PlaygroundAutomationBridgeActions['getMeasurementStateSnapshot']
  getAnnotationStateSnapshot: PlaygroundAutomationBridgeActions['getAnnotationStateSnapshot']
  getOverlayStateSnapshot: PlaygroundAutomationBridgeActions['getOverlayStateSnapshot']
  getTextureStateSnapshot: PlaygroundAutomationBridgeActions['getTextureStateSnapshot']
  getInspectorStateSnapshot: PlaygroundAutomationBridgeActions['getInspectorStateSnapshot']
  getPerformanceStateSnapshot: PlaygroundAutomationBridgeActions['getPerformanceStateSnapshot']
}

export function createPlaygroundAutomationActions(
  deps: PlaygroundAutomationActionDependencies
): PlaygroundAutomationBridgeActions {
  return {
    getSnapshot: deps.createSnapshot,
    getSceneSerializationSnapshot: deps.getSceneSerializationSnapshot,
    exportSceneJson: deps.exportSceneJson,
    getMeasurementStateSnapshot: deps.getMeasurementStateSnapshot,
    getAnnotationStateSnapshot: deps.getAnnotationStateSnapshot,
    getOverlayStateSnapshot: deps.getOverlayStateSnapshot,
    getTextureStateSnapshot: deps.getTextureStateSnapshot,
    getInspectorStateSnapshot: deps.getInspectorStateSnapshot,
    getPerformanceStateSnapshot: deps.getPerformanceStateSnapshot,
    runMeasurementProbe: () => runSampleMeasurementProbe(deps),
    runAnnotationOverlayProbe: () => runAnnotationOverlayProbe(deps),
    runProviderSmoke: (options = {}) => runProviderSmokeAutomation(deps, options),
    runPhysicsHardening: (options = {}) => runPhysicsHardeningAutomation(deps, options),
    runComputeHardening: () => runScenarioAutomation(deps, 'phase-g-compute-hardening'),
    runPostFXHardening: () => runScenarioAutomation(deps, 'phase-g-postfx-hardening'),
    runXRHardening: () => runScenarioAutomation(deps, 'phase-g-xr-hardening'),
    runTSLHardening: (options = {}) => runTSLHardeningAutomation(deps, options),
  }
}

async function runSampleMeasurementProbe(
  deps: PlaygroundAutomationActionDependencies
): Promise<PlaygroundAutomationMeasurementProbeResult> {
  const engine = deps.engineRef.value

  if (!engine) {
    return {
      ok: false,
      measurement: null,
      ...deps.createSnapshot(),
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

  deps.statusMessage.value = `Measured sample distance ${measurement.distance.toFixed(3)} ${measurement.unit}`
  deps.syncRuntimeSnapshot(engine)
  await nextTick()

  return {
    ok: true,
    measurement,
    ...deps.createSnapshot(),
  }
}

async function runAnnotationOverlayProbe(
  deps: PlaygroundAutomationActionDependencies
): Promise<PlaygroundAutomationAnnotationOverlayProbeResult> {
  const engine = deps.engineRef.value

  if (!engine) {
    return {
      ok: false,
      ...deps.createSnapshot(),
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

  deps.statusMessage.value = `Created annotation/overlay probes (${annotationState.count} annotations / ${overlayState.count} overlays)`
  deps.syncRuntimeSnapshot(engine)
  await nextTick()

  return {
    ok: true,
    ...deps.createSnapshot(),
  }
}

async function runProviderSmokeAutomation(
  deps: PlaygroundAutomationActionDependencies,
  options: Parameters<PlaygroundAutomationBridge['runProviderSmoke']>[0]
): Promise<PlaygroundAutomationProviderSmokeResult> {
  if (!deps.engineRef.value) {
    return {
      ok: false,
      ...deps.createSnapshot(),
    }
  }

  await loadAutomationModel(deps, options, 'Loaded automation model')
  await prepareAutomationSelection(deps, options, 'Prepared automation selection')
  await deps.runPhaseEScenario('provider-smoke-suite')
  await nextTick()

  return {
    ok: true,
    ...deps.createSnapshot(),
  }
}

async function runPhysicsHardeningAutomation(
  deps: PlaygroundAutomationActionDependencies,
  options: Parameters<PlaygroundAutomationBridge['runPhysicsHardening']>[0]
): Promise<PlaygroundAutomationProviderSmokeResult> {
  if (!deps.engineRef.value) {
    return {
      ok: false,
      ...deps.createSnapshot(),
    }
  }

  await loadAutomationModel(deps, options, 'Loaded physics hardening model')
  await deps.runPhaseEScenario('phase-g-physics-hardening')
  await nextTick()

  return {
    ok: true,
    ...deps.createSnapshot(),
  }
}

async function runScenarioAutomation(
  deps: PlaygroundAutomationActionDependencies,
  scenarioId: PhaseEScenarioId
): Promise<PlaygroundAutomationProviderSmokeResult> {
  if (!deps.engineRef.value) {
    return {
      ok: false,
      ...deps.createSnapshot(),
    }
  }

  await deps.runPhaseEScenario(scenarioId)
  await nextTick()

  return {
    ok: true,
    ...deps.createSnapshot(),
  }
}

async function runTSLHardeningAutomation(
  deps: PlaygroundAutomationActionDependencies,
  options: Parameters<PlaygroundAutomationBridge['runTSLHardening']>[0]
): Promise<PlaygroundAutomationProviderSmokeResult> {
  if (!deps.engineRef.value) {
    return {
      ok: false,
      ...deps.createSnapshot(),
    }
  }

  await loadAutomationModel(deps, options, 'Loaded TSL hardening model')
  await prepareAutomationSelection(deps, options, 'Prepared TSL hardening selection')
  await deps.runPhaseEScenario('phase-g-tsl-hardening')
  await nextTick()

  return {
    ok: true,
    ...deps.createSnapshot(),
  }
}

async function loadAutomationModel(
  deps: PlaygroundAutomationActionDependencies,
  options:
    | Parameters<PlaygroundAutomationBridge['runProviderSmoke']>[0]
    | Parameters<PlaygroundAutomationBridge['runPhysicsHardening']>[0]
    | undefined,
  messagePrefix: string
): Promise<void> {
  const engine = deps.engineRef.value
  const loadModelUrl = options?.loadModelUrl?.trim()

  if (!engine || !loadModelUrl) {
    return
  }

  await engine.assets.loadModelFromURL(
    loadModelUrl,
    options?.loadModelExtension ?? undefined
  )
  deps.statusMessage.value = `${messagePrefix} ${loadModelUrl}`
  deps.syncRuntimeSnapshot(engine)
  await nextTick()
}

async function prepareAutomationSelection(
  deps: PlaygroundAutomationActionDependencies,
  options:
    | Parameters<PlaygroundAutomationBridge['runProviderSmoke']>[0]
    | Parameters<PlaygroundAutomationBridge['runTSLHardening']>[0]
    | undefined,
  messagePrefix: string
): Promise<void> {
  const engine = deps.engineRef.value
  const prepareSelectionName = options?.prepareSelectionName?.trim()

  if (!engine || !prepareSelectionName) {
    return
  }

  const selected = engine.selection.selectByName(prepareSelectionName)

  if (!selected) {
    return
  }

  deps.statusMessage.value = `${messagePrefix} ${prepareSelectionName}`
  deps.syncRuntimeSnapshot(engine)
  await nextTick()
}
