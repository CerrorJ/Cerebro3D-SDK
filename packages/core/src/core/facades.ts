import type {
  AnimationClipSnapshot,
  AnimationPlaybackOptions,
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
import type { SupportedModelExtension } from '../assets/types'
import type {
  ComputeResourceDefinition,
  ComputeState,
  ComputeTaskDefinition,
} from '../compute/types'
import type { DebugPanelState } from '../debug/types'
import type { CapabilitySummary } from '../diagnostics/types'
import type { EnvironmentState } from '../environment/types'
import type { EngineEventMap } from '../events/event-map'
import type { EventHandler, EventKey } from '../events/event-types'
import type {
  ExportArtifact,
  ExportArtifactKind,
  ExporterState,
  SceneJsonExportOptions,
} from '../exporters/types'
import type { GizmoMode, GizmoSpace, GizmoState } from '../gizmo/types'
import type { HighlightState } from '../highlight/types'
import type { InspectorState } from '../inspector/types'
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
  PhysicsBackendDefinition,
  PhysicsBodyDefinition,
  PhysicsState,
  PhysicsWorldDefinition,
} from '../physics/types'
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
import type {
  DataTextureRegistrationOptions,
  MediaTextureRegistrationOptions,
  RegisteredTextureSnapshot,
  TextureChannel,
  TextureState,
} from '../textures/types'
import type { RenderBackendState, ViewportState } from '../render/types'
import type { SceneSerializationSnapshot } from '../scene/serialization'
import type { TransformInput } from '../scene/types'
import type { ShadowQualityPreset, ShadowState } from '../shadow/types'
import type { TimeState } from '../time/types'
import type { TSLGraphDefinition, TSLState } from '../tsl/types'
import type {
  XRCapabilityDefinition,
  XRSessionDefinition,
  XRState,
} from '../xr/types'

/**
 * 资源门面。
 */
export interface AssetFacade {
  /**
   * 加载本地模型文件。
   */
  loadLocalModel(file: File): Promise<void>

  /**
   * 从远程地址加载模型。
   */
  loadModelFromURL(
    url: string,
    extension?: SupportedModelExtension
  ): Promise<void>

  /**
   * 清理当前已加载模型及其关联资源。
   */
  clear(): void
}

/**
 * 辅助对象门面。
 */
export interface HelperFacade {
  /**
   * 控制默认网格辅助线是否可见。
   */
  setGridVisible(visible: boolean): void

  /**
   * 控制默认坐标轴辅助线是否可见。
   */
  setAxesVisible(visible: boolean): void
}

/**
 * 当前渲染后端与能力摘要。
 */
export interface AnnotationFacade {
  readonly state: Readonly<AnnotationState>

  addWorldLabel(
    text: string,
    position: AnnotationPointInput,
    options?: AnnotationCreateOptions
  ): AnnotationSnapshot

  addObjectLabel(
    objectName: string,
    text: string,
    options?: AnnotationCreateOptions
  ): AnnotationSnapshot | null

  update(id: string, options: AnnotationUpdateOptions): AnnotationSnapshot | null

  setVisible(id: string, visible: boolean): boolean

  clear(id: string): boolean

  clearAll(): void
}

export interface InspectorFacade {
  readonly state: Readonly<InspectorState>
}

export interface PerformanceFacade {
  readonly state: Readonly<PerformanceProfilerState>
}

export interface DebugFacade {
  readonly state: Readonly<DebugPanelState>
}

export interface OverlayFacade {
  readonly state: Readonly<OverlayState>

  addCss3DWorld(
    content: string,
    position: OverlayPoint3DInput,
    options?: OverlayCreateOptions
  ): OverlaySnapshot

  addCss3DObject(
    objectName: string,
    content: string,
    options?: OverlayCreateOptions
  ): OverlaySnapshot | null

  addHudItem(
    content: string,
    position: OverlayScreenPointInput,
    options?: OverlayCreateOptions
  ): OverlaySnapshot

  update(id: string, options: OverlayUpdateOptions): OverlaySnapshot | null

