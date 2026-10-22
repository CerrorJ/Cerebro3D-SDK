/**
 * 公共运行时导出。
 */
export { CerebroEngine } from './core/CerebroEngine'
export { SDK_VERSION } from './core/constants'
export { CerebroError } from './diagnostics/CerebroError'

/**
 * 公共配置与运行时状态类型。
 */
export type { EngineContainer, EngineRuntimeState } from './core/types'
export type {
  AnnotationFacade,
  AnimationFacade,
  AssetFacade,
  CameraFacade,
  CameraState,
  CapabilityFacade,
  CapabilityState,
  ComputeFacade,
  DebugFacade,
  EnvironmentFacade,
  EventFacade,
  ExporterFacade,
  GizmoFacade,
  HelperFacade,
  HighlightFacade,
  InspectorFacade,
  MaterialFacade,
  MeasurementFacade,
  OverlayFacade,
  PerformanceFacade,
  PhysicsFacade,
  PostProcessingFacade,
  RenderFacade,
  SceneBoundsSnapshot,
  SceneFacade,
  SceneObjectSnapshot,
  SceneSummary,
  SelectionFacade,
  ShadowFacade,
  TSLFacade,
  TextureFacade,
  TimeFacade,
  TransformFacade,
  WebGPUPostFXFacade,
  XRFacade,
} from './core/facades'
export type { DebugAssetPipelineState, DebugCounterState, DebugPanelState } from './debug/types'
export type { AssetCacheResourceKind, AssetCacheState } from './assets/AssetCacheManager'
export type { FeatureConfig, FeatureName, FeatureToggleConfig } from './config/feature-types'
export type { LifecyclePhase } from './lifecycle/types'
export type { NativeWebGPUDevice } from './render/native-types'
export type {
  RenderBackendKind,
  RenderBackendSelectionMode,
  RenderBackendSelectionReason,
  RenderBackendState,
  RenderBackendStrategy,
  RenderFeatureSupportMode,
  RenderFeatureSupportState,
  ViewportState,
} from './render/types'
export type {
  CameraConfig,
  ControlsConfig,
  DiagnosticsConfig,
  EngineConfig,
  EngineOptions,
  RendererConfig,
} from './config/types'

/**
 * 公共资源与事件类型。
 */
