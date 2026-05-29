import type {
  PhysicsBodyFilterSnapshot,
  PhysicsBodyMaterialSnapshot,
  PhysicsBodyProviderStateSnapshot,
  PhysicsProviderBodyState,
  PhysicsProviderStepMetrics,
  PhysicsStepMetricsSnapshot,
} from './types'
import { isNullableFiniteNumber } from './physics-snapshots'

type InvalidPhysicsProviderResultHandler = (message: string) => never

export function toProviderBodyStateSnapshot(
  state: PhysicsProviderBodyState,
  backendId: string,
  stepCount: number,
  invalid: InvalidPhysicsProviderResultHandler
): PhysicsBodyProviderStateSnapshot {
  return {
    sleeping: toProviderBodyStateBoolean(state.sleeping, 'sleeping', backendId, invalid),
    moving: toProviderBodyStateBoolean(state.moving, 'moving', backendId, invalid),
    ccdEnabled: toProviderBodyStateBoolean(
      state.ccdEnabled,
      'ccdEnabled',
      backendId,
      invalid
    ),
    linearVelocity: toProviderBodyStateVector(
      state.linearVelocity,
      'linearVelocity',
      backendId,
      invalid
    ),
    angularVelocity: toProviderBodyStateVector(
      state.angularVelocity,
      'angularVelocity',
      backendId,
      invalid
    ),
    material: toProviderBodyStateMaterial(state.material, backendId, invalid),
    filter: toProviderBodyStateFilter(state.filter, backendId, invalid),
    backendId,
    stepCount,
  }
}

export function toProviderDebugPoint(
  point: [number, number, number],
  field: 'from' | 'to',
  backendId: string,
  invalid: InvalidPhysicsProviderResultHandler
): [number, number, number] {
  if (
    !Array.isArray(point) ||
    point.length !== 3 ||
    point.some((value) => !Number.isFinite(value))
  ) {
    invalid(
      `Physics provider step result for backend "${backendId}" contains an invalid debug line ${field} point.`
    )
  }

  return [point[0], point[1], point[2]]
}

export function toProviderDebugColor(
  color: [number, number, number, number] | null | undefined,
  backendId: string,
  invalid: InvalidPhysicsProviderResultHandler
): [number, number, number, number] | null {
  if (color === undefined || color === null) {
    return null
  }

  if (
    !Array.isArray(color) ||
    color.length !== 4 ||
    color.some((value) => !Number.isFinite(value) || value < 0 || value > 1)
  ) {
    invalid(
      `Physics provider step result for backend "${backendId}" contains an invalid debug line color.`
    )
  }

  return [color[0], color[1], color[2], color[3]]
}

export function toProviderStepMetricsSnapshot(
  metrics: PhysicsProviderStepMetrics,
  backendId: string,
  stepCount: number,
  invalid: InvalidPhysicsProviderResultHandler
): PhysicsStepMetricsSnapshot {
  return {
    totalMs: toProviderStepMetricValue(metrics, 'totalMs', backendId, invalid),
    collisionDetectionMs: toProviderStepMetricValue(
      metrics,
      'collisionDetectionMs',
      backendId,
      invalid
    ),
    broadPhaseMs: toProviderStepMetricValue(metrics, 'broadPhaseMs', backendId, invalid),
    narrowPhaseMs: toProviderStepMetricValue(metrics, 'narrowPhaseMs', backendId, invalid),
    solverMs: toProviderStepMetricValue(metrics, 'solverMs', backendId, invalid),
    ccdMs: toProviderStepMetricValue(metrics, 'ccdMs', backendId, invalid),
    islandConstructionMs: toProviderStepMetricValue(
      metrics,
      'islandConstructionMs',
      backendId,
      invalid
    ),
    userChangesMs: toProviderStepMetricValue(metrics, 'userChangesMs', backendId, invalid),
    backendId,
    stepCount,
  }
}

function toProviderBodyStateMaterial(
  material: PhysicsProviderBodyState['material'],
  backendId: string,
  invalid: InvalidPhysicsProviderResultHandler
): PhysicsBodyMaterialSnapshot | null {
  if (material === undefined || material === null) {
    return null
  }

  const friction = material.friction ?? null
  const restitution = material.restitution ?? null
  const density = material.density ?? null

  if (
    !isNullableFiniteNumber(friction) ||
    !isNullableFiniteNumber(restitution) ||
    !isNullableFiniteNumber(density)
  ) {
    invalid(
      `Physics provider step result for backend "${backendId}" contains an invalid body state material snapshot.`
    )
  }

  return {
    friction,
    restitution,
    density,
  }
}

function toProviderBodyStateFilter(
  filter: PhysicsProviderBodyState['filter'],
  backendId: string,
  invalid: InvalidPhysicsProviderResultHandler
): PhysicsBodyFilterSnapshot | null {
  if (filter === undefined || filter === null) {
    return null
  }

  return {
    collisionMemberships: toProviderBodyStateFilterGroups(
      filter.collisionMemberships,
      'collisionMemberships',
      backendId,
      invalid
    ),
    collisionFilters: toProviderBodyStateFilterGroups(
      filter.collisionFilters,
      'collisionFilters',
      backendId,
      invalid
    ),
    solverMemberships: toProviderBodyStateFilterGroups(
      filter.solverMemberships,
      'solverMemberships',
      backendId,
      invalid
    ),
    solverFilters: toProviderBodyStateFilterGroups(
      filter.solverFilters,
      'solverFilters',
      backendId,
      invalid
    ),
  }
}

function toProviderBodyStateFilterGroups(
  groups: number[] | null | undefined,
  field: string,
  backendId: string,
  invalid: InvalidPhysicsProviderResultHandler
): number[] | null {
  if (groups === undefined || groups === null) {
    return null
  }

  if (
    !Array.isArray(groups) ||
    groups.some((group) => !Number.isInteger(group) || group < 0 || group > 15)
  ) {
    invalid(
      `Physics provider step result for backend "${backendId}" contains an invalid body state filter ${field} snapshot.`
    )
  }

  return [...groups]
}

function toProviderBodyStateBoolean(
  value: boolean | null | undefined,
  field: string,
  backendId: string,
  invalid: InvalidPhysicsProviderResultHandler
): boolean | null {
  if (value === undefined || value === null) {
    return null
  }

  if (typeof value !== 'boolean') {
    invalid(
      `Physics provider step result for backend "${backendId}" contains an invalid body state ${field} value.`
    )
  }

  return value
}

function toProviderBodyStateVector(
  value: [number, number, number] | null | undefined,
  field: string,
  backendId: string,
  invalid: InvalidPhysicsProviderResultHandler
): [number, number, number] | null {
  if (value === undefined || value === null) {
    return null
  }

  if (
    !Array.isArray(value) ||
    value.length !== 3 ||
    value.some((component) => !Number.isFinite(component))
  ) {
    invalid(
      `Physics provider step result for backend "${backendId}" contains an invalid body state ${field} vector.`
    )
  }

  return [value[0], value[1], value[2]]
}

function toProviderStepMetricValue(
  metrics: PhysicsProviderStepMetrics,
  field: keyof PhysicsProviderStepMetrics,
  backendId: string,
  invalid: InvalidPhysicsProviderResultHandler
): number | null {
  const value = metrics[field]

  if (value === undefined || value === null) {
    return null
  }

  if (!Number.isFinite(value) || value < 0) {
    invalid(
      `Physics provider step result for backend "${backendId}" contains an invalid step metric ${field}.`
    )
  }

  return value
}
