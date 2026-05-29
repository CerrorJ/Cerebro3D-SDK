import type {
  PhysicsBackendDefinition,
  PhysicsBodyActivationDefinition,
  PhysicsBodyDefinition,
  PhysicsBodyFilterDefinition,
  PhysicsBodyMaterialDefinition,
  PhysicsBodyProviderStateSnapshot,
  PhysicsBodyRuntimeBindingSnapshot,
  PhysicsBodyShapeDefinition,
  PhysicsBodyType,
  PhysicsContactEventSnapshot,
  PhysicsDebugLineSnapshot,
  PhysicsProvider,
  PhysicsStepMetricsSnapshot,
  PhysicsWorldBackendBindingDefinition,
  PhysicsWorldBackendBindingSnapshot,
  PhysicsWorldDefinition,
  PhysicsWorldSimulationDefinition,
  PhysicsWorldStatus,
} from './types'

export interface InternalPhysicsBackendEntry {
  id: string
  label: string | null
  kind: PhysicsBackendDefinition['kind']
  provider: PhysicsProvider | null
  acquire: PhysicsBackendDefinition['acquire']
  release: PhysicsBackendDefinition['release']
  lastAcquiredAt: number | null
  lastReleasedAt: number | null
  lastErrorMessage: string | null
}

export interface InternalPhysicsWorldEntry {
  id: string
  label: string | null
  simulation: PhysicsWorldSimulationDefinition | null
  backendBindings: PhysicsWorldBackendBindingDefinition[]
  start: PhysicsWorldDefinition['start']
  step: PhysicsWorldDefinition['step']
  stop: PhysicsWorldDefinition['stop']
  status: PhysicsWorldStatus
  startCount: number
  stepCount: number
  lastStartedAt: number | null
  lastStoppedAt: number | null
  lastSteppedAt: number | null
  lastDurationMs: number | null
  lastStepDeltaSeconds: number | null
  lastErrorMessage: string | null
  boundBackends: PhysicsWorldBackendBindingSnapshot[]
  boundRuntimeBindings: PhysicsBodyRuntimeBindingSnapshot[]
  recentContacts: PhysicsContactEventSnapshot[]
  recentDebugLines: PhysicsDebugLineSnapshot[]
  recentStepMetrics: PhysicsStepMetricsSnapshot | null
}

export interface InternalPhysicsBodyEntry {
  id: string
  worldId: string
  objectId: string
  objectName: string | null
  bodyType: PhysicsBodyType
  mass: number | null
  shape: PhysicsBodyShapeDefinition | null
  material: PhysicsBodyMaterialDefinition | null
  filter: PhysicsBodyFilterDefinition | null
  activation: PhysicsBodyActivationDefinition | null
  coordinate: PhysicsBodyDefinition['coordinate']
  decoordinate: PhysicsBodyDefinition['decoordinate']
  boundRuntimeBinding: PhysicsBodyRuntimeBindingSnapshot | null
  providerState: PhysicsBodyProviderStateSnapshot | null
}

export interface InternalActiveBackendClaim {
  worldId: string
}

export interface ResolvedPhysicsBackendBinding {
  backend: InternalPhysicsBackendEntry
  snapshot: PhysicsWorldBackendBindingSnapshot
}

export interface ResolvedPhysicsBodyRuntimeBinding {
  body: InternalPhysicsBodyEntry
  snapshot: PhysicsBodyRuntimeBindingSnapshot
}

export interface PhysicsRuntimeObject {
  name: string
  position: { x: number; y: number; z: number }
  rotation: { x: number; y: number; z: number }
  scale: { x: number; y: number; z: number }
}

export interface PhysicsRuntimeObjectResolver {
  findById(objectId: string): PhysicsRuntimeObject | null
  findByName(objectName: string): PhysicsRuntimeObject | null
}

export interface PhysicsManagerOptions {
  featureEnabled?: boolean
  objectResolver?: PhysicsRuntimeObjectResolver
}
