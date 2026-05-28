import type {
  AnimationClipSnapshot,
  AnimationPlaybackOptions,
  AnimationRandomTransitionMode,
  AnimationRandomTransitionOptions,
  AnimationSequenceOptions,
  AnimationState,
  AnimationTransitionOptions,
} from '../animation/types'
import type {
  AnnotationCreateOptions,
  AnnotationPointInput,
  AnnotationSnapshot,
  AnnotationState,
  AnnotationUpdateOptions,
} from '../annotation/types'
import type { Object3D } from 'three'
import type {
  ComputeResourceDefinition,
  ComputeState,
  ComputeTaskDefinition,
} from '../compute/types'
import type { DebugPanelState } from '../debug/types'
import { ConfigManager } from '../config/ConfigManager'
import type { EngineOptions } from '../config/types'
import type {
  PhysicsBackendDefinition,
  PhysicsBodyDefinition,
  PhysicsState,
  PhysicsWorldDefinition,
} from '../physics/types'
import { createEngineModules, registerEngineLifecycle } from './EngineModules'
import { SDK_VERSION } from './constants'
import {
  CerebroError,
  createCerebroErrorFromPayload,
  normalizeToCerebroErrorPayload,
} from '../diagnostics/CerebroError'
import { DiagnosticsManager } from '../diagnostics/DiagnosticsManager'
import { Logger } from '../diagnostics/Logger'
import { CORE_ERROR_CODES } from '../diagnostics/error-codes'
import type { DiagnosticsSnapshot } from '../diagnostics/types'
import { EventBus } from '../events/EventBus'
import type { EventHandler, EventKey } from '../events/event-types'
import type { EngineEventMap } from '../events/event-map'
import { ExporterManager } from '../exporters/ExporterManager'
import type {
  ExportArtifact,
  ExporterState,
  SceneJsonExportOptions,
} from '../exporters/types'
import type { HighlightState } from '../highlight/types'
import type { InspectorState } from '../inspector/types'
import { LifecycleManager } from '../lifecycle/LifecycleManager'
import { EngineContext } from './EngineContext'
import type { EngineModules } from './EngineModules'
import type { EngineContainer, EngineRuntimeState } from './types'
import type { SupportedModelExtension } from '../assets/types'
import type { EnvironmentState } from '../environment/types'
import type { GizmoMode, GizmoSpace, GizmoState } from '../gizmo/types'
import type { SelectionSnapshot } from '../interaction/types'
import type { MaterialState } from '../materials/types'
import type {
  AngleMeasurementSnapshot,
  AreaMeasurementSnapshot,
  DistanceMeasurementSnapshot,
  MeasurementPointInput,
  MeasurementState,
} from '../measurement/types'
import type {
  OverlayCreateOptions,
  OverlayPoint3DInput,
  OverlayScreenPointInput,
  OverlaySnapshot,
  OverlayState,
  OverlayUpdateOptions,
} from '../overlay/types'
import type { PerformanceProfilerState } from '../performance/types'
import type {
  WebGPUPostFXPipelineDefinition,
  WebGPUPostFXEffectDefinition,
  WebGPUPostFXState,
} from '../postfx/types'
import type {
  PostProcessingAntiAliasingStyle,
  PostProcessingBloomStyle,
  PostProcessingOutlineScope,
  PostProcessingOutlineStyle,
  PostProcessingOutputColorSpace,
  PostProcessingOutputStyle,
  PostProcessingPassOrder,
  PostProcessingPreset,
  PostProcessingQualityProfile,
  PostProcessingResolutionStrategy,
  PostProcessingState,
  PostProcessingToneMapping,
  PostProcessingVisualStyle,
  PostProcessingViewMode,
} from '../postprocessing/types'
import type { ViewportState } from '../render/types'
import { SceneSerializer } from '../scene/SceneSerializer'
import type { SceneSerializationSnapshot } from '../scene/serialization'
import type { TransformInput } from '../scene/types'
import type {
  DataTextureRegistrationOptions,
  MediaTextureRegistrationOptions,
  RegisteredTextureSnapshot,
  TextureChannel,
  TextureState,
} from '../textures/types'
import type { TimeState } from '../time/types'
import type { TSLGraphDefinition, TSLState } from '../tsl/types'
import type {
  XRCapabilityDefinition,
  XRSessionDefinition,
  XRState,
} from '../xr/types'
import type {
  CameraState,
  CapabilityState,
  SceneBoundsSnapshot,
  SceneObjectSnapshot,
  SceneSummary,
} from './facades'
import type { ShadowQualityPreset, ShadowState } from '../shadow/types'

/**
 * 引擎内部内核。
 * 负责协调配置、模块装配、生命周期和错误兜底。
 */
export class EngineKernel {
  private readonly context: EngineContext
  private readonly lifecycleManager: LifecycleManager
  private readonly modules: EngineModules
  private readonly sceneSerializer = new SceneSerializer()
  private readonly exporterManager = new ExporterManager({
    serializeScene: () => this.serializeScene(),
  })

  private runtimeState: EngineRuntimeState = 'idle'
  private readonly loadedModels = new Set<Object3D>()

  private constructor(private readonly container: HTMLElement, options: EngineOptions) {
    const configManager = new ConfigManager(options)
    const diagnosticsManager = new DiagnosticsManager(
      new Logger(configManager.diagnostics.logLevel),
      {
        enabled: configManager.diagnostics.enabled,
        maxStoredErrors: configManager.diagnostics.maxStoredErrors,
        maxStoredEvents: configManager.diagnostics.maxStoredEvents,
        sdkVersion: SDK_VERSION,
      }
    )
    diagnosticsManager.setEngineState(this.runtimeState)
    diagnosticsManager.setFeatureConfigSummary(configManager.features)
    const eventBus = new EventBus(diagnosticsManager)
    this.context = new EngineContext(
      this.container,
      configManager,
      eventBus,
      diagnosticsManager
    )
    this.lifecycleManager = new LifecycleManager()
    this.modules = createEngineModules(this.context)
    registerEngineLifecycle(this.lifecycleManager, this.modules)
  }

  public static async create(
    container: EngineContainer,
    options: EngineOptions = {}
  ): Promise<EngineKernel> {
    const resolvedContainer = resolveContainer(container)
    const kernel = new EngineKernel(resolvedContainer, options)
    await kernel.initialize()
    return kernel
  }

  public async loadLocalModel(file: File): Promise<void> {
    this.assertRunning('loadLocalModel')
    const model = await this.modules.modelLoaderManager.loadFromFile(file)

    if (this.runtimeState !== 'running') {
      this.discardUnintegratedModel(model)
      return
    }

    this.integrateModel(model)
  }

  public async loadModelFromURL(
    url: string,
    extension?: SupportedModelExtension
  ): Promise<void> {
    this.assertRunning('loadModelFromURL')
    const model = await this.modules.modelLoaderManager.loadFromURL(url, extension)

    if (this.runtimeState !== 'running') {
      this.discardUnintegratedModel(model)
      return
    }

    this.integrateModel(model)
  }

  public setGridVisible(visible: boolean): void {
    this.assertRunning('setGridVisible')
    this.modules.helperManager.setGridVisible(visible)
  }

  public setAxesVisible(visible: boolean): void {
    this.assertRunning('setAxesVisible')
    this.modules.helperManager.setAxesVisible(visible)
  }

  public resize(): void {
    this.assertRunning('resize')
    this.modules.viewportManager.sync()
  }

  public getCanvasElement(): HTMLCanvasElement {
    this.assertRunning('getCanvasElement')
    return this.modules.rendererManager.domElement
  }

  public getViewportState(): Readonly<ViewportState> {
    this.assertRunning('getViewportState')
    return this.modules.viewportManager.state
  }

  public getCameraState(): Readonly<CameraState> {
    this.assertRunning('getCameraState')
    const camera = this.modules.cameraManager.activeCamera
    return {
      position: [camera.position.x, camera.position.y, camera.position.z],
      aspect: camera.aspect,
      fov: camera.fov,
      near: camera.near,
      far: camera.far,
    }
  }

