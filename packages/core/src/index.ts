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
  AssetFacade,
  CameraFacade,
  CameraState,
  EventFacade,
  HelperFacade,
  RenderFacade,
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

/**
 * 公共诊断类型。
 */
export type {
  DiagnosticContext,
  CerebroErrorPayload,
  DiagnosticRecord,
  DiagnosticsFacade,
  DiagnosticsSnapshot,
  LogLevel,
} from './diagnostics/types'