  setVisible(id: string, visible: boolean): boolean

  clear(id: string): boolean

  clearAll(): void
}

export interface ExporterFacade {
  readonly state: Readonly<ExporterState>

  exportSceneJson(options?: SceneJsonExportOptions): ExportArtifact

  supports(kind: ExportArtifactKind): boolean
}

export interface CapabilityState {
  backend: RenderBackendState
  features: string[]
  summary: CapabilitySummary
}

/**
 * 能力门面。
 * 用于以稳定语义读取当前渲染后端和能力状态。
 */
export interface CapabilityFacade {
  /**
   * 当前能力状态快照。
   * 其中 `features` 同时承接底层 backend capability 标记与受管 feature gate 标记。
   */
  readonly state: Readonly<CapabilityState>

  /**
   * 判断当前运行环境是否具备某项已启用特性。
   * 既支持 `backend:webgl` 这类底层 capability token，也支持 `environment` / `postprocessing` / `shadow`
   * 以及 `feature:environment[:enabled|disabled]` 一类受管 feature gate 查询。
   */
  hasFeature(feature: string): boolean
}

/**
 * 场景对象快照。
 */
export interface SceneObjectSnapshot {
  name: string | null
  type: string
  visible: boolean
  childCount: number
}

/**
 * 场景对象包围快照。
 */
export interface SceneBoundsSnapshot {
  center: [number, number, number]
  size: [number, number, number]
  maxDim: number
}

/**
 * 场景摘要快照。
 */
export interface SceneSummary {
  rootChildren: number
  totalObjects: number
  loadedModelCount: number
  loadedModelNames: string[]
}

/**
 * 场景门面。
 * 先提供只读和最小查询能力，避免直接暴露 Three.js 根场景实例。
 */
export interface SceneFacade {
  /**
   * 当前场景摘要快照。
   */
  readonly summary: Readonly<SceneSummary>

  /**
   * 按名称查找场景对象快照。
   */
  findByName(name: string): SceneObjectSnapshot | null

  /**
   * 按名称获取对象包围信息快照。
   */
  getBoundsByName(name: string): SceneBoundsSnapshot | null

  serialize(): SceneSerializationSnapshot
}

/**
 * 相机状态快照。
 */
export interface CameraState {
  position: [number, number, number]
  aspect: number
  fov: number
  near: number
  far: number
}

/**
 * 相机门面。
 */
export interface CameraFacade {
  /**
   * 当前相机状态快照。
   */
  readonly state: Readonly<CameraState>
}

/**
 * 选择门面。
 */
export interface SelectionFacade {
  /**
   * 当前选中对象快照。
   */
  readonly current: Readonly<SelectionSnapshot> | null

  /**
   * 按名称选择场景对象。
   */
  selectByName(name: string): boolean

  /**
   * 清空当前选择。
   */
  clear(): void
}

export interface GizmoFacade {
  readonly state: Readonly<GizmoState>
  setEnabled(enabled: boolean): void
  setMode(mode: GizmoMode): void
  setSpace(space: GizmoSpace): void
  attachByName(name: string): boolean
  attachSelection(): boolean
  detach(): void
}

/**
 * 环境门面。
 */
export interface EnvironmentFacade {
  /**
   * 当前环境状态快照。
   */
  readonly state: Readonly<EnvironmentState>

  /**
   * 设置场景背景色。
   */
  setBackgroundColor(color: string | number): void

  /**
   * 从远程地址加载背景贴图；支持常规等距全景图和 `.hdr`。
   */
  setBackgroundMapFromURL(url: string): Promise<void>

  /**
   * 设置背景层强度。
   */
  setBackgroundIntensity(intensity: number): void

  /**
   * 设置背景层水平旋转角度。
   */
  setBackgroundRotationDegrees(rotationDegrees: number): void

  /**
   * 清空当前背景。
   */
  clearBackground(): void

  /**
   * 从远程地址加载环境贴图；支持常规等距全景图和 `.hdr`。
   */
  setEnvironmentMapFromURL(url: string): Promise<void>