  public getCapabilityState(): Readonly<CapabilityState> {
    this.assertRunning('getCapabilityState')
    this.syncManagedCapabilityDiagnostics()
    return this.modules.capabilityManager.state
  }

  public hasFeature(feature: string): boolean {
    this.assertRunning('hasFeature')
    this.syncManagedCapabilityDiagnostics()
    return this.modules.capabilityManager.hasFeature(feature)
  }

  public getSelectionState(): Readonly<SelectionSnapshot> | null {
    this.assertRunning('getSelectionState')
    return this.modules.selectionManager.current
  }

  public selectSceneObjectByName(name: string): boolean {
    this.assertRunning('selectSceneObjectByName')
    const object = this.modules.objectManager.findByName(name)

    if (!object) {
      return false
    }

    this.modules.selectionManager.select({
      objectId: object.uuid,
      name: object.name.length > 0 ? object.name : null,
      type: object.type,
      point: [object.position.x, object.position.y, object.position.z],
      distance: 0,
      clientX: 0,
      clientY: 0,
    })

    return true
  }

  public getGizmoState(): Readonly<GizmoState> {
    this.assertRunning('getGizmoState')
    return this.modules.gizmoManager.state
  }

  public getEnvironmentState(): Readonly<EnvironmentState> {
    this.assertRunning('getEnvironmentState')
    return this.modules.environmentManager.state
  }

  public setBackgroundIntensity(intensity: number): void {
    this.assertRunning('setBackgroundIntensity')
    this.modules.environmentManager.setBackgroundIntensity(intensity)
  }

  public setBackgroundRotationDegrees(rotationDegrees: number): void {
    this.assertRunning('setBackgroundRotationDegrees')
    this.modules.environmentManager.setBackgroundRotationDegrees(rotationDegrees)
  }

  public setEnvironmentIntensity(intensity: number): void {
    this.assertRunning('setEnvironmentIntensity')
    this.modules.environmentManager.setEnvironmentIntensity(intensity)
  }

  public setEnvironmentRotationDegrees(rotationDegrees: number): void {
    this.assertRunning('setEnvironmentRotationDegrees')
    this.modules.environmentManager.setEnvironmentRotationDegrees(rotationDegrees)
  }

  public getMaterialState(): Readonly<MaterialState> {
    this.assertRunning('getMaterialState')
    return this.modules.materialManager.state
  }

  public getMeasurementState(): Readonly<MeasurementState> {
    this.assertRunning('getMeasurementState')
    return this.modules.measurementManager.state
  }

  public getAnnotationState(): Readonly<AnnotationState> {
    this.assertRunning('getAnnotationState')
    return this.modules.annotationManager.state
  }

  public getHighlightState(): Readonly<HighlightState> {
    this.assertRunning('getHighlightState')
    return this.modules.highlightManager.state
  }

  public getInspectorState(): Readonly<InspectorState> {
    this.assertRunning('getInspectorState')
    return this.modules.inspectorManager.state
  }

  public getPerformanceState(): Readonly<PerformanceProfilerState> {
    this.assertRunning('getPerformanceState')
    return this.modules.performanceProfiler.state
  }

  public getDebugState(): Readonly<DebugPanelState> {
    this.assertRunning('getDebugState')
    this.syncManagedCapabilityDiagnostics()
    this.syncSceneDiagnostics()
    return this.modules.debugManager.state
  }

  public getOverlayState(): Readonly<OverlayState> {
    this.assertRunning('getOverlayState')
    return this.modules.overlayManager.state
  }

  public getTextureState(): Readonly<TextureState> {
    this.assertRunning('getTextureState')
    return this.modules.textureManager.state
  }

  public getTimeState(): Readonly<TimeState> {
    this.assertRunning('getTimeState')
    return this.modules.timeManager.state
  }

  public getShadowState(): Readonly<ShadowState> {
    this.assertRunning('getShadowState')
    return this.modules.shadowManager.state
  }

  public getPostProcessingState(): Readonly<PostProcessingState> {
    this.assertRunning('getPostProcessingState')
    return this.modules.postProcessingManager.state
  }

  public setPostProcessingEnabled(enabled: boolean): void {
    this.assertRunning('setPostProcessingEnabled')
    this.modules.postProcessingManager.setEnabled(enabled)
  }

  public applyPostProcessingPreset(preset: PostProcessingPreset): void {
    this.assertRunning('applyPostProcessingPreset')
    this.modules.postProcessingManager.applyPreset(preset)
  }

  public applyPostProcessingQualityProfile(profile: PostProcessingQualityProfile): void {
    this.assertRunning('applyPostProcessingQualityProfile')
    this.modules.postProcessingManager.applyQualityProfile(profile)
  }

  public applyPostProcessingViewMode(mode: PostProcessingViewMode): void {
    this.assertRunning('applyPostProcessingViewMode')
    this.modules.postProcessingManager.applyViewMode(mode)
  }

  public setPostProcessingPassOrder(passOrder: PostProcessingPassOrder): void {
    this.assertRunning('setPostProcessingPassOrder')
    this.modules.postProcessingManager.setPassOrder(passOrder)
  }

  public applyPostProcessingBloomStyle(style: PostProcessingBloomStyle): void {
    this.assertRunning('applyPostProcessingBloomStyle')
    this.modules.postProcessingManager.applyBloomStyle(style)
  }

  public applyPostProcessingOutlineStyle(style: PostProcessingOutlineStyle): void {
    this.assertRunning('applyPostProcessingOutlineStyle')
    this.modules.postProcessingManager.applyOutlineStyle(style)
  }

  public setPostProcessingOutlineScope(scope: PostProcessingOutlineScope): void {
    this.assertRunning('setPostProcessingOutlineScope')
    this.modules.postProcessingManager.setOutlineScope(scope)
  }

  public restorePostProcessingBaseSemantic(): void {
    this.assertRunning('restorePostProcessingBaseSemantic')
    this.modules.postProcessingManager.restoreBaseSemantic()
  }

  public applyPostProcessingVisualStyle(style: PostProcessingVisualStyle): void {
    this.assertRunning('applyPostProcessingVisualStyle')
    this.modules.postProcessingManager.applyVisualStyle(style)
  }

  public applyPostProcessingAntiAliasingStyle(
    style: PostProcessingAntiAliasingStyle
  ): void {
    this.assertRunning('applyPostProcessingAntiAliasingStyle')
    this.modules.postProcessingManager.applyAntiAliasingStyle(style)
  }

  public applyPostProcessingOutputStyle(style: PostProcessingOutputStyle): void {
    this.assertRunning('applyPostProcessingOutputStyle')
    this.modules.postProcessingManager.applyOutputStyle(style)
  }

  public setPostProcessingResolutionScale(scale: number): void {
    this.assertRunning('setPostProcessingResolutionScale')
    this.modules.postProcessingManager.setResolutionScale(scale)
  }

  public setPostProcessingResolutionStrategy(
    strategy: PostProcessingResolutionStrategy
  ): void {
    this.assertRunning('setPostProcessingResolutionStrategy')
    this.modules.postProcessingManager.setResolutionStrategy(strategy)
  }

  public setPostProcessingToneMapping(toneMapping: PostProcessingToneMapping): void {
    this.assertRunning('setPostProcessingToneMapping')
    this.modules.postProcessingManager.setToneMapping(toneMapping)
  }

  public setPostProcessingToneMappingExposure(exposure: number): void {
    this.assertRunning('setPostProcessingToneMappingExposure')
    this.modules.postProcessingManager.setToneMappingExposure(exposure)
  }

  public setPostProcessingOutputColorSpace(
    outputColorSpace: PostProcessingOutputColorSpace
  ): void {
    this.assertRunning('setPostProcessingOutputColorSpace')
    this.modules.postProcessingManager.setOutputColorSpace(outputColorSpace)
  }

  public setOutlineEnabled(enabled: boolean): void {
    this.assertRunning('setOutlineEnabled')
    this.modules.postProcessingManager.setOutlineEnabled(enabled)
  }

