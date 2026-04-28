import type { RenderBackendState } from '../render/types'

export type TSLGraphBackend = 'webgpu'

export type TSLGraphStatus = 'idle' | 'activating' | 'active' | 'failed'

export interface TSLObjectTransformSnapshot {
  position: [number, number, number]
  rotation: [number, number, number]
  scale: [number, number, number]
}

export interface TSLMaterialBindingDefinition {
  objectId?: string
  objectName?: string
  color?: string | number
  wireframe?: boolean
}

export interface TSLMaterialBindingSnapshot {
  objectId: string
  objectName: string | null
  resolvedObjectName: string | null
  transform: TSLObjectTransformSnapshot
}

export interface TSLGraphRuntimeBindingDefinition {
  id: string
  objectId?: string
  objectName?: string
  alias?: string | null
}

export interface TSLGraphRuntimeBindingSnapshot {
  id: string
  objectId: string
  objectName: string | null
  resolvedObjectName: string | null
  alias: string | null
  transform: TSLObjectTransformSnapshot
}

export interface TSLGraphActivationContext {
  backend: TSLGraphBackend
  activation: number
  materialBindings: TSLMaterialBindingSnapshot[]
  runtimeBindings: TSLGraphRuntimeBindingSnapshot[]
}

export interface TSLGraphRuntimeBindingContext {
  backend: TSLGraphBackend
  activation: number
  runtimeBindings: TSLGraphRuntimeBindingSnapshot[]
}

export interface TSLGraphDeactivationContext {
  backend: TSLGraphBackend
  activation: number
  materialBindings: TSLMaterialBindingSnapshot[]
  runtimeBindings: TSLGraphRuntimeBindingSnapshot[]
}

export interface TSLGraphDefinition {
  id: string
  label?: string | null
  backend?: TSLGraphBackend
  materialBindings?: TSLMaterialBindingDefinition[]
  runtimeBindings?: TSLGraphRuntimeBindingDefinition[]
  coordinate?(context: TSLGraphRuntimeBindingContext): void | Promise<void>
  activate(context: TSLGraphActivationContext): void | Promise<void>
  deactivate?(context: TSLGraphDeactivationContext): void | Promise<void>
  decoordinate?(context: TSLGraphRuntimeBindingContext): void | Promise<void>
}

export interface TSLGraphSnapshot {
  id: string
  label: string | null
  backend: TSLGraphBackend
  status: TSLGraphStatus
  activationCount: number
  lastActivatedAt: number | null
  lastDeactivatedAt: number | null
  lastDurationMs: number | null
  lastErrorMessage: string | null
  boundObjectCount: number
  boundObjects: TSLMaterialBindingSnapshot[]
  boundRuntimeBindingCount: number
  boundRuntimeBindings: TSLGraphRuntimeBindingSnapshot[]
}

export interface TSLState {
  activeBackend: RenderBackendState
  tslSupported: boolean
  registeredGraphCount: number
  activeGraphCount: number
  totalBoundObjectCount: number
  activeRuntimeBindingCount: number
  graphs: TSLGraphSnapshot[]
}
