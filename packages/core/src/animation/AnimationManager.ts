import {
  AnimationClip,
  AnimationMixer,
  LoopRepeat,
  Object3D,
  type AnimationAction,
} from 'three'
import type { EventBus } from '../events/EventBus'
import type { LifecycleParticipant } from '../lifecycle/types'
import type { FrameTickPayload } from '../time/types'
import {
  type AnimationActiveClipSnapshot,
  CEREBRO_ANIMATION_CLIPS_KEY,
  type AnimationClipSnapshot,
  type AnimationState,
} from './types'

interface AnimationEntry {
  root: Object3D
  clips: AnimationClip[]
  mixer: AnimationMixer
  actions: Map<string, AnimationAction>
  activeClipKeys: Set<string>
}

/**
 * 统一维护已加载模型的动画注册、播放与停止语义。
 */
export class AnimationManager implements LifecycleParticipant {
  private readonly entries = new Map<string, AnimationEntry>()

  private readonly handleFrameTick = (payload: FrameTickPayload): void => {
    if (payload.deltaSeconds <= 0) {
      return
    }

    this.entries.forEach((entry) => {
      entry.mixer.update(payload.deltaSeconds)
    })
  }

  constructor(private readonly eventBus: EventBus) {}

  /**
   * 当前动画状态快照。
   */
  public get state(): Readonly<AnimationState> {
    let playingObjectCount = 0
    let pausedObjectCount = 0
    let activeActionCount = 0
    const activeClips: AnimationActiveClipSnapshot[] = []

    this.entries.forEach((entry) => {
      if (entry.activeClipKeys.size > 0) {
        activeActionCount += entry.activeClipKeys.size
        const paused = isEntryPaused(entry)

        if (paused) {
          pausedObjectCount += 1
        } else {
          playingObjectCount += 1
        }

        entry.activeClipKeys.forEach((clipKey) => {
          activeClips.push({
            objectId: entry.root.uuid,
            objectName: entry.root.name.length > 0 ? entry.root.name : null,
            clipName: clipKey,
            paused: entry.actions.get(clipKey)?.paused === true,
          })
        })
      }
    })

    return {
      registeredObjectCount: this.entries.size,
      playingObjectCount,
      pausedObjectCount,
      activeActionCount,
      activeClips,
    }
  }

  /**
   * 绑定帧时间事件。
   */
  public init(): void {
    this.eventBus.on('frameTick', this.handleFrameTick)
  }

  /**
   * 注册带动画片段的模型对象。
   */
  public registerObject(root: Object3D): void {
    const clips = getAnimationClips(root)

    if (clips.length === 0) {
      return
    }

    const existingEntry = this.entries.get(root.uuid)

    if (existingEntry) {
      existingEntry.root = root
      existingEntry.clips = clips
      return
    }

    this.entries.set(root.uuid, {
      root,
      clips,
      mixer: new AnimationMixer(root),
      actions: new Map(),
      activeClipKeys: new Set(),
    })
  }

  /**
   * 取消注册一个模型对象及其动画状态。
   */
  public unregisterObject(root: Object3D): void {
    const entry = this.entries.get(root.uuid)

    if (!entry) {
      return
    }

    stopEntry(entry)
    this.entries.delete(root.uuid)
  }

  /**
   * 列出目标对象上的动画片段。
   */
  public listClips(root: Object3D): AnimationClipSnapshot[] {
    const entry = this.entries.get(root.uuid)

    if (!entry) {
      return []
    }

    return entry.clips.map((clip, index) => ({
      name: getClipKey(clip, index),
      duration: clip.duration,
      playing: entry.activeClipKeys.has(getClipKey(clip, index)),
      paused: entry.actions.get(getClipKey(clip, index))?.paused === true,
    }))
  }

  /**
   * 播放目标对象上的一个动画片段；未指定名称时默认播放第一个。
   */
  public playClip(root: Object3D, clipName?: string): boolean {
    const entry = this.entries.get(root.uuid)

    if (!entry) {
      return false
    }

    const resolvedClip = resolveClip(entry, clipName)

    if (!resolvedClip) {
      return false
    }

    stopEntry(entry)

    const action =
      entry.actions.get(resolvedClip.key) ?? entry.mixer.clipAction(resolvedClip.clip)

    entry.actions.set(resolvedClip.key, action)
    action.enabled = true
    action.paused = false
    action.clampWhenFinished = false
    action.setLoop(LoopRepeat, Infinity)
    action.reset()
    action.play()
    entry.activeClipKeys.add(resolvedClip.key)

    return true
  }