  /**
   * 设置环境层强度。
   */
  setEnvironmentIntensity(intensity: number): void

  /**
   * 设置环境层水平旋转角度。
   */
  setEnvironmentRotationDegrees(rotationDegrees: number): void

  /**
   * 清空当前环境贴图。
   */
  clearEnvironment(): void
}

/**
 * 材质门面。
 */
export interface MaterialFacade {
  /**
   * 当前材质覆盖状态快照。
   */
  readonly state: Readonly<MaterialState>

  /**
   * 按名称对目标对象应用颜色覆盖。
   */
  applyColorByName(name: string, color: string | number): boolean

  /**
   * 对当前选中对象应用颜色覆盖。
   */
  applyColorToSelection(color: string | number): boolean

  /**
   * 按名称切换目标对象的线框状态。
   */
  setWireframeByName(name: string, enabled: boolean): boolean

  /**
   * 切换当前选中对象的线框状态。
   */
  setWireframeOnSelection(enabled: boolean): boolean

  /**
   * 按名称清理目标对象上的材质覆盖。
   */
  clearByName(name: string): boolean

  /**
   * 清理当前选中对象上的材质覆盖。
   */
  clearSelection(): boolean

  /**
   * 清理当前全部材质覆盖。
   */
  clearAll(): void
}

/**
 * Measurement facade.
 */
export interface MeasurementFacade {
  readonly state: Readonly<MeasurementState>

  measureDistanceBetweenPoints(
    from: MeasurementPointInput,
    to: MeasurementPointInput,
    options?: { id?: string; label?: string | null; createdAt?: number }
  ): DistanceMeasurementSnapshot

  measureDistanceBetweenObjects(
    fromName: string,
    toName: string,
    options?: { id?: string; label?: string | null; createdAt?: number }
  ): DistanceMeasurementSnapshot | null

  measureAngleBetweenPoints(
    from: MeasurementPointInput,
    vertex: MeasurementPointInput,
    to: MeasurementPointInput,
    options?: { id?: string; label?: string | null; createdAt?: number }
  ): AngleMeasurementSnapshot

  measureTriangleAreaBetweenPoints(
    a: MeasurementPointInput,
    b: MeasurementPointInput,
    c: MeasurementPointInput,
    options?: { id?: string; label?: string | null; createdAt?: number }
  ): AreaMeasurementSnapshot

  clear(id: string): boolean

  clearAll(): void
}

/**
 * Highlight facade.
 */
export interface HighlightFacade {
  /**
   * 当前高亮状态快照。
   */
  readonly state: Readonly<HighlightState>

  /**
   * 切换 hover 高亮。
   */
  setHoverEnabled(enabled: boolean): void

  /**
   * 切换 selection 高亮。
   */
  setSelectionEnabled(enabled: boolean): void

  /**
   * 设置 hover 高亮颜色。
   */
  setHoverColor(color: string | number): void

  /**
   * 设置 selection 高亮颜色。
   */
  setSelectionColor(color: string | number): void

  /**
   * 清理当前全部高亮状态。
   */
  clear(): void
}

/**
 * 纹理门面。
 */
export interface TextureFacade {
  /**
   * 当前纹理覆盖与缓存状态快照。
   */
  readonly state: Readonly<TextureState>

  /**
   * 按名称对目标对象应用颜色贴图。
   */
  applyColorMapByName(name: string, url: string): Promise<boolean>

  /**
   * 对当前选中对象应用颜色贴图。
   */
  applyColorMapToSelection(url: string): Promise<boolean>

  /**
   * 按名称对目标对象应用法线贴图。
   */
  applyNormalMapByName(name: string, url: string): Promise<boolean>

  /**
   * 对当前选中对象应用法线贴图。
   */
  applyNormalMapToSelection(url: string): Promise<boolean>

  /**
   * 按名称对目标对象应用粗糙度贴图。
   */
  applyRoughnessMapByName(name: string, url: string): Promise<boolean>

  /**
   * 对当前选中对象应用粗糙度贴图。
   */
  applyRoughnessMapToSelection(url: string): Promise<boolean>

