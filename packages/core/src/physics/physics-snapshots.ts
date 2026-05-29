import type { RenderBackendState, RenderFeatureSupportState } from '../render/types'
import type {
  PhysicsBodyActivationDefinition,
  PhysicsBodyActivationSnapshot,
  PhysicsBodyFilterDefinition,
  PhysicsBodyFilterSnapshot,
  PhysicsBodyMaterialDefinition,
  PhysicsBodyMaterialSnapshot,
  PhysicsBodyShapeDefinition,
  PhysicsBodyShapeSnapshot,
  PhysicsBodyTransformSnapshot,
  PhysicsWorldSimulationDefinition,
  PhysicsWorldSimulationSnapshot,
} from './types'

const DEFAULT_PHYSICS_WORLD_SIMULATION: PhysicsWorldSimulationSnapshot = {
  gravity: [0, -9.81, 0],
  fixedTimeStepSeconds: null,
  maxSubSteps: null,
}

export interface PhysicsTransformSource {
  position: { x: number; y: number; z: number }
  rotation: { x: number; y: number; z: number }
  scale: { x: number; y: number; z: number }
}

export function createPhysicsSupportState(
  activeBackend: RenderBackendState,
  featureEnabled: boolean
): RenderFeatureSupportState {
  if (!featureEnabled) {
    return {
      activeBackend,
      mode: 'unsupported',
      reason: 'PhysicsManager is disabled by config.features.physics.enabled.',
    }
  }

  return {
    activeBackend,
    mode: 'native',
    reason: null,
  }
}

export function toWorldSimulationSnapshot(
  simulation: PhysicsWorldSimulationDefinition | null
): PhysicsWorldSimulationSnapshot {
  return {
    gravity: [
      simulation?.gravity?.[0] ?? DEFAULT_PHYSICS_WORLD_SIMULATION.gravity[0],
      simulation?.gravity?.[1] ?? DEFAULT_PHYSICS_WORLD_SIMULATION.gravity[1],
      simulation?.gravity?.[2] ?? DEFAULT_PHYSICS_WORLD_SIMULATION.gravity[2],
    ],
    fixedTimeStepSeconds:
      simulation?.fixedTimeStepSeconds ?? DEFAULT_PHYSICS_WORLD_SIMULATION.fixedTimeStepSeconds,
    maxSubSteps: simulation?.maxSubSteps ?? DEFAULT_PHYSICS_WORLD_SIMULATION.maxSubSteps,
  }
}

export function toBodyShapeSnapshot(
  shape: PhysicsBodyShapeDefinition | null
): PhysicsBodyShapeSnapshot | null {
  if (!shape) {
    return null
  }

  if (shape.kind === 'box') {
    return {
      kind: 'box',
      size: [...shape.size],
    }
  }

  if (shape.kind === 'sphere') {
    return {
      kind: 'sphere',
      radius: shape.radius,
    }
  }

  return {
    kind: 'capsule',
    radius: shape.radius,
    height: shape.height,
  }
}

export function toBodyMaterialSnapshot(
  material: PhysicsBodyMaterialDefinition | null
): PhysicsBodyMaterialSnapshot | null {
  if (!material) {
    return null
  }

  return {
    friction: material.friction ?? null,
    restitution: material.restitution ?? null,
    density: material.density ?? null,
  }
}

export function toBodyFilterSnapshot(
  filter: PhysicsBodyFilterDefinition | null
): PhysicsBodyFilterSnapshot | null {
  if (!filter) {
    return null
  }

  return {
    collisionMemberships: toBodyFilterGroupSnapshot(filter.collisionMemberships),
    collisionFilters: toBodyFilterGroupSnapshot(filter.collisionFilters),
    solverMemberships: toBodyFilterGroupSnapshot(filter.solverMemberships),
    solverFilters: toBodyFilterGroupSnapshot(filter.solverFilters),
  }
}

export function toBodyActivationSnapshot(
  activation: PhysicsBodyActivationDefinition | null
): PhysicsBodyActivationSnapshot | null {
  if (!activation) {
    return null
  }

  return {
    canSleep: activation.canSleep ?? null,
    startAsleep: activation.startAsleep ?? null,
    ccdEnabled: activation.ccdEnabled ?? null,
  }
}

export function clonePhysicsBodyTransformSnapshot(
  transform: PhysicsBodyTransformSnapshot
): PhysicsBodyTransformSnapshot {
  return {
    position: [...transform.position],
    rotation: [...transform.rotation],
    scale: [...transform.scale],
  }
}

export function toBodyTransformSnapshot(
  object: PhysicsTransformSource
): PhysicsBodyTransformSnapshot {
  return {
    position: [object.position.x, object.position.y, object.position.z],
    rotation: [object.rotation.x, object.rotation.y, object.rotation.z],
    scale: [object.scale.x, object.scale.y, object.scale.z],
  }
}

export function isNullableFiniteNumber(value: number | null): boolean {
  return value === null || Number.isFinite(value)
}

function toBodyFilterGroupSnapshot(groups: number[] | null | undefined): number[] | null {
  return Array.isArray(groups) ? [...groups] : null
}
