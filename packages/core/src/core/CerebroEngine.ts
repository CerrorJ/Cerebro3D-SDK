import type {
  AnnotationFacade,
  AnimationFacade,
  ComputeFacade,
  DebugFacade,
  ExporterFacade,
  GizmoFacade,
  InspectorFacade,
  OverlayFacade,
  PerformanceFacade,
  PhysicsFacade,
  PostProcessingFacade,
  ShadowFacade,
  TSLFacade,
  TimeFacade,
  WebGPUPostFXFacade,
  XRFacade,
} from './facades'
import type { SupportedModelExtension } from '../assets/types'
import type {
  AnimationPlaybackOptions,
  AnimationRandomTransitionOptions,
  AnimationSequenceOptions,
  AnimationTransitionOptions,
} from '../animation/types'
import type {
  ComputeResourceDefinition,
  ComputeTaskDefinition,
} from '../compute/types'
import type {
  PhysicsBackendDefinition,
  PhysicsBodyDefinition,
  PhysicsWorldDefinition,
} from '../physics/types'
import type { EngineOptions } from '../config/types'
import type { DiagnosticsFacade, DiagnosticsSnapshot } from '../diagnostics/types'
import type { EngineEventMap } from '../events/event-map'
import type { EventHandler, EventKey } from '../events/event-types'
import { SDK_VERSION } from './constants'
import { EngineKernel } from './EngineKernel'
import type {
  AssetFacade,
  CameraFacade,
  CapabilityFacade,
  EnvironmentFacade,
  EventFacade,
  HelperFacade,
  HighlightFacade,
  MaterialFacade,
  MeasurementFacade,
  RenderFacade,
  SceneFacade,
  SelectionFacade,
  TextureFacade,
  TransformFacade,
} from './facades'
import type { EngineContainer, EngineRuntimeState } from './types'
import type { TransformInput } from '../scene/types'
import type { TextureChannel } from '../textures/types'
import type { TSLGraphDefinition } from '../tsl/types'
import type {
  WebGPUPostFXPipelineDefinition,
  WebGPUPostFXEffectDefinition,
} from '../postfx/types'
import type {
  XRCapabilityDefinition,
  XRSessionDefinition,
} from '../xr/types'

/**
 * `packages/core` 提供给业务侧的主入口。
 * 对外只暴露稳定能力，内部模块协作细节统一收敛到 `EngineKernel`。
 */
export class CerebroEngine {
  /**
   * 资源相关稳定门面。
   */
  public readonly assets: AssetFacade = {
    loadLocalModel: async (file: File): Promise<void> => this.kernel.loadLocalModel(file),
    loadModelFromURL: async (
      url: string,
      extension?: SupportedModelExtension
    ): Promise<void> => this.kernel.loadModelFromURL(url, extension),
    clear: (): void => this.kernel.clearModels(),
  }

  /**
   * 辅助对象相关稳定门面。
   */
  public readonly helpers: HelperFacade = {
    setGridVisible: (visible: boolean): void => this.kernel.setGridVisible(visible),
    setAxesVisible: (visible: boolean): void => this.kernel.setAxesVisible(visible),
  }

  /**
   * 当前渲染后端与能力状态门面。
   */
  public readonly capabilities: CapabilityFacade

  /**
   * 场景相关稳定门面。
   */
  public readonly scene: SceneFacade

  public readonly exporters: ExporterFacade

  /**
   * 相机相关稳定门面。
   */
  public readonly camera: CameraFacade

  /**
   * 环境相关稳定门面。
   */
  public readonly environment: EnvironmentFacade

  /**
   * 选择相关稳定门面。
   */
  public readonly selection: SelectionFacade

  /**
   * Gizmo facade.
   */
  public readonly gizmo: GizmoFacade

  /**
   * 材质相关稳定门面。
   */
  public readonly materials: MaterialFacade

  /**
   * Measurement facade.
   */
  public readonly measurements: MeasurementFacade

  public readonly annotations: AnnotationFacade

