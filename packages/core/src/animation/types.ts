/**
 * 存放在模型根节点 userData 上的动画片段键名。
 */
export const CEREBRO_ANIMATION_CLIPS_KEY = '__cerebroAnimationClips'

/**
 * 对外暴露的动画片段快照。
 */
export interface AnimationClipSnapshot {
  name: string
  duration: number
  playing: boolean
  paused: boolean
}

/**
 * 稳定的动画循环模式。
 */
export type AnimationLoopMode = 'repeat' | 'once' | 'pingpong'

/**
 * 播放动画时可选的增强控制参数。
 */
export interface AnimationPlaybackOptions {
  loop?: AnimationLoopMode
  speed?: number
  clampWhenFinished?: boolean
  startAtSeconds?: number
  fadeInSeconds?: number
  transitionSeconds?: number
}

/**
 * 显式过渡到另一段 clip 时使用的参数。
 */
export interface AnimationTransitionOptions extends AnimationPlaybackOptions {
  transitionSeconds: number
}

/**
 * 随机过渡时使用的稳定策略。
 * - `avoid-current`: 优先避开当前活动 clip。
 * - `allow-current`: 允许回到当前活动 clip。
 * - `idle-only`: 优先只在非 playing / 非 paused 的空闲 clip 中随机。
 */
export type AnimationRandomTransitionMode =
  | 'avoid-current'
  | 'allow-current'
  | 'idle-only'

/**
 * 随机过渡到另一段 clip 时使用的参数。
 */
export interface AnimationRandomTransitionOptions extends AnimationTransitionOptions {
  mode?: AnimationRandomTransitionMode
  allowCurrentClip?: boolean
}

/**
 * 动画序列播放模式。
 * - `once`: 依次播放完一轮后结束。
 * - `repeat-sequence`: 播放到最后一段后重新从头开始。
 */
export type AnimationSequenceMode = 'once' | 'repeat-sequence'

/**
 * 动画序列编排选项。
 */
export interface AnimationSequenceOptions
  extends Omit<AnimationPlaybackOptions, 'loop' | 'clampWhenFinished' | 'startAtSeconds'> {
  mode?: AnimationSequenceMode
  clampWhenFinished?: boolean
  startAtSeconds?: number
  iterationCount?: number
}

export interface AnimationActiveClipSnapshot {
  objectId: string
  objectName: string | null
  clipName: string
  duration: number
  timeSeconds: number
  loop: AnimationLoopMode
  clampWhenFinished: boolean
  speed: number
  paused: boolean
}

/**
 * 动画生命周期事件载荷。
 */
export interface AnimationEventPayload extends AnimationActiveClipSnapshot {}

/**
 * 动画过渡开始事件载荷。
 */
export interface AnimationTransitionEventPayload {
  objectId: string
  objectName: string | null
  fromClipName: string
  toClipName: string
  fromTimeSeconds: number
  transitionSeconds: number
}

/**
 * 当前活动中的动画过渡快照。
 */
export interface AnimationTransitionSnapshot {
  objectId: string
  objectName: string | null
  fromClipName: string
  toClipName: string
  remainingSeconds: number
  transitionSeconds: number
  progress: number
}

/**
 * 当前活动中的动画序列快照。
 */
export interface AnimationSequenceSnapshot {
  objectId: string
  objectName: string | null
  clipNames: string[]
  currentStepIndex: number
  currentClipName: string
  sequenceIteration: number
  iterationCount: number | null
  mode: AnimationSequenceMode
  clampWhenFinished: boolean
}

/**
 * 动画序列生命周期事件载荷。
 * `sequenceIteration` 表示当前正在执行或刚完成的第几轮序列，起始为 1。
 */
export interface AnimationSequenceEventPayload extends AnimationSequenceSnapshot {
  sequenceIteration: number
}

/**
 * 对外暴露的动画运行状态。
 */
export interface AnimationState {
  registeredObjectCount: number
  playingObjectCount: number
  pausedObjectCount: number
  activeActionCount: number
  transitionCount: number
  sequenceCount: number
  activeClips: AnimationActiveClipSnapshot[]
  activeTransitions: AnimationTransitionSnapshot[]
  activeSequences: AnimationSequenceSnapshot[]
}
