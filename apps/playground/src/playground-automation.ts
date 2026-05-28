import type {
  AnnotationState,
  DebugPanelState,
  DistanceMeasurementSnapshot,
  ExportArtifact,
  InspectorState,
  MeasurementState,
  OverlayState,
  PerformanceProfilerState,
  SceneSerializationSnapshot,
  SupportedModelExtension,
  TextureState,
} from '@cerebro3d/core'
import type {
  PhaseEDogfoodReportSnapshot,
} from './phase-e-report'
import type { PhaseFProviderSmokeEvaluation } from './phase-f-provider-smoke'

export interface PlaygroundAutomationSnapshot {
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

export interface PlaygroundAutomationProviderSmokeResult
  extends PlaygroundAutomationSnapshot {
  ok: boolean
}

export interface PlaygroundAutomationMeasurementProbeResult
  extends PlaygroundAutomationSnapshot {
  ok: boolean
  measurement: DistanceMeasurementSnapshot | null
}

export interface PlaygroundAutomationAnnotationOverlayProbeResult
  extends PlaygroundAutomationSnapshot {
  ok: boolean
}

export interface PlaygroundAutomationProviderSmokeOptions {
  loadModelUrl?: string | null
  loadModelExtension?: SupportedModelExtension | null
  prepareSelectionName?: string | null
}

export interface PlaygroundAutomationPhysicsHardeningOptions {
  loadModelUrl?: string | null
  loadModelExtension?: SupportedModelExtension | null
}

export interface PlaygroundAutomationBridge {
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

export interface PlaygroundAutomationBridgeActions {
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
  runProviderSmoke: PlaygroundAutomationBridge['runProviderSmoke']
  runPhysicsHardening: PlaygroundAutomationBridge['runPhysicsHardening']
  runTSLHardening: PlaygroundAutomationBridge['runTSLHardening']
  runXRHardening: PlaygroundAutomationBridge['runXRHardening']
  runComputeHardening: PlaygroundAutomationBridge['runComputeHardening']
  runPostFXHardening: PlaygroundAutomationBridge['runPostFXHardening']
}

export function createPlaygroundAutomationBridge(
  actions: PlaygroundAutomationBridgeActions
): PlaygroundAutomationBridge {
  return {
    version: 1,
    getSnapshot: actions.getSnapshot,
    getSceneSerializationSnapshot: actions.getSceneSerializationSnapshot,
    exportSceneJson: actions.exportSceneJson,
    getMeasurementStateSnapshot: actions.getMeasurementStateSnapshot,
    getAnnotationStateSnapshot: actions.getAnnotationStateSnapshot,
    getOverlayStateSnapshot: actions.getOverlayStateSnapshot,
    getTextureStateSnapshot: actions.getTextureStateSnapshot,
    getInspectorStateSnapshot: actions.getInspectorStateSnapshot,
    getPerformanceStateSnapshot: actions.getPerformanceStateSnapshot,
    runMeasurementProbe: actions.runMeasurementProbe,
    runAnnotationOverlayProbe: actions.runAnnotationOverlayProbe,
    runProviderSmoke: actions.runProviderSmoke,
    runPhysicsHardening: actions.runPhysicsHardening,
    runTSLHardening: actions.runTSLHardening,
    runXRHardening: actions.runXRHardening,
    runComputeHardening: actions.runComputeHardening,
    runPostFXHardening: actions.runPostFXHardening,
  }
}