  public readonly inspector: InspectorFacade

  public readonly performance: PerformanceFacade

  public readonly debug: DebugFacade

  public readonly overlays: OverlayFacade

  /**
   * 高亮相关稳定门面。
   */
  public readonly highlight: HighlightFacade

  /**
   * 纹理相关稳定门面。
   */
  public readonly textures: TextureFacade

  /**
   * 变换相关稳定门面。
   */
  public readonly transform: TransformFacade

  /**
   * 阴影相关稳定门面。
   */
  public readonly shadow: ShadowFacade

  /**
   * 后处理相关稳定门面。
   */
  public readonly postprocessing: PostProcessingFacade

  /**
   * 时间相关稳定门面。
   */
  public readonly time: TimeFacade

  /**
   * 动画相关稳定门面。
   */
  public readonly animation: AnimationFacade

  /**
   * Compute 任务相关稳定门面。
   */
  public readonly compute: ComputeFacade

  /**
   * TSL 图相关稳定门面。
   */
  public readonly tsl: TSLFacade

  /**
   * WebGPU post-FX 相关稳定门面。
   */
  public readonly webgpuPostfx: WebGPUPostFXFacade

  /**
   * XR 相关稳定门面。
   */
  public readonly xr: XRFacade

  /**
   * Physics 相关稳定门面。
   */
  public readonly physics: PhysicsFacade

  /**
   * 渲染相关稳定门面。
   */
  public readonly render: RenderFacade

  /**
   * 事件相关稳定门面。
   */
  public readonly events: EventFacade = {
    on: <TEventKey extends EventKey<EngineEventMap>>(
      event: TEventKey,
      handler: EventHandler<EngineEventMap, TEventKey>
    ): (() => void) => this.kernel.on(event, handler),
    off: <TEventKey extends EventKey<EngineEventMap>>(
      event: TEventKey,
      handler: EventHandler<EngineEventMap, TEventKey>
    ): void => this.kernel.off(event, handler),
  }

  /**
   * 提供统一诊断入口，便于业务侧或平台侧在不感知内部模块的前提下读取运行快照。
   */
  public readonly diagnostics: DiagnosticsFacade = {
    getSnapshot: (): DiagnosticsSnapshot => this.kernel.getDiagnosticsSnapshot(),
  }

