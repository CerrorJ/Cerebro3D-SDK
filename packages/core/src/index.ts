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
  AnimationFacade,
  AssetFacade,
  CameraFacade,
  CameraState,
  CapabilityFacade,
  CapabilityState,
  EnvironmentFacade,
  EventFacade,
  GizmoFacade,
  HelperFacade,
  HighlightFacade,
  MaterialFacade,
  PostProcessingFacade,
  RenderFacade,
  SceneBoundsSnapshot,
  SceneFacade,
  SceneObjectSnapshot,
  SceneSummary,
  SelectionFacade,
  ShadowFacade,
  TextureFacade,
  TimeFacade,
  TransformFacade,
} from './core/facades'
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
export type { SupportedModelExtension } from './assets/types'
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
export type { GizmoMode, GizmoSpace, GizmoState } from './gizmo/types'
export type { HighlightState } from './highlight/types'
export type { InteractionHitSnapshot, SelectionSnapshot } from './interaction/types'
export type { MaterialOverrideSnapshot, MaterialState } from './materials/types'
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
export type { TransformInput } from './scene/types'
export type { TextureChannel, TextureOverrideSnapshot, TextureState } from './textures/types'
export type {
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
  DiagnosticsFacade,
  DiagnosticsSnapshot,
  LogLevel,
  SceneDiagnosticsSummary,
} from './diagnostics/types'
