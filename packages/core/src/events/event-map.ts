import type { Box3, Vector3 } from 'three'
import type { LogLevel } from '../diagnostics/types'

export interface ModelBoundsPayload {
  box: Box3
  center: Vector3
  size: Vector3
  maxDim: number
}

export interface ModelLoadStartPayload {
  url: string
  itemsLoaded: number
  itemsTotal: number
}

export interface ModelLoadProgressPayload extends ModelLoadStartPayload {
  progress: number
}

export interface ModelLoadErrorPayload {
  url: string
  error?: unknown
}

export interface DiagnosticEventPayload {
  level: LogLevel
  module: string
  message: string
  code?: string
  context?: Record<string, unknown>
}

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
