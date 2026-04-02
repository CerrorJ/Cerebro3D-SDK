import type { LogLevel } from '../diagnostics/types'

export interface RendererConfig {
  antialias: boolean
  pixelRatio: number | 'auto'
  clearColor: number
}

export interface CameraConfig {
  fov: number
  near: number
  far: number
  position: [number, number, number]
}

export interface ControlsConfig {
  enabled: boolean
  enableDamping: boolean
  dampingFactor: number
  screenSpacePanning: boolean
}

export interface DiagnosticsConfig {
  enabled: boolean
  logLevel: LogLevel
  maxStoredEvents: number
  maxStoredErrors: number
}

export interface EngineConfig {
  dracoPath: string
  renderer: RendererConfig
  camera: CameraConfig
  controls: ControlsConfig
  diagnostics: DiagnosticsConfig
}

export interface EngineOptions {
  dracoPath?: string
  renderer?: Partial<RendererConfig>
  camera?: Partial<CameraConfig>
  controls?: Partial<ControlsConfig>
  diagnostics?: Partial<DiagnosticsConfig>
}
