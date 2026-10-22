import {
  AnimationClip,
  AnimationMixer,
  LoopOnce,
  LoopPingPong,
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
  type AnimationEventPayload,
  type AnimationLoopMode,
  type AnimationPlaybackOptions,
  type AnimationSequenceMode,
  type AnimationSequenceOptions,
  type AnimationSequenceEventPayload,
  type AnimationSequenceSnapshot,
  type AnimationState,
  type AnimationTransitionSnapshot,
  type AnimationTransitionEventPayload,
} from './types'

interface AnimationEntry {
  root: Object3D
  clips: AnimationClip[]
  mixer: AnimationMixer
  actions: Map<string, AnimationAction>
  activeClipKeys: Set<string>
  pendingStops: PendingAnimationStop[]
  activeSequence: ActiveAnimationSequence | null
  handleFinished: (event: { action?: AnimationAction }) => void
}

interface ResolvedAnimationPlaybackOptions {
  loop: AnimationLoopMode
  speed: number
  clampWhenFinished: boolean
  startAtSeconds: number
  fadeInSeconds: number
  transitionSeconds: number
}

interface ResolvedAnimationSequenceOptions {
  mode: AnimationSequenceMode
  speed: number
  fadeInSeconds: number
  transitionSeconds: number
  clampWhenFinished: boolean
  startAtSeconds: number
  iterationCount: number | null
}

interface PendingAnimationStop {
  clipKey: string
  action: AnimationAction
  remainingSeconds: number
  toClipKey: string
  transitionSeconds: number
}

interface ActiveAnimationSequence {
  clipKeys: string[]
  currentStepIndex: number
  options: ResolvedAnimationSequenceOptions
  completedCount: number
}

type AnimationLifecycleEvent =
  | 'animationStarted'
  | 'animationPaused'
  | 'animationResumed'
  | 'animationStopped'
  | 'animationFinished'

