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
 */
export type AnimationRandomTransitionMode = 'avoid-current' | 'allow-current'

/**
 * 随机过渡到另一段 clip 时使用的参数。
 */
export interface AnimationRandomTransitionOptions extends AnimationTransitionOptions {
  mode?: AnimationRandomTransitionMode
  allowCurrentClip?: boolean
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
 * 对外暴露的动画运行状态。
 */
export interface AnimationState {
  registeredObjectCount: number
  playingObjectCount: number
  pausedObjectCount: number
  activeActionCount: number
  transitionCount: number
  activeClips: AnimationActiveClipSnapshot[]
  activeTransitions: AnimationTransitionSnapshot[]
}