  /**
   * 按名称对目标对象应用金属度贴图。
   */
  applyMetalnessMapByName(name: string, url: string): Promise<boolean>

  /**
   * 对当前选中对象应用金属度贴图。
   */
  applyMetalnessMapToSelection(url: string): Promise<boolean>

  registerDataTexture(
    data: BufferSource,
    options: DataTextureRegistrationOptions
  ): RegisteredTextureSnapshot

  registerCanvasTexture(
    canvas: HTMLCanvasElement | OffscreenCanvas,
    options?: MediaTextureRegistrationOptions
  ): RegisteredTextureSnapshot

  registerVideoTexture(
    video: HTMLVideoElement,
    options?: MediaTextureRegistrationOptions
  ): RegisteredTextureSnapshot

  clearRegisteredTexture(id: string): boolean

  clearRegisteredTextures(): void

  /**
   * 按名称清理目标对象上的单个纹理通道覆盖。
   */
  clearChannelByName(name: string, channel: TextureChannel): boolean

  /**
   * 清理当前选中对象上的单个纹理通道覆盖。
   */
  clearSelectionChannel(channel: TextureChannel): boolean

  /**
   * 按名称清理目标对象上的纹理覆盖。
   */
  clearByName(name: string): boolean

  /**
   * 清理当前选中对象上的纹理覆盖。
   */
  clearSelection(): boolean

  /**
   * 清理当前全部纹理覆盖。
   */
  clearAll(): void
}

/**
 * 变换门面。
 */
export interface TransformFacade {
  /**
   * 按名称设置目标对象位置。
   */
  setPositionByName(name: string, position: [number, number, number]): boolean

  /**
   * 设置当前选中对象位置。
   */
  setPositionOnSelection(position: [number, number, number]): boolean

  /**
   * 按名称设置目标对象旋转。
   */
  setRotationByName(name: string, rotation: [number, number, number]): boolean

  /**
   * 设置当前选中对象旋转。
   */
  setRotationOnSelection(rotation: [number, number, number]): boolean

  /**
   * 按名称设置目标对象缩放。
   */
  setScaleByName(name: string, scale: [number, number, number]): boolean

  /**
   * 设置当前选中对象缩放。
   */
  setScaleOnSelection(scale: [number, number, number]): boolean

  /**
   * 按名称设置目标对象完整变换。
   */
  setByName(name: string, transform: TransformInput): boolean

  /**
   * 设置当前选中对象完整变换。
   */
  setOnSelection(transform: TransformInput): boolean

  /**
   * 按名称让目标对象朝向某个世界坐标。
   */
  lookAtByName(name: string, target: [number, number, number]): boolean

  /**
   * 让当前选中对象朝向某个世界坐标。
   */
  lookAtSelection(target: [number, number, number]): boolean

  /**
   * 按名称重置目标对象变换。
   */
  resetByName(name: string): boolean

  /**
   * 重置当前选中对象变换。
   */
  resetSelection(): boolean
}

/**
 * 阴影门面。
 */
export interface ShadowFacade {
  /**
   * 当前阴影状态快照。
   */
  readonly state: Readonly<ShadowState>

  /**
   * 切换全局阴影开关。
   */
  setEnabled(enabled: boolean): void

  /**
   * 设置阴影质量预设。
   */
  setQuality(quality: ShadowQualityPreset): void

  /**
   * 设置阴影 bias。
   */
  setBias(bias: number): void

  /**
   * 设置阴影 normal bias。
   */
  setNormalBias(normalBias: number): void

  /**
   * 设置阴影视锥覆盖范围。
   */
  setCoverage(coverage: number): void

  /**
   * 设置阴影最大作用距离。
   */
  setMaxDistance(maxDistance: number): void

  /**
   * 按名称切换对象投射阴影。
   */
  setCastByName(name: string, enabled: boolean): boolean

  /**
   * 切换当前选中对象投射阴影。
   */
  setCastOnSelection(enabled: boolean): boolean

