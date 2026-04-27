import type { FeatureConfig } from '../config/feature-types'
import type { EngineRuntimeState } from '../core/types'
import type { LifecyclePhase } from '../lifecycle/types'
import type {
  RenderBackendSelectionMode,
  RenderBackendSelectionReason,
  RenderBackendState,
  RenderBackendStrategy,
} from '../render/types'

/**
 * 诊断日志级别。
 */
export type LogLevel = 'debug' | 'info' | 'warn' | 'error' | 'fatal'

/**
 * 附加到诊断事件或错误上的上下文数据。
 */
export type DiagnosticContext = Record<string, unknown>

/**
 * 标准化错误载荷。
 * 所有对外暴露或写入诊断系统的错误都会被归一到这个结构。
 */
export interface CerebroErrorPayload {
  code: string
  level: Exclude<LogLevel, 'debug'>
  message: string
  module: string
  phase?: LifecyclePhase | 'runtime'
  action?: string
  cause?: unknown
  context?: DiagnosticContext
  fallbackApplied?: boolean
  fallbackTarget?: string
  recovered?: boolean
  recoveredBy?: string | null
  recoveryReason?: string | null
  suggestion?: string
  timestamp: number
}

/**
 * 普通诊断事件记录。
 * 与错误分开存储，用于描述重要但非失败类的运行节点。
 */
export interface DiagnosticRecord {
  timestamp: number
  level: LogLevel
  module: string
  event: string
  message: string
  code?: string
  phase?: LifecyclePhase | 'runtime'
  context?: DiagnosticContext
}

/**
 * 结构化降级/回退摘要记录。
 * 用于在 diagnostics 中集中观察最近发生的 feature-disabled、unsupported、degraded 与 fallback。
 */
export interface DiagnosticDegradationRecord {
  timestamp: number
  module: string
  target: string
  kind: 'feature-disabled' | 'unsupported' | 'degraded' | 'fallback'
  backend: RenderBackendState
  reason: string
  phase?: LifecyclePhase | 'runtime'
  context?: DiagnosticContext
}

/**
 * 当前视口诊断状态。
 */
export interface ViewportDiagnosticsState {
  width: number
  height: number
  pixelRatio: number
}

/**
 * 渲染能力摘要。
 * 同时描述业务侧请求的后端策略、实际解析结果与探测到的环境能力。
 */
export interface CapabilitySummary {
  /**
   * 业务侧请求的后端策略。
   */
  requestedBackend: RenderBackendStrategy
  /**
   * 当前实际使用中的后端；未初始化或已释放时为 `unknown`。
   */
  resolvedBackend: RenderBackendState
  /**
   * 当前后端解析模式。
   */
  selectionMode: RenderBackendSelectionMode | null
  /**
   * 当前后端解析原因。
   */
  selectionReason: RenderBackendSelectionReason | null
  /**
   * 当前环境是否具备基础 WebGL 能力。
   */
  webgl: boolean | null
  /**
   * 当前环境是否具备 WebGPU 能力探测结果。
   */
  webgpu: boolean | null
  /**
   * 当前环境或运行中渲染器是否支持 WebGL2。
   */
  webgl2: boolean | null
  /**
   * 当前是否启用了抗锯齿请求。
   */
  antialias: boolean | null
  /**
   * 当前后端实际使用的精度等级。
   */
  precision: string | null
  /**
   * 当前后端选择是否发生了自动降级。
   */
  fallbackApplied: boolean
  /**
   * 自动降级或不可用时记录原因；未发生时为 `null`。
   */
  fallbackReason: string | null
}

/**
 * 当前 feature 配置摘要。
 * 用于诊断视角观察已启用的最小 feature 门控骨架。
 */
export type FeatureConfigSummary = FeatureConfig

/**
 * 资源加载统计摘要。
 */
export interface ResourceLoadSummary {
  started: number
  succeeded: number
  failed: number
  lastResourceUrl: string | null
  lastFailureCode: string | null
}

/**
 * 运行环境摘要。
 */
export interface EnvironmentSummary {
  language: string | null
  platform: string | null
  userAgent: string | null
}

/**
 * 场景摘要。
 * 用于从诊断视角观察当前已接入场景的核心结构信息。
 */
export interface SceneDiagnosticsSummary {
  rootChildren: number
  totalObjects: number
  loadedModelCount: number
  loadedModelNames: string[]
}

/**
 * 诊断系统观察到的运行时状态。
 */
export interface DiagnosticsRuntimeState {
  engineState: EngineRuntimeState
  rendererInitialized: boolean
  viewport: ViewportDiagnosticsState | null
}

/**
 * 渲染器状态写入诊断系统时使用的输入结构。
 */
export interface RendererDiagnosticsStateInput {
  backend: RenderBackendState
  capabilities: CapabilitySummary
  features: string[]
  initialized: boolean
}

/**
 * 对外暴露的完整诊断快照。
 * 适合上报、问题排查或在业务侧展示运行状态。
 */
export interface DiagnosticsSnapshot {
  sdkVersion: string
  backend: RenderBackendState
  features: string[]
  capabilities: CapabilitySummary
  featureConfig: FeatureConfigSummary
  resources: ResourceLoadSummary
  environment: EnvironmentSummary
  scene: SceneDiagnosticsSummary
  runtime: DiagnosticsRuntimeState
  recentDegradations: DiagnosticDegradationRecord[]
  recentEvents: DiagnosticRecord[]
  recentErrors: CerebroErrorPayload[]
}

/**
 * 公开诊断门面。
 * 业务侧可以通过它获取一份只读快照，而不需要感知内部模块结构。
 */
export interface DiagnosticsFacade {
  getSnapshot(): DiagnosticsSnapshot
}
