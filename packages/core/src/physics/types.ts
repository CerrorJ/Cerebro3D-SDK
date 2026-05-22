import type { RenderBackendState, RenderFeatureSupportState } from '../render/types'

export type PhysicsWorldStatus = 'idle' | 'starting' | 'active' | 'failed'

export type PhysicsBodyType = 'static' | 'dynamic' | 'kinematic'

export type PhysicsBodyShapeKind = 'box' | 'sphere' | 'capsule'

export type PhysicsBackendKind = 'rigid-body' | 'soft-body' | 'constraint-solver'

export type PhysicsGravityVector = [number, number, number]

export interface PhysicsWorldSimulationDefinition {
  gravity?: PhysicsGravityVector
  fixedTimeStepSeconds?: number | null
  maxSubSteps?: number | null
}

export interface PhysicsWorldSimulationSnapshot {
  gravity: PhysicsGravityVector
  fixedTimeStepSeconds: number | null
  maxSubSteps: number | null
}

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
  simulation: PhysicsWorldSimulationSnapshot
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
  simulation: PhysicsWorldSimulationSnapshot
  runtimeBindings: PhysicsBodyRuntimeBindingSnapshot[]
}

export interface PhysicsProviderBodyTransformUpdate {
  bodyId: string
  transform: PhysicsBodyTransformSnapshot
}

export type PhysicsProviderContactPhase = 'started' | 'persisted' | 'ended'

export interface PhysicsProviderContactEvent {
  bodyAId: string
  bodyBId: string
  phase?: PhysicsProviderContactPhase
}

export interface PhysicsProviderDebugLine {
  from: [number, number, number]
  to: [number, number, number]
  color?: [number, number, number, number] | null
}

export interface PhysicsProviderBodyState {
  bodyId: string
  sleeping?: boolean | null
  moving?: boolean | null
  ccdEnabled?: boolean | null
  linearVelocity?: [number, number, number] | null
  angularVelocity?: [number, number, number] | null
  material?: PhysicsBodyMaterialSnapshot | null
  filter?: PhysicsBodyFilterSnapshot | null
}

export interface PhysicsProviderStepMetrics {
  totalMs?: number | null
  collisionDetectionMs?: number | null
  broadPhaseMs?: number | null
  narrowPhaseMs?: number | null
  solverMs?: number | null
  ccdMs?: number | null
  islandConstructionMs?: number | null
  userChangesMs?: number | null
}

export interface PhysicsProviderStepResult {
  bodyTransforms?: PhysicsProviderBodyTransformUpdate[]
  bodyStates?: PhysicsProviderBodyState[]
  contacts?: PhysicsProviderContactEvent[]
  debugLines?: PhysicsProviderDebugLine[]
  stepMetrics?: PhysicsProviderStepMetrics | null
}

export interface PhysicsProvider {
  createWorld?(context: PhysicsProviderWorldContext): void | Promise<void>
  destroyWorld?(context: PhysicsProviderWorldContext): void | Promise<void>
  createBody?(context: PhysicsProviderBodyContext): void | Promise<void>
  syncBodyFromObject?(context: PhysicsProviderBodyContext): void | Promise<void>
  step?(
    context: PhysicsProviderStepContext
  ): void | PhysicsProviderStepResult | Promise<void | PhysicsProviderStepResult>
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
  shape: PhysicsBodyShapeSnapshot | null
  material: PhysicsBodyMaterialSnapshot | null
  filter: PhysicsBodyFilterSnapshot | null
  activation?: PhysicsBodyActivationSnapshot | null
  providerState?: PhysicsBodyProviderStateSnapshot | null
  active: boolean
  runtimeBindingActive: boolean
  resolvedObjectName: string | null
  transform: PhysicsBodyTransformSnapshot | null
}

export type PhysicsBodyShapeDefinition =
  | {
      kind: 'box'
      size: [number, number, number]
    }
  | {
      kind: 'sphere'
      radius: number
    }
  | {
      kind: 'capsule'
      radius: number
      height: number
    }

export type PhysicsBodyShapeSnapshot = PhysicsBodyShapeDefinition

export interface PhysicsBodyMaterialDefinition {
  friction?: number | null
  restitution?: number | null
  density?: number | null
}