  private constructor(private readonly kernel: EngineKernel) {
    this.capabilities = {
      get state() {
        return kernel.getCapabilityState()
      },
      hasFeature: (feature: string): boolean => kernel.hasFeature(feature),
    }

    this.scene = {
      get summary() {
        return kernel.getSceneSummary()
      },
      findByName: (name: string) => kernel.findSceneObjectByName(name),
      getBoundsByName: (name: string) => kernel.getSceneBoundsByName(name),
      serialize: () => kernel.serializeScene(),
    }

    this.exporters = {
      get state() {
        return kernel.getExporterState()
      },
      exportSceneJson: (options) => kernel.exportSceneJson(options),
      supports: (kind) => kernel.supportsExport(kind),
    }

    this.camera = {
      get state() {
        return kernel.getCameraState()
      },
    }

    this.environment = {
      get state() {
        return kernel.getEnvironmentState()
      },
      setBackgroundColor: (color: string | number): void =>
        kernel.setBackgroundColor(color),
      setBackgroundMapFromURL: async (url: string): Promise<void> =>
        kernel.setBackgroundMapFromURL(url),
      setBackgroundIntensity: (intensity: number): void =>
        kernel.setBackgroundIntensity(intensity),
      setBackgroundRotationDegrees: (rotationDegrees: number): void =>
        kernel.setBackgroundRotationDegrees(rotationDegrees),
      clearBackground: (): void => kernel.clearBackground(),
      setEnvironmentMapFromURL: async (url: string): Promise<void> =>
        kernel.setEnvironmentMapFromURL(url),
      setEnvironmentIntensity: (intensity: number): void =>
        kernel.setEnvironmentIntensity(intensity),
      setEnvironmentRotationDegrees: (rotationDegrees: number): void =>
        kernel.setEnvironmentRotationDegrees(rotationDegrees),
      clearEnvironment: (): void => kernel.clearEnvironment(),
    }

    this.selection = {
      get current() {
        return kernel.getSelectionState()
      },
      selectByName: (name: string): boolean => kernel.selectSceneObjectByName(name),
      clear: (): void => kernel.clearSelection(),
    }

    this.gizmo = {
      get state() {
        return kernel.getGizmoState()
      },
      setEnabled: (enabled: boolean): void => kernel.setGizmoEnabled(enabled),
      setMode: (mode) => kernel.setGizmoMode(mode),
      setSpace: (space) => kernel.setGizmoSpace(space),
      attachByName: (name: string): boolean => kernel.attachGizmoByName(name),
      attachSelection: (): boolean => kernel.attachGizmoToSelection(),
      detach: (): void => kernel.detachGizmo(),
    }

    this.materials = {
      get state() {
        return kernel.getMaterialState()
      },
      applyColorByName: (name: string, color: string | number): boolean =>
        kernel.applyMaterialColorByName(name, color),
      applyColorToSelection: (color: string | number): boolean =>
        kernel.applyMaterialColorToSelection(color),
      setWireframeByName: (name: string, enabled: boolean): boolean =>
        kernel.setMaterialWireframeByName(name, enabled),
      setWireframeOnSelection: (enabled: boolean): boolean =>
        kernel.setSelectionMaterialWireframe(enabled),
      clearByName: (name: string): boolean => kernel.clearMaterialByName(name),
      clearSelection: (): boolean => kernel.clearSelectionMaterial(),
      clearAll: (): void => kernel.clearAllMaterialOverrides(),
    }

    this.measurements = {
      get state() {
        return kernel.getMeasurementState()
      },
      measureDistanceBetweenPoints: (from, to, options) =>
        kernel.measureDistanceBetweenPoints(from, to, options),
      measureDistanceBetweenObjects: (fromName, toName, options) =>
        kernel.measureDistanceBetweenObjects(fromName, toName, options),
      measureAngleBetweenPoints: (from, vertex, to, options) =>
        kernel.measureAngleBetweenPoints(from, vertex, to, options),
      measureTriangleAreaBetweenPoints: (a, b, c, options) =>
        kernel.measureTriangleAreaBetweenPoints(a, b, c, options),
      clear: (id: string): boolean => kernel.clearMeasurement(id),
      clearAll: (): void => kernel.clearAllMeasurements(),
    }

    this.annotations = {
      get state() {
        return kernel.getAnnotationState()
      },
      addWorldLabel: (text, position, options) =>
        kernel.addWorldAnnotationLabel(text, position, options),
      addObjectLabel: (objectName, text, options) =>
        kernel.addObjectAnnotationLabel(objectName, text, options),
      update: (id, options) => kernel.updateAnnotation(id, options),
      setVisible: (id: string, visible: boolean): boolean =>
        kernel.setAnnotationVisible(id, visible),
      clear: (id: string): boolean => kernel.clearAnnotation(id),
      clearAll: (): void => kernel.clearAllAnnotations(),
    }

    this.inspector = {
      get state() {
        return kernel.getInspectorState()
      },
    }

    this.performance = {
      get state() {
        return kernel.getPerformanceState()
      },
    }

    this.debug = {
      get state() {
        return kernel.getDebugState()
      },
    }

    this.overlays = {
      get state() {
        return kernel.getOverlayState()
      },
      addCss3DWorld: (content, position, options) =>
        kernel.addCss3DWorldOverlay(content, position, options),
      addCss3DObject: (objectName, content, options) =>
        kernel.addCss3DObjectOverlay(objectName, content, options),
      addHudItem: (content, position, options) =>
        kernel.addHudOverlayItem(content, position, options),
      update: (id, options) => kernel.updateOverlay(id, options),
      setVisible: (id: string, visible: boolean): boolean =>
        kernel.setOverlayVisible(id, visible),
      clear: (id: string): boolean => kernel.clearOverlay(id),
      clearAll: (): void => kernel.clearAllOverlays(),
    }

    this.highlight = {
      get state() {
        return kernel.getHighlightState()
      },
      setHoverEnabled: (enabled: boolean): void => kernel.setHoverHighlightEnabled(enabled),
      setSelectionEnabled: (enabled: boolean): void =>
        kernel.setSelectionHighlightEnabled(enabled),
      setHoverColor: (color: string | number): void => kernel.setHoverHighlightColor(color),
      setSelectionColor: (color: string | number): void =>
        kernel.setSelectionHighlightColor(color),
      clear: (): void => kernel.clearHighlights(),
    }

    this.textures = {
      get state() {
        return kernel.getTextureState()
      },
      applyColorMapByName: async (name: string, url: string): Promise<boolean> =>
        kernel.applyColorMapByName(name, url),
      applyColorMapToSelection: async (url: string): Promise<boolean> =>
        kernel.applyColorMapToSelection(url),
      applyNormalMapByName: async (name: string, url: string): Promise<boolean> =>
        kernel.applyNormalMapByName(name, url),
      applyNormalMapToSelection: async (url: string): Promise<boolean> =>
        kernel.applyNormalMapToSelection(url),
      applyRoughnessMapByName: async (name: string, url: string): Promise<boolean> =>
        kernel.applyRoughnessMapByName(name, url),
      applyRoughnessMapToSelection: async (url: string): Promise<boolean> =>
        kernel.applyRoughnessMapToSelection(url),
      applyMetalnessMapByName: async (name: string, url: string): Promise<boolean> =>
        kernel.applyMetalnessMapByName(name, url),
      applyMetalnessMapToSelection: async (url: string): Promise<boolean> =>
        kernel.applyMetalnessMapToSelection(url),
      registerDataTexture: (data, options) =>
        kernel.registerDataTexture(data, options),
      registerCanvasTexture: (canvas, options) =>
        kernel.registerCanvasTexture(canvas, options),
      registerVideoTexture: (video, options) =>
        kernel.registerVideoTexture(video, options),
      clearRegisteredTexture: (id: string): boolean =>
        kernel.clearRegisteredTexture(id),
      clearRegisteredTextures: (): void => kernel.clearRegisteredTextures(),
      clearChannelByName: (name: string, channel: TextureChannel): boolean =>
        kernel.clearTextureChannelByName(name, channel),
      clearSelectionChannel: (channel: TextureChannel): boolean =>
        kernel.clearSelectionTextureChannel(channel),
      clearByName: (name: string): boolean => kernel.clearTextureByName(name),
      clearSelection: (): boolean => kernel.clearSelectionTexture(),
      clearAll: (): void => kernel.clearAllTextureOverrides(),
    }

    this.transform = {
      setPositionByName: (name: string, position: [number, number, number]): boolean =>
        kernel.setSceneObjectPositionByName(name, position),
      setPositionOnSelection: (position: [number, number, number]): boolean =>
        kernel.setSelectionPosition(position),
      setRotationByName: (name: string, rotation: [number, number, number]): boolean =>
        kernel.setSceneObjectRotationByName(name, rotation),
      setRotationOnSelection: (rotation: [number, number, number]): boolean =>
        kernel.setSelectionRotation(rotation),
      setScaleByName: (name: string, scale: [number, number, number]): boolean =>
        kernel.setSceneObjectScaleByName(name, scale),
      setScaleOnSelection: (scale: [number, number, number]): boolean =>
        kernel.setSelectionScale(scale),
      setByName: (name: string, transform: TransformInput): boolean =>
        kernel.setSceneObjectTransformByName(name, transform),
      setOnSelection: (transform: TransformInput): boolean =>
        kernel.setSelectionTransform(transform),
      lookAtByName: (name: string, target: [number, number, number]): boolean =>
        kernel.lookAtSceneObjectByName(name, target),
      lookAtSelection: (target: [number, number, number]): boolean =>
        kernel.lookAtSelection(target),
      resetByName: (name: string): boolean => kernel.resetSceneObjectTransformByName(name),
      resetSelection: (): boolean => kernel.resetSelectionTransform(),
    }

    this.shadow = {
      get state() {
        return kernel.getShadowState()
      },
      setEnabled: (enabled: boolean): void => kernel.setShadowEnabled(enabled),
      setQuality: (quality) => kernel.setShadowQuality(quality),
      setBias: (bias: number): void => kernel.setShadowBias(bias),
      setNormalBias: (normalBias: number): void => kernel.setShadowNormalBias(normalBias),
      setCoverage: (coverage: number): void => kernel.setShadowCoverage(coverage),
      setMaxDistance: (maxDistance: number): void => kernel.setShadowMaxDistance(maxDistance),
      setCastByName: (name: string, enabled: boolean): boolean =>
        kernel.setSceneObjectCastShadowByName(name, enabled),
      setCastOnSelection: (enabled: boolean): boolean =>
        kernel.setSelectionCastShadow(enabled),
      setReceiveByName: (name: string, enabled: boolean): boolean =>
        kernel.setSceneObjectReceiveShadowByName(name, enabled),
      setReceiveOnSelection: (enabled: boolean): boolean =>
        kernel.setSelectionReceiveShadow(enabled),
      clearByName: (name: string): boolean => kernel.clearShadowByName(name),
      clearSelection: (): boolean => kernel.clearSelectionShadow(),
      clearAll: (): void => kernel.clearAllShadows(),
    }

    this.postprocessing = {
      get state() {
        return kernel.getPostProcessingState()
      },
      setEnabled: (enabled: boolean): void => kernel.setPostProcessingEnabled(enabled),
      applyPreset: (preset): void => kernel.applyPostProcessingPreset(preset),
      applyQualityProfile: (profile) => kernel.applyPostProcessingQualityProfile(profile),
      applyViewMode: (mode) => kernel.applyPostProcessingViewMode(mode),
      setPassOrder: (passOrder) => kernel.setPostProcessingPassOrder(passOrder),
      applyBloomStyle: (style) => kernel.applyPostProcessingBloomStyle(style),
      applyOutlineStyle: (style) => kernel.applyPostProcessingOutlineStyle(style),
      setOutlineScope: (scope) => kernel.setPostProcessingOutlineScope(scope),
      restoreBaseSemantic: (): void => kernel.restorePostProcessingBaseSemantic(),
      applyVisualStyle: (style) => kernel.applyPostProcessingVisualStyle(style),
      applyAntiAliasingStyle: (style) => kernel.applyPostProcessingAntiAliasingStyle(style),
      applyOutputStyle: (style) => kernel.applyPostProcessingOutputStyle(style),
      setResolutionStrategy: (strategy) =>
        kernel.setPostProcessingResolutionStrategy(strategy),
      setResolutionScale: (scale: number): void =>
        kernel.setPostProcessingResolutionScale(scale),
      setToneMapping: (toneMapping) => kernel.setPostProcessingToneMapping(toneMapping),
      setToneMappingExposure: (exposure: number): void =>
        kernel.setPostProcessingToneMappingExposure(exposure),
      setOutputColorSpace: (outputColorSpace) =>
        kernel.setPostProcessingOutputColorSpace(outputColorSpace),
      setOutlineEnabled: (enabled: boolean): void => kernel.setOutlineEnabled(enabled),
      setBloomEnabled: (enabled: boolean): void => kernel.setBloomEnabled(enabled),
      setFxaaEnabled: (enabled: boolean): void => kernel.setFxaaEnabled(enabled),
      setBloomStrength: (strength: number): void => kernel.setBloomStrength(strength),
      setBloomRadius: (radius: number): void => kernel.setBloomRadius(radius),
      setBloomThreshold: (threshold: number): void => kernel.setBloomThreshold(threshold),
    }

    this.time = {
      get state() {
        return kernel.getTimeState()
      },
      setTimeScale: (scale: number): void => kernel.setTimeScale(scale),
      pause: (): void => kernel.pauseTime(),
      resume: (): void => kernel.resumeTime(),
      reset: (): void => kernel.resetTime(),
    }

    this.animation = {
      get state() {
        return kernel.getAnimationState()
      },
      listClipsByName: (name: string) => kernel.listAnimationClipsByName(name),
      listSelectionClips: () => kernel.listSelectionAnimationClips(),
      playClipByName: (
        name: string,
        clipName?: string,
        options?: AnimationPlaybackOptions
      ): boolean => kernel.playAnimationClipByName(name, clipName, options),
      playSequenceByName: (
        name: string,
        clipNames: string[],
        options?: AnimationSequenceOptions
      ): boolean => kernel.playAnimationSequenceByName(name, clipNames, options),
      transitionClipByName: (
        name: string,
        clipName: string,
        options: AnimationTransitionOptions
      ): boolean => kernel.transitionAnimationClipByName(name, clipName, options),
      transitionToRandomClipByName: (
        name: string,
        options: AnimationRandomTransitionOptions
      ): boolean => kernel.transitionToRandomAnimationClipByName(name, options),
      playSelectionClip: (
        clipName?: string,
        options?: AnimationPlaybackOptions
      ): boolean => kernel.playSelectionAnimationClip(clipName, options),
      playSelectionSequence: (
        clipNames: string[],
        options?: AnimationSequenceOptions
      ): boolean => kernel.playSelectionAnimationSequence(clipNames, options),
      transitionSelectionClip: (
        clipName: string,
        options: AnimationTransitionOptions
      ): boolean => kernel.transitionSelectionAnimationClip(clipName, options),
      transitionToNextSelectionClip: (
        options: AnimationTransitionOptions
      ): boolean => kernel.transitionToNextSelectionAnimationClip(options),
      transitionToPreviousSelectionClip: (
        options: AnimationTransitionOptions
      ): boolean => kernel.transitionToPreviousSelectionAnimationClip(options),
      transitionToRandomSelectionClip: (
        options: AnimationRandomTransitionOptions
      ): boolean => kernel.transitionToRandomSelectionAnimationClip(options),
      pauseByName: (name: string): boolean => kernel.pauseAnimationByName(name),
      pauseSelection: (): boolean => kernel.pauseSelectionAnimation(),
      pauseAll: (): void => kernel.pauseAllAnimations(),
      resumeByName: (name: string): boolean => kernel.resumeAnimationByName(name),
      resumeSelection: (): boolean => kernel.resumeSelectionAnimation(),
      resumeAll: (): void => kernel.resumeAllAnimations(),
      stopByName: (name: string): boolean => kernel.stopAnimationByName(name),
      stopSelection: (): boolean => kernel.stopSelectionAnimation(),
      stopAll: (): void => kernel.stopAllAnimations(),
    }

    this.compute = {
      get state() {
        return kernel.getComputeState()
      },
      registerResource: (definition: ComputeResourceDefinition): boolean =>
        kernel.registerComputeResource(definition),
      registerTask: (definition: ComputeTaskDefinition): boolean =>
        kernel.registerComputeTask(definition),
      unregisterResource: (resourceId: string): boolean =>
        kernel.unregisterComputeResource(resourceId),
      unregisterTask: (taskId: string): boolean => kernel.unregisterComputeTask(taskId),
      runTask: async (taskId: string): Promise<void> => kernel.runComputeTask(taskId),
    }

    this.tsl = {
      get state() {
        return kernel.getTSLState()
      },
      registerGraph: (definition: TSLGraphDefinition): boolean =>
        kernel.registerTSLGraph(definition),
      unregisterGraph: (graphId: string): boolean => kernel.unregisterTSLGraph(graphId),
      activateGraph: async (graphId: string): Promise<void> => kernel.activateTSLGraph(graphId),
      deactivateGraph: async (graphId: string): Promise<boolean> =>
        kernel.deactivateTSLGraph(graphId),
    }

    this.webgpuPostfx = {
      get state() {
        return kernel.getWebGPUPostFXState()
      },
      registerPipeline: (definition: WebGPUPostFXPipelineDefinition): boolean =>
        kernel.registerWebGPUPostFXPipeline(definition),
      registerEffect: (definition: WebGPUPostFXEffectDefinition): boolean =>
        kernel.registerWebGPUPostFXEffect(definition),
      unregisterPipeline: (pipelineId: string): boolean =>
        kernel.unregisterWebGPUPostFXPipeline(pipelineId),
      unregisterEffect: (effectId: string): boolean =>
        kernel.unregisterWebGPUPostFXEffect(effectId),
      enableEffect: async (effectId: string): Promise<void> =>
        kernel.enableWebGPUPostFXEffect(effectId),
      disableEffect: async (effectId: string): Promise<boolean> =>
        kernel.disableWebGPUPostFXEffect(effectId),
    }

    this.xr = {
      get state() {
        return kernel.getXRState()
      },
      registerCapability: (definition: XRCapabilityDefinition): boolean =>
        kernel.registerXRCapability(definition),
      registerSession: (definition: XRSessionDefinition): boolean =>
        kernel.registerXRSession(definition),
      unregisterCapability: (capabilityId: string): boolean =>
        kernel.unregisterXRCapability(capabilityId),
      unregisterSession: (sessionId: string): boolean =>
        kernel.unregisterXRSession(sessionId),
      startSession: async (sessionId: string): Promise<void> =>
        kernel.startXRSession(sessionId),
      stopSession: async (sessionId: string): Promise<boolean> =>
        kernel.stopXRSession(sessionId),
    }

    this.physics = {
      get state() {
        return kernel.getPhysicsState()
      },
      registerBackend: (definition: PhysicsBackendDefinition): boolean =>
        kernel.registerPhysicsBackend(definition),
      registerWorld: (definition: PhysicsWorldDefinition): boolean =>
        kernel.registerPhysicsWorld(definition),
      unregisterBackend: (backendId: string): boolean =>
        kernel.unregisterPhysicsBackend(backendId),
      unregisterWorld: (worldId: string): boolean => kernel.unregisterPhysicsWorld(worldId),
      registerBody: (definition: PhysicsBodyDefinition): boolean =>
        kernel.registerPhysicsBody(definition),
      unregisterBody: (bodyId: string): boolean => kernel.unregisterPhysicsBody(bodyId),
      startWorld: async (worldId: string): Promise<void> => kernel.startPhysicsWorld(worldId),
      stopWorld: async (worldId: string): Promise<boolean> => kernel.stopPhysicsWorld(worldId),
      stepWorld: async (worldId: string, deltaSeconds: number): Promise<void> =>
        kernel.stepPhysicsWorld(worldId, deltaSeconds),
    }

    this.render = {
      get canvas(): HTMLCanvasElement {
        return kernel.getCanvasElement()
      },
      get viewport() {
        return kernel.getViewportState()
      },
      resize: (): void => kernel.resize(),
    }
  }

  /**
   * 创建引擎实例并完成初始化。
   * 初始化失败时会抛出标准化错误，调用方不需要再手动执行 `init()`。
   */
  public static async create(
    container: EngineContainer,
    options: EngineOptions = {}
  ): Promise<CerebroEngine> {
    const kernel = await EngineKernel.create(container, options)
    return new CerebroEngine(kernel)
  }

  /**
   * 当前 SDK 版本号。
   */
  public get version(): string {
    return SDK_VERSION
  }

  /**
   * 当前引擎运行状态。
   */
  public get state(): EngineRuntimeState {
    return this.kernel.state
  }

  /**
   * 释放引擎及其内部模块占用的资源。
   * 组件卸载、路由切换或容器销毁前应调用该方法。
   */
  public async dispose(): Promise<void> {
    await this.kernel.dispose()
  }
}
