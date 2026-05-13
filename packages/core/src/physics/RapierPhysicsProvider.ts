import * as RAPIER from '@dimforge/rapier3d-compat'
import type {
  PhysicsBodyRuntimeBindingSnapshot,
  PhysicsBodyShapeSnapshot,
  PhysicsBodyTransformSnapshot,
  PhysicsProvider,
  PhysicsProviderBodyContext,
  PhysicsProviderBodyTransformUpdate,
  PhysicsProviderStepContext,
  PhysicsProviderWorldContext,
  PhysicsWorldSimulationSnapshot,
} from './types'

export interface RapierPhysicsProviderOptions {
  defaultShape?: PhysicsBodyShapeSnapshot
}

interface RapierPhysicsBodyRuntime {
  rigidBody: RAPIER.RigidBody
  collider: RAPIER.Collider
  binding: PhysicsBodyRuntimeBindingSnapshot
}

interface RapierPhysicsWorldRuntime {
  world: RAPIER.World
  bodies: Map<string, RapierPhysicsBodyRuntime>
  simulation: PhysicsWorldSimulationSnapshot
}

let rapierInitPromise: Promise<void> | null = null

export function createRapierPhysicsProvider(
  options: RapierPhysicsProviderOptions = {}
): PhysicsProvider {
  const worlds = new Map<string, RapierPhysicsWorldRuntime>()
  const defaultShape = options.defaultShape ?? {
    kind: 'box',
    size: [1, 1, 1],
  }

  const ensureRapierReady = async (): Promise<void> => {
    rapierInitPromise ??= RAPIER.init()
    await rapierInitPromise
  }

  const getWorld = (context: { worldId: string }): RapierPhysicsWorldRuntime => {
    const world = worlds.get(context.worldId)

    if (!world) {
      throw new Error(`RapierPhysicsProvider world "${context.worldId}" is not created.`)
    }

    return world
  }

  return {
    async createWorld(context: PhysicsProviderWorldContext): Promise<void> {
      await ensureRapierReady()
      const world = new RAPIER.World(toRapierVector(context.simulation.gravity))
      configureRapierWorld(world, context.simulation)
      worlds.set(context.worldId, {
        world,
        bodies: new Map(),
        simulation: context.simulation,
      })
    },

    destroyWorld(context: PhysicsProviderWorldContext): void {
      const runtime = worlds.get(context.worldId)

      if (!runtime) {
        return
      }

      runtime.world.free()
      worlds.delete(context.worldId)
    },

    createBody(context: PhysicsProviderBodyContext): void {
      const runtime = getWorld(context)
      const bodyDesc = createRapierRigidBodyDesc(context.body)
      const rigidBody = runtime.world.createRigidBody(bodyDesc)
      const colliderDesc = createRapierColliderDesc(
        context.body.shape ?? defaultShape,
        context.body.transform
      )

      if (typeof context.body.mass === 'number') {
        colliderDesc.setMass(context.body.mass)
      }

      applyRapierColliderMaterial(colliderDesc, context.body.material)
      applyRapierColliderFilter(colliderDesc, context.body.filter)

      const collider = runtime.world.createCollider(colliderDesc, rigidBody)
      runtime.bodies.set(context.body.bodyId, {
        rigidBody,
        collider,
        binding: cloneBodyRuntimeBinding(context.body),
      })
    },

    syncBodyFromObject(context: PhysicsProviderBodyContext): void {
      const runtime = getWorld(context)
      const body = runtime.bodies.get(context.body.bodyId)

      if (!body) {
        return
      }

      body.binding = cloneBodyRuntimeBinding(context.body)
      applyTransformToRapierBody(body.rigidBody, context.body)
    },

    step(context: PhysicsProviderStepContext): { bodyTransforms: PhysicsProviderBodyTransformUpdate[] } {
      const runtime = getWorld(context)
      runtime.simulation = context.simulation
      runtime.world.gravity = toRapierVector(context.simulation.gravity)
      const stepDeltas = resolveStepDeltas(context.deltaSeconds, context.simulation)

      for (const stepDelta of stepDeltas) {
        runtime.world.timestep = stepDelta
        runtime.world.step()
      }

      const bodyTransforms: PhysicsProviderBodyTransformUpdate[] = []

      for (const binding of context.runtimeBindings) {
        const body = runtime.bodies.get(binding.bodyId)

        if (!body || binding.bodyType === 'static') {
          continue
        }

        bodyTransforms.push({
          bodyId: binding.bodyId,
          transform: toBodyTransformSnapshot(body.rigidBody, binding.transform),
        })
      }

      return {
        bodyTransforms,
      }
    },

    disposeBody(context: PhysicsProviderBodyContext): void {
      const runtime = getWorld(context)
      const body = runtime.bodies.get(context.body.bodyId)

      if (!body) {
        return
      }

      runtime.world.removeRigidBody(body.rigidBody)
      runtime.bodies.delete(context.body.bodyId)
    },
  }
}