  public setBloomEnabled(enabled: boolean): void {
    this.assertRunning('setBloomEnabled')
    this.modules.postProcessingManager.setBloomEnabled(enabled)
  }

  public setFxaaEnabled(enabled: boolean): void {
    this.assertRunning('setFxaaEnabled')
    this.modules.postProcessingManager.setFxaaEnabled(enabled)
  }

  public setBloomStrength(strength: number): void {
    this.assertRunning('setBloomStrength')
    this.modules.postProcessingManager.setBloomStrength(strength)
  }

  public setBloomRadius(radius: number): void {
    this.assertRunning('setBloomRadius')
    this.modules.postProcessingManager.setBloomRadius(radius)
  }

  public setBloomThreshold(threshold: number): void {
    this.assertRunning('setBloomThreshold')
    this.modules.postProcessingManager.setBloomThreshold(threshold)
  }

  public setShadowEnabled(enabled: boolean): void {
    this.assertRunning('setShadowEnabled')
    this.modules.shadowManager.setEnabled(enabled)
  }

  public setShadowQuality(quality: ShadowQualityPreset): void {
    this.assertRunning('setShadowQuality')
    this.modules.shadowManager.setQuality(quality)
  }

  public setShadowBias(bias: number): void {
    this.assertRunning('setShadowBias')
    this.modules.shadowManager.setBias(bias)
  }

  public setShadowNormalBias(normalBias: number): void {
    this.assertRunning('setShadowNormalBias')
    this.modules.shadowManager.setNormalBias(normalBias)
  }

  public setShadowCoverage(coverage: number): void {
    this.assertRunning('setShadowCoverage')
    this.modules.shadowManager.setCoverage(coverage)
  }

  public setShadowMaxDistance(maxDistance: number): void {
    this.assertRunning('setShadowMaxDistance')
    this.modules.shadowManager.setMaxDistance(maxDistance)
  }

  public setSceneObjectCastShadowByName(name: string, enabled: boolean): boolean {
    this.assertRunning('setSceneObjectCastShadowByName')
    return this.modules.shadowManager.setCastShadowByName(name, enabled)
  }

  public setSelectionCastShadow(enabled: boolean): boolean {
    this.assertRunning('setSelectionCastShadow')
    const selection = this.modules.selectionManager.current

    if (!selection) {
      return false
    }

    return this.modules.shadowManager.setCastShadowById(selection.objectId, enabled)
  }

  public setSceneObjectReceiveShadowByName(name: string, enabled: boolean): boolean {
    this.assertRunning('setSceneObjectReceiveShadowByName')
    return this.modules.shadowManager.setReceiveShadowByName(name, enabled)
  }

  public setSelectionReceiveShadow(enabled: boolean): boolean {
    this.assertRunning('setSelectionReceiveShadow')
    const selection = this.modules.selectionManager.current

    if (!selection) {
      return false
    }

    return this.modules.shadowManager.setReceiveShadowById(selection.objectId, enabled)
  }

  public clearShadowByName(name: string): boolean {
    this.assertRunning('clearShadowByName')
    return this.modules.shadowManager.clearByName(name)
  }

  public clearSelectionShadow(): boolean {
    this.assertRunning('clearSelectionShadow')
    const selection = this.modules.selectionManager.current

    if (!selection) {
      return false
    }

    return this.modules.shadowManager.clearById(selection.objectId)
  }

  public clearAllShadows(): void {
    this.assertRunning('clearAllShadows')
    this.modules.shadowManager.clearAll()
  }

  public setTimeScale(scale: number): void {
    this.assertRunning('setTimeScale')
    this.modules.timeManager.setTimeScale(scale)
  }

  public pauseTime(): void {
    this.assertRunning('pauseTime')
    this.modules.timeManager.pause()
  }

  public resumeTime(): void {
    this.assertRunning('resumeTime')
    this.modules.timeManager.resume()
  }

  public resetTime(): void {
    this.assertRunning('resetTime')
    this.modules.timeManager.reset()
  }

  public getAnimationState(): Readonly<AnimationState> {
    this.assertRunning('getAnimationState')
    return this.modules.animationManager.state
  }

  public getComputeState(): Readonly<ComputeState> {
    this.assertRunning('getComputeState')
    return this.modules.computeManager.state
  }

  public getWebGPUPostFXState(): Readonly<WebGPUPostFXState> {
    this.assertRunning('getWebGPUPostFXState')
    return this.modules.webgpuPostFXManager.state
  }

  public getXRState(): Readonly<XRState> {
    this.assertRunning('getXRState')
    return this.modules.xrManager.state
  }

  public getPhysicsState(): Readonly<PhysicsState> {
    this.assertRunning('getPhysicsState')
    return this.modules.physicsManager.state
  }

  public registerComputeResource(definition: ComputeResourceDefinition): boolean {
    this.assertRunning('registerComputeResource')
    return this.modules.computeManager.registerResource(definition)
  }

  public registerComputeTask(definition: ComputeTaskDefinition): boolean {
    this.assertRunning('registerComputeTask')
    return this.modules.computeManager.registerTask(definition)
  }

  public registerWebGPUPostFXPipeline(
    definition: WebGPUPostFXPipelineDefinition
  ): boolean {
    this.assertRunning('registerWebGPUPostFXPipeline')
    return this.modules.webgpuPostFXManager.registerPipeline(definition)
  }

  public registerWebGPUPostFXEffect(
    definition: WebGPUPostFXEffectDefinition
  ): boolean {
    this.assertRunning('registerWebGPUPostFXEffect')
    return this.modules.webgpuPostFXManager.registerEffect(definition)
  }

  public registerXRCapability(definition: XRCapabilityDefinition): boolean {
    this.assertRunning('registerXRCapability')
    return this.modules.xrManager.registerCapability(definition)
  }

  public registerXRSession(definition: XRSessionDefinition): boolean {
    this.assertRunning('registerXRSession')
    return this.modules.xrManager.registerSession(definition)
  }

  public registerPhysicsWorld(definition: PhysicsWorldDefinition): boolean {
    this.assertRunning('registerPhysicsWorld')
    return this.modules.physicsManager.registerWorld(definition)
  }

  public registerPhysicsBackend(definition: PhysicsBackendDefinition): boolean {
    this.assertRunning('registerPhysicsBackend')
    return this.modules.physicsManager.registerBackend(definition)
  }

  public registerPhysicsBody(definition: PhysicsBodyDefinition): boolean {
    this.assertRunning('registerPhysicsBody')
    return this.modules.physicsManager.registerBody(definition)
  }

  public unregisterComputeTask(taskId: string): boolean {
    this.assertRunning('unregisterComputeTask')
    return this.modules.computeManager.unregisterTask(taskId)
  }

  public unregisterWebGPUPostFXEffect(effectId: string): boolean {
    this.assertRunning('unregisterWebGPUPostFXEffect')
    return this.modules.webgpuPostFXManager.unregisterEffect(effectId)
  }

  public unregisterWebGPUPostFXPipeline(pipelineId: string): boolean {
    this.assertRunning('unregisterWebGPUPostFXPipeline')
    return this.modules.webgpuPostFXManager.unregisterPipeline(pipelineId)
  }

  public unregisterXRCapability(capabilityId: string): boolean {
    this.assertRunning('unregisterXRCapability')
    return this.modules.xrManager.unregisterCapability(capabilityId)
  }

  public unregisterXRSession(sessionId: string): boolean {
    this.assertRunning('unregisterXRSession')
    return this.modules.xrManager.unregisterSession(sessionId)
  }

  public unregisterPhysicsWorld(worldId: string): boolean {
    this.assertRunning('unregisterPhysicsWorld')
    return this.modules.physicsManager.unregisterWorld(worldId)
  }

  public unregisterPhysicsBackend(backendId: string): boolean {
    this.assertRunning('unregisterPhysicsBackend')
    return this.modules.physicsManager.unregisterBackend(backendId)
  }

