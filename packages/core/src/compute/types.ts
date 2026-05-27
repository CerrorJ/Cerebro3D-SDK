import type { RenderBackendState } from '../render/types'

export type ComputeTaskBackend = 'webgpu'

export type ComputeTaskStatus = 'idle' | 'running' | 'completed' | 'failed'

export type ComputeResourceKind = 'storage-buffer' | 'storage-texture'

export type ComputeResourceAccess = 'read' | 'write' | 'read-write'

export type ComputeTaskRuntimeBindingKind = 'buffer-range' | 'texture-region'

export type ComputeTextureExtent = [number, number, number]

export type ComputeWorkgroupCount = [number, number, number]

export interface ComputeTaskDispatchBindingDefinition {
  runtimeBindingId: string
  group?: number | null
  binding: number
  visibility?: number | null
}

export interface ComputeTaskDispatchBindingSnapshot {
  runtimeBindingId: string
  group: number
  binding: number
  visibility: number | null
}

export interface ComputeTaskDispatchDefinition {
  label?: string | null
  shaderCode: string
  entryPoint?: string | null
  workgroups?: ComputeWorkgroupCount | null
  bindings?: ComputeTaskDispatchBindingDefinition[] | null
}

export interface ComputeTaskDispatchSnapshot {
  label: string | null
  shaderCode: string
  entryPoint: string
  workgroups: ComputeWorkgroupCount
  bindings: ComputeTaskDispatchBindingSnapshot[]
}

export interface ComputeResourceBindingLifecycleContext {
  backend: ComputeTaskBackend
  taskId: string
  attempt: number
  resourceId: string
  access: ComputeResourceAccess
  alias: string | null
}

export interface ComputeProviderResourceContext {
  backend: ComputeTaskBackend
  taskId: string
  attempt: number
  resource: ComputeTaskResourceBindingSnapshot
}

export interface ComputeProviderRuntimeViewContext {
  backend: ComputeTaskBackend
  taskId: string
  attempt: number
  resourceBindings: ComputeTaskResourceBindingSnapshot[]
  runtimeBindings: ComputeTaskRuntimeBindingSnapshot[]
  runtimeBinding: ComputeTaskRuntimeBindingSnapshot
}

export interface ComputeProviderDispatchContext {
  backend: ComputeTaskBackend
  taskId: string
  attempt: number
  dispatch: ComputeTaskDispatchSnapshot | null
  dispatches: ComputeTaskDispatchSnapshot[]
  resourceBindings: ComputeTaskResourceBindingSnapshot[]
  runtimeBindings: ComputeTaskRuntimeBindingSnapshot[]
}

export interface ComputeProviderDispatchMetrics {
  resourceCount?: number | null
  runtimeBindingCount?: number | null
  dispatchCount?: number | null
  bindGroupCount?: number | null
  createdPipelineCount?: number | null
  reusedPipelineCount?: number | null
  createdBindGroupLayoutCount?: number | null
  reusedBindGroupLayoutCount?: number | null
  createdBindGroupCount?: number | null
  reusedBindGroupCount?: number | null
  gpuErrorCount?: number | null
  workgroupCount?: ComputeWorkgroupCount | null
  submittedCommandBufferCount?: number | null
  durationMs?: number | null
}

export interface ComputeProviderDispatchResult {
  status?: 'completed' | 'deferred' | 'skipped' | null
  label?: string | null
  metrics?: ComputeProviderDispatchMetrics | null
  messages?: string[] | null
}

export interface ComputeProvider {
  createResource?(context: ComputeProviderResourceContext): void | Promise<void>
  destroyResource?(context: ComputeProviderResourceContext): void | Promise<void>
  createRuntimeView?(context: ComputeProviderRuntimeViewContext): void | Promise<void>
  disposeRuntimeView?(context: ComputeProviderRuntimeViewContext): void | Promise<void>
  dispatchTask?(
    context: ComputeProviderDispatchContext
  ): void | ComputeProviderDispatchResult | Promise<void | ComputeProviderDispatchResult>
}

export interface ComputeResourceDefinition {
  id: string
  label?: string | null
  kind: ComputeResourceKind
  size?: number | null
  format?: string | null
  bufferAlignment?: number | null
  textureExtent?: ComputeTextureExtent | null
  acquire?(
    context: ComputeResourceBindingLifecycleContext
  ): void | Promise<void>
  release?(
    context: ComputeResourceBindingLifecycleContext
  ): void | Promise<void>
}

export interface ComputeTaskResourceBindingDefinition {
  resourceId: string
  access?: ComputeResourceAccess
  alias?: string | null
}

