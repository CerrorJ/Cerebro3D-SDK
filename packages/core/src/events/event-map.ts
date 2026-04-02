import type { Box3, Vector3 } from 'three'
import type { DiagnosticContext, LogLevel } from '../diagnostics/types'

/**
 * 模型包围盒计算结果。
 */
export interface ModelBoundsPayload {
  box: Box3
  center: Vector3
  size: Vector3
  maxDim: number
}

/**
 * 模型加载开始事件载荷。
 */
export interface ModelLoadStartPayload {
  url: string
  itemsLoaded: number
  itemsTotal: number
}

/**
 * 模型加载进度事件载荷。
 */
export interface ModelLoadProgressPayload extends ModelLoadStartPayload {
  progress: number
}

/**
 * 模型加载失败事件载荷。
 */
export interface ModelLoadErrorPayload {
  url: string
  error?: unknown
}

/**
 * 诊断事件总线载荷。
 */
export interface DiagnosticEventPayload {
  level: LogLevel
  module: string
  message: string
  code?: string
  context?: DiagnosticContext
}

/**
 * Core 对外事件映射表。
 * 每个键对应一个事件名，元组参数表示监听器收到的参数列表。
 */
export interface EngineEventMap {
  resize: [width: number, height: number]
  beforeRender: []
  afterRender: []
  modelBoundsCalculated: [payload: ModelBoundsPayload]
  modelLoadStart: [payload: ModelLoadStartPayload]
  modelLoadProgress: [payload: ModelLoadProgressPayload]
  modelLoadError: [payload: ModelLoadErrorPayload]
  diagnostic: [payload: DiagnosticEventPayload]
}
