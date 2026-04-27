import type { RenderBackendState, RenderFeatureSupportState } from '../render/types'

export type WebGPUPostFXBackend = 'webgpu'

export type WebGPUPostFXEffectStatus = 'idle' | 'enabling' | 'enabled' | 'failed'

export interface WebGPUPostFXEffectEnableContext {
  backend: WebGPUPostFXBackend
  enableCount: number
}

export interface WebGPUPostFXEffectDefinition {
  id: string
  label?: string | null
  backend?: WebGPUPostFXBackend
  enable(context: WebGPUPostFXEffectEnableContext): void | Promise<void>
  disable?(): void | Promise<void>
}

export interface WebGPUPostFXEffectSnapshot {
  id: string
  label: string | null
  backend: WebGPUPostFXBackend
  status: WebGPUPostFXEffectStatus
  enableCount: number
  lastEnabledAt: number | null
  lastDisabledAt: number | null
  lastDurationMs: number | null
  lastErrorMessage: string | null
}

export interface WebGPUPostFXState {
  activeBackend: RenderBackendState
  support: RenderFeatureSupportState
  webgpuPostFXSupported: boolean
  registeredEffectCount: number
  enabledEffectCount: number
  effects: WebGPUPostFXEffectSnapshot[]
}