  /**
   * 按名称切换对象接收阴影。
   */
  setReceiveByName(name: string, enabled: boolean): boolean

  /**
   * 切换当前选中对象接收阴影。
   */
  setReceiveOnSelection(enabled: boolean): boolean

  /**
   * 按名称清理对象阴影状态。
   */
  clearByName(name: string): boolean

  /**
   * 清理当前选中对象阴影状态。
   */
  clearSelection(): boolean

  /**
   * 清理全部阴影对象状态。
   */
  clearAll(): void
}

/**
 * 后处理门面。
 */
export interface PostProcessingFacade {
  /**
   * 当前后处理状态快照。
   */
  readonly state: Readonly<PostProcessingState>

  /**
   * 切换后处理主开关。
   */
  setEnabled(enabled: boolean): void

  /**
   * 应用一组稳定的后处理组合预设。
   */
  applyPreset(preset: PostProcessingPreset): void

  /**
   * 应用稳定的后处理性能质量档位。
   */
  applyQualityProfile(profile: PostProcessingQualityProfile): void

  /**
   * 应用面向业务状态切换的稳定视图模式。
   */
  applyViewMode(mode: PostProcessingViewMode): void

  /**
   * 设置稳定的后处理 pass 排序语义。
   */
  setPassOrder(passOrder: PostProcessingPassOrder): void

  /**
   * 应用稳定的 Bloom 风格语义。
   */
  applyBloomStyle(style: PostProcessingBloomStyle): void

  /**
   * 应用稳定的 Outline 风格语义。
   */
  applyOutlineStyle(style: PostProcessingOutlineStyle): void

  /**
   * 设置稳定的 Outline 作用域语义。
   */
  setOutlineScope(scope: PostProcessingOutlineScope): void

  /**
   * 恢复当前基础后处理语义并清空叠加覆盖。
   */
  restoreBaseSemantic(): void

  /**
   * 应用稳定的视觉组合风格语义。
   */
  applyVisualStyle(style: PostProcessingVisualStyle): void

  /**
   * 应用稳定的抗锯齿风格语义。
   */
  applyAntiAliasingStyle(style: PostProcessingAntiAliasingStyle): void

  /**
   * 应用稳定的输出风格语义。
   */
  applyOutputStyle(style: PostProcessingOutputStyle): void

  /**
   * 设置后处理内部渲染缩放。
   */
  setResolutionScale(scale: number): void

  /**
   * 设置稳定的后处理分辨率策略。
   */
  setResolutionStrategy(strategy: PostProcessingResolutionStrategy): void

  /**
   * 设置 Tone Mapping 语义。
   */
  setToneMapping(toneMapping: PostProcessingToneMapping): void

  /**
   * 设置 Tone Mapping 曝光值。
   */
  setToneMappingExposure(exposure: number): void

  /**
   * 设置输出色彩空间。
   */
  setOutputColorSpace(outputColorSpace: PostProcessingOutputColorSpace): void

  setOutlineEnabled(enabled: boolean): void

  /**
   * 切换 Bloom。
   */
  setBloomEnabled(enabled: boolean): void

  /**
   * 切换 FXAA。
   */
  setFxaaEnabled(enabled: boolean): void

  /**
   * 设置 Bloom 强度。
   */
  setBloomStrength(strength: number): void

  /**
   * 设置 Bloom 半径。
   */
  setBloomRadius(radius: number): void

  /**
   * 设置 Bloom 阈值。
   */
  setBloomThreshold(threshold: number): void
}

/**
 * 时间门面。
 */
export interface TimeFacade {
  /**
   * 当前时间状态快照。
   */
  readonly state: Readonly<TimeState>

  /**
   * 设置时间缩放倍率。
   */
  setTimeScale(scale: number): void

  /**
   * 暂停时间推进。
   */
  pause(): void

  /**
   * 恢复时间推进。
   */
  resume(): void

  /**
   * 重置时间状态。
   */
  reset(): void
}

/**
 * 动画门面。
 */
