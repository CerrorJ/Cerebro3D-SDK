import type {
  TSLGraphRuntimeBindingSnapshot,
  TSLGraphNodeSnapshot,
  TSLMaterialBindingSnapshot,
  TSLObjectTransformSnapshot,
  TSLProvider,
  TSLProviderActivationResult,
  TSLProviderApplyContext,
  TSLProviderDisposeContext,
  TSLProviderGraphContext,
  TSLProviderMaterialOverrideContext,
} from './types'

export interface BasicTSLProviderOptions {
  compileGraph?(
    context: TSLProviderGraphContext
  ): void | TSLProviderActivationResult | Promise<void | TSLProviderActivationResult>
  createMaterialOverride?(
    context: TSLProviderMaterialOverrideContext
  ): void | Promise<void>
  applyGraphToObject?(context: TSLProviderApplyContext): void | Promise<void>
  disposeGraph?(context: TSLProviderDisposeContext): void | Promise<void>
}

export interface BasicTSLProviderGraphSnapshot {
  graphId: string
  graphLabel: string | null
  activation: number
  graphNodes: TSLGraphNodeSnapshot[]
  materialBindings: TSLMaterialBindingSnapshot[]
  runtimeBindings: TSLGraphRuntimeBindingSnapshot[]
  materialOverrideCount: number
  appliedObjectIds: string[]
}

export interface BasicTSLProviderSnapshot {
  activeGraphCount: number
  graphs: BasicTSLProviderGraphSnapshot[]
}

export interface BasicTSLProvider extends TSLProvider {
  getSnapshot(): BasicTSLProviderSnapshot
}

interface BasicTSLProviderGraphRuntime {
  graphId: string
  graphLabel: string | null
  activation: number
  graphNodes: TSLGraphNodeSnapshot[]
  materialBindings: TSLMaterialBindingSnapshot[]
  runtimeBindings: TSLGraphRuntimeBindingSnapshot[]
  materialOverrideCount: number
  appliedObjectIds: string[]
}

export function createBasicTSLProvider(
  options: BasicTSLProviderOptions = {}
): BasicTSLProvider {
  const graphs = new Map<string, BasicTSLProviderGraphRuntime>()

  return {
    async compileGraph(
      context: TSLProviderGraphContext
    ): Promise<TSLProviderActivationResult> {
      graphs.set(toGraphRuntimeKey(context), {
        graphId: context.graphId,
        graphLabel: context.graphLabel,
        activation: context.activation,
        graphNodes: context.graphNodes.map(cloneGraphNode),
        materialBindings: context.materialBindings.map(cloneMaterialBinding),
        runtimeBindings: context.runtimeBindings.map(cloneRuntimeBinding),
        materialOverrideCount: 0,
        appliedObjectIds: [],
      })
      const result = await options.compileGraph?.(cloneGraphContext(context))

      return (
        result ?? {
          status: 'compiled',
          label: context.graphLabel ?? context.graphId,
          metrics: {
            materialBindingCount: context.materialBindings.length,
            runtimeBindingCount: context.runtimeBindings.length,
          },
        }
      )
    },

    async createMaterialOverride(
      context: TSLProviderMaterialOverrideContext
    ): Promise<void> {
      const graph = getOrCreateGraphRuntime(graphs, context)
      graph.materialOverrideCount += 1
      await options.createMaterialOverride?.(cloneMaterialOverrideContext(context))
    },

    async applyGraphToObject(context: TSLProviderApplyContext): Promise<void> {
      const graph = getOrCreateGraphRuntime(graphs, context)
      graph.appliedObjectIds.push(context.materialBinding.objectId)
      await options.applyGraphToObject?.(cloneApplyContext(context))
    },

    async disposeGraph(context: TSLProviderDisposeContext): Promise<void> {
      await options.disposeGraph?.(cloneGraphContext(context))
      graphs.delete(toGraphRuntimeKey(context))
    },

    getSnapshot(): BasicTSLProviderSnapshot {
      return {
        activeGraphCount: graphs.size,
        graphs: [...graphs.values()].map((graph) => ({
          graphId: graph.graphId,
          graphLabel: graph.graphLabel,
          activation: graph.activation,
          graphNodes: graph.graphNodes.map(cloneGraphNode),
          materialBindings: graph.materialBindings.map(cloneMaterialBinding),
          runtimeBindings: graph.runtimeBindings.map(cloneRuntimeBinding),
          materialOverrideCount: graph.materialOverrideCount,
          appliedObjectIds: [...graph.appliedObjectIds],
        })),
      }
    },
  }
}

function getOrCreateGraphRuntime(
  graphs: Map<string, BasicTSLProviderGraphRuntime>,
  context: TSLProviderGraphContext
): BasicTSLProviderGraphRuntime {
  const key = toGraphRuntimeKey(context)
  const runtime =
    graphs.get(key) ??
    ({
      graphId: context.graphId,
      graphLabel: context.graphLabel,
      activation: context.activation,
      graphNodes: context.graphNodes.map(cloneGraphNode),
      materialBindings: context.materialBindings.map(cloneMaterialBinding),
      runtimeBindings: context.runtimeBindings.map(cloneRuntimeBinding),
      materialOverrideCount: 0,
      appliedObjectIds: [],
    } satisfies BasicTSLProviderGraphRuntime)

  graphs.set(key, runtime)
  return runtime
}

function toGraphRuntimeKey(context: { graphId: string; activation: number }): string {
  return `${context.graphId}:${context.activation}`
}

function cloneGraphContext(context: TSLProviderGraphContext): TSLProviderGraphContext {
  return {
    ...context,
    graphNodes: context.graphNodes.map(cloneGraphNode),
    materialBindings: context.materialBindings.map(cloneMaterialBinding),
    runtimeBindings: context.runtimeBindings.map(cloneRuntimeBinding),
  }
}

function cloneMaterialOverrideContext(
  context: TSLProviderMaterialOverrideContext
): TSLProviderMaterialOverrideContext {
  return {
    ...cloneGraphContext(context),
    materialBinding: cloneMaterialBinding(context.materialBinding),
    materialBindingIndex: context.materialBindingIndex,
  }
}

function cloneApplyContext(context: TSLProviderApplyContext): TSLProviderApplyContext {
  return cloneMaterialOverrideContext(context)
}

function cloneGraphNode(node: TSLGraphNodeSnapshot): TSLGraphNodeSnapshot {
  return { ...node }
}

function cloneMaterialBinding(
  binding: TSLMaterialBindingSnapshot
): TSLMaterialBindingSnapshot {
  return {
    ...binding,
    transform: cloneTransform(binding.transform),
  }
}

function cloneRuntimeBinding(
  binding: TSLGraphRuntimeBindingSnapshot
): TSLGraphRuntimeBindingSnapshot {
  return {
    ...binding,
    transform: cloneTransform(binding.transform),
  }
}

function cloneTransform(transform: TSLObjectTransformSnapshot): TSLObjectTransformSnapshot {
  return {
    position: [...transform.position],
    rotation: [...transform.rotation],
    scale: [...transform.scale],
  }
}
