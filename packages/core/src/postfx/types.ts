import type { RenderBackendState, RenderFeatureSupportState } from '../render/types'
import type {
  PostProcessingOutputColorSpace,
  PostProcessingOutputStyle,
  PostProcessingQualityProfile,
  PostProcessingResolutionStrategy,
  PostProcessingToneMapping,
} from '../postprocessing/types'

export type WebGPUPostFXBackend = 'webgpu'

export type WebGPUPostFXEffectStatus = 'idle' | 'enabling' | 'enabled' | 'failed'

export type WebGPUPostFXPipelineKind = 'compute' | 'render'

export type WebGPUPostFXPipelineStage = 'setup' | 'main' | 'composite'

export type WebGPUPostFXPostProcessingBindingKind =
  | 'enabled'
  | 'quality-profile'
  | 'resolution-strategy'
  | 'resolution-scale'
  | 'output-style'
  | 'tone-mapping'
  | 'tone-mapping-exposure'
  | 'output-color-space'

export type WebGPUPostFXPostProcessingBindingValue =
  | boolean
  | number
  | null
  | PostProcessingQualityProfile
  | PostProcessingResolutionStrategy
  | PostProcessingOutputStyle
  | PostProcessingToneMapping
  | PostProcessingOutputColorSpace

export interface WebGPUPostFXPipelineLifecycleContext {
  backend: WebGPUPostFXBackend
  effectId: string
  enableCount: number
  pipelineId: string
  stage: WebGPUPostFXPipelineStage
  alias: string | null
}

export interface WebGPUPostFXPipelineDefinition {
  id: string
  label?: string | null
  kind: WebGPUPostFXPipelineKind
  stage?: WebGPUPostFXPipelineStage
  acquire?(
    context: WebGPUPostFXPipelineLifecycleContext
  ): void | Promise<void>
  release?(
    context: WebGPUPostFXPipelineLifecycleContext
  ): void | Promise<void>
}

export interface WebGPUPostFXEffectPipelineBindingDefinition {
  pipelineId: string
  stage?: WebGPUPostFXPipelineStage
  alias?: string | null
}

export interface WebGPUPostFXEffectPipelineBindingSnapshot {
  pipelineId: string
  pipelineLabel: string | null
  pipelineKind: WebGPUPostFXPipelineKind | null
  stage: WebGPUPostFXPipelineStage
  alias: string | null
}

export interface WebGPUPostFXEffectPostProcessingBindingDefinition {
  id: string
  kind: WebGPUPostFXPostProcessingBindingKind
  alias?: string | null
  value: WebGPUPostFXPostProcessingBindingValue
}

export interface WebGPUPostFXEffectPostProcessingBindingSnapshot {
  id: string
  kind: WebGPUPostFXPostProcessingBindingKind
  alias: string | null
  value: WebGPUPostFXPostProcessingBindingValue
  previousValue: WebGPUPostFXPostProcessingBindingValue
}

export interface WebGPUPostFXPipelineSnapshot {
  id: string
  label: string | null
  kind: WebGPUPostFXPipelineKind
  stage: WebGPUPostFXPipelineStage
  activeBindingCount: number
  ownerEffectIds: string[]
  lastAcquiredAt: number | null
  lastReleasedAt: number | null
  lastErrorMessage: string | null
}

export interface WebGPUPostFXEffectEnableContext {
  backend: WebGPUPostFXBackend
  enableCount: number
  pipelineBindings: WebGPUPostFXEffectPipelineBindingSnapshot[]
  postProcessingBindings: WebGPUPostFXEffectPostProcessingBindingSnapshot[]
}

export interface WebGPUPostFXEffectDisableContext {
  backend: WebGPUPostFXBackend
  enableCount: number
  pipelineBindings: WebGPUPostFXEffectPipelineBindingSnapshot[]
  postProcessingBindings: WebGPUPostFXEffectPostProcessingBindingSnapshot[]
}

export interface WebGPUPostFXEffectDefinition {
  id: string
  label?: string | null
  backend?: WebGPUPostFXBackend
  pipelineBindings?: WebGPUPostFXEffectPipelineBindingDefinition[]
  postProcessingBindings?: WebGPUPostFXEffectPostProcessingBindingDefinition[]
  enable(context: WebGPUPostFXEffectEnableContext): void | Promise<void>
  disable?(context: WebGPUPostFXEffectDisableContext): void | Promise<void>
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
  boundPipelineCount: number
  boundPipelines: WebGPUPostFXEffectPipelineBindingSnapshot[]
  boundPostProcessingCount: number
  boundPostProcessingBindings: WebGPUPostFXEffectPostProcessingBindingSnapshot[]
}

export interface WebGPUPostFXState {
  activeBackend: RenderBackendState
  support: RenderFeatureSupportState
  webgpuPostFXSupported: boolean
  registeredPipelineCount: number
  registeredEffectCount: number
  enabledEffectCount: number
  activeBindingCount: number
  activePostProcessingBindingCount: number
  pipelines: WebGPUPostFXPipelineSnapshot[]
  effects: WebGPUPostFXEffectSnapshot[]
}