export interface AnimationFacade {
  /**
   * 当前动画状态快照。
   */
  readonly state: Readonly<AnimationState>

  /**
   * 按名称列出对象上的动画片段。
   */
  listClipsByName(name: string): AnimationClipSnapshot[]

  /**
   * 列出当前选中对象上的动画片段。
   */
  listSelectionClips(): AnimationClipSnapshot[]

  /**
   * 按名称播放对象上的动画片段；未指定名称时默认播放第一个。
   */
  playClipByName(
    name: string,
    clipName?: string,
    options?: AnimationPlaybackOptions
  ): boolean

  /**
   * 按名称按顺序播放对象上的一组动画片段。
   */
  playSequenceByName(
    name: string,
    clipNames: string[],
    options?: AnimationSequenceOptions
  ): boolean

  /**
   * 按名称以显式过渡语义切到目标动画片段。
   */
  transitionClipByName(
    name: string,
    clipName: string,
    options: AnimationTransitionOptions
  ): boolean

  /**
   * 以显式过渡语义随机切到指定对象上的另一段动画片段。
   * 支持通过 `mode` 指定避开当前 clip、允许当前 clip 或仅在空闲 clip 中随机。
   */
  transitionToRandomClipByName(
    name: string,
    options: AnimationRandomTransitionOptions
  ): boolean

  /**
   * 播放当前选中对象上的动画片段；未指定名称时默认播放第一个。
   */
  playSelectionClip(clipName?: string, options?: AnimationPlaybackOptions): boolean

  /**
   * 按当前列表顺序播放当前选中对象上的一组动画片段。
   */
  playSelectionSequence(
    clipNames: string[],
    options?: AnimationSequenceOptions
  ): boolean

  /**
   * 以显式过渡语义切到当前选中对象上的目标动画片段。
   */
  transitionSelectionClip(
    clipName: string,
    options: AnimationTransitionOptions
  ): boolean

  /**
   * 以显式过渡语义切到当前选中对象上的下一段动画片段。
   */
  transitionToNextSelectionClip(options: AnimationTransitionOptions): boolean

  /**
   * 以显式过渡语义切到当前选中对象上的上一段动画片段。
   */
  transitionToPreviousSelectionClip(options: AnimationTransitionOptions): boolean

  /**
   * 以显式过渡语义随机切到当前选中对象上的另一段动画片段。
   * 支持通过 `mode` 指定避开当前 clip、允许当前 clip 或仅在空闲 clip 中随机。
   */
  transitionToRandomSelectionClip(options: AnimationRandomTransitionOptions): boolean
  pauseByName(name: string): boolean
  pauseSelection(): boolean
  pauseAll(): void
  resumeByName(name: string): boolean
  resumeSelection(): boolean
  resumeAll(): void

  /**
   * 按名称停止对象上的动画。
   */
  stopByName(name: string): boolean

  /**
   * 停止当前选中对象上的动画。
   */
  stopSelection(): boolean

  /**
   * 停止全部动画。
   */
  stopAll(): void
}

export interface ComputeFacade {
  /**
   * 当前 compute 任务状态快照。
   */
  readonly state: Readonly<ComputeState>

  /**
   * 注册一个受控 compute resource 定义。
   */
  registerResource(definition: ComputeResourceDefinition): boolean

  /**
   * 注册一个最小 compute 任务定义。
   */
  registerTask(definition: ComputeTaskDefinition): boolean

  /**
   * 注销一个已注册的 compute resource。
   */
  unregisterResource(resourceId: string): boolean

  /**
   * 注销一个已注册的 compute 任务。
   */
  unregisterTask(taskId: string): boolean

  /**
   * 执行指定 compute 任务。
   */
  runTask(taskId: string): Promise<void>
}

export interface TSLFacade {
  /**
   * 当前 TSL 图状态快照。
   */
  readonly state: Readonly<TSLState>

  /**
   * 注册一个最小 TSL 图定义。
   */
  registerGraph(definition: TSLGraphDefinition): boolean

  /**
   * 注销一个已注册的 TSL 图。
   */
  unregisterGraph(graphId: string): boolean

