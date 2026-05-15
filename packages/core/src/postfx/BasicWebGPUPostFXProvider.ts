import type {
  WebGPUPostFXEffectPipelineBindingSnapshot,
  WebGPUPostFXEffectPostProcessingBindingSnapshot,
  WebGPUPostFXProvider,
  WebGPUPostFXProviderApplyResult,
  WebGPUPostFXProviderEffectContext,
  WebGPUPostFXProviderPipelineContext,
} from './types'

export interface BasicWebGPUPostFXProviderOptions {
  createPipeline?(context: WebGPUPostFXProviderPipelineContext): void | Promise<void>
  acquirePipeline?(context: WebGPUPostFXProviderPipelineContext): void | Promise<void>
  applyEffect?(
    context: WebGPUPostFXProviderEffectContext
  ): void | WebGPUPostFXProviderApplyResult | Promise<void | WebGPUPostFXProviderApplyResult>
  releasePipeline?(context: WebGPUPostFXProviderPipelineContext): void | Promise<void>
  disposePipeline?(context: WebGPUPostFXProviderPipelineContext): void | Promise<void>
}

export interface BasicWebGPUPostFXProviderEffectSnapshot {
  effectId: string
  effectLabel: string | null
  enableCount: number
  pipelineCount: number
  acquiredPipelineIds: string[]
  applied: boolean
  pipelineBindings: WebGPUPostFXEffectPipelineBindingSnapshot[]
  postProcessingBindings: WebGPUPostFXEffectPostProcessingBindingSnapshot[]
}

export interface BasicWebGPUPostFXProviderSnapshot {
  activeEffectCount: number
  effects: BasicWebGPUPostFXProviderEffectSnapshot[]
}

export interface BasicWebGPUPostFXProvider extends WebGPUPostFXProvider {
  getSnapshot(): BasicWebGPUPostFXProviderSnapshot
}

interface BasicWebGPUPostFXProviderEffectRuntime {
  effectId: string
  effectLabel: string | null
  enableCount: number
  pipelines: Map<string, WebGPUPostFXEffectPipelineBindingSnapshot>
  acquiredPipelineIds: Set<string>
  applied: boolean
  postProcessingBindings: WebGPUPostFXEffectPostProcessingBindingSnapshot[]
}

export function createBasicWebGPUPostFXProvider(
  options: BasicWebGPUPostFXProviderOptions = {}
): BasicWebGPUPostFXProvider {
  const effects = new Map<string, BasicWebGPUPostFXProviderEffectRuntime>()

  return {
    async createPipeline(context: WebGPUPostFXProviderPipelineContext): Promise<void> {
      const runtime = getOrCreateEffectRuntime(effects, context)
      runtime.pipelines.set(context.pipeline.pipelineId, clonePipelineBinding(context.pipeline))
      await options.createPipeline?.(clonePipelineContext(context))
    },

    async acquirePipeline(context: WebGPUPostFXProviderPipelineContext): Promise<void> {
      const runtime = getOrCreateEffectRuntime(effects, context)
      runtime.acquiredPipelineIds.add(context.pipeline.pipelineId)
      await options.acquirePipeline?.(clonePipelineContext(context))
    },

    async applyEffect(
      context: WebGPUPostFXProviderEffectContext
    ): Promise<WebGPUPostFXProviderApplyResult> {
      const runtime = getOrCreateEffectRuntime(effects, context)
      runtime.applied = true
      runtime.postProcessingBindings = context.postProcessingBindings.map(
        clonePostProcessingBinding
      )
      const result = await options.applyEffect?.(cloneEffectContext(context))

      return (
        result ?? {
          status: 'applied',
          label: context.effectLabel ?? context.effectId,
          metrics: {
            pipelineCount: context.pipelineBindings.length,
            postProcessingBindingCount: context.postProcessingBindings.length,
          },
        }
      )
    },

    async releasePipeline(context: WebGPUPostFXProviderPipelineContext): Promise<void> {
      const runtime = effects.get(toEffectRuntimeKey(context))

      if (runtime) {
        runtime.acquiredPipelineIds.delete(context.pipeline.pipelineId)
      }

      await options.releasePipeline?.(clonePipelineContext(context))
    },

    async disposePipeline(context: WebGPUPostFXProviderPipelineContext): Promise<void> {
      const key = toEffectRuntimeKey(context)
      const runtime = effects.get(key)

      if (runtime) {
        runtime.pipelines.delete(context.pipeline.pipelineId)

        if (runtime.pipelines.size === 0) {
          effects.delete(key)
        }
      }

      await options.disposePipeline?.(clonePipelineContext(context))
    },

    getSnapshot(): BasicWebGPUPostFXProviderSnapshot {
      return {
        activeEffectCount: effects.size,
        effects: [...effects.values()].map((effect) => ({
          effectId: effect.effectId,
          effectLabel: effect.effectLabel,
          enableCount: effect.enableCount,
          pipelineCount: effect.pipelines.size,
          acquiredPipelineIds: [...effect.acquiredPipelineIds],
          applied: effect.applied,
          pipelineBindings: [...effect.pipelines.values()].map(clonePipelineBinding),
          postProcessingBindings: effect.postProcessingBindings.map(clonePostProcessingBinding),
        })),
      }
    },
  }
}

function getOrCreateEffectRuntime(
  effects: Map<string, BasicWebGPUPostFXProviderEffectRuntime>,
  context: WebGPUPostFXProviderEffectContext
): BasicWebGPUPostFXProviderEffectRuntime {
  const key = toEffectRuntimeKey(context)
  const runtime =
    effects.get(key) ??
    ({
      effectId: context.effectId,
      effectLabel: context.effectLabel,
      enableCount: context.enableCount,
      pipelines: new Map(),
      acquiredPipelineIds: new Set(),
      applied: false,
      postProcessingBindings: context.postProcessingBindings.map(clonePostProcessingBinding),
    } satisfies BasicWebGPUPostFXProviderEffectRuntime)

  effects.set(key, runtime)
  return runtime
}

function toEffectRuntimeKey(context: { effectId: string; enableCount: number }): string {
  return `${context.effectId}:${context.enableCount}`
}

function cloneEffectContext(
  context: WebGPUPostFXProviderEffectContext
): WebGPUPostFXProviderEffectContext {
  return {
    ...context,
    pipelineBindings: context.pipelineBindings.map(clonePipelineBinding),
    postProcessingBindings: context.postProcessingBindings.map(clonePostProcessingBinding),
  }
}

function clonePipelineContext(
  context: WebGPUPostFXProviderPipelineContext
): WebGPUPostFXProviderPipelineContext {
  return {
    ...cloneEffectContext(context),
    pipeline: clonePipelineBinding(context.pipeline),
  }
}

function clonePipelineBinding(
  binding: WebGPUPostFXEffectPipelineBindingSnapshot
): WebGPUPostFXEffectPipelineBindingSnapshot {
  return {
    ...binding,
    providerDescriptor: binding.providerDescriptor
      ? {
          ...binding.providerDescriptor,
          workgroups: binding.providerDescriptor.workgroups
            ? [...binding.providerDescriptor.workgroups]
            : null,
        }
      : null,
  }
}

function clonePostProcessingBinding(
  binding: WebGPUPostFXEffectPostProcessingBindingSnapshot
): WebGPUPostFXEffectPostProcessingBindingSnapshot {
  return {
    ...binding,
  }
}
