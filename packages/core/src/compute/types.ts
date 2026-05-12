import type { RenderBackendState } from '../render/types'

export type ComputeTaskBackend = 'webgpu'

export type ComputeTaskStatus = 'idle' | 'running' | 'completed' | 'failed'

export type ComputeResourceKind = 'storage-buffer' | 'storage-texture'

export type ComputeResourceAccess = 'read' | 'write' | 'read-write'

export type ComputeTaskRuntimeBindingKind = 'buffer-range' | 'texture-region'

export type ComputeTextureExtent = [number, number, number]

export interface ComputeResourceBindingLifecycleContext {
  backend: ComputeTaskBackend
  taskId: string
  attempt: number
  resourceId: string
  access: ComputeResourceAccess
  alias: string | null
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
  status: ComputeTaskStatus
  runCount: number
  lastStartedAt: number | null
  lastCompletedAt: number | null
  lastDurationMs: number | null
  lastErrorMessage: string | null
  boundResourceCount: number
  boundResources: ComputeTaskResourceBindingSnapshot[]
  boundRuntimeBindingCount: number
  boundRuntimeBindings: ComputeTaskRuntimeBindingSnapshot[]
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
