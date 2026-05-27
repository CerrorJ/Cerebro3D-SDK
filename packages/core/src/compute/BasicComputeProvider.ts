import type {
  ComputeProvider,
  ComputeProviderDispatchContext,
  ComputeProviderDispatchResult,
  ComputeProviderResourceContext,
  ComputeProviderRuntimeViewContext,
  ComputeTaskResourceBindingSnapshot,
  ComputeTaskRuntimeBindingSnapshot,
} from './types'

export interface BasicComputeProviderOptions {
  dispatch?(
    context: ComputeProviderDispatchContext
  ): void | ComputeProviderDispatchResult | Promise<void | ComputeProviderDispatchResult>
}

interface BasicComputeProviderTaskRuntime {
  resources: Map<string, ComputeTaskResourceBindingSnapshot>
  runtimeViews: Map<string, ComputeTaskRuntimeBindingSnapshot>
}

export function createBasicComputeProvider(
  options: BasicComputeProviderOptions = {}
): ComputeProvider {
  const tasks = new Map<string, BasicComputeProviderTaskRuntime>()

  return {
    createResource(context: ComputeProviderResourceContext): void {
      const runtime = getOrCreateTaskRuntime(tasks, context)
      runtime.resources.set(context.resource.resourceId, cloneResource(context.resource))
    },

    destroyResource(context: ComputeProviderResourceContext): void {
      const runtime = getTaskRuntime(tasks, context)

      if (!runtime) {
        return
      }

      runtime.resources.delete(context.resource.resourceId)
      deleteTaskRuntimeIfEmpty(tasks, context, runtime)
    },

    createRuntimeView(context: ComputeProviderRuntimeViewContext): void {
      const runtime = getOrCreateTaskRuntime(tasks, context)
      runtime.runtimeViews.set(
        context.runtimeBinding.id,
        cloneRuntimeBinding(context.runtimeBinding)
      )
    },

    disposeRuntimeView(context: ComputeProviderRuntimeViewContext): void {
      const runtime = getTaskRuntime(tasks, context)

      if (!runtime) {
        return
      }

      runtime.runtimeViews.delete(context.runtimeBinding.id)
      deleteTaskRuntimeIfEmpty(tasks, context, runtime)
    },

    async dispatchTask(
      context: ComputeProviderDispatchContext
    ): Promise<ComputeProviderDispatchResult> {
      const result = await options.dispatch?.({
        ...context,
        resourceBindings: context.resourceBindings.map(cloneResource),
        runtimeBindings: context.runtimeBindings.map(cloneRuntimeBinding),
      })

      return (
        result ?? {
          status: 'completed',
          label: context.dispatch?.label ?? 'basic-compute-dispatch',
          metrics: {
            resourceCount: context.resourceBindings.length,
            runtimeBindingCount: context.runtimeBindings.length,
            dispatchCount: context.dispatches.length,
            workgroupCount: context.dispatch?.workgroups ?? null,
          },
        }
      )
    },
  }
}

function getOrCreateTaskRuntime(
  tasks: Map<string, BasicComputeProviderTaskRuntime>,
  context: { taskId: string; attempt: number }
): BasicComputeProviderTaskRuntime {
  const key = toTaskRuntimeKey(context)
  const runtime =
    tasks.get(key) ??
    ({
      resources: new Map(),
      runtimeViews: new Map(),
    } satisfies BasicComputeProviderTaskRuntime)

  tasks.set(key, runtime)
  return runtime
}

function getTaskRuntime(
  tasks: Map<string, BasicComputeProviderTaskRuntime>,
  context: { taskId: string; attempt: number }
): BasicComputeProviderTaskRuntime | null {
  return tasks.get(toTaskRuntimeKey(context)) ?? null
}

function deleteTaskRuntimeIfEmpty(
  tasks: Map<string, BasicComputeProviderTaskRuntime>,
  context: { taskId: string; attempt: number },
  runtime: BasicComputeProviderTaskRuntime
): void {
  if (runtime.resources.size === 0 && runtime.runtimeViews.size === 0) {
    tasks.delete(toTaskRuntimeKey(context))
  }
}

function toTaskRuntimeKey(context: { taskId: string; attempt: number }): string {
  return `${context.taskId}:${context.attempt}`
}

function cloneResource(
  resource: ComputeTaskResourceBindingSnapshot
): ComputeTaskResourceBindingSnapshot {
  return {
    ...resource,
    textureExtent: resource.textureExtent ? [...resource.textureExtent] : null,
  }
}

function cloneRuntimeBinding(
  binding: ComputeTaskRuntimeBindingSnapshot
): ComputeTaskRuntimeBindingSnapshot {
  return {
    ...binding,
    origin: binding.origin ? [...binding.origin] : null,
    size: binding.size ? [...binding.size] : null,
    textureExtent: binding.textureExtent ? [...binding.textureExtent] : null,
  }
}
