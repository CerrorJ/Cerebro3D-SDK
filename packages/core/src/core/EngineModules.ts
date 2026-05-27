import { AnimationManager } from '../animation/AnimationManager'
import { AssetCacheManager } from '../assets/AssetCacheManager'
import { ModelLoaderManager } from '../assets/ModelLoaderManager'
import { CapabilityManager } from '../capabilities/CapabilityManager'
import { CameraFitManager } from '../camera/CameraFitManager'
import { CameraManager } from '../camera/CameraManager'
import { ControlsManager } from '../controls/ControlsManager'
import { ComputeManager } from '../compute/ComputeManager'
import { EnvironmentManager } from '../environment/EnvironmentManager'
import { GizmoManager } from '../gizmo/GizmoManager'
import { HelperManager } from '../helpers/HelperManager'
import { HighlightManager } from '../highlight/HighlightManager'
import { InteractionManager } from '../interaction/InteractionManager'
import { SelectionManager } from '../interaction/SelectionManager'
import { LifecycleManager } from '../lifecycle/LifecycleManager'
import { LightingManager } from '../lighting/LightingManager'
import { MaterialManager } from '../materials/MaterialManager'
import { MeasurementManager } from '../measurement/MeasurementManager'
import { PhysicsManager } from '../physics/PhysicsManager'
import { WebGPUPostFXManager } from '../postfx/WebGPUPostFXManager'
import { PostProcessingManager } from '../postprocessing/PostProcessingManager'
import { RenderBackendManager } from '../render/RenderBackendManager'
import { RenderLoopManager } from '../render/RenderLoopManager'
import { RendererManager } from '../render/RendererManager'
import { ViewportManager } from '../render/ViewportManager'
import { BoundsManager } from '../scene/BoundsManager'
import { ObjectManager } from '../scene/ObjectManager'
import { SceneManager } from '../scene/SceneManager'
import { TransformManager } from '../scene/TransformManager'
import { ShadowManager } from '../shadow/ShadowManager'
import { TextureManager } from '../textures/TextureManager'
import { TimeManager } from '../time/TimeManager'
import { TSLManager } from '../tsl/TSLManager'
import { XRManager } from '../xr/XRManager'
import type { EngineContext } from './EngineContext'

/**
 * 引擎内部模块集合。
 */
export interface EngineModules {
  animationManager: AnimationManager
  assetCacheManager: AssetCacheManager
  boundsManager: BoundsManager
  capabilityManager: CapabilityManager
  cameraFitManager: CameraFitManager
  cameraManager: CameraManager
  controlsManager: ControlsManager
  computeManager: ComputeManager
  environmentManager: EnvironmentManager
  gizmoManager: GizmoManager
  helperManager: HelperManager
  highlightManager: HighlightManager
  interactionManager: InteractionManager
  lightingManager: LightingManager
  materialManager: MaterialManager
  measurementManager: MeasurementManager
  modelLoaderManager: ModelLoaderManager
  objectManager: ObjectManager
  physicsManager: PhysicsManager
  postProcessingManager: PostProcessingManager
  webgpuPostFXManager: WebGPUPostFXManager
  renderBackendManager: RenderBackendManager
  renderLoopManager: RenderLoopManager
  rendererManager: RendererManager
  sceneManager: SceneManager
  selectionManager: SelectionManager
  shadowManager: ShadowManager
  textureManager: TextureManager
  timeManager: TimeManager
  transformManager: TransformManager
  tslManager: TSLManager
  viewportManager: ViewportManager
  xrManager: XRManager
}

/**
 * 创建一组已经建立依赖关系的内部模块实例。
 */