  public unregisterPhysicsBody(bodyId: string): boolean {
    this.assertRunning('unregisterPhysicsBody')
    return this.modules.physicsManager.unregisterBody(bodyId)
  }

  public unregisterComputeResource(resourceId: string): boolean {
    this.assertRunning('unregisterComputeResource')
    return this.modules.computeManager.unregisterResource(resourceId)
  }

  public async runComputeTask(taskId: string): Promise<void> {
    this.assertRunning('runComputeTask')
    await this.modules.computeManager.runTask(taskId)
  }

  public async enableWebGPUPostFXEffect(effectId: string): Promise<void> {
    this.assertRunning('enableWebGPUPostFXEffect')
    await this.modules.webgpuPostFXManager.enableEffect(effectId)
  }

  public async disableWebGPUPostFXEffect(effectId: string): Promise<boolean> {
    this.assertRunning('disableWebGPUPostFXEffect')
    return this.modules.webgpuPostFXManager.disableEffect(effectId)
  }

  public async startXRSession(sessionId: string): Promise<void> {
    this.assertRunning('startXRSession')
    await this.modules.xrManager.startSession(sessionId)
  }

  public async stopXRSession(sessionId: string): Promise<boolean> {
    this.assertRunning('stopXRSession')
    return this.modules.xrManager.stopSession(sessionId)
  }

  public async startPhysicsWorld(worldId: string): Promise<void> {
    this.assertRunning('startPhysicsWorld')
    await this.modules.physicsManager.startWorld(worldId)
  }

  public async stopPhysicsWorld(worldId: string): Promise<boolean> {
    this.assertRunning('stopPhysicsWorld')
    return this.modules.physicsManager.stopWorld(worldId)
  }

  public async stepPhysicsWorld(
    worldId: string,
    deltaSeconds: number
  ): Promise<void> {
    this.assertRunning('stepPhysicsWorld')
    await this.modules.physicsManager.stepWorld(worldId, deltaSeconds)
  }

  public getTSLState(): Readonly<TSLState> {
    this.assertRunning('getTSLState')
    return this.modules.tslManager.state
  }

  public registerTSLGraph(definition: TSLGraphDefinition): boolean {
    this.assertRunning('registerTSLGraph')
    return this.modules.tslManager.registerGraph(definition)
  }

  public unregisterTSLGraph(graphId: string): boolean {
    this.assertRunning('unregisterTSLGraph')
    return this.modules.tslManager.unregisterGraph(graphId)
  }

  public async activateTSLGraph(graphId: string): Promise<void> {
    this.assertRunning('activateTSLGraph')
    await this.modules.tslManager.activateGraph(graphId)
  }

  public async deactivateTSLGraph(graphId: string): Promise<boolean> {
    this.assertRunning('deactivateTSLGraph')
    return this.modules.tslManager.deactivateGraph(graphId)
  }

  public listAnimationClipsByName(name: string): AnimationClipSnapshot[] {
    this.assertRunning('listAnimationClipsByName')
    const object = this.modules.objectManager.findByName(name)

    if (!object) {
      return []
    }

    return this.modules.animationManager.listClips(object)
  }

  public listSelectionAnimationClips(): AnimationClipSnapshot[] {
    this.assertRunning('listSelectionAnimationClips')
    const selectedObject = this.getSelectedSceneObject()

    if (!selectedObject) {
      return []
    }

    return this.modules.animationManager.listClips(selectedObject)
  }

  public playAnimationClipByName(
    name: string,
    clipName?: string,
    options?: AnimationPlaybackOptions
  ): boolean {
    this.assertRunning('playAnimationClipByName')
    return this.withSceneObjectByName(
      name,
      (object) => this.modules.animationManager.playClip(object, clipName, options)
    )
  }

  public playAnimationSequenceByName(
    name: string,
    clipNames: string[],
    options?: AnimationSequenceOptions
  ): boolean {
    this.assertRunning('playAnimationSequenceByName')
    return this.withSceneObjectByName(
      name,
      (object) => this.modules.animationManager.playSequence(object, clipNames, options)
    )
  }

  public playSelectionAnimationClip(
    clipName?: string,
    options?: AnimationPlaybackOptions
  ): boolean {
    this.assertRunning('playSelectionAnimationClip')
    return this.withSelectedSceneObject(
      (object) => this.modules.animationManager.playClip(object, clipName, options)
    )
  }

  public playSelectionAnimationSequence(
    clipNames: string[],
    options?: AnimationSequenceOptions
  ): boolean {
    this.assertRunning('playSelectionAnimationSequence')
    return this.withSelectedSceneObject(
      (object) => this.modules.animationManager.playSequence(object, clipNames, options)
    )
  }

  public transitionAnimationClipByName(
    name: string,
    clipName: string,
    options: AnimationTransitionOptions
  ): boolean {
    this.assertRunning('transitionAnimationClipByName')
    return this.withSceneObjectByName(
      name,
      (object) => this.modules.animationManager.playClip(object, clipName, options)
    )
  }

  public transitionToRandomAnimationClipByName(
    name: string,
    options: AnimationRandomTransitionOptions
  ): boolean {
    this.assertRunning('transitionToRandomAnimationClipByName')
    return this.withSceneObjectByName(name, (object) => {
      const clipName = this.resolveRandomClipName(object, options)

      if (!clipName) {
        return false
      }

      return this.modules.animationManager.playClip(object, clipName, options)
    })
  }

  public transitionSelectionAnimationClip(
    clipName: string,
    options: AnimationTransitionOptions
  ): boolean {
    this.assertRunning('transitionSelectionAnimationClip')
    return this.withSelectedSceneObject(
      (object) => this.modules.animationManager.playClip(object, clipName, options)
    )
  }

  public transitionToNextSelectionAnimationClip(options: AnimationTransitionOptions): boolean {
    this.assertRunning('transitionToNextSelectionAnimationClip')
    return this.withSelectedSceneObject((object) => {
      const clipName = this.resolveAdjacentClipName(object, 1)

      if (!clipName) {
        return false
      }

      return this.modules.animationManager.playClip(object, clipName, options)
    })
  }

  public transitionToPreviousSelectionAnimationClip(options: AnimationTransitionOptions): boolean {
    this.assertRunning('transitionToPreviousSelectionAnimationClip')
    return this.withSelectedSceneObject((object) => {
      const clipName = this.resolveAdjacentClipName(object, -1)

      if (!clipName) {
        return false
      }

      return this.modules.animationManager.playClip(object, clipName, options)
    })
  }

  public transitionToRandomSelectionAnimationClip(
    options: AnimationRandomTransitionOptions
  ): boolean {
    this.assertRunning('transitionToRandomSelectionAnimationClip')
    return this.withSelectedSceneObject((object) => {
      const clipName = this.resolveRandomClipName(object, options)

      if (!clipName) {
        return false
      }

      return this.modules.animationManager.playClip(object, clipName, options)
    })
  }

  public pauseAnimationByName(name: string): boolean {
    this.assertRunning('pauseAnimationByName')
    return this.withSceneObjectByName(name, (object) => this.modules.animationManager.pause(object))
  }

  public pauseSelectionAnimation(): boolean {
    this.assertRunning('pauseSelectionAnimation')
    return this.withSelectedSceneObject((object) => this.modules.animationManager.pause(object))
  }

  public pauseAllAnimations(): void {
    this.assertRunning('pauseAllAnimations')
    this.modules.animationManager.pauseAll()
  }

  public resumeAnimationByName(name: string): boolean {
    this.assertRunning('resumeAnimationByName')
    return this.withSceneObjectByName(name, (object) => this.modules.animationManager.resume(object))
  }

  public resumeSelectionAnimation(): boolean {
    this.assertRunning('resumeSelectionAnimation')
    return this.withSelectedSceneObject((object) => this.modules.animationManager.resume(object))
  }

  public resumeAllAnimations(): void {
    this.assertRunning('resumeAllAnimations')
    this.modules.animationManager.resumeAll()
  }

  public stopAnimationByName(name: string): boolean {
    this.assertRunning('stopAnimationByName')
    return this.withSceneObjectByName(name, (object) => this.modules.animationManager.stop(object))
  }

