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

export interface AnimationActiveClipSnapshot {
  objectId: string
  objectName: string | null
  clipName: string
  paused: boolean
}

/**
 * 对外暴露的动画运行状态。
 */
export interface AnimationState {
  registeredObjectCount: number
  playingObjectCount: number
  pausedObjectCount: number
  activeActionCount: number
  activeClips: AnimationActiveClipSnapshot[]
}