export function createEngineModules(context: EngineContext): EngineModules {
  const timeManager = new TimeManager()
  const assetCacheManager = new AssetCacheManager()
  const capabilityManager = new CapabilityManager(context)
  const sceneManager = new SceneManager()
  const renderBackendManager = new RenderBackendManager(context, capabilityManager)
  const rendererManager = new RendererManager(renderBackendManager)
  const cameraManager = new CameraManager(context)
  const controlsManager = new ControlsManager(context, cameraManager, rendererManager)
  const objectManager = new ObjectManager(sceneManager, context.eventBus)
  const lightingManager = new LightingManager(sceneManager.sceneGraph)
  const materialManager = new MaterialManager(objectManager)
  const selectionManager = new SelectionManager(context)
  const highlightManager = new HighlightManager(context, materialManager)
  const textureManager = new TextureManager(
    context,
    assetCacheManager,
    objectManager,
    materialManager
  )
  const postProcessingManager = new PostProcessingManager(
    context.eventBus,
    rendererManager,
    sceneManager.sceneGraph,
    cameraManager.activeCamera,
    objectManager,
    () => highlightManager.state,
    {
      featureEnabled: context.configManager.isFeatureEnabled('postprocessing'),
      diagnosticsRecorder: context.diagnosticsManager,
    }
  )

  return {
    animationManager: new AnimationManager(context.eventBus),
    assetCacheManager,
    boundsManager: new BoundsManager(),
    capabilityManager,
    cameraFitManager: new CameraFitManager(
      cameraManager,
      controlsManager,
      context.eventBus
    ),
    cameraManager,
    controlsManager,
    computeManager: new ComputeManager(capabilityManager, context.diagnosticsManager),
    environmentManager: new EnvironmentManager(
      context,
      sceneManager,
      assetCacheManager,
      rendererManager,
      {
        featureEnabled: context.configManager.isFeatureEnabled('environment'),
      }
    ),
    gizmoManager: new GizmoManager(
      context.eventBus,
      cameraManager.activeCamera,
      rendererManager,
      controlsManager,
      objectManager,
      sceneManager.sceneGraph,
      () => selectionManager.current
    ),
    helperManager: new HelperManager(sceneManager.sceneGraph),
    highlightManager,
    interactionManager: new InteractionManager(
      context,
      cameraManager,
      rendererManager,
      objectManager
    ),
    lightingManager,
    materialManager,
    measurementManager: new MeasurementManager(objectManager),
    modelLoaderManager: new ModelLoaderManager(context, assetCacheManager),
    objectManager,
    physicsManager: new PhysicsManager(capabilityManager, context.diagnosticsManager, {
      featureEnabled: context.configManager.isFeatureEnabled('physics'),
      objectResolver: objectManager,
    }),
    postProcessingManager,
    webgpuPostFXManager: new WebGPUPostFXManager(
      capabilityManager,
      context.diagnosticsManager,
      {
        featureEnabled: context.configManager.isFeatureEnabled('webgpuPostfx'),
        postProcessingCoordinator: postProcessingManager,
      }
    ),
    renderBackendManager,
    renderLoopManager: new RenderLoopManager(
      postProcessingManager,
      timeManager,
      context.eventBus,
      context.diagnosticsManager
    ),
    rendererManager,
    sceneManager,
    selectionManager,
    shadowManager: new ShadowManager(rendererManager, lightingManager, objectManager, {
      featureEnabled: context.configManager.isFeatureEnabled('shadow'),
      diagnosticsRecorder: context.diagnosticsManager,
    }),
    textureManager,
    timeManager,
    transformManager: new TransformManager(),
    tslManager: new TSLManager(
      capabilityManager,
      context.diagnosticsManager,
      {
        objectResolver: objectManager,
        materialManager,
      }
    ),
    viewportManager: new ViewportManager(context, rendererManager),
    xrManager: new XRManager(capabilityManager, context.diagnosticsManager, {
      featureEnabled: context.configManager.isFeatureEnabled('xr'),
    }),
  }
}

/**
 * 将内部模块按预定顺序注册到生命周期管理器。
 */
export function registerEngineLifecycle(
  lifecycleManager: LifecycleManager,
  modules: EngineModules
): void {
  lifecycleManager.register('time', modules.timeManager)
  lifecycleManager.register('assetCache', modules.assetCacheManager)
  lifecycleManager.register('capability', modules.capabilityManager)
  lifecycleManager.register('scene', modules.sceneManager)
  lifecycleManager.register('transform', modules.transformManager)
  lifecycleManager.register('renderer', modules.renderBackendManager)
  lifecycleManager.register('postProcessing', modules.postProcessingManager)
  lifecycleManager.register('webgpuPostFX', modules.webgpuPostFXManager)
  lifecycleManager.register('viewport', modules.viewportManager)
  lifecycleManager.register('camera', modules.cameraManager)
  lifecycleManager.register('controls', modules.controlsManager)
  lifecycleManager.register('compute', modules.computeManager)
  lifecycleManager.register('environment', modules.environmentManager)
  lifecycleManager.register('interaction', modules.interactionManager)
  lifecycleManager.register('selection', modules.selectionManager)
  lifecycleManager.register('gizmo', modules.gizmoManager)
  lifecycleManager.register('materials', modules.materialManager)
  lifecycleManager.register('measurement', modules.measurementManager)
  lifecycleManager.register('textures', modules.textureManager)
  lifecycleManager.register('tsl', modules.tslManager)
  lifecycleManager.register('physics', modules.physicsManager)
  lifecycleManager.register('animation', modules.animationManager)
  lifecycleManager.register('highlight', modules.highlightManager)
  lifecycleManager.register('cameraFit', modules.cameraFitManager)
  lifecycleManager.register('lighting', modules.lightingManager)
  lifecycleManager.register('shadow', modules.shadowManager)
  lifecycleManager.register('xr', modules.xrManager)
  lifecycleManager.register('helpers', modules.helperManager)
  lifecycleManager.register('renderLoop', modules.renderLoopManager)
  lifecycleManager.register('modelLoader', modules.modelLoaderManager)
}
