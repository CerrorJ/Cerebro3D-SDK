import type { Object3D } from 'three'
import type {
  AnimationActiveClipSnapshot,
  AnimationClipSnapshot,
  AnimationRandomTransitionMode,
  AnimationRandomTransitionOptions,
} from '../animation/types'
import { CerebroError } from '../diagnostics/CerebroError'
import { CORE_ERROR_CODES } from '../diagnostics/error-codes'
import type { SceneBounds } from '../scene/types'
import type { EngineModules } from './EngineModules'
import type { EngineContainer } from './types'
import type { SceneBoundsSnapshot, SceneObjectSnapshot, SceneSummary } from './facades'

interface SceneBoundsSource {
  center: { x: number; y: number; z: number }
  size: { x: number; y: number; z: number }
  maxDim: number
}

export function resolveEngineContainer(container: EngineContainer): HTMLElement {
  if (typeof container !== 'string') {
    return container
  }

  const element = document.getElementById(container)

  if (!element) {
    throw new CerebroError({
      code: CORE_ERROR_CODES.CONTAINER_NOT_FOUND,
      level: 'fatal',
      message: `Specified DOM container not found: ${container}`,
      module: 'EngineKernel',
      phase: 'init',
      action: 'resolveContainer',
      context: { container },
    })
  }

  return element
}

export function toSceneObjectSnapshot(object: Object3D): SceneObjectSnapshot {
  return {
    name: object.name.length > 0 ? object.name : null,
    type: object.type,
    visible: object.visible,
    childCount: object.children.length,
  }
}

export function buildSceneSummary(
  sceneGraph: Object3D,
  loadedModels: ReadonlySet<Object3D>
): SceneSummary {
  let totalObjects = 0

  sceneGraph.traverse(() => {
    totalObjects += 1
  })

  return {
    rootChildren: sceneGraph.children.length,
    totalObjects,
    loadedModelCount: loadedModels.size,
    loadedModelNames: [...loadedModels]
      .map((model) => model.name)
      .filter((name): name is string => name.length > 0),
  }
}

export function toSceneBoundsSnapshot(bounds: SceneBoundsSource): SceneBoundsSnapshot {
  return {
    center: [bounds.center.x, bounds.center.y, bounds.center.z],
    size: [bounds.size.x, bounds.size.y, bounds.size.z],
    maxDim: bounds.maxDim,
  }
}

export function integrateEngineModel(
  model: Object3D,
  modules: EngineModules,
  loadedModels: Set<Object3D>
): SceneBounds | null {
  // add() emits sceneGraphChanged synchronously. Track ownership first so a
  // listener calling clearModels() can release the model being integrated.
  loadedModels.add(model)
  try {
    modules.objectManager.add(model)
    if (!loadedModels.has(model)) {
      return null
    }
    modules.animationManager.registerObject(model)
    const bounds = modules.boundsManager.calculate(model)
    modules.lightingManager.adjustToBounds(bounds)
    return bounds
  } catch (error) {
    const cleanupErrors: unknown[] = []
    try {
      modules.animationManager.unregisterObject(model)
    } catch (cleanupError) {
      cleanupErrors.push(cleanupError)
    }
    try {
      discardEngineModel(model, modules)
    } catch (cleanupError) {
      cleanupErrors.push(cleanupError)
    } finally {
      loadedModels.delete(model)
    }
    if (cleanupErrors.length > 0) {
      throw new CerebroError({
        code: CORE_ERROR_CODES.ENGINE_DISPOSE_FAILED,
        level: 'error',
        message: 'Model integration failed and its resources could not be fully released.',
        module: 'EngineKernel',
        phase: 'runtime',
        action: 'integrateModel',
        cause: [error, ...cleanupErrors],
      })
    }
    throw error
  }
}