function configureRapierWorld(
  world: RAPIER.World,
  simulation: PhysicsWorldSimulationSnapshot
): void {
  if (simulation.fixedTimeStepSeconds) {
    world.timestep = simulation.fixedTimeStepSeconds
  }

  if (simulation.maxSubSteps) {
    world.maxCcdSubsteps = simulation.maxSubSteps
  }
}

function createRapierRigidBodyDesc(
  binding: PhysicsBodyRuntimeBindingSnapshot
): RAPIER.RigidBodyDesc {
  const desc =
    binding.bodyType === 'dynamic'
      ? RAPIER.RigidBodyDesc.dynamic()
      : binding.bodyType === 'kinematic'
        ? RAPIER.RigidBodyDesc.kinematicPositionBased()
        : RAPIER.RigidBodyDesc.fixed()

  desc.setTranslation(
    binding.transform.position[0],
    binding.transform.position[1],
    binding.transform.position[2]
  )
  desc.setRotation(toRapierRotation(binding.transform.rotation))

  if (typeof binding.mass === 'number' && binding.bodyType === 'dynamic') {
    desc.setAdditionalMass(binding.mass)
  }

  return desc
}

function createRapierColliderDesc(
  shape: PhysicsBodyShapeSnapshot,
  transform: PhysicsBodyTransformSnapshot
): RAPIER.ColliderDesc {
  if (shape.kind === 'sphere') {
    const scale = Math.max(transform.scale[0], transform.scale[1], transform.scale[2])
    return RAPIER.ColliderDesc.ball(shape.radius * scale)
  }

  if (shape.kind === 'capsule') {
    const radiusScale = Math.max(transform.scale[0], transform.scale[2])
    return RAPIER.ColliderDesc.capsule(
      (shape.height * transform.scale[1]) / 2,
      shape.radius * radiusScale
    )
  }

  return RAPIER.ColliderDesc.cuboid(
    (shape.size[0] * transform.scale[0]) / 2,
    (shape.size[1] * transform.scale[1]) / 2,
    (shape.size[2] * transform.scale[2]) / 2
  )
}

function applyRapierColliderMaterial(
  colliderDesc: RAPIER.ColliderDesc,
  material: PhysicsBodyRuntimeBindingSnapshot['material']
): void {
  if (!material) {
    return
  }

  if (typeof material.friction === 'number') {
    colliderDesc.setFriction(material.friction)
  }

  if (typeof material.restitution === 'number') {
    colliderDesc.setRestitution(material.restitution)
  }

  if (typeof material.density === 'number') {
    colliderDesc.setDensity(material.density)
  }
}

function applyRapierColliderFilter(
  colliderDesc: RAPIER.ColliderDesc,
  filter: PhysicsBodyRuntimeBindingSnapshot['filter']
): void {
  if (!filter) {
    return
  }

  if (filter.collisionMemberships || filter.collisionFilters) {
    colliderDesc.setCollisionGroups(
      toRapierInteractionGroups(filter.collisionMemberships, filter.collisionFilters)
    )
  }

  if (filter.solverMemberships || filter.solverFilters) {
    colliderDesc.setSolverGroups(
      toRapierInteractionGroups(filter.solverMemberships, filter.solverFilters)
    )
  }
}

function toRapierInteractionGroups(
  memberships: number[] | null,
  filters: number[] | null
): number {
  return toRapierGroupMask(memberships) * 0x10000 + toRapierGroupMask(filters)
}

function toRapierGroupMask(groups: number[] | null): number {
  if (!groups) {
    return 0xffff
  }

  return groups.reduce((mask, group) => mask | (1 << group), 0)
}

