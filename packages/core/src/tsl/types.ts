import type { RenderBackendState } from '../render/types'
import type { NodeMaterial } from 'three/webgpu'

export type TSLGraphBackend = 'webgpu'

export type TSLGraphStatus = 'idle' | 'activating' | 'active' | 'failed'

export type TSLGraphNodeKind = 'input' | 'operator' | 'material' | 'output'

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

export interface TSLGraphNodeDefinition {
  id: string
  label?: string | null
  kind: TSLGraphNodeKind
}

export interface TSLGraphNodeSnapshot {
  id: string
  label: string | null
  kind: TSLGraphNodeKind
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

export interface TSLProviderGraphContext {
  backend: TSLGraphBackend
  graphId: string
  graphLabel: string | null
  activation: number
  graphNodes: TSLGraphNodeSnapshot[]
  materialBindings: TSLMaterialBindingSnapshot[]
  runtimeBindings: TSLGraphRuntimeBindingSnapshot[]
}

export interface TSLProviderMaterialOverrideContext extends TSLProviderGraphContext {
  materialBinding: TSLMaterialBindingSnapshot
  materialBindingIndex: number
}

export interface TSLProviderApplyContext extends TSLProviderMaterialOverrideContext {}

export interface TSLProviderDisposeContext extends TSLProviderGraphContext {}

export interface TSLProviderActivationMetrics {
  graphNodeCount?: number | null
  materialBindingCount?: number | null
  runtimeBindingCount?: number | null
  materialOverrideCount?: number | null
  appliedObjectCount?: number | null
  durationMs?: number | null
}

export interface TSLProviderActivationResult {
  status?: 'compiled' | 'applied' | 'skipped' | null
  label?: string | null
  metrics?: TSLProviderActivationMetrics | null
  messages?: string[] | null
}

export interface TSLProvider {
  compileGraph?(
    context: TSLProviderGraphContext
  ): void | TSLProviderActivationResult | Promise<void | TSLProviderActivationResult>
  createMaterialOverride?(
    context: TSLProviderMaterialOverrideContext
  ): void | Promise<void>
  /** Transfer a fresh node-material template to the provider for this activation. */
  createNodeMaterialOverride?(
    context: TSLProviderMaterialOverrideContext
  ): NodeMaterial | Promise<NodeMaterial>
  applyGraphToObject?(context: TSLProviderApplyContext): void | Promise<void>
  disposeGraph?(context: TSLProviderDisposeContext): void | Promise<void>
}

export interface TSLGraphDefinition {
  id: string
  label?: string | null
  backend?: TSLGraphBackend
  provider?: TSLProvider | null
  nodes?: TSLGraphNodeDefinition[] | null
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
  providerAttached: boolean
  status: TSLGraphStatus
  activationCount: number
  lastActivatedAt: number | null
  lastDeactivatedAt: number | null
  lastDurationMs: number | null
  lastErrorMessage: string | null
  graphNodeCount: number
  graphNodes: TSLGraphNodeSnapshot[]
  boundObjectCount: number
  boundObjects: TSLMaterialBindingSnapshot[]
  boundRuntimeBindingCount: number
  boundRuntimeBindings: TSLGraphRuntimeBindingSnapshot[]
  lastActivationResult: TSLProviderActivationResultSnapshot | null
}

export interface TSLProviderActivationMetricsSnapshot {
  graphNodeCount: number | null
  materialBindingCount: number | null
  runtimeBindingCount: number | null
  materialOverrideCount: number | null
  appliedObjectCount: number | null
  durationMs: number | null
}

export interface TSLProviderActivationResultSnapshot {
  status: 'compiled' | 'applied' | 'skipped'
  label: string | null
  metrics: TSLProviderActivationMetricsSnapshot
  messages: string[]
  activation: number
  backend: TSLGraphBackend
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