export function disposeEngineLoadedModels(
  modules: EngineModules,
  loadedModels: Set<Object3D>
): number {
  const models = [...loadedModels]
  // Remove ownership before any callbacks so reentrant clearModels() cannot recurse.
  loadedModels.clear()
  const errors: unknown[] = []
  const attempt = (cleanup: () => void): void => {
    try {
      cleanup()
    } catch (error) {
      errors.push(error)
    }
  }
  attempt(() => modules.animationManager.stopAll())
  attempt(() => modules.highlightManager.clear())
  attempt(() => modules.selectionManager.clear())
  attempt(() => modules.gizmoManager.detach())
  attempt(() => modules.shadowManager.clearAll())
  attempt(() => modules.textureManager.clearAll())
  attempt(() => modules.materialManager.clearAllScopes())
  attempt(() => modules.measurementManager.clearAll())
  attempt(() => modules.annotationManager.clearAll())
  attempt(() => modules.overlayManager.clearAll())
  models.forEach((model) => {
    attempt(() => modules.animationManager.unregisterObject(model))
    attempt(() => modules.objectManager.disposeObject(model))
    attempt(() => modules.modelLoaderManager.releaseLoadedModel(model))
  })

  if (errors.length > 0) {
    throw new CerebroError({
      code: CORE_ERROR_CODES.ENGINE_DISPOSE_FAILED,
      level: 'error',
      message: `Model cleanup failed in ${errors.length} operation(s).`,
      module: 'EngineKernel',
      phase: 'dispose',
      action: 'disposeLoadedModels',
      cause: errors,
    })
  }

  return models.length
}

export function discardEngineModel(model: Object3D, modules: EngineModules): void {
  try {
    modules.objectManager.disposeObject(model)
  } finally {
    modules.modelLoaderManager.releaseLoadedModel(model)
  }
}

export function resolveAdjacentClipName(
  clips: readonly AnimationClipSnapshot[],
  activeClipName: string | null,
  direction: 1 | -1
): string | null {
  if (clips.length === 0) {
    return null
  }

  if (!activeClipName) {
    return clips[0]?.name ?? null
  }

  const activeClipIndex = clips.findIndex((clip) => clip.name === activeClipName)

  if (activeClipIndex < 0) {
    return clips[0]?.name ?? null
  }

  const nextIndex = (activeClipIndex + direction + clips.length) % clips.length
  return clips[nextIndex]?.name ?? null
}

export function resolveRandomClipName(
  clips: readonly AnimationClipSnapshot[],
  activeClipName: string | null,
  options?: AnimationRandomTransitionOptions,
  sampleRandom: () => number = Math.random
): string | null {
  if (clips.length === 0) {
    return null
  }

  const randomMode = resolveRandomTransitionMode(options)
  const idleCandidateClips =
    randomMode === 'idle-only'
      ? clips.filter((clip) => clip.playing !== true && clip.paused !== true)
      : []
  const nonCurrentCandidateClips =
    clips.length > 1 && activeClipName && randomMode !== 'allow-current'
      ? clips.filter((clip) => clip.name !== activeClipName)
      : clips
  const candidateClips =
    idleCandidateClips.length > 0 ? idleCandidateClips : nonCurrentCandidateClips

  const resolvedCandidates = candidateClips.length > 0 ? candidateClips : clips
  const sampledRandomValue = sampleRandom()
  const randomValue = Number.isFinite(sampledRandomValue) ? sampledRandomValue : 0
  const clipIndex = Math.min(
    resolvedCandidates.length - 1,
    Math.max(0, Math.floor(randomValue * resolvedCandidates.length))
  )

  return resolvedCandidates[clipIndex]?.name ?? null
}

export function resolveRandomTransitionMode(
  options?: AnimationRandomTransitionOptions
): AnimationRandomTransitionMode {
  if (options?.mode) {
    return options.mode
  }

  return options?.allowCurrentClip === true ? 'allow-current' : 'avoid-current'
}

export function getPreferredActiveClipName(
  activeClips: readonly AnimationActiveClipSnapshot[],
  objectId: string
): string | null {
  const objectActiveClips = activeClips.filter((clip) => clip.objectId === objectId)

  if (objectActiveClips.length === 0) {
    return null
  }

  return objectActiveClips[objectActiveClips.length - 1]?.clipName ?? null
}