function applyTransformToRapierBody(
  rigidBody: RAPIER.RigidBody,
  binding: PhysicsBodyRuntimeBindingSnapshot
): void {
  const translation = toRapierVector(binding.transform.position)
  const rotation = toRapierRotation(binding.transform.rotation)

  if (binding.bodyType === 'kinematic') {
    rigidBody.setNextKinematicTranslation(translation)
    rigidBody.setNextKinematicRotation(rotation)
    return
  }

  rigidBody.setTranslation(translation, true)
  rigidBody.setRotation(rotation, true)
}

function toBodyTransformSnapshot(
  rigidBody: RAPIER.RigidBody,
  previousTransform: PhysicsBodyTransformSnapshot
): PhysicsBodyTransformSnapshot {
  const translation = rigidBody.translation()
  const rotation = rigidBody.rotation()

  return {
    position: [translation.x, translation.y, translation.z],
    rotation: toEulerRotation(rotation),
    scale: [...previousTransform.scale],
  }
}

function resolveStepDeltas(
  deltaSeconds: number,
  simulation: PhysicsWorldSimulationSnapshot
): number[] {
  const fixedTimeStepSeconds = simulation.fixedTimeStepSeconds

  if (!fixedTimeStepSeconds || fixedTimeStepSeconds >= deltaSeconds) {
    return [deltaSeconds]
  }

  const requestedSteps = Math.ceil(deltaSeconds / fixedTimeStepSeconds)
  const stepCount = simulation.maxSubSteps
    ? Math.min(requestedSteps, simulation.maxSubSteps)
    : requestedSteps
  const stepDelta = deltaSeconds / stepCount

  return Array.from({ length: stepCount }, () => stepDelta)
}

function toRapierVector(vector: [number, number, number]): RAPIER.Vector {
  return {
    x: vector[0],
    y: vector[1],
    z: vector[2],
  }
}

function toRapierRotation(rotation: [number, number, number]): RAPIER.Rotation {
  const [x, y, z] = rotation
  const c1 = Math.cos(x / 2)
  const c2 = Math.cos(y / 2)
  const c3 = Math.cos(z / 2)
  const s1 = Math.sin(x / 2)
  const s2 = Math.sin(y / 2)
  const s3 = Math.sin(z / 2)

  return {
    x: s1 * c2 * c3 + c1 * s2 * s3,
    y: c1 * s2 * c3 - s1 * c2 * s3,
    z: c1 * c2 * s3 + s1 * s2 * c3,
    w: c1 * c2 * c3 - s1 * s2 * s3,
  }
}

function toEulerRotation(rotation: RAPIER.Rotation): [number, number, number] {
  const sinrCosp = 2 * (rotation.w * rotation.x + rotation.y * rotation.z)
  const cosrCosp = 1 - 2 * (rotation.x * rotation.x + rotation.y * rotation.y)
  const x = Math.atan2(sinrCosp, cosrCosp)
  const sinp = 2 * (rotation.w * rotation.y - rotation.z * rotation.x)
  const y =
    Math.abs(sinp) >= 1 ? Math.sign(sinp) * (Math.PI / 2) : Math.asin(sinp)
  const sinyCosp = 2 * (rotation.w * rotation.z + rotation.x * rotation.y)
  const cosyCosp = 1 - 2 * (rotation.y * rotation.y + rotation.z * rotation.z)
  const z = Math.atan2(sinyCosp, cosyCosp)

  return [x, y, z]
}

function cloneBodyRuntimeBinding(
  binding: PhysicsBodyRuntimeBindingSnapshot
): PhysicsBodyRuntimeBindingSnapshot {
  return {
    ...binding,
    shape: binding.shape
      ? {
          ...binding.shape,
        }
      : null,
    material: binding.material
      ? {
          ...binding.material,
        }
      : null,
    filter: binding.filter
      ? {
          collisionMemberships: cloneBodyFilterGroups(binding.filter.collisionMemberships),
          collisionFilters: cloneBodyFilterGroups(binding.filter.collisionFilters),
          solverMemberships: cloneBodyFilterGroups(binding.filter.solverMemberships),
          solverFilters: cloneBodyFilterGroups(binding.filter.solverFilters),
        }
      : null,
    transform: {
      position: [...binding.transform.position],
      rotation: [...binding.transform.rotation],
      scale: [...binding.transform.scale],
    },
  }
}

function cloneBodyFilterGroups(groups: number[] | null): number[] | null {
  return groups ? [...groups] : null
}