export interface ComputeTaskResourceBindingSnapshot {
  resourceId: string
  resourceLabel: string | null
  resourceKind: ComputeResourceKind | null
  access: ComputeResourceAccess
  alias: string | null
  size: number | null
  format: string | null
  bufferAlignment: number | null
  textureExtent: ComputeTextureExtent | null
}

export interface ComputeTaskRuntimeBindingDefinition {
  id: string
  kind: ComputeTaskRuntimeBindingKind
  resourceId?: string
  resourceAlias?: string | null
  alias?: string | null
  byteOffset?: number
  byteLength?: number | null
  origin?: [number, number, number]
  size?: [number, number, number]
}

export interface ComputeTaskRuntimeBindingSnapshot {
  id: string
  kind: ComputeTaskRuntimeBindingKind
  resourceId: string
  resourceLabel: string | null
  resourceKind: ComputeResourceKind | null
  access: ComputeResourceAccess
  resourceAlias: string | null
  alias: string | null
  byteOffset: number | null
  byteLength: number | null
  origin: [number, number, number] | null
  size: [number, number, number] | null
  format: string | null
  bufferAlignment: number | null
  textureExtent: ComputeTextureExtent | null
}

export interface ComputeResourceSnapshot {
  id: string
  label: string | null
  kind: ComputeResourceKind
  size: number | null
  format: string | null
  bufferAlignment: number | null
  textureExtent: ComputeTextureExtent | null
  activeBindingCount: number
  ownerTaskIds: string[]
  lastAcquiredAt: number | null
  lastReleasedAt: number | null
  lastErrorMessage: string | null
}

export interface ComputeTaskRunContext {
  backend: ComputeTaskBackend
  attempt: number
  dispatch: ComputeTaskDispatchSnapshot | null
  dispatches: ComputeTaskDispatchSnapshot[]
  resourceBindings: ComputeTaskResourceBindingSnapshot[]
  runtimeBindings: ComputeTaskRuntimeBindingSnapshot[]
}

export interface ComputeTaskRuntimeBindingContext {
  backend: ComputeTaskBackend
  attempt: number
  runtimeBindings: ComputeTaskRuntimeBindingSnapshot[]
}

export interface ComputeTaskDefinition {
  id: string
  label?: string | null
  backend?: ComputeTaskBackend
  provider?: ComputeProvider | null
  dispatch?: ComputeTaskDispatchDefinition | null
  dispatches?: ComputeTaskDispatchDefinition[] | null
  resourceBindings?: ComputeTaskResourceBindingDefinition[]
  runtimeBindings?: ComputeTaskRuntimeBindingDefinition[]
  coordinate?(context: ComputeTaskRuntimeBindingContext): void | Promise<void>
  run(context: ComputeTaskRunContext): void | Promise<void>
  decoordinate?(context: ComputeTaskRuntimeBindingContext): void | Promise<void>
}

export interface ComputeTaskSnapshot {
  id: string
  label: string | null
  backend: ComputeTaskBackend
  providerAttached: boolean
  status: ComputeTaskStatus
  runCount: number
  lastStartedAt: number | null
  lastCompletedAt: number | null
  lastDurationMs: number | null
  lastErrorMessage: string | null
  dispatch: ComputeTaskDispatchSnapshot | null
  dispatches: ComputeTaskDispatchSnapshot[]
  boundResourceCount: number
  boundResources: ComputeTaskResourceBindingSnapshot[]
  boundRuntimeBindingCount: number
  boundRuntimeBindings: ComputeTaskRuntimeBindingSnapshot[]
  lastDispatchResult: ComputeProviderDispatchResultSnapshot | null
}

export interface ComputeProviderDispatchMetricsSnapshot {
  resourceCount: number | null
  runtimeBindingCount: number | null
  dispatchCount: number | null
  bindGroupCount: number | null
  createdPipelineCount: number | null
  reusedPipelineCount: number | null
  createdBindGroupLayoutCount: number | null
  reusedBindGroupLayoutCount: number | null
  createdBindGroupCount: number | null
  reusedBindGroupCount: number | null
  gpuErrorCount: number | null
  workgroupCount: ComputeWorkgroupCount | null
  submittedCommandBufferCount: number | null
  durationMs: number | null
}

export interface ComputeProviderDispatchResultSnapshot {
  status: 'completed' | 'deferred' | 'skipped'
  label: string | null
  metrics: ComputeProviderDispatchMetricsSnapshot
  messages: string[]
  attempt: number
  backend: ComputeTaskBackend
}

export interface ComputeState {
  activeBackend: RenderBackendState
  computeSupported: boolean
  registeredResourceCount: number
  registeredTaskCount: number
  runningTaskCount: number
  activeBindingCount: number
  activeRuntimeBindingCount: number
  resources: ComputeResourceSnapshot[]
  tasks: ComputeTaskSnapshot[]
}