  public stopSelectionAnimation(): boolean {
    this.assertRunning('stopSelectionAnimation')
    return this.withSelectedSceneObject((object) => this.modules.animationManager.stop(object))
  }

  public stopAllAnimations(): void {
    this.assertRunning('stopAllAnimations')
    this.modules.animationManager.stopAll()
  }

  public setBackgroundColor(color: string | number): void {
    this.assertRunning('setBackgroundColor')
    this.modules.environmentManager.setBackgroundColor(color)
  }

  public async setBackgroundMapFromURL(url: string): Promise<void> {
    this.assertRunning('setBackgroundMapFromURL')
    await this.modules.environmentManager.setBackgroundMapFromURL(url)
  }

  public clearBackground(): void {
    this.assertRunning('clearBackground')
    this.modules.environmentManager.clearBackground()
  }

  public async setEnvironmentMapFromURL(url: string): Promise<void> {
    this.assertRunning('setEnvironmentMapFromURL')
    await this.modules.environmentManager.setEnvironmentMapFromURL(url)
  }

  public clearEnvironment(): void {
    this.assertRunning('clearEnvironment')
    this.modules.environmentManager.clearEnvironment()
  }

  public clearSelection(): void {
    this.assertRunning('clearSelection')
    this.modules.selectionManager.clear()
  }

  public setGizmoEnabled(enabled: boolean): void {
    this.assertRunning('setGizmoEnabled')
    this.modules.gizmoManager.setEnabled(enabled)
  }

  public setGizmoMode(mode: GizmoMode): void {
    this.assertRunning('setGizmoMode')
    this.modules.gizmoManager.setMode(mode)
  }

  public setGizmoSpace(space: GizmoSpace): void {
    this.assertRunning('setGizmoSpace')
    this.modules.gizmoManager.setSpace(space)
  }

  public attachGizmoByName(name: string): boolean {
    this.assertRunning('attachGizmoByName')
    return this.modules.gizmoManager.attachByName(name)
  }

  public attachGizmoToSelection(): boolean {
    this.assertRunning('attachGizmoToSelection')
    return this.modules.gizmoManager.attachSelection()
  }

  public detachGizmo(): void {
    this.assertRunning('detachGizmo')
    this.modules.gizmoManager.detach()
  }

  public applyMaterialColorByName(name: string, color: string | number): boolean {
    this.assertRunning('applyMaterialColorByName')
    return this.modules.materialManager.applyColorByName(name, color)
  }

  public applyMaterialColorToSelection(color: string | number): boolean {
    this.assertRunning('applyMaterialColorToSelection')
    const selection = this.modules.selectionManager.current

    if (!selection) {
      return false
    }

    return this.modules.materialManager.applyColorById(selection.objectId, color)
  }

  public setMaterialWireframeByName(name: string, enabled: boolean): boolean {
    this.assertRunning('setMaterialWireframeByName')
    return this.modules.materialManager.setWireframeByName(name, enabled)
  }

  public setSelectionMaterialWireframe(enabled: boolean): boolean {
    this.assertRunning('setSelectionMaterialWireframe')
    const selection = this.modules.selectionManager.current

    if (!selection) {
      return false
    }

    return this.modules.materialManager.setWireframeById(
      selection.objectId,
      enabled
    )
  }

  public clearMaterialByName(name: string): boolean {
    this.assertRunning('clearMaterialByName')
    return this.modules.materialManager.clearByName(name)
  }

  public clearSelectionMaterial(): boolean {
    this.assertRunning('clearSelectionMaterial')
    const selection = this.modules.selectionManager.current

    if (!selection) {
      return false
    }

    return this.modules.materialManager.clearById(selection.objectId)
  }

  public clearAllMaterialOverrides(): void {
    this.assertRunning('clearAllMaterialOverrides')
    this.modules.materialManager.clearAll()
  }

  public measureDistanceBetweenPoints(
    from: MeasurementPointInput,
    to: MeasurementPointInput,
    options?: { id?: string; label?: string | null; createdAt?: number }
  ): DistanceMeasurementSnapshot {
    this.assertRunning('measureDistanceBetweenPoints')
    return this.modules.measurementManager.measureDistanceBetweenPoints(
      from,
      to,
      options
    )
  }

  public measureDistanceBetweenObjects(
    fromName: string,
    toName: string,
    options?: { id?: string; label?: string | null; createdAt?: number }
  ): DistanceMeasurementSnapshot | null {
    this.assertRunning('measureDistanceBetweenObjects')
    return this.modules.measurementManager.measureDistanceBetweenObjects(
      fromName,
      toName,
      options
    )
  }

  public measureAngleBetweenPoints(
    from: MeasurementPointInput,
    vertex: MeasurementPointInput,
    to: MeasurementPointInput,
    options?: { id?: string; label?: string | null; createdAt?: number }
  ): AngleMeasurementSnapshot {
    this.assertRunning('measureAngleBetweenPoints')
    return this.modules.measurementManager.measureAngleBetweenPoints(
      from,
      vertex,
      to,
      options
    )
  }

  public measureTriangleAreaBetweenPoints(
    a: MeasurementPointInput,
    b: MeasurementPointInput,
    c: MeasurementPointInput,
    options?: { id?: string; label?: string | null; createdAt?: number }
  ): AreaMeasurementSnapshot {
    this.assertRunning('measureTriangleAreaBetweenPoints')
    return this.modules.measurementManager.measureTriangleAreaBetweenPoints(
      a,
      b,
      c,
      options
    )
  }

  public clearMeasurement(id: string): boolean {
    this.assertRunning('clearMeasurement')
    return this.modules.measurementManager.clearMeasurement(id)
  }

  public clearAllMeasurements(): void {
    this.assertRunning('clearAllMeasurements')
    this.modules.measurementManager.clearAll()
  }

  public addWorldAnnotationLabel(
    text: string,
    position: AnnotationPointInput,
    options?: AnnotationCreateOptions
  ): AnnotationSnapshot {
    this.assertRunning('addWorldAnnotationLabel')
    return this.modules.annotationManager.addWorldLabel(text, position, options)
  }

  public addObjectAnnotationLabel(
    objectName: string,
    text: string,
    options?: AnnotationCreateOptions
  ): AnnotationSnapshot | null {
    this.assertRunning('addObjectAnnotationLabel')
    return this.modules.annotationManager.addObjectLabel(objectName, text, options)
  }

  public updateAnnotation(
    id: string,
    options: AnnotationUpdateOptions
  ): AnnotationSnapshot | null {
    this.assertRunning('updateAnnotation')
    return this.modules.annotationManager.updateAnnotation(id, options)
  }

  public setAnnotationVisible(id: string, visible: boolean): boolean {
    this.assertRunning('setAnnotationVisible')
    return this.modules.annotationManager.setVisible(id, visible)
  }

  public clearAnnotation(id: string): boolean {
    this.assertRunning('clearAnnotation')
    return this.modules.annotationManager.clearAnnotation(id)
  }

  public clearAllAnnotations(): void {
    this.assertRunning('clearAllAnnotations')
    this.modules.annotationManager.clearAll()
  }

  public addCss3DWorldOverlay(
    content: string,
    position: OverlayPoint3DInput,
    options?: OverlayCreateOptions
  ): OverlaySnapshot {
    this.assertRunning('addCss3DWorldOverlay')
    return this.modules.overlayManager.addCss3DWorld(content, position, options)
  }

  public addCss3DObjectOverlay(
    objectName: string,
    content: string,
    options?: OverlayCreateOptions
  ): OverlaySnapshot | null {
    this.assertRunning('addCss3DObjectOverlay')
    return this.modules.overlayManager.addCss3DObject(objectName, content, options)
  }

  public addHudOverlayItem(
    content: string,
    position: OverlayScreenPointInput,
    options?: OverlayCreateOptions
  ): OverlaySnapshot {
    this.assertRunning('addHudOverlayItem')
    return this.modules.overlayManager.addHudItem(content, position, options)
  }