export interface PhysicsBodyMaterialSnapshot {
  friction: number | null
  restitution: number | null
  density: number | null
}

export interface PhysicsBodyFilterDefinition {
  collisionMemberships?: number[] | null
  collisionFilters?: number[] | null
  solverMemberships?: number[] | null
  solverFilters?: number[] | null
}

export interface PhysicsBodyFilterSnapshot {
  collisionMemberships: number[] | null
  collisionFilters: number[] | null
  solverMemberships: number[] | null
  solverFilters: number[] | null
}

export interface PhysicsBodyActivationDefinition {
  canSleep?: boolean | null
  startAsleep?: boolean | null
  ccdEnabled?: boolean | null
}

export interface PhysicsBodyActivationSnapshot {
  canSleep: boolean | null
  startAsleep: boolean | null
  ccdEnabled: boolean | null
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
  shape: PhysicsBodyShapeSnapshot | null
  material: PhysicsBodyMaterialSnapshot | null
  filter: PhysicsBodyFilterSnapshot | null
  activation?: PhysicsBodyActivationSnapshot | null
  transform: PhysicsBodyTransformSnapshot
}

export interface PhysicsContactEventSnapshot {
  bodyAId: string
  bodyBId: string
  objectAId: string
  objectBId: string
  objectAName: string | null
  objectBName: string | null
  phase: PhysicsProviderContactPhase
  backendId: string
  stepCount: number
}

export interface PhysicsDebugLineSnapshot {
  from: [number, number, number]
  to: [number, number, number]
  color: [number, number, number, number] | null
  backendId: string
  stepCount: number
}

export interface PhysicsBodyProviderStateSnapshot {
  sleeping: boolean | null
  moving: boolean | null
  ccdEnabled: boolean | null
  linearVelocity: [number, number, number] | null
  angularVelocity: [number, number, number] | null
  material: PhysicsBodyMaterialSnapshot | null
  filter: PhysicsBodyFilterSnapshot | null
  backendId: string
  stepCount: number
}

export interface PhysicsStepMetricsSnapshot {
  totalMs: number | null
  collisionDetectionMs: number | null
  broadPhaseMs: number | null
  narrowPhaseMs: number | null
  solverMs: number | null
  ccdMs: number | null
  islandConstructionMs: number | null
  userChangesMs: number | null
  backendId: string
  stepCount: number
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
  shape: PhysicsBodyShapeSnapshot | null
  material: PhysicsBodyMaterialSnapshot | null
  filter: PhysicsBodyFilterSnapshot | null
  activation?: PhysicsBodyActivationSnapshot | null
  transform: PhysicsBodyTransformSnapshot
}

export interface PhysicsWorldStartContext {
  activeBackend: RenderBackendState
  worldId: string
  startCount: number
  registeredBodyCount: number
  simulation: PhysicsWorldSimulationSnapshot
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
  simulation: PhysicsWorldSimulationSnapshot
  backendBindings: PhysicsWorldBackendBindingSnapshot[]
  bodies: PhysicsBodySnapshot[]
  runtimeBindings: PhysicsBodyRuntimeBindingSnapshot[]
}

export interface PhysicsWorldStopContext {
  activeBackend: RenderBackendState
  worldId: string
  startCount: number
  stepCount: number
  simulation: PhysicsWorldSimulationSnapshot
  backendBindings: PhysicsWorldBackendBindingSnapshot[]
  bodies: PhysicsBodySnapshot[]
  runtimeBindings: PhysicsBodyRuntimeBindingSnapshot[]
}

export interface PhysicsWorldDefinition {
  id: string
  label?: string | null
  simulation?: PhysicsWorldSimulationDefinition | null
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
  shape?: PhysicsBodyShapeDefinition | null
  material?: PhysicsBodyMaterialDefinition | null
  filter?: PhysicsBodyFilterDefinition | null
  activation?: PhysicsBodyActivationDefinition | null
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
  simulation: PhysicsWorldSimulationSnapshot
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
  recentContacts: PhysicsContactEventSnapshot[]
  recentDebugLines: PhysicsDebugLineSnapshot[]
  recentStepMetrics: PhysicsStepMetricsSnapshot | null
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
