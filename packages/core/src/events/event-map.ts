import type { Box3, Vector3 } from 'three'
import type {
  AnimationEventPayload,
  AnimationSequenceEventPayload,
  AnimationTransitionEventPayload,
} from '../animation/types'
import type { DiagnosticContext, LogLevel } from '../diagnostics/types'
import type { InteractionHitSnapshot, SelectionSnapshot } from '../interaction/types'
import type { FrameTickPayload } from '../time/types'

/**
 * 模型包围盒计算结果。
 */
export interface ModelBoundsPayload {
  box: Box3
  center: Vector3
  size: Vector3
  maxDim: number
}

/**
 * 模型加载开始事件载荷。
 */
export interface ModelLoadStartPayload {
  url: string
  itemsLoaded: number
  itemsTotal: number
}

/**
 * 模型加载进度事件载荷。
 */
export interface ModelLoadProgressPayload extends ModelLoadStartPayload {
  progress: number
}

/**
 * 模型加载失败事件载荷。
 */
export interface ModelLoadErrorPayload {
  url: string
  error?: unknown
}

/**
 * 诊断事件总线载荷。
 */
export interface DiagnosticEventPayload {
  level: LogLevel
  module: string
  message: string
  code?: string
  context?: DiagnosticContext
}

/**
 * Core 对外事件映射表。
 * 每个键对应一个事件名，元组参数表示监听器收到的参数列表。
 */
export interface EngineEventMap {
  /** Rendering resources were lost. The engine disposes; create a new instance to resume. */
  renderContextLost: [payload: { backend: 'webgl' | 'webgpu'; message: string }]
  /** A frame failed. The engine disposes; diagnostics retain the original cause. */
  renderLoopFailed: [payload: { message: string }]
  resize: [width: number, height: number]
  frameTick: [payload: FrameTickPayload]
  beforeRender: []
  afterRender: []
  sceneGraphChanged: []
  modelBoundsCalculated: [payload: ModelBoundsPayload]
  modelLoadStart: [payload: ModelLoadStartPayload]
  modelLoadProgress: [payload: ModelLoadProgressPayload]
  modelLoadError: [payload: ModelLoadErrorPayload]
  objectHovered: [payload: InteractionHitSnapshot | null]
  objectClicked: [payload: InteractionHitSnapshot | null]
  objectDoubleClicked: [payload: InteractionHitSnapshot | null]
  selectionChanged: [payload: SelectionSnapshot | null]
  animationStarted: [payload: AnimationEventPayload]
  animationTransitionStarted: [payload: AnimationTransitionEventPayload]
  animationTransitionCompleted: [payload: AnimationTransitionEventPayload]
  animationPaused: [payload: AnimationEventPayload]
  animationResumed: [payload: AnimationEventPayload]
  animationStopped: [payload: AnimationEventPayload]
  animationFinished: [payload: AnimationEventPayload]
  animationSequenceStarted: [payload: AnimationSequenceEventPayload]
  animationSequenceStepChanged: [payload: AnimationSequenceEventPayload]
  animationSequenceCompleted: [payload: AnimationSequenceEventPayload]
  diagnostic: [payload: DiagnosticEventPayload]
}
