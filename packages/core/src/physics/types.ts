import type { RenderBackendState, RenderFeatureSupportState } from '../render/types'

export type PhysicsWorldStatus = 'idle' | 'starting' | 'active' | 'failed'

export type PhysicsBodyType = 'static' | 'dynamic' | 'kinematic'

export type PhysicsBackendKind = 'rigid-body' | 'soft-body' | 'constraint-solver'

export interface PhysicsBackendLifecycleContext {
  activeBackend: RenderBackendState
  worldId: string
  startCount: number
  backendId: string
  alias: string | null
  required: boolean
  registeredBodyCount: number
}

export interface PhysicsProviderWorldContext {
  activeBackend: RenderBackendState
  worldId: string
  startCount: number
  backend: PhysicsWorldBackendBindingSnapshot
  registeredBodyCount: number
  runtimeBindings: PhysicsBodyRuntimeBindingSnapshot[]
}

export interface PhysicsProviderBodyContext {
  activeBackend: RenderBackendState
  worldId: string
  startCount: number
  backend: PhysicsWorldBackendBindingSnapshot
  body: PhysicsBodyRuntimeBindingSnapshot
}

export interface PhysicsProviderStepContext {
  activeBackend: RenderBackendState
  worldId: string
  startCount: number
  stepCount: number
  deltaSeconds: number
  backend: PhysicsWorldBackendBindingSnapshot
  runtimeBindings: PhysicsBodyRuntimeBindingSnapshot[]
}

export interface PhysicsProvider {
  createWorld?(context: PhysicsProviderWorldContext): void | Promise<void>
  destroyWorld?(context: PhysicsProviderWorldContext): void | Promise<void>
  createBody?(context: PhysicsProviderBodyContext): void | Promise<void>
  syncBodyFromObject?(context: PhysicsProviderBodyContext): void | Promise<void>
  step?(context: PhysicsProviderStepContext): void | Promise<void>
  disposeBody?(context: PhysicsProviderBodyContext): void | Promise<void>
}

export interface PhysicsBackendDefinition {
  id: string
  label?: string | null
  kind: PhysicsBackendKind
  provider?: PhysicsProvider | null
  acquire?(context: PhysicsBackendLifecycleContext): void | Promise<void>
  release?(context: PhysicsBackendLifecycleContext): void | Promise<void>
}

export interface PhysicsWorldBackendBindingDefinition {
  backendId: string
  alias?: string | null
  required?: boolean
}

export interface PhysicsWorldBackendBindingSnapshot {
  backendId: string
  backendLabel: string | null
  backendKind: PhysicsBackendKind | null
  alias: string | null
  required: boolean
}

export interface PhysicsBackendSnapshot {
  id: string
  label: string | null
  kind: PhysicsBackendKind
  providerAttached: boolean
  activeBindingCount: number
  ownerWorldIds: string[]
  lastAcquiredAt: number | null
  lastReleasedAt: number | null
  lastErrorMessage: string | null
}

export interface PhysicsBodySnapshot {
  id: string
  worldId: string
  objectId: string
  objectName: string | null
  bodyType: PhysicsBodyType
  mass: number | null
  active: boolean
  runtimeBindingActive: boolean
  resolvedObjectName: string | null
  transform: PhysicsBodyTransformSnapshot | null
}

export interface PhysicsBodyTransformSnapshot {
  position: [number, number, number]
  rotation: [number, number, number]
  scale: [number, number, number]
}

export interface PhysicsBodyRuntimeBindingSnapshot {
  bodyId: string
  objectId: string
  objectName: string | null
  resolvedObjectName: string | null
  bodyType: PhysicsBodyType
  mass: number | null
  transform: PhysicsBodyTransformSnapshot
}

export interface PhysicsBodyRuntimeBindingContext {
  activeBackend: RenderBackendState
  worldId: string
  startCount: number
  stepCount: number
  bodyId: string
  objectId: string
  objectName: string | null
  resolvedObjectName: string | null
  bodyType: PhysicsBodyType
  mass: number | null
  transform: PhysicsBodyTransformSnapshot
}

export interface PhysicsWorldStartContext {
  activeBackend: RenderBackendState
  worldId: string
  startCount: number
  registeredBodyCount: number
  backendBindings: PhysicsWorldBackendBindingSnapshot[]
  bodies: PhysicsBodySnapshot[]
  runtimeBindings: PhysicsBodyRuntimeBindingSnapshot[]
}

export interface PhysicsWorldStepContext {
  activeBackend: RenderBackendState
  worldId: string
  stepCount: number
  deltaSeconds: number
  bodyCount: number
  backendBindings: PhysicsWorldBackendBindingSnapshot[]
  bodies: PhysicsBodySnapshot[]
  runtimeBindings: PhysicsBodyRuntimeBindingSnapshot[]
}

export interface PhysicsWorldStopContext {
  activeBackend: RenderBackendState
  worldId: string
  startCount: number
  stepCount: number
  backendBindings: PhysicsWorldBackendBindingSnapshot[]
  bodies: PhysicsBodySnapshot[]
  runtimeBindings: PhysicsBodyRuntimeBindingSnapshot[]
}

export interface PhysicsWorldDefinition {
  id: string
  label?: string | null
  backendBindings?: PhysicsWorldBackendBindingDefinition[]
  start?(context: PhysicsWorldStartContext): void | Promise<void>
  step?(context: PhysicsWorldStepContext): void | Promise<void>
  stop?(context: PhysicsWorldStopContext): void | Promise<void>
}

export interface PhysicsBodyDefinition {
  id: string
  worldId: string
  objectId: string
  objectName?: string | null
  bodyType: PhysicsBodyType
  mass?: number
  coordinate?(context: PhysicsBodyRuntimeBindingContext): void | Promise<void>
  decoordinate?(context: PhysicsBodyRuntimeBindingContext): void | Promise<void>
}

export interface PhysicsWorldSnapshot {
  id: string
  label: string | null
  status: PhysicsWorldStatus
  startCount: number
  stepCount: number
  registeredBodyCount: number
  activeBodyCount: number
  lastStartedAt: number | null
  lastStoppedAt: number | null
  lastSteppedAt: number | null
  lastDurationMs: number | null
  lastStepDeltaSeconds: number | null
  lastErrorMessage: string | null
  boundBackendCount: number
  boundBackends: PhysicsWorldBackendBindingSnapshot[]
  boundRuntimeBindingCount: number
  boundRuntimeBindings: PhysicsBodyRuntimeBindingSnapshot[]
}

export interface PhysicsState {
  activeBackend: RenderBackendState
  support: RenderFeatureSupportState
  physicsSupported: boolean
  registeredBackendCount: number
  registeredWorldCount: number
  registeredBodyCount: number
  activeWorldId: string | null
  activeBindingCount: number
  activeRuntimeBindingCount: number
  backends: PhysicsBackendSnapshot[]
  worlds: PhysicsWorldSnapshot[]
  bodies: PhysicsBodySnapshot[]
}
