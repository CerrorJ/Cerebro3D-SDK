import type { LifecyclePhase } from '../lifecycle/types'

export type LogLevel = 'debug' | 'info' | 'warn' | 'error' | 'fatal'

export interface CerebroErrorPayload {
  code: string
  level: Exclude<LogLevel, 'debug'>
  message: string
  module: string
  phase?: LifecyclePhase | 'runtime'
  action?: string
  cause?: unknown
  context?: Record<string, unknown>
  fallbackApplied?: boolean
  fallbackTarget?: string
  suggestion?: string
  timestamp: number
}

export interface DiagnosticRecord {
  timestamp: number
  level: LogLevel
  module: string
  event: string
  message: string
  code?: string
  phase?: LifecyclePhase | 'runtime'
  context?: Record<string, unknown>
}

export interface DiagnosticsSnapshot {
  backend: 'webgl'
  features: string[]
  recentEvents: DiagnosticRecord[]
  recentErrors: CerebroErrorPayload[]
}
