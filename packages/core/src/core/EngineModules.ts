import { ModelLoaderManager } from '../assets/ModelLoaderManager'
import { CameraFitManager } from '../camera/CameraFitManager'
import { CameraManager } from '../camera/CameraManager'
import { ControlsManager } from '../controls/ControlsManager'
import { HelperManager } from '../helpers/HelperManager'
import { LifecycleManager } from '../lifecycle/LifecycleManager'
import { LightingManager } from '../lighting/LightingManager'
import { RenderLoopManager } from '../render/RenderLoopManager'
import { RendererManager } from '../render/RendererManager'
import { ViewportManager } from '../render/ViewportManager'
import { BoundsManager } from '../scene/BoundsManager'
import { ObjectManager } from '../scene/ObjectManager'
import { SceneManager } from '../scene/SceneManager'
import type { EngineContext } from './EngineContext'

/**
 * 引擎内部模块集合。
 */
export interface EngineModules {
  boundsManager: BoundsManager
  cameraFitManager: CameraFitManager
  cameraManager: CameraManager
  controlsManager: ControlsManager
  helperManager: HelperManager
  lightingManager: LightingManager
  modelLoaderManager: ModelLoaderManager
  objectManager: ObjectManager
  renderLoopManager: RenderLoopManager
  rendererManager: RendererManager
  sceneManager: SceneManager
  viewportManager: ViewportManager
}

/**
 * 创建一组已经建立依赖关系的内部模块实例。
 */
export function createEngineModules(context: EngineContext): EngineModules {
  const sceneManager = new SceneManager(context)
  const rendererManager = new RendererManager(context)
  const cameraManager = new CameraManager(context)
  const controlsManager = new ControlsManager(
    context,
    cameraManager,
    rendererManager
  )

  return {
    boundsManager: new BoundsManager(),
    cameraFitManager: new CameraFitManager(
      cameraManager,
      controlsManager,
      context.eventBus
    ),
    cameraManager,
    controlsManager,
    helperManager: new HelperManager(sceneManager.sceneGraph),
    lightingManager: new LightingManager(sceneManager.sceneGraph),
    modelLoaderManager: new ModelLoaderManager(context),
    objectManager: new ObjectManager(sceneManager),
    renderLoopManager: new RenderLoopManager(
      rendererManager,
      context.eventBus,
      context.diagnosticsManager,
      sceneManager.sceneGraph,
      cameraManager.activeCamera
    ),
    rendererManager,
    sceneManager,
    viewportManager: new ViewportManager(context, rendererManager),
  }
}

/**
 * 将内部模块按预定顺序注册到生命周期管理器。
 */
export function registerEngineLifecycle(
  lifecycleManager: LifecycleManager,
  modules: EngineModules
): void {
  lifecycleManager.register('scene', modules.sceneManager)
  lifecycleManager.register('renderer', modules.rendererManager)
  lifecycleManager.register('viewport', modules.viewportManager)
  lifecycleManager.register('camera', modules.cameraManager)
  lifecycleManager.register('controls', modules.controlsManager)
  lifecycleManager.register('cameraFit', modules.cameraFitManager)
  lifecycleManager.register('lighting', modules.lightingManager)
  lifecycleManager.register('helpers', modules.helperManager)
  lifecycleManager.register('renderLoop', modules.renderLoopManager)
  lifecycleManager.register('modelLoader', modules.modelLoaderManager)
}