  /**
   * 停止目标对象上的当前动画。
   */
  public stop(root: Object3D): boolean {
    const entry = this.entries.get(root.uuid)

    if (!entry || entry.activeClipKeys.size === 0) {
      return false
    }

    stopEntry(entry)
    return true
  }

  public pause(root: Object3D): boolean {
    const entry = this.entries.get(root.uuid)

    if (!entry || entry.activeClipKeys.size === 0 || isEntryPaused(entry)) {
      return false
    }

    entry.activeClipKeys.forEach((clipKey) => {
      const action = entry.actions.get(clipKey)

      if (action) {
        action.paused = true
      }
    })

    return true
  }

  public resume(root: Object3D): boolean {
    const entry = this.entries.get(root.uuid)

    if (!entry || entry.activeClipKeys.size === 0 || !isEntryPaused(entry)) {
      return false
    }

    entry.activeClipKeys.forEach((clipKey) => {
      const action = entry.actions.get(clipKey)

      if (action) {
        action.paused = false
        action.play()
      }
    })

    return true
  }

  /**
   * 停止全部已注册对象上的动画。
   */
  public stopAll(): void {
    this.entries.forEach((entry) => {
      stopEntry(entry)
    })
  }

  public pauseAll(): void {
    this.entries.forEach((entry) => {
      entry.activeClipKeys.forEach((clipKey) => {
        const action = entry.actions.get(clipKey)

        if (action) {
          action.paused = true
        }
      })
    })
  }

  public resumeAll(): void {
    this.entries.forEach((entry) => {
      entry.activeClipKeys.forEach((clipKey) => {
        const action = entry.actions.get(clipKey)

        if (action) {
          action.paused = false
          action.play()
        }
      })
    })
  }

  /**
   * 清空全部动画注册。
   */
  public clear(): void {
    this.entries.forEach((entry) => {
      stopEntry(entry)
    })
    this.entries.clear()
  }

  /**
   * 销毁时解绑帧监听并清空状态。
   */
  public dispose(): void {
    this.eventBus.off('frameTick', this.handleFrameTick)
    this.clear()
  }
}

function getAnimationClips(root: Object3D): AnimationClip[] {
  const clips = root.userData[CEREBRO_ANIMATION_CLIPS_KEY]

  if (!Array.isArray(clips)) {
    return []
  }

  return clips.filter((clip): clip is AnimationClip => clip instanceof AnimationClip)
}

function getClipKey(clip: AnimationClip, index: number): string {
  return clip.name.length > 0 ? clip.name : `clip-${index + 1}`
}

function resolveClip(
  entry: AnimationEntry,
  clipName?: string
): { clip: AnimationClip; key: string } | null {
  if (entry.clips.length === 0) {
    return null
  }

  if (!clipName) {
    const firstClip = entry.clips[0]

    if (!firstClip) {
      return null
    }

    return {
      clip: firstClip,
      key: getClipKey(firstClip, 0),
    }
  }

  const clipIndex = entry.clips.findIndex((clip, index) => {
    const key = getClipKey(clip, index)
    return key === clipName || clip.name === clipName
  })

  if (clipIndex < 0) {
    return null
  }

  const clip = entry.clips[clipIndex]

  if (!clip) {
    return null
  }

  return {
    clip,
    key: getClipKey(clip, clipIndex),
  }
}

function stopEntry(entry: AnimationEntry): void {
  entry.mixer.stopAllAction()
  entry.actions.forEach((action) => {
    action.paused = false
    action.stop()
  })
  entry.activeClipKeys.clear()
}

function isEntryPaused(entry: AnimationEntry): boolean {
  if (entry.activeClipKeys.size === 0) {
    return false
  }

  return [...entry.activeClipKeys].every(
    (clipKey) => entry.actions.get(clipKey)?.paused === true
  )
}