  public updateOverlay(
    id: string,
    options: OverlayUpdateOptions
  ): OverlaySnapshot | null {
    this.assertRunning('updateOverlay')
    return this.modules.overlayManager.updateOverlay(id, options)
  }

  public setOverlayVisible(id: string, visible: boolean): boolean {
    this.assertRunning('setOverlayVisible')
    return this.modules.overlayManager.setVisible(id, visible)
  }

  public clearOverlay(id: string): boolean {
    this.assertRunning('clearOverlay')
    return this.modules.overlayManager.clearOverlay(id)
  }

  public clearAllOverlays(): void {
    this.assertRunning('clearAllOverlays')
    this.modules.overlayManager.clearAll()
  }

  public async applyColorMapByName(name: string, url: string): Promise<boolean> {
    this.assertRunning('applyColorMapByName')
    return this.modules.textureManager.applyColorMapByName(name, url)
  }

  public async applyColorMapToSelection(url: string): Promise<boolean> {
    this.assertRunning('applyColorMapToSelection')
    const selection = this.modules.selectionManager.current

    if (!selection) {
      return false
    }

    return this.modules.textureManager.applyColorMapById(selection.objectId, url)
  }

  public async applyNormalMapByName(name: string, url: string): Promise<boolean> {
    this.assertRunning('applyNormalMapByName')
    return this.modules.textureManager.applyNormalMapByName(name, url)
  }

  public async applyNormalMapToSelection(url: string): Promise<boolean> {
    this.assertRunning('applyNormalMapToSelection')
    const selection = this.modules.selectionManager.current

    if (!selection) {
      return false
    }

    return this.modules.textureManager.applyNormalMapById(selection.objectId, url)
  }

  public async applyRoughnessMapByName(name: string, url: string): Promise<boolean> {
    this.assertRunning('applyRoughnessMapByName')
    return this.modules.textureManager.applyRoughnessMapByName(name, url)
  }

  public async applyRoughnessMapToSelection(url: string): Promise<boolean> {
    this.assertRunning('applyRoughnessMapToSelection')
    const selection = this.modules.selectionManager.current

    if (!selection) {
      return false
    }

    return this.modules.textureManager.applyRoughnessMapById(selection.objectId, url)
  }

  public async applyMetalnessMapByName(name: string, url: string): Promise<boolean> {
    this.assertRunning('applyMetalnessMapByName')
    return this.modules.textureManager.applyMetalnessMapByName(name, url)
  }

  public async applyMetalnessMapToSelection(url: string): Promise<boolean> {
    this.assertRunning('applyMetalnessMapToSelection')
    const selection = this.modules.selectionManager.current

    if (!selection) {
      return false
    }

    return this.modules.textureManager.applyMetalnessMapById(selection.objectId, url)
  }

  public registerDataTexture(
    data: BufferSource,
    options: DataTextureRegistrationOptions
  ): RegisteredTextureSnapshot {
    this.assertRunning('registerDataTexture')
    return this.modules.textureManager.registerDataTexture(data, options)
  }

  public registerCanvasTexture(
    canvas: HTMLCanvasElement | OffscreenCanvas,
    options?: MediaTextureRegistrationOptions
  ): RegisteredTextureSnapshot {
    this.assertRunning('registerCanvasTexture')
    return this.modules.textureManager.registerCanvasTexture(canvas, options)
  }

  public registerVideoTexture(
    video: HTMLVideoElement,
    options?: MediaTextureRegistrationOptions
  ): RegisteredTextureSnapshot {
    this.assertRunning('registerVideoTexture')
    return this.modules.textureManager.registerVideoTexture(video, options)
  }

  public clearRegisteredTexture(id: string): boolean {
    this.assertRunning('clearRegisteredTexture')
    return this.modules.textureManager.clearRegisteredTexture(id)
  }

  public clearRegisteredTextures(): void {
    this.assertRunning('clearRegisteredTextures')
    this.modules.textureManager.clearRegisteredTextures()
  }

  public clearTextureChannelByName(name: string, channel: TextureChannel): boolean {
    this.assertRunning('clearTextureChannelByName')
    return this.modules.textureManager.clearChannelByName(name, channel)
  }

  public clearSelectionTextureChannel(channel: TextureChannel): boolean {
    this.assertRunning('clearSelectionTextureChannel')
    const selection = this.modules.selectionManager.current

    if (!selection) {
      return false
    }

    return this.modules.textureManager.clearChannelById(selection.objectId, channel)
  }

  public clearTextureByName(name: string): boolean {
    this.assertRunning('clearTextureByName')
    return this.modules.textureManager.clearByName(name)
  }

  public clearSelectionTexture(): boolean {
    this.assertRunning('clearSelectionTexture')
    const selection = this.modules.selectionManager.current

    if (!selection) {
      return false
    }

    return this.modules.textureManager.clearById(selection.objectId)
  }

  public clearAllTextureOverrides(): void {
    this.assertRunning('clearAllTextureOverrides')
    this.modules.textureManager.clearAll()
  }

  public setSceneObjectPositionByName(
    name: string,
    position: [number, number, number]
  ): boolean {
    this.assertRunning('setSceneObjectPositionByName')
    return this.withSceneObjectByName(name, (object) => {
      this.modules.transformManager.setPosition(object, {
        x: position[0],
        y: position[1],
        z: position[2],
      })
    })
  }

  public setSelectionPosition(position: [number, number, number]): boolean {
    this.assertRunning('setSelectionPosition')
    return this.withSelectedSceneObject((object) => {
      this.modules.transformManager.setPosition(object, {
        x: position[0],
        y: position[1],
        z: position[2],
      })
    })
  }

  public setSceneObjectRotationByName(
    name: string,
    rotation: [number, number, number]
  ): boolean {
    this.assertRunning('setSceneObjectRotationByName')
    return this.withSceneObjectByName(name, (object) => {
      this.modules.transformManager.setRotation(object, {
        x: rotation[0],
        y: rotation[1],
        z: rotation[2],
      })
    })
  }

  public setSelectionRotation(rotation: [number, number, number]): boolean {
    this.assertRunning('setSelectionRotation')
    return this.withSelectedSceneObject((object) => {
      this.modules.transformManager.setRotation(object, {
        x: rotation[0],
        y: rotation[1],
        z: rotation[2],
      })
    })
  }

  public setSceneObjectScaleByName(
    name: string,
    scale: [number, number, number]
  ): boolean {
    this.assertRunning('setSceneObjectScaleByName')
    return this.withSceneObjectByName(name, (object) => {
      this.modules.transformManager.setScale(object, {
        x: scale[0],
        y: scale[1],
        z: scale[2],
      })
    })
  }

  public setSelectionScale(scale: [number, number, number]): boolean {
    this.assertRunning('setSelectionScale')
    return this.withSelectedSceneObject((object) => {
      this.modules.transformManager.setScale(object, {
        x: scale[0],
        y: scale[1],
        z: scale[2],
      })
    })
  }

  public setSceneObjectTransformByName(name: string, transform: TransformInput): boolean {
    this.assertRunning('setSceneObjectTransformByName')
    return this.withSceneObjectByName(name, (object) => {
      this.modules.transformManager.setTransform(object, transform)
    })
  }

  public setSelectionTransform(transform: TransformInput): boolean {
    this.assertRunning('setSelectionTransform')
    return this.withSelectedSceneObject((object) => {
      this.modules.transformManager.setTransform(object, transform)
    })
  }

  public lookAtSceneObjectByName(
    name: string,
    target: [number, number, number]
  ): boolean {
    this.assertRunning('lookAtSceneObjectByName')
    return this.withSceneObjectByName(name, (object) => {
      this.modules.transformManager.lookAt(object, {
        x: target[0],
        y: target[1],
        z: target[2],
      })
    })
  }

  public lookAtSelection(target: [number, number, number]): boolean {
    this.assertRunning('lookAtSelection')
    return this.withSelectedSceneObject((object) => {
      this.modules.transformManager.lookAt(object, {
        x: target[0],
        y: target[1],
        z: target[2],
      })
    })
  }

