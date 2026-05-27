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

export type WebGPUPostFXPipelineBlendMode = 'replace' | 'alpha' | 'additive'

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

export interface WebGPUPostFXPipelineProviderDescriptorDefinition {
  label?: string | null
  shaderCode?: string | null
  entryPoint?: string | null
  workgroups?: readonly [number, number, number] | null
  colorFormat?: string | null
  depthFormat?: string | null
  blendMode?: WebGPUPostFXPipelineBlendMode | null
}

export interface WebGPUPostFXPipelineProviderDescriptorSnapshot {
  label: string | null
  shaderCode: string | null
  entryPoint: string | null
  workgroups: [number, number, number] | null
  colorFormat: string | null
  depthFormat: string | null
  blendMode: WebGPUPostFXPipelineBlendMode | null
}

export interface WebGPUPostFXPipelineDefinition {
  id: string
  label?: string | null
  kind: WebGPUPostFXPipelineKind
  stage?: WebGPUPostFXPipelineStage
  providerDescriptor?: WebGPUPostFXPipelineProviderDescriptorDefinition | null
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
  providerDescriptor: WebGPUPostFXPipelineProviderDescriptorSnapshot | null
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

export interface WebGPUPostFXProviderPipelineContext {
  backend: WebGPUPostFXBackend
  effectId: string
  effectLabel: string | null
  enableCount: number
  pipeline: WebGPUPostFXEffectPipelineBindingSnapshot
  pipelineBindings: WebGPUPostFXEffectPipelineBindingSnapshot[]
  postProcessingBindings: WebGPUPostFXEffectPostProcessingBindingSnapshot[]
}

export interface WebGPUPostFXProviderEffectContext {
  backend: WebGPUPostFXBackend
  effectId: string
  effectLabel: string | null
  enableCount: number
  pipelineBindings: WebGPUPostFXEffectPipelineBindingSnapshot[]
  postProcessingBindings: WebGPUPostFXEffectPostProcessingBindingSnapshot[]
}

export interface WebGPUPostFXProviderApplyMetrics {
  pipelineCount?: number | null
  postProcessingBindingCount?: number | null
  computePipelineCount?: number | null
  renderPipelineCount?: number | null
  createdPipelineCount?: number | null
  reusedPipelineCount?: number | null
  submittedCommandBufferCount?: number | null
  gpuErrorCount?: number | null
  durationMs?: number | null
}

export interface WebGPUPostFXProviderApplyResult {
  status?: 'applied' | 'deferred' | 'skipped' | null
  label?: string | null
  metrics?: WebGPUPostFXProviderApplyMetrics | null
  messages?: string[] | null
}

export interface WebGPUPostFXProvider {
  createPipeline?(
    context: WebGPUPostFXProviderPipelineContext
  ): void | Promise<void>
  acquirePipeline?(
    context: WebGPUPostFXProviderPipelineContext
  ): void | Promise<void>
  applyEffect?(
    context: WebGPUPostFXProviderEffectContext
  ): void | WebGPUPostFXProviderApplyResult | Promise<void | WebGPUPostFXProviderApplyResult>
  releasePipeline?(
    context: WebGPUPostFXProviderPipelineContext
  ): void | Promise<void>
  disposePipeline?(
    context: WebGPUPostFXProviderPipelineContext
  ): void | Promise<void>
}

export interface WebGPUPostFXPipelineSnapshot {
  id: string
  label: string | null
  kind: WebGPUPostFXPipelineKind
  stage: WebGPUPostFXPipelineStage
  providerDescriptor: WebGPUPostFXPipelineProviderDescriptorSnapshot | null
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
  provider?: WebGPUPostFXProvider | null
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
  providerAttached: boolean
  boundPipelineCount: number
  boundPipelines: WebGPUPostFXEffectPipelineBindingSnapshot[]
  boundPostProcessingCount: number
  boundPostProcessingBindings: WebGPUPostFXEffectPostProcessingBindingSnapshot[]
  lastApplyResult: WebGPUPostFXProviderApplyResultSnapshot | null
}

export interface WebGPUPostFXProviderApplyMetricsSnapshot {
  pipelineCount: number | null
  postProcessingBindingCount: number | null
  computePipelineCount: number | null
  renderPipelineCount: number | null
  createdPipelineCount: number | null
  reusedPipelineCount: number | null
  submittedCommandBufferCount: number | null
  gpuErrorCount: number | null
  durationMs: number | null
}

export interface WebGPUPostFXProviderApplyResultSnapshot {
  status: 'applied' | 'deferred' | 'skipped'
  label: string | null
  metrics: WebGPUPostFXProviderApplyMetricsSnapshot
  messages: string[]
  enableCount: number
  backend: WebGPUPostFXBackend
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