export { SUPPORTED_MODEL_EXTENSIONS } from './assets/types'
export type { SupportedModelExtension } from './assets/types'
export type {
  AnnotationAnchorKind,
  AnnotationAnchorSnapshot,
  AnnotationCreateOptions,
  AnnotationLayerKind,
  AnnotationPointInput,
  AnnotationSnapshot,
  AnnotationState,
  AnnotationUpdateOptions,
} from './annotation/types'
export type {
  InspectorMaterialSnapshot,
  InspectorObjectSnapshot,
  InspectorState,
  InspectorTextureSnapshot,
} from './inspector/types'
export type {
  PerformanceProfilerState,
  PerformanceRenderInfoSnapshot,
} from './performance/types'
export type {
  OverlayAnchorKind,
  OverlayAnchorSnapshot,
  OverlayCreateOptions,
  OverlayLayerKind,
  OverlayPoint3DInput,
  OverlayScreenPointInput,
  OverlaySnapshot,
  OverlayState,
  OverlayUpdateOptions,
} from './overlay/types'
export {
  createBasicComputeProvider,
} from './compute/BasicComputeProvider'
export {
  createWebGPUComputeProvider,
} from './compute/WebGPUComputeProvider'
export {
  createBasicWebGPUPostFXProvider,
} from './postfx/BasicWebGPUPostFXProvider'
export {
  createWebGPUPostFXProvider,
} from './postfx/WebGPUPostFXProvider'
export {
  createBasicXRRuntimeProvider,
} from './xr/BasicXRRuntimeProvider'
export {
  createWebXRRuntimeProvider,
} from './xr/WebXRRuntimeProvider'
export type {
  BasicComputeProviderOptions,
} from './compute/BasicComputeProvider'
export type {
  BasicWebGPUPostFXProvider,
  BasicWebGPUPostFXProviderEffectSnapshot,
  BasicWebGPUPostFXProviderOptions,
  BasicWebGPUPostFXProviderSnapshot,
} from './postfx/BasicWebGPUPostFXProvider'
export type {
  BasicXRRuntimeProvider,
  BasicXRRuntimeProviderOptions,
  BasicXRRuntimeProviderSessionSnapshot,
  BasicXRRuntimeProviderSnapshot,
} from './xr/BasicXRRuntimeProvider'
export type {
  WebXRRuntime,
  NativeWebXRRuntime,
  NativeWebXRSession,
  WebXRRuntimeHitTestSource,
  WebXRRuntimeHitTestSourceOptions,
  WebXRRuntimeInputSource,
  WebXRRuntimeProviderOptions,
  WebXRRuntimeProviderSessionRuntime,
  WebXRRuntimeRenderLoopProbeOptions,
  WebXRRuntimeReferenceSpace,
  WebXRRuntimeSession,
  WebXRRuntimeSessionInit,
} from './xr/WebXRRuntimeProvider'
export type {
  WebGPUPostFXBlendState,
  WebGPUPostFXBlendComponent,
  WebGPUPostFXCommandBuffer,
  WebGPUPostFXCommandEncoder,
  WebGPUPostFXCommandEncoderDescriptor,
  WebGPUPostFXColorTargetState,
  WebGPUPostFXComputePassDescriptor,
  WebGPUPostFXComputePassEncoder,
  WebGPUPostFXComputePipeline,
  WebGPUPostFXComputePipelineDescriptor,
  WebGPUPostFXDepthStencilState,
  WebGPUPostFXErrorScopeFilter,
  WebGPUPostFXGPUError,
  WebGPUPostFXProviderDevice,
  WebGPUPostFXProviderEffectRuntime,
  WebGPUPostFXProviderOptions,
  WebGPUPostFXProviderPipelineRuntime,
  WebGPUPostFXQueue,
  WebGPUPostFXRenderPassColorAttachment,
  WebGPUPostFXRenderPassDepthStencilAttachment,
  WebGPUPostFXRenderPassDescriptor,
  WebGPUPostFXRenderPassEncoder,
  WebGPUPostFXRenderPipeline,
  WebGPUPostFXRenderPipelineDescriptor,
  WebGPUPostFXShaderModule,
  WebGPUPostFXShaderModuleDescriptor,
  WebGPUPostFXTextureView,
} from './postfx/WebGPUPostFXProvider'
export type {
  WebGPUComputeBuffer,
  WebGPUComputeBindGroup,
  WebGPUComputeBindGroupDescriptor,
  WebGPUComputeBindGroupEntry,
  WebGPUComputeBindingResource,
  WebGPUComputeBindGroupLayout,
  WebGPUComputeBindGroupLayoutDescriptor,
  WebGPUComputeBindGroupLayoutEntry,
  WebGPUComputeBindGroupRuntime,
  WebGPUComputeBufferBinding,
  WebGPUComputeBufferDescriptor,
  WebGPUComputeCommandBuffer,
  WebGPUComputeCommandEncoder,
  WebGPUComputeCommandEncoderDescriptor,
  WebGPUComputePipeline,
  WebGPUComputePipelineDescriptor,
  WebGPUComputePipelineLayout,
  WebGPUComputePipelineLayoutDescriptor,
  WebGPUComputePassDescriptor,
  WebGPUComputePassEncoder,
  WebGPUComputeErrorScopeFilter,
  WebGPUComputeGPUError,
  WebGPUComputeProviderDevice,
  WebGPUComputeProviderDispatchRuntimeContext,
  WebGPUComputeProviderDispatchPipelineRuntime,
  WebGPUComputeProviderOptions,
  WebGPUComputeProviderResourceRuntime,
  WebGPUComputeProviderRuntimeMetrics,
  WebGPUComputeProviderRuntimeView,
  WebGPUComputeQueue,
  WebGPUComputeShaderModule,
  WebGPUComputeShaderModuleDescriptor,
  WebGPUComputeTexture,
  WebGPUComputeTextureDescriptor,
  WebGPUComputeTextureView,
  WebGPUComputeTextureViewDescriptor,
} from './compute/WebGPUComputeProvider'
export type {
  ComputeResourceAccess,
  ComputeResourceBindingLifecycleContext,
  ComputeResourceDefinition,
  ComputeResourceKind,
  ComputeResourceSnapshot,
  ComputeProvider,
  ComputeProviderDispatchContext,
  ComputeProviderDispatchMetrics,
  ComputeProviderDispatchMetricsSnapshot,
  ComputeProviderDispatchResult,
  ComputeProviderDispatchResultSnapshot,
  ComputeProviderResourceContext,
  ComputeProviderRuntimeViewContext,
  ComputeState,
  ComputeTaskDispatchBindingDefinition,
  ComputeTaskDispatchBindingSnapshot,
  ComputeTaskDispatchDefinition,
  ComputeTaskDispatchSnapshot,
  ComputeTaskRuntimeBindingContext,
  ComputeTaskRuntimeBindingDefinition,
  ComputeTaskRuntimeBindingKind,
  ComputeTaskRuntimeBindingSnapshot,
  ComputeTaskBackend,
  ComputeTaskDefinition,
  ComputeTaskResourceBindingDefinition,
  ComputeTaskResourceBindingSnapshot,
  ComputeTaskRunContext,
  ComputeTaskSnapshot,
  ComputeTaskStatus,
  ComputeTextureExtent,
  ComputeWorkgroupCount,
} from './compute/types'
export type {
  TSLGraphActivationContext,
  TSLGraphBackend,
  TSLGraphDefinition,
  TSLGraphDeactivationContext,
  TSLGraphNodeDefinition,
  TSLGraphNodeKind,
  TSLGraphNodeSnapshot,
  TSLGraphRuntimeBindingContext,
  TSLGraphRuntimeBindingDefinition,
  TSLGraphRuntimeBindingSnapshot,
  TSLGraphSnapshot,
  TSLGraphStatus,
  TSLProvider,
  TSLProviderActivationMetrics,
  TSLProviderActivationMetricsSnapshot,
  TSLProviderActivationResult,
  TSLProviderActivationResultSnapshot,
  TSLProviderApplyContext,
  TSLProviderDisposeContext,
  TSLProviderGraphContext,
  TSLProviderMaterialOverrideContext,
  TSLMaterialBindingDefinition,
  TSLMaterialBindingSnapshot,
  TSLObjectTransformSnapshot,
  TSLState,
} from './tsl/types'
export {
  createBasicTSLProvider,
} from './tsl/BasicTSLProvider'
export { createThreeTSLProvider } from './tsl/ThreeTSLProvider'
export type { ThreeTSLProvider, ThreeTSLProviderOptions, ThreeTSLProviderSnapshot } from './tsl/ThreeTSLProvider'
export type {
  BasicTSLProvider,
  BasicTSLProviderGraphSnapshot,
  BasicTSLProviderOptions,
  BasicTSLProviderSnapshot,
} from './tsl/BasicTSLProvider'
export type {
  DiagnosticEventPayload,
  EngineEventMap,
  ModelBoundsPayload,
  ModelLoadErrorPayload,
  ModelLoadProgressPayload,
  ModelLoadStartPayload,
} from './events/event-map'
export type { EventHandler, EventKey } from './events/event-types'
export type { EnvironmentState } from './environment/types'
export type {
  ExportArtifact,
  ExportArtifactKind,
  ExporterState,
  SceneJsonExportOptions,
} from './exporters/types'
export type { GizmoMode, GizmoSpace, GizmoState } from './gizmo/types'
export type { HighlightState } from './highlight/types'
export type { InteractionHitSnapshot, SelectionSnapshot } from './interaction/types'
export type { MaterialOverrideSnapshot, MaterialState } from './materials/types'
export type {
  AngleMeasurementSnapshot,
  AreaMeasurementSnapshot,
  DistanceMeasurementSnapshot,
  MeasurementKind,
  MeasurementPointInput,
  MeasurementPointSnapshot,
  MeasurementSnapshot,
  MeasurementState,
} from './measurement/types'
export {
  createBasicPhysicsProvider,
} from './physics/BasicPhysicsProvider'
export {
  createRapierPhysicsProvider,
} from './physics/RapierPhysicsProvider'
export type {
  BasicPhysicsProviderOptions,
} from './physics/BasicPhysicsProvider'
export type {
  RapierPhysicsProviderOptions,
} from './physics/RapierPhysicsProvider'
export type {
  PhysicsBackendDefinition,
  PhysicsBackendKind,
  PhysicsBackendLifecycleContext,
  PhysicsBackendSnapshot,
  PhysicsProvider,
  PhysicsProviderBodyContext,
  PhysicsProviderBodyState,
  PhysicsProviderContactEvent,
  PhysicsProviderContactPhase,
  PhysicsProviderDebugLine,
  PhysicsProviderBodyTransformUpdate,
  PhysicsProviderStepContext,
  PhysicsProviderStepMetrics,
  PhysicsProviderStepResult,
  PhysicsProviderWorldContext,
  PhysicsBodyActivationDefinition,
  PhysicsBodyActivationSnapshot,
  PhysicsBodyDefinition,
  PhysicsBodyProviderStateSnapshot,
  PhysicsBodyFilterDefinition,
  PhysicsBodyFilterSnapshot,
  PhysicsBodyMaterialDefinition,
  PhysicsBodyMaterialSnapshot,
  PhysicsContactEventSnapshot,
  PhysicsDebugLineSnapshot,
  PhysicsBodyRuntimeBindingContext,
  PhysicsBodyRuntimeBindingSnapshot,
  PhysicsBodyShapeDefinition,
  PhysicsBodyShapeKind,
  PhysicsBodyShapeSnapshot,
  PhysicsStepMetricsSnapshot,
  PhysicsBodyTransformSnapshot,
  PhysicsBodySnapshot,
  PhysicsBodyType,
  PhysicsState,
  PhysicsGravityVector,
  PhysicsWorldBackendBindingDefinition,
  PhysicsWorldBackendBindingSnapshot,
  PhysicsWorldDefinition,
  PhysicsWorldSimulationDefinition,
  PhysicsWorldSimulationSnapshot,
  PhysicsWorldSnapshot,
  PhysicsWorldStartContext,
  PhysicsWorldStatus,
  PhysicsWorldStopContext,
  PhysicsWorldStepContext,
} from './physics/types'
export type {
  WebGPUPostFXBackend,
  WebGPUPostFXEffectDefinition,
  WebGPUPostFXEffectDisableContext,
  WebGPUPostFXEffectEnableContext,
  WebGPUPostFXEffectPipelineBindingDefinition,
  WebGPUPostFXEffectPipelineBindingSnapshot,
  WebGPUPostFXEffectPostProcessingBindingDefinition,
  WebGPUPostFXEffectPostProcessingBindingSnapshot,
  WebGPUPostFXEffectSnapshot,
  WebGPUPostFXEffectStatus,
  WebGPUPostFXPipelineBlendMode,
  WebGPUPostFXPostProcessingBindingKind,
  WebGPUPostFXPostProcessingBindingValue,
  WebGPUPostFXPipelineDefinition,
  WebGPUPostFXPipelineKind,
  WebGPUPostFXPipelineLifecycleContext,
  WebGPUPostFXPipelineProviderDescriptorDefinition,
  WebGPUPostFXPipelineProviderDescriptorSnapshot,
  WebGPUPostFXPipelineSnapshot,
  WebGPUPostFXPipelineStage,
  WebGPUPostFXProvider,
  WebGPUPostFXProviderApplyMetrics,
  WebGPUPostFXProviderApplyMetricsSnapshot,
  WebGPUPostFXProviderApplyResult,
  WebGPUPostFXProviderApplyResultSnapshot,
  WebGPUPostFXProviderEffectContext,
  WebGPUPostFXProviderPipelineContext,
  WebGPUPostFXState,
} from './postfx/types'
export type {
  XRCapabilityDefinition,
  XRCapabilityKind,
  XRCapabilityLifecycleContext,
  XRCapabilityRuntimeBindingContext,
  XRCapabilitySnapshot,
  XRHitTestEntityType,
  XRInputSourceHandedness,
  XRInputSourceTargetRayMode,
  XRReferenceSpaceType,
  XRRuntimeProvider,
  XRProviderRuntimeBindingContext,
  XRProviderSessionContext,
  XRProviderStartMetrics,
  XRProviderStartMetricsSnapshot,
  XRProviderStartResult,
  XRProviderStartResultSnapshot,
  XRSessionDefinition,
  XRSessionCapabilityBindingDefinition,
  XRSessionCapabilityBindingSnapshot,
  XRSessionRuntimeBindingDefinition,
  XRSessionRuntimeBindingSnapshot,
  XRSessionMode,
  XRSessionSnapshot,
  XRSessionStartContext,
  XRSessionStopContext,
  XRSessionStatus,
  XRState,
} from './xr/types'
export type {
  PostProcessingAntiAliasingStyle,
  PostProcessingBloomStyle,
  PostProcessingOutlineScope,
  PostProcessingOutlineStyle,
  PostProcessingOverrideKey,
  PostProcessingOutputColorSpace,
  PostProcessingOutputStyle,
  PostProcessingPassOrder,
  PostProcessingPreset,
  PostProcessingQualityProfile,
  PostProcessingResolutionStrategy,
  PostProcessingSemanticBase,
  PostProcessingState,
  PostProcessingToneMapping,
  PostProcessingVisualStyle,
  PostProcessingViewMode,
} from './postprocessing/types'
export type { ShadowObjectSnapshot, ShadowQualityPreset, ShadowState } from './shadow/types'
export { SCENE_SERIALIZATION_SCHEMA_VERSION } from './scene/serialization'
export type {
  SceneSerializationGeometrySnapshot,
  SceneSerializationJsonObject,
  SceneSerializationJsonValue,
  SceneSerializationMaterialSnapshot,
  SceneSerializationObjectSnapshot,
  SceneSerializationPlatformStateSnapshot,
  SceneSerializationSnapshot,
  SceneSerializationTransformSnapshot,
} from './scene/serialization'
export type { TransformInput } from './scene/types'
export type {
  DataTextureRegistrationOptions,
  MediaTextureRegistrationOptions,
  RegisteredTextureKind,
  RegisteredTextureSnapshot,
  TextureChannel,
  TextureOverrideSnapshot,
  TextureState,
} from './textures/types'
export type {
  AnimationActiveClipSnapshot,
  AnimationSequenceMode,
  AnimationSequenceOptions,
  AnimationClipSnapshot,
  AnimationEventPayload,
  AnimationLoopMode,
  AnimationPlaybackOptions,
  AnimationRandomTransitionMode,
  AnimationRandomTransitionOptions,
  AnimationSequenceEventPayload,
  AnimationSequenceSnapshot,
  AnimationTransitionOptions,
  AnimationTransitionEventPayload,
  AnimationTransitionSnapshot,
  AnimationState,
} from './animation/types'
export type { FrameTickPayload, TimeState } from './time/types'

/**
 * 公共诊断类型。
 */
export type {
  CapabilitySummary,
  DiagnosticContext,
  CerebroErrorPayload,
  DiagnosticRecord,
  DiagnosticDegradationRecord,
  DiagnosticsRuntimeState,
  DiagnosticsFacade,
  DiagnosticsSnapshot,
  LogLevel,
  FeatureConfigSummary,
  ResourceLoadSummary,
  EnvironmentSummary,
  SceneDiagnosticsSummary,
  ViewportDiagnosticsState,
} from './diagnostics/types'