  public resetSceneObjectTransformByName(name: string): boolean {
    this.assertRunning('resetSceneObjectTransformByName')
    return this.withSceneObjectByName(name, (object) => {
      this.modules.transformManager.resetTransform(object)
    })
  }

  public resetSelectionTransform(): boolean {
    this.assertRunning('resetSelectionTransform')
    return this.withSelectedSceneObject((object) => {
      this.modules.transformManager.resetTransform(object)
    })
  }

  public setHoverHighlightEnabled(enabled: boolean): void {
    this.assertRunning('setHoverHighlightEnabled')
    this.modules.highlightManager.setHoverEnabled(enabled)
  }

  public setSelectionHighlightEnabled(enabled: boolean): void {
    this.assertRunning('setSelectionHighlightEnabled')
    this.modules.highlightManager.setSelectionEnabled(enabled)
  }

  public setHoverHighlightColor(color: string | number): void {
    this.assertRunning('setHoverHighlightColor')
    this.modules.highlightManager.setHoverColor(color)
  }

  public setSelectionHighlightColor(color: string | number): void {
    this.assertRunning('setSelectionHighlightColor')
    this.modules.highlightManager.setSelectionColor(color)
  }

  public clearHighlights(): void {
    this.assertRunning('clearHighlights')
    this.modules.highlightManager.clear()
  }

  public getSceneSummary(): Readonly<SceneSummary> {
    this.assertRunning('getSceneSummary')
    return this.buildSceneSummary()
  }

  public findSceneObjectByName(name: string): SceneObjectSnapshot | null {
    this.assertRunning('findSceneObjectByName')
    const object = this.modules.objectManager.findByName(name)

    if (!object) {
      return null
    }

    return this.toSceneObjectSnapshot(object)
  }

  public getSceneBoundsByName(name: string): SceneBoundsSnapshot | null {
    this.assertRunning('getSceneBoundsByName')
    const object = this.modules.objectManager.findByName(name)

    if (!object) {
      return null
    }

    const bounds = this.modules.boundsManager.calculate(object)
    return {
      center: [bounds.center.x, bounds.center.y, bounds.center.z],
      size: [bounds.size.x, bounds.size.y, bounds.size.z],
      maxDim: bounds.maxDim,
    }
  }

  public serializeScene(): SceneSerializationSnapshot {
    this.assertRunning('serializeScene')
    const debugState = this.modules.debugManager.state

    return this.sceneSerializer.serialize({
      root: this.modules.sceneManager.sceneGraph,
      loadedModels: this.loadedModels,
      summary: this.buildSceneSummary(),
      platformState: {
        measurements: this.modules.measurementManager.state,
        annotations: this.modules.annotationManager.state,
        overlays: this.modules.overlayManager.state,
        textures: this.modules.textureManager.state,
        assetCache: debugState.assetCache,
        assetPipeline: debugState.assetPipeline,
        inspector: this.modules.inspectorManager.state,
        performance: this.modules.performanceProfiler.state,
      },
      sdkVersion: SDK_VERSION,
    })
  }

  public getExporterState(): Readonly<ExporterState> {
    this.assertRunning('getExporterState')
    return this.exporterManager.state
  }

  public exportSceneJson(options?: SceneJsonExportOptions): ExportArtifact {
    this.assertRunning('exportSceneJson')
    return this.exporterManager.exportSceneJson(options)
  }

  public supportsExport(kind: ExporterState['supportedKinds'][number]): boolean {
    this.assertRunning('supportsExport')
    return this.exporterManager.supports(kind)
  }

  public clearModels(): void {
    this.assertRunning('clearModels')

    if (this.loadedModels.size === 0) {
      return
    }

    const clearedCount = this.disposeLoadedModels()

    this.syncSceneDiagnostics()

    this.context.diagnosticsManager.recordEvent({
      level: 'info',
      module: 'EngineKernel',
      event: 'modelsCleared',
      message: 'Loaded models cleared successfully.',
      phase: 'runtime',
      context: {
        count: clearedCount,
      },
    })
  }

  public on<TEventKey extends EventKey<EngineEventMap>>(
    event: TEventKey,
    handler: EventHandler<EngineEventMap, TEventKey>
  ): () => void {
    this.assertRunning('on')
    this.context.eventBus.on(event, handler)
    return (): void => {
      this.off(event, handler)
    }
  }

  public off<TEventKey extends EventKey<EngineEventMap>>(
    event: TEventKey,
    handler: EventHandler<EngineEventMap, TEventKey>
  ): void {
    if (this.runtimeState === 'disposed') {
      return
    }

    this.context.eventBus.off(event, handler)
  }

  public getDiagnosticsSnapshot(): DiagnosticsSnapshot {
    if (this.runtimeState !== 'disposed') {
      this.syncManagedCapabilityDiagnostics()
      this.syncSceneDiagnostics()
    }

    return this.context.diagnosticsManager.getSnapshot()
  }

  public async dispose(): Promise<void> {
    if (this.runtimeState === 'disposed') {
      this.context.diagnosticsManager.recordError({
        code: CORE_ERROR_CODES.ENGINE_ALREADY_DISPOSED,
        level: 'warn',
        message: 'Engine kernel has already been disposed.',
        module: 'EngineKernel',
        phase: 'dispose',
        action: 'dispose',
      })
      return
    }

    this.context.diagnosticsManager.recordEvent({
      level: 'info',
      module: 'EngineKernel',
      event: 'engineDisposeStart',
      message: 'Engine kernel dispose started.',
      phase: 'dispose',
    })

    try {
      this.disposeLoadedModels()
      await this.lifecycleManager.runPhase('dispose')
      this.setState('disposed')
      this.context.diagnosticsManager.recordEvent({
        level: 'info',
        module: 'EngineKernel',
        event: 'engineDisposed',
        message: 'Engine kernel disposed successfully.',
        phase: 'dispose',
      })
    } catch (error) {
      const normalizedError = normalizeToCerebroErrorPayload(error, {
        code: CORE_ERROR_CODES.ENGINE_DISPOSE_FAILED,
        level: 'error',
        message: 'Engine kernel dispose failed.',
        module: 'EngineKernel',
        phase: 'dispose',
        action: 'dispose',
      })

      this.context.diagnosticsManager.recordError(normalizedError)
      throw createCerebroErrorFromPayload(normalizedError)
    } finally {
      // 即使模块销毁过程中出现异常，也要尽量保证事件监听和 DOM 容器被兜底清空。
      this.loadedModels.clear()
      this.context.diagnosticsManager.setSceneState({
        rootChildren: 0,
        totalObjects: 0,
        loadedModelCount: 0,
        loadedModelNames: [],
      })
      this.context.eventBus.clear()
      this.exporterManager.dispose()
      this.container.innerHTML = ''
      this.setState('disposed')
    }
  }

  public get state(): EngineRuntimeState {
    return this.runtimeState
  }

  private async initialize(): Promise<void> {
    this.setState('initializing')
    this.context.diagnosticsManager.recordEvent({
      level: 'info',
      module: 'EngineKernel',
      event: 'engineInitializeStart',
      message: 'Engine kernel initialization started.',
      phase: 'init',
    })

    try {
      await this.lifecycleManager.runPhase('register')
      await this.lifecycleManager.runPhase('init')
      this.modules.viewportManager.sync()
      await this.lifecycleManager.runPhase('start')
      this.syncManagedCapabilityDiagnostics()

      this.context.diagnosticsManager.recordEvent({
        level: 'info',
        module: 'EngineKernel',
        event: 'engineInitialized',
        message: 'Engine kernel initialized successfully.',
        phase: 'start',
      })

      this.setState('running')
      this.syncSceneDiagnostics()
    } catch (error) {
      const normalizedError = normalizeToCerebroErrorPayload(error, {
        code: CORE_ERROR_CODES.ENGINE_INIT_FAILED,
        level: 'fatal',
        message: 'Failed to initialize engine kernel.',
        module: 'EngineKernel',
        phase: 'init',
        action: 'initialize',
      })

      this.context.diagnosticsManager.recordError(normalizedError)
      this.context.diagnosticsManager.recordEvent({
        level: 'error',
        module: 'EngineKernel',
        event: 'engineInitializeFailed',
        message: 'Engine kernel initialization failed.',
        code: normalizedError.code,
        phase: 'init',
        context: {
          state: this.runtimeState,
        },
      })
      // 初始化失败后的清理不能覆盖主错误，但仍然必须执行，避免留下半初始化状态。
      await this.safeCleanupAfterInitializationFailure()
      this.setState('idle')
      throw createCerebroErrorFromPayload(normalizedError)
    }
  }