  /**
   * 激活指定 TSL 图。
   */
  activateGraph(graphId: string): Promise<void>

  /**
   * 停用指定 TSL 图。
   */
  deactivateGraph(graphId: string): Promise<boolean>
}

export interface WebGPUPostFXFacade {
  /**
   * 当前 WebGPU post-FX 状态快照。
   */
  readonly state: Readonly<WebGPUPostFXState>
  registerPipeline(definition: WebGPUPostFXPipelineDefinition): boolean

  /**
   * 注册一个最小 WebGPU post-FX effect 定义。
   */
  registerEffect(definition: WebGPUPostFXEffectDefinition): boolean
  unregisterPipeline(pipelineId: string): boolean

  /**
   * 注销一个已注册的 WebGPU post-FX effect。
   */
  unregisterEffect(effectId: string): boolean

  /**
   * 启用指定 WebGPU post-FX effect。
   */
  enableEffect(effectId: string): Promise<void>

  /**
   * 停用指定 WebGPU post-FX effect。
   */
  disableEffect(effectId: string): Promise<boolean>
}

export interface XRFacade {
  /**
   * 当前 XR 状态快照。
   */
  readonly state: Readonly<XRState>

  /**
   * 注册一个最小 XR capability 定义。
   */
  registerCapability(definition: XRCapabilityDefinition): boolean

  /**
   * 注册一个最小 XR session 定义。
   */
  registerSession(definition: XRSessionDefinition): boolean

  /**
   * 注销一个已注册的 XR capability。
   */
  unregisterCapability(capabilityId: string): boolean

  /**
   * 注销一个已注册的 XR session。
   */
  unregisterSession(sessionId: string): boolean

  /**
   * 启动指定 XR session。
   */
  startSession(sessionId: string): Promise<void>

  /**
   * 停止指定 XR session。
   */
  stopSession(sessionId: string): Promise<boolean>
}

export interface PhysicsFacade {
  /**
   * 当前 physics 状态快照。
   */
  readonly state: Readonly<PhysicsState>

  /**
   * 注册一个最小 physics backend 定义。
   */
  registerBackend(definition: PhysicsBackendDefinition): boolean

  /**
   * 注册一个最小 physics world 定义。
   */
  registerWorld(definition: PhysicsWorldDefinition): boolean

  /**
   * 注销一个已注册的 physics backend。
   */
  unregisterBackend(backendId: string): boolean

  /**
   * 注销一个已注册的 physics world。
   */
  unregisterWorld(worldId: string): boolean

  /**
   * 注册一个最小 physics body 映射。
   */
  registerBody(definition: PhysicsBodyDefinition): boolean

  /**
   * 注销一个已注册的 physics body。
   */
  unregisterBody(bodyId: string): boolean

  /**
   * 启动指定 physics world。
   */
  startWorld(worldId: string): Promise<void>

  /**
   * 停止指定 physics world。
   */
  stopWorld(worldId: string): Promise<boolean>

  /**
   * 对指定 physics world 执行一次显式 step。
   */
  stepWorld(worldId: string, deltaSeconds: number): Promise<void>
}

/**
 * 渲染门面。
 */
export interface RenderFacade {
  /**
   * 当前渲染画布元素。
   */
  readonly canvas: HTMLCanvasElement

  /**
   * 当前视口状态快照。
   */
  readonly viewport: Readonly<ViewportState>

  /**
   * 手动同步容器尺寸与像素比。
   */
  resize(): void
}

/**
 * 事件门面。
 */
export interface EventFacade {
  /**
   * 订阅引擎事件。
   * 返回一个取消订阅函数。
   */
  on<TEventKey extends EventKey<EngineEventMap>>(
    event: TEventKey,
    handler: EventHandler<EngineEventMap, TEventKey>
  ): () => void

  /**
   * 取消订阅引擎事件。
   */
  off<TEventKey extends EventKey<EngineEventMap>>(
    event: TEventKey,
    handler: EventHandler<EngineEventMap, TEventKey>
  ): void
}
