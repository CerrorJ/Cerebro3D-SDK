import type { LifecyclePhase } from '../lifecycle/types'
import type { EngineRuntimeState } from '../core/types'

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
 * 当前视口诊断状态。
 */
export interface ViewportDiagnosticsState {
  width: number
  height: number
  pixelRatio: number
}

/**
 * 渲染能力摘要。
 */
export interface CapabilitySummary {
  webgl2: boolean | null
  antialias: boolean | null
  precision: string | null
}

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
  backend: 'webgl' | 'unknown'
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
  backend: 'webgl' | 'unknown'
  features: string[]
  capabilities: CapabilitySummary
  resources: ResourceLoadSummary
  environment: EnvironmentSummary
  scene: SceneDiagnosticsSummary
  runtime: DiagnosticsRuntimeState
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