  private integrateModel(model: Object3D): void {
    this.modules.objectManager.add(model)
    this.loadedModels.add(model)
    this.modules.animationManager.registerObject(model)
    const bounds = this.modules.boundsManager.calculate(model)
    this.modules.lightingManager.adjustToBounds(bounds)
    this.syncSceneDiagnostics()

    this.context.eventBus.emit('modelBoundsCalculated', {
      box: bounds.box,
      center: bounds.center,
      size: bounds.size,
      maxDim: bounds.maxDim,
    })
  }

  private toSceneObjectSnapshot(object: Object3D): SceneObjectSnapshot {
    return {
      name: object.name.length > 0 ? object.name : null,
      type: object.type,
      visible: object.visible,
      childCount: object.children.length,
    }
  }

  private buildSceneSummary(): SceneSummary {
    const sceneGraph = this.modules.sceneManager.sceneGraph
    let totalObjects = 0

    sceneGraph.traverse(() => {
      totalObjects += 1
    })

    return {
      rootChildren: sceneGraph.children.length,
      totalObjects,
      loadedModelCount: this.loadedModels.size,
      loadedModelNames: [...this.loadedModels]
        .map((model) => model.name)
        .filter((name): name is string => name.length > 0),
    }
  }

  private syncSceneDiagnostics(): void {
    this.context.diagnosticsManager.setSceneState(this.buildSceneSummary())
  }

  private syncManagedCapabilityDiagnostics(): void {
    this.modules.capabilityManager.setManagedFeatureSupport(
      'environment',
      this.modules.environmentManager.state.support
    )
    this.modules.capabilityManager.setManagedFeatureSupport(
      'postprocessing',
      this.modules.postProcessingManager.state.support
    )
    this.modules.capabilityManager.setManagedFeatureSupport(
      'shadow',
      this.modules.shadowManager.state.support
    )
    this.modules.capabilityManager.setManagedFeatureSupport(
      'webgpuPostfx',
      this.modules.webgpuPostFXManager.state.support
    )
    this.modules.capabilityManager.setManagedFeatureSupport(
      'xr',
      this.modules.xrManager.state.support
    )
    this.modules.capabilityManager.setManagedFeatureSupport(
      'physics',
      this.modules.physicsManager.state.support
    )
    this.context.diagnosticsManager.setRendererState(
      this.modules.capabilityManager.toCurrentRendererDiagnosticsState(
        this.runtimeState !== 'idle' && this.runtimeState !== 'disposed'
      )
    )
  }

  private withSceneObjectByName(
    name: string,
    callback: (object: Object3D) => boolean | void
  ): boolean {
    const object = this.modules.objectManager.findByName(name)

    if (!object) {
      return false
    }

    const result = callback(object)
    return typeof result === 'boolean' ? result : true
  }

  private withSelectedSceneObject(
    callback: (object: Object3D) => boolean | void
  ): boolean {
    const object = this.getSelectedSceneObject()

    if (!object) {
      return false
    }

    const result = callback(object)
    return typeof result === 'boolean' ? result : true
  }

  private getSelectedSceneObject(): Object3D | null {
    const selection = this.modules.selectionManager.current

    if (!selection) {
      return null
    }

    const object = this.modules.objectManager.findById(selection.objectId)

    if (!object) {
      return null
    }

    return object
  }

  private resolveAdjacentClipName(object: Object3D, direction: 1 | -1): string | null {
    const clips = this.modules.animationManager.listClips(object)

    if (clips.length === 0) {
      return null
    }

    const activeClipName = this.getPreferredActiveClipName(object)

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

  private resolveRandomClipName(
    object: Object3D,
    options?: AnimationRandomTransitionOptions
  ): string | null {
    const clips = this.modules.animationManager.listClips(object)

    if (clips.length === 0) {
      return null
    }

    const activeClipName = this.getPreferredActiveClipName(object)
    const randomMode = this.resolveRandomTransitionMode(options)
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
    const sampledRandomValue = Math.random()
    const randomValue = Number.isFinite(sampledRandomValue) ? sampledRandomValue : 0
    const clipIndex = Math.min(
      resolvedCandidates.length - 1,
      Math.max(0, Math.floor(randomValue * resolvedCandidates.length))
    )

    return resolvedCandidates[clipIndex]?.name ?? null
  }

  private resolveRandomTransitionMode(
    options?: AnimationRandomTransitionOptions
  ): AnimationRandomTransitionMode {
    if (options?.mode) {
      return options.mode
    }

    return options?.allowCurrentClip === true ? 'allow-current' : 'avoid-current'
  }

  private getPreferredActiveClipName(object: Object3D): string | null {
    const activeClips = this.modules.animationManager.state.activeClips.filter(
      (clip) => clip.objectId === object.uuid
    )

    if (activeClips.length === 0) {
      return null
    }

    return activeClips[activeClips.length - 1]?.clipName ?? null
  }

  private disposeLoadedModels(): number {
    this.modules.animationManager.stopAll()
    this.modules.highlightManager.clear()
    this.modules.selectionManager.clear()
    this.modules.gizmoManager.detach()
    this.modules.shadowManager.clearAll()
    this.modules.textureManager.clearAll()
    this.modules.materialManager.clearAllScopes()
    this.modules.measurementManager.clearAll()
    this.modules.annotationManager.clearAll()
    this.modules.overlayManager.clearAll()

    const models = [...this.loadedModels]
    models.forEach((model) => {
      this.modules.animationManager.unregisterObject(model)
      this.modules.objectManager.disposeObject(model)
      this.modules.modelLoaderManager.releaseLoadedModel(model)
      this.loadedModels.delete(model)
    })

    return models.length
  }

  private discardUnintegratedModel(model: Object3D): void {
    this.modules.objectManager.disposeObject(model)
    this.modules.modelLoaderManager.releaseLoadedModel(model)
  }

  private assertRunning(action: string): void {
    if (this.runtimeState === 'running') {
      return
    }

    const error = new CerebroError({
      code: CORE_ERROR_CODES.ENGINE_INVALID_STATE,
      level: 'error',
      message: `Engine is not ready for "${action}" while state is "${this.runtimeState}".`,
      module: 'EngineKernel',
      phase: 'runtime',
      action,
      context: {
        state: this.runtimeState,
      },
      suggestion: 'Wait for create() to resolve successfully before calling engine APIs.',
    })

    this.context.diagnosticsManager.recordError(error.payload)
    throw error
  }

  private async safeCleanupAfterInitializationFailure(): Promise<void> {
    try {
      await this.lifecycleManager.runPhase('dispose')
    } catch (cleanupError) {
      this.context.diagnosticsManager.recordError({
        code: CORE_ERROR_CODES.ENGINE_CLEANUP_FAILED,
        level: 'error',
        message: 'Failed to cleanup partially initialized engine kernel.',
        module: 'EngineKernel',
        phase: 'dispose',
        action: 'safeCleanupAfterInitializationFailure',
        cause: cleanupError,
        fallbackApplied: true,
        fallbackTarget: 'eventBus.clear/container.innerHTML',
      })
    } finally {
      this.context.eventBus.clear()
      this.container.innerHTML = ''
    }
  }

  private setState(state: EngineRuntimeState): void {
    this.runtimeState = state
    this.context.diagnosticsManager.setEngineState(state)
  }
}

function resolveContainer(container: EngineContainer): HTMLElement {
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

