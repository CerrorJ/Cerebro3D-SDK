import type { NodeMaterial } from 'three/webgpu'
import type { TSLProvider, TSLProviderMaterialOverrideContext } from './types'

export interface ThreeTSLProviderOptions {
  /**
   * Return a fresh NodeMaterial built with three/tsl. Ownership transfers to this
   * provider; keep textures and external resources under application ownership.
   */
  createMaterial(context: TSLProviderMaterialOverrideContext): NodeMaterial | Promise<NodeMaterial>
}

export interface ThreeTSLProviderSnapshot {
  activeGraphCount: number
  materialTemplateCount: number
}

export interface ThreeTSLProvider extends TSLProvider {
  getSnapshot(): ThreeTSLProviderSnapshot
}

/** Use real Three.js node materials with the SDK's scoped lifecycle and rollback. */
export function createThreeTSLProvider(options: ThreeTSLProviderOptions): ThreeTSLProvider {
  const graphs = new Map<string, Set<NodeMaterial>>()
  const owned = new Set<NodeMaterial>()
  const graphKey = (context: { graphId: string, activation: number }) => JSON.stringify([context.graphId, context.activation])
  return {
    async createNodeMaterialOverride(context) {
      const material = await options.createMaterial(context)
      if (!material?.isNodeMaterial) {
        throw new Error('createThreeTSLProvider.createMaterial must return a fresh Three.js NodeMaterial.')
      }
      if (owned.has(material)) {
        throw new Error('createThreeTSLProvider.createMaterial returned a template already owned by an active binding.')
      }
      const key = graphKey(context)
      const templates = graphs.get(key) ?? new Set<NodeMaterial>()
      templates.add(material)
      graphs.set(key, templates)
      owned.add(material)
      return material
    },
    disposeGraph(context) {
      const key = graphKey(context)
      const templates = graphs.get(key)
      graphs.delete(key)
      const errors: unknown[] = []
      for (const material of templates ?? []) {
        owned.delete(material)
        try { material.dispose() } catch (error) { errors.push(error) }
      }
      if (errors.length) throw errors[0]
    },
    getSnapshot() {
      return { activeGraphCount: graphs.size, materialTemplateCount: owned.size }
    },
  }
}