type AnimationSequenceLifecycleEvent =
  | 'animationSequenceStarted'
  | 'animationSequenceStepChanged'
  | 'animationSequenceCompleted'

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
      this.flushPendingStops(entry, payload.deltaSeconds)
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
    const activeTransitions: AnimationTransitionSnapshot[] = []
    const activeSequences: AnimationSequenceSnapshot[] = []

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
          const action = entry.actions.get(clipKey)

          if (!action) {
            return
          }

          const clip = action.getClip()

          activeClips.push({
            objectId: entry.root.uuid,
            objectName: entry.root.name.length > 0 ? entry.root.name : null,
            clipName: clipKey,
            duration: clip.duration,
            timeSeconds: clampAnimationTime(action.time, clip.duration),
            loop: getLoopMode(action.loop),
            clampWhenFinished: action.clampWhenFinished,
            speed: action.timeScale,
            paused: action.paused === true,
          })
        })
      }

      entry.pendingStops.forEach((pendingStop) => {
        activeTransitions.push({
          objectId: entry.root.uuid,
          objectName: entry.root.name.length > 0 ? entry.root.name : null,
          fromClipName: pendingStop.clipKey,
          toClipName: pendingStop.toClipKey,
          remainingSeconds: Math.max(pendingStop.remainingSeconds, 0),
          transitionSeconds: pendingStop.transitionSeconds,
          progress: getTransitionProgress(
            pendingStop.transitionSeconds,
            pendingStop.remainingSeconds
          ),
        })
      })

      if (entry.activeSequence) {
        const currentClipName =
          entry.activeSequence.clipKeys[entry.activeSequence.currentStepIndex] ?? null

        if (!currentClipName) {
          return
        }

        activeSequences.push({
          objectId: entry.root.uuid,
          objectName: entry.root.name.length > 0 ? entry.root.name : null,
          clipNames: [...entry.activeSequence.clipKeys],
          currentStepIndex: entry.activeSequence.currentStepIndex,
          currentClipName,
          sequenceIteration: entry.activeSequence.completedCount + 1,
          iterationCount: entry.activeSequence.options.iterationCount,
          mode: entry.activeSequence.options.mode,
          clampWhenFinished: entry.activeSequence.options.clampWhenFinished,
        })
      }
    })

    return {
      registeredObjectCount: this.entries.size,
      playingObjectCount,
      pausedObjectCount,
      activeActionCount,
      transitionCount: activeTransitions.length,
      sequenceCount: activeSequences.length,
      activeClips,
      activeTransitions,
      activeSequences,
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

    const mixer = new AnimationMixer(root)
    const entry: AnimationEntry = {
      root,
      clips,
      mixer,
      actions: new Map(),
      activeClipKeys: new Set(),
      pendingStops: [],
      activeSequence: null,
      handleFinished: (event): void => {
        if (event.action) {
          this.handleActionFinished(entry, event.action)
        }
      },
    }

    mixer.addEventListener('finished', entry.handleFinished)
    this.entries.set(root.uuid, entry)
  }

  /**
   * 取消注册一个模型对象及其动画状态。
   */
  public unregisterObject(root: Object3D): void {
    const entry = this.entries.get(root.uuid)

    if (!entry) {
      return
    }

    releaseEntry(entry)
    this.entries.delete(root.uuid)
  }

  /**
   * 列出目标对象上的动画片段。
   */
  public listClips(root: Object3D): AnimationClipSnapshot[] {
    const entry = this.findEntryForObject(root)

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
  public playClip(
    root: Object3D,
    clipName?: string,
    options?: AnimationPlaybackOptions
  ): boolean {
    return this.playClipInternal(root, clipName, options, {
      preserveSequence: false,
    })
  }

  /**
   * 按顺序播放一组动画片段。
   */
  public playSequence(
    root: Object3D,
    clipNames: string[],
    options?: AnimationSequenceOptions
  ): boolean {
    const entry = this.findEntryForObject(root)

    if (!entry) {
      return false
    }

    const resolvedClipKeys = resolveSequenceClipKeys(entry, clipNames)

    if (resolvedClipKeys.length === 0) {
      return false
    }

    entry.activeSequence = {
      clipKeys: resolvedClipKeys,
      currentStepIndex: 0,
      options: normalizeSequenceOptions(options),
      completedCount: 0,
    }

    const played = this.playSequenceStep(entry, 0, {
      startAtSeconds: entry.activeSequence.options.startAtSeconds,
    })

    if (!played) {
      entry.activeSequence = null
      return false
    }

    this.emitAnimationSequenceEvent(
      'animationSequenceStarted',
      getAnimationSequenceEventPayload(entry)
    )
    return true
  }

  /**
   * 停止目标对象上的当前动画。
   */
  public stop(root: Object3D): boolean {
    const entry = this.findEntryForObject(root)

    if (!entry || entry.activeClipKeys.size === 0) {
      return false
    }

    entry.activeSequence = null
    const stoppedPayloads = getActiveClipPayloads(entry)
    stopEntry(entry)
    stoppedPayloads.forEach((payload) => {
      this.emitAnimationEvent('animationStopped', payload)
    })
    return true
  }

  public pause(root: Object3D): boolean {
    const entry = this.findEntryForObject(root)

    if (!entry || entry.activeClipKeys.size === 0 || isEntryPaused(entry)) {
      return false
    }

    entry.activeClipKeys.forEach((clipKey) => {
      const action = entry.actions.get(clipKey)

      if (action) {
        action.paused = true
        this.emitAnimationEvent('animationPaused', getAnimationEventPayload(entry, clipKey, action))
      }
    })

    return true
  }

  public resume(root: Object3D): boolean {
    const entry = this.findEntryForObject(root)

    if (!entry || entry.activeClipKeys.size === 0 || !isEntryPaused(entry)) {
      return false
    }

    entry.activeClipKeys.forEach((clipKey) => {
      const action = entry.actions.get(clipKey)

      if (action) {
        action.paused = false
        action.play()
        this.emitAnimationEvent('animationResumed', getAnimationEventPayload(entry, clipKey, action))
      }
    })

    return true
  }

  /**
   * 停止全部已注册对象上的动画。
   */
  public stopAll(): void {
    this.entries.forEach((entry) => {
      entry.activeSequence = null
      const stoppedPayloads = getActiveClipPayloads(entry)
      stopEntry(entry)
      stoppedPayloads.forEach((payload) => {
        this.emitAnimationEvent('animationStopped', payload)
      })
    })
  }

  public pauseAll(): void {
    this.entries.forEach((entry) => {
      entry.activeClipKeys.forEach((clipKey) => {
        const action = entry.actions.get(clipKey)

        if (action) {
          action.paused = true
          this.emitAnimationEvent('animationPaused', getAnimationEventPayload(entry, clipKey, action))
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
          this.emitAnimationEvent('animationResumed', getAnimationEventPayload(entry, clipKey, action))
        }
      })
    })
  }

  /**
   * 清空全部动画注册。
   */
  public clear(): void {
    this.entries.forEach((entry) => {
      releaseEntry(entry)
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

  private findEntryForObject(object: Object3D): AnimationEntry | undefined {
    // Picking a mesh should control the imported model's animation, even when
    // the glTF scene root is unnamed. Prefer the closest registered ancestor.
    let current: Object3D | null = object
    while (current) {
      const entry = this.entries.get(current.uuid)
      if (entry) return entry
      current = current.parent
    }
    return undefined
  }

  private handleActionFinished(entry: AnimationEntry, action: AnimationAction): void {
    const clipKey = findClipKeyByAction(entry, action)

    if (!clipKey) {
      return
    }

    this.emitAnimationEvent('animationFinished', getAnimationEventPayload(entry, clipKey, action, {
      paused: false,
      timeSeconds: action.getClip().duration,
    }))
    entry.activeClipKeys.delete(clipKey)
    action.paused = false

    if (entry.activeSequence && entry.activeSequence.clipKeys.includes(clipKey)) {
      const nextStepIndex = entry.activeSequence.currentStepIndex + 1

      if (nextStepIndex < entry.activeSequence.clipKeys.length) {
        if (!this.playSequenceStep(entry, nextStepIndex)) {
          entry.activeSequence = null
        } else {
          this.emitAnimationSequenceEvent(
            'animationSequenceStepChanged',
            getAnimationSequenceEventPayload(entry)
          )
        }
        return
      }

      this.emitAnimationSequenceEvent(
        'animationSequenceCompleted',
        getAnimationSequenceEventPayload(entry, {
          sequenceIteration: entry.activeSequence.completedCount + 1,
        })
      )
      entry.activeSequence.completedCount += 1

      if (shouldContinueSequence(entry.activeSequence)) {
        if (!this.playSequenceStep(entry, 0)) {
          entry.activeSequence = null
        } else {
          this.emitAnimationSequenceEvent(
            'animationSequenceStepChanged',
            getAnimationSequenceEventPayload(entry)
          )
        }
        return
      }

      entry.activeSequence = null
    }
  }

  private emitAnimationEvent(
    event: AnimationLifecycleEvent,
    payload: AnimationEventPayload
  ): void {
    this.eventBus.emit(event, payload)
  }

  private emitAnimationTransitionEvent(payload: AnimationTransitionEventPayload): void {
    this.eventBus.emit('animationTransitionStarted', payload)
  }

  private emitAnimationTransitionCompletedEvent(
    payload: AnimationTransitionEventPayload
  ): void {
    this.eventBus.emit('animationTransitionCompleted', payload)
  }

  private emitAnimationSequenceEvent(
    event: AnimationSequenceLifecycleEvent,
    payload: AnimationSequenceEventPayload
  ): void {
    this.eventBus.emit(event, payload)
  }

  private transitionFromActiveClips(
    entry: AnimationEntry,
    nextClipKey: string,
    transitionSeconds: number
  ): void {
    this.flushPendingStops(entry, Number.POSITIVE_INFINITY)

    entry.activeClipKeys.forEach((clipKey) => {
      if (clipKey === nextClipKey) {
        return
      }

      const action = entry.actions.get(clipKey)

      if (!action) {
        return
      }

      this.emitAnimationTransitionEvent({
        objectId: entry.root.uuid,
        objectName: entry.root.name.length > 0 ? entry.root.name : null,
        fromClipName: clipKey,
        toClipName: nextClipKey,
        fromTimeSeconds: clampAnimationTime(action.time, action.getClip().duration),
        transitionSeconds,
      })

      action.paused = false
      action.enabled = true
      action.fadeOut(transitionSeconds)
      entry.pendingStops.push({
        clipKey,
        action,
        remainingSeconds: transitionSeconds,
        toClipKey: nextClipKey,
        transitionSeconds,
      })
    })
  }

  private flushPendingStops(entry: AnimationEntry, deltaSeconds: number): void {
    if (entry.pendingStops.length === 0) {
      return
    }

    const stillPending: PendingAnimationStop[] = []

    entry.pendingStops.forEach((pendingStop) => {
      pendingStop.remainingSeconds -= deltaSeconds

      if (pendingStop.remainingSeconds > 0) {
        stillPending.push(pendingStop)
        return
      }

      if (entry.activeClipKeys.has(pendingStop.clipKey)) {
        this.emitAnimationEvent(
          'animationStopped',
          getAnimationEventPayload(entry, pendingStop.clipKey, pendingStop.action)
        )
        entry.activeClipKeys.delete(pendingStop.clipKey)
      }

      this.emitAnimationTransitionCompletedEvent({
        objectId: entry.root.uuid,
        objectName: entry.root.name.length > 0 ? entry.root.name : null,
        fromClipName: pendingStop.clipKey,
        toClipName: pendingStop.toClipKey,
        fromTimeSeconds: clampAnimationTime(
          pendingStop.action.time,
          pendingStop.action.getClip().duration
        ),
        transitionSeconds: pendingStop.transitionSeconds,
      })

      pendingStop.action.stopFading()
      pendingStop.action.stop()
      pendingStop.action.paused = false
    })

    entry.pendingStops = stillPending
  }

  private playClipInternal(
    root: Object3D,
    clipName?: string,
    options?: AnimationPlaybackOptions,
    control?: {
      preserveSequence: boolean
    }
  ): boolean {
    const entry = this.findEntryForObject(root)

    if (!entry) {
      return false
    }

    const resolvedClip = resolveClip(entry, clipName)

    if (!resolvedClip) {
      return false
    }

    if (control?.preserveSequence !== true) {
      entry.activeSequence = null
    }

    const playbackOptions = normalizePlaybackOptions(options)
    const action =
      entry.actions.get(resolvedClip.key) ?? entry.mixer.clipAction(resolvedClip.clip)

    if (playbackOptions.transitionSeconds > 0 && canTransition(entry, resolvedClip.key)) {
      this.transitionFromActiveClips(entry, resolvedClip.key, playbackOptions.transitionSeconds)
    } else {
      const stoppedPayloads = getActiveClipPayloads(entry)
      stopEntry(entry)
      stoppedPayloads.forEach((payload) => {
        this.emitAnimationEvent('animationStopped', payload)
      })
    }

    entry.actions.set(resolvedClip.key, action)
    action.stopFading()
    action.enabled = true
    action.paused = false
    action.clampWhenFinished = playbackOptions.clampWhenFinished
    action.setLoop(getThreeLoopMode(playbackOptions.loop), getLoopRepetitions(playbackOptions.loop))
    action.timeScale = playbackOptions.speed
    action.reset()
    action.time = clampAnimationTime(playbackOptions.startAtSeconds, resolvedClip.clip.duration)

    const fadeInSeconds =
      playbackOptions.transitionSeconds > 0 && canTransition(entry, resolvedClip.key)
        ? playbackOptions.transitionSeconds
        : playbackOptions.fadeInSeconds

    if (fadeInSeconds > 0) {
      action.fadeIn(fadeInSeconds)
    }

    action.play()
    entry.activeClipKeys.add(resolvedClip.key)
    this.emitAnimationEvent(
      'animationStarted',
      getAnimationEventPayload(entry, resolvedClip.key, action)
    )

    return true
  }

  private playSequenceStep(
    entry: AnimationEntry,
    stepIndex: number,
    overrides?: {
      startAtSeconds?: number
    }
  ): boolean {
    const clipKey = entry.activeSequence?.clipKeys[stepIndex]

    if (!entry.activeSequence || !clipKey) {
      return false
    }

    entry.activeSequence.currentStepIndex = stepIndex

    return this.playClipInternal(
      entry.root,
      clipKey,
      {
        loop: 'once',
        speed: entry.activeSequence.options.speed,
        clampWhenFinished:
          stepIndex === entry.activeSequence.clipKeys.length - 1
            ? entry.activeSequence.options.clampWhenFinished
            : false,
        startAtSeconds: overrides?.startAtSeconds ?? 0,
        fadeInSeconds: entry.activeSequence.options.fadeInSeconds,
        transitionSeconds: entry.activeSequence.options.transitionSeconds,
      },
      {
        preserveSequence: true,
      }
    )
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
  entry.pendingStops.length = 0
  entry.mixer.stopAllAction()
  entry.actions.forEach((action) => {
    action.paused = false
    action.stopFading()
    action.stop()
  })
  entry.activeClipKeys.clear()
}

function releaseEntry(entry: AnimationEntry): void {
  entry.activeSequence = null
  stopEntry(entry)
  entry.mixer.removeEventListener('finished', entry.handleFinished)
}

function isEntryPaused(entry: AnimationEntry): boolean {
  if (entry.activeClipKeys.size === 0) {
    return false
  }

  return [...entry.activeClipKeys].every(
    (clipKey) => entry.actions.get(clipKey)?.paused === true
  )
}

function normalizePlaybackOptions(
  options?: AnimationPlaybackOptions
): ResolvedAnimationPlaybackOptions {
  const loop = isAnimationLoopMode(options?.loop) ? options.loop : 'repeat'

  return {
    loop,
    speed: isPositiveFiniteNumber(options?.speed) ? options.speed : 1,
    clampWhenFinished:
      typeof options?.clampWhenFinished === 'boolean'
        ? options.clampWhenFinished
        : loop === 'once',
    startAtSeconds: isNonNegativeFiniteNumber(options?.startAtSeconds)
      ? options.startAtSeconds
      : 0,
    fadeInSeconds: isNonNegativeFiniteNumber(options?.fadeInSeconds)
      ? options.fadeInSeconds
      : 0,
    transitionSeconds: isNonNegativeFiniteNumber(options?.transitionSeconds)
      ? options.transitionSeconds
      : 0,
  }
}

function normalizeSequenceOptions(
  options?: AnimationSequenceOptions
): ResolvedAnimationSequenceOptions {
  return {
    mode: options?.mode === 'repeat-sequence' ? 'repeat-sequence' : 'once',
    speed: isPositiveFiniteNumber(options?.speed) ? options.speed : 1,
    fadeInSeconds: isNonNegativeFiniteNumber(options?.fadeInSeconds)
      ? options.fadeInSeconds
      : 0,
    transitionSeconds: isNonNegativeFiniteNumber(options?.transitionSeconds)
      ? options.transitionSeconds
      : 0,
    clampWhenFinished:
      typeof options?.clampWhenFinished === 'boolean' ? options.clampWhenFinished : true,
    startAtSeconds: isNonNegativeFiniteNumber(options?.startAtSeconds)
      ? options.startAtSeconds
      : 0,
    iterationCount: resolveSequenceIterationCount(options),
  }
}

function isAnimationLoopMode(value: unknown): value is AnimationLoopMode {
  return value === 'repeat' || value === 'once' || value === 'pingpong'
}

function isPositiveFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0
}

function isNonNegativeFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
}

function isPositiveInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value > 0
}

function getThreeLoopMode(
  loop: AnimationLoopMode
): typeof LoopOnce | typeof LoopPingPong | typeof LoopRepeat {
  switch (loop) {
    case 'once':
      return LoopOnce
    case 'pingpong':
      return LoopPingPong
    case 'repeat':
    default:
      return LoopRepeat
  }
}

function getLoopRepetitions(loop: AnimationLoopMode): number {
  return loop === 'once' ? 1 : Infinity
}

function getLoopMode(loop: number): AnimationLoopMode {
  if (loop === LoopOnce) {
    return 'once'
  }

  if (loop === LoopPingPong) {
    return 'pingpong'
  }

  return 'repeat'
}

function clampAnimationTime(timeSeconds: number, durationSeconds: number): number {
  if (!Number.isFinite(timeSeconds) || timeSeconds <= 0) {
    return 0
  }

  if (!Number.isFinite(durationSeconds) || durationSeconds <= 0) {
    return timeSeconds
  }

  return Math.min(timeSeconds, durationSeconds)
}

function findClipKeyByAction(entry: AnimationEntry, targetAction: AnimationAction): string | null {
  for (const [clipKey, action] of entry.actions.entries()) {
    if (action === targetAction) {
      return clipKey
    }
  }

  return null
}

function getActiveClipPayloads(entry: AnimationEntry): AnimationEventPayload[] {
  const payloads: AnimationEventPayload[] = []

  entry.activeClipKeys.forEach((clipKey) => {
    const action = entry.actions.get(clipKey)

    if (!action) {
      return
    }

    payloads.push(getAnimationEventPayload(entry, clipKey, action))
  })

  return payloads
}

function getAnimationEventPayload(
  entry: AnimationEntry,
  clipKey: string,
  action: AnimationAction,
  overrides?: Partial<AnimationEventPayload>
): AnimationEventPayload {
  const clip = action.getClip()

  return {
    objectId: entry.root.uuid,
    objectName: entry.root.name.length > 0 ? entry.root.name : null,
    clipName: clipKey,
    duration: clip.duration,
    timeSeconds: clampAnimationTime(action.time, clip.duration),
    loop: getLoopMode(action.loop),
    clampWhenFinished: action.clampWhenFinished,
    speed: action.timeScale,
    paused: action.paused === true,
    ...overrides,
  }
}

function canTransition(entry: AnimationEntry, nextClipKey: string): boolean {
  if (entry.activeClipKeys.size === 0) {
    return false
  }

  return !entry.activeClipKeys.has(nextClipKey)
}

function resolveSequenceClipKeys(entry: AnimationEntry, clipNames: string[]): string[] {
  const resolvedKeys = clipNames
    .map((clipName) => resolveClip(entry, clipName)?.key ?? null)
    .filter((clipKey): clipKey is string => clipKey !== null)

  if (resolvedKeys.length !== clipNames.length) {
    return []
  }

  return resolvedKeys
}

function getTransitionProgress(
  transitionSeconds: number,
  remainingSeconds: number
): number {
  if (!Number.isFinite(transitionSeconds) || transitionSeconds <= 0) {
    return 1
  }

  const normalizedRemaining = Math.max(remainingSeconds, 0)
  return Math.min(1, Math.max(0, 1 - normalizedRemaining / transitionSeconds))
}

function getAnimationSequenceEventPayload(
  entry: AnimationEntry,
  overrides?: Partial<AnimationSequenceEventPayload>
): AnimationSequenceEventPayload {
  const activeSequence = entry.activeSequence

  if (!activeSequence) {
    throw new Error('Animation sequence payload requested without an active sequence.')
  }

  const currentClipName = activeSequence.clipKeys[activeSequence.currentStepIndex]

  if (!currentClipName) {
    throw new Error('Animation sequence payload requested without a current clip.')
  }

  return {
    objectId: entry.root.uuid,
    objectName: entry.root.name.length > 0 ? entry.root.name : null,
    clipNames: [...activeSequence.clipKeys],
    currentStepIndex: activeSequence.currentStepIndex,
    currentClipName,
    sequenceIteration: activeSequence.completedCount + 1,
    iterationCount: activeSequence.options.iterationCount,
    mode: activeSequence.options.mode,
    clampWhenFinished: activeSequence.options.clampWhenFinished,
    ...overrides,
  }
}

function resolveSequenceIterationCount(
  options?: AnimationSequenceOptions
): number | null {
  if (isPositiveInteger(options?.iterationCount)) {
    return options.iterationCount
  }

  return options?.mode === 'repeat-sequence' ? null : 1
}

function shouldContinueSequence(activeSequence: ActiveAnimationSequence): boolean {
  if (activeSequence.options.iterationCount === null) {
    return activeSequence.options.mode === 'repeat-sequence'
  }

  return activeSequence.completedCount < activeSequence.options.iterationCount
}
