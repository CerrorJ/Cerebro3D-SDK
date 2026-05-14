import type {
  PhysicsBodyRuntimeBindingSnapshot,
  PhysicsBodyTransformSnapshot,
  PhysicsProvider,
  PhysicsProviderBodyContext,
  PhysicsProviderBodyTransformUpdate,
  PhysicsProviderStepContext,
  PhysicsProviderWorldContext,
  PhysicsWorldSimulationSnapshot,
} from './types'

export interface BasicPhysicsProviderOptions {
  initialVelocity?: [number, number, number]
}

interface BasicPhysicsBodyRuntime {
  binding: PhysicsBodyRuntimeBindingSnapshot
  velocity: [number, number, number]
}

interface BasicPhysicsWorldRuntime {
  simulation: PhysicsWorldSimulationSnapshot
  bodies: Map<string, BasicPhysicsBodyRuntime>
}

export function createBasicPhysicsProvider(
  options: BasicPhysicsProviderOptions = {}
): PhysicsProvider {
  const worlds = new Map<string, BasicPhysicsWorldRuntime>()
  const initialVelocity = options.initialVelocity ?? [0, 0, 0]

  const getWorld = (context: { worldId: string }): BasicPhysicsWorldRuntime => {
    const world = worlds.get(context.worldId)

    if (!world) {
      throw new Error(`BasicPhysicsProvider world "${context.worldId}" is not created.`)
    }

    return world
  }

  return {
    createWorld(context: PhysicsProviderWorldContext): void {
      worlds.set(context.worldId, {
        simulation: context.simulation,
        bodies: new Map(),
      })
    },

    destroyWorld(context: PhysicsProviderWorldContext): void {
      worlds.delete(context.worldId)
    },

    createBody(context: PhysicsProviderBodyContext): void {
      const world = getWorld(context)
      world.bodies.set(context.body.bodyId, {
        binding: cloneBodyRuntimeBinding(context.body),
        velocity: [...initialVelocity],
      })
    },

    syncBodyFromObject(context: PhysicsProviderBodyContext): void {
      const world = getWorld(context)
      const body =
        world.bodies.get(context.body.bodyId) ??
        ({
          binding: cloneBodyRuntimeBinding(context.body),
          velocity: [...initialVelocity],
        } satisfies BasicPhysicsBodyRuntime)

      body.binding = cloneBodyRuntimeBinding(context.body)
      world.bodies.set(context.body.bodyId, body)
    },

    step(context: PhysicsProviderStepContext): { bodyTransforms: PhysicsProviderBodyTransformUpdate[] } {
      const world = getWorld(context)
      world.simulation = context.simulation
      const stepDeltas = resolveStepDeltas(context.deltaSeconds, context.simulation)
      const updates: PhysicsProviderBodyTransformUpdate[] = []

      for (const binding of context.runtimeBindings) {
        const body = world.bodies.get(binding.bodyId)

        if (!body || binding.bodyType !== 'dynamic') {
          continue
        }

        body.binding = cloneBodyRuntimeBinding(binding)
        const transform = cloneBodyTransform(binding.transform)

        for (const stepDelta of stepDeltas) {
          body.velocity[0] += context.simulation.gravity[0] * stepDelta
          body.velocity[1] += context.simulation.gravity[1] * stepDelta
          body.velocity[2] += context.simulation.gravity[2] * stepDelta
          transform.position[0] += body.velocity[0] * stepDelta
          transform.position[1] += body.velocity[1] * stepDelta
          transform.position[2] += body.velocity[2] * stepDelta
        }

        body.binding = {
          ...body.binding,
          transform,
        }
        updates.push({
          bodyId: binding.bodyId,
          transform,
        })
      }

      return {
        bodyTransforms: updates,
      }
    },

    disposeBody(context: PhysicsProviderBodyContext): void {
      getWorld(context).bodies.delete(context.body.bodyId)
    },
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
    activation: binding.activation
      ? {
          ...binding.activation,
        }
      : null,
    transform: cloneBodyTransform(binding.transform),
  }
}

function cloneBodyFilterGroups(groups: number[] | null): number[] | null {
  return groups ? [...groups] : null
}

function cloneBodyTransform(
  transform: PhysicsBodyTransformSnapshot
): PhysicsBodyTransformSnapshot {
  return {
    position: [...transform.position],
    rotation: [...transform.rotation],
    scale: [...transform.scale],
  }
}
