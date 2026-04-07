import {
  AnimationClip,
  NumberKeyframeTrack,
  Object3D,
} from 'three'
import { describe, expect, it } from 'vitest'
import { AnimationManager } from '../src/animation/AnimationManager'
import { CEREBRO_ANIMATION_CLIPS_KEY } from '../src/animation/types'
import { EventBus } from '../src/events/EventBus'

describe('AnimationManager', () => {
  it('registers clips, plays them on frame ticks and stops active actions', () => {
    const eventBus = new EventBus()
    const manager = new AnimationManager(eventBus)
    const object = new Object3D()
    const startedEvents: unknown[] = []
    const pausedEvents: unknown[] = []
    const resumedEvents: unknown[] = []
    const stoppedEvents: unknown[] = []
    const clip = new AnimationClip('Idle', 1, [
      new NumberKeyframeTrack('.position[x]', [0, 1], [0, 2]),
    ])

    object.userData[CEREBRO_ANIMATION_CLIPS_KEY] = [clip]

    manager.init()
    manager.registerObject(object)
    eventBus.on('animationStarted', (payload) => {
      startedEvents.push(payload)
    })
    eventBus.on('animationPaused', (payload) => {
      pausedEvents.push(payload)
    })
    eventBus.on('animationResumed', (payload) => {
      resumedEvents.push(payload)
    })
    eventBus.on('animationStopped', (payload) => {
      stoppedEvents.push(payload)
    })

    expect(manager.listClips(object)).toEqual([
      {
        name: 'Idle',
        duration: 1,
        playing: false,
        paused: false,
      },
    ])
    expect(manager.playClip(object, 'Idle')).toBe(true)
    eventBus.emit('frameTick', {
      frame: 1,
      rawDeltaSeconds: 0.5,
      deltaSeconds: 0.5,
      elapsedSeconds: 0.5,
      timeScale: 1,
      paused: false,
    })

    expect(manager.state).toEqual({
      registeredObjectCount: 1,
      playingObjectCount: 1,
      pausedObjectCount: 0,
      activeActionCount: 1,
      transitionCount: 0,
      activeClips: [
        {
          objectId: object.uuid,
          objectName: null,
          clipName: 'Idle',
          duration: 1,
          timeSeconds: 0.5,
          loop: 'repeat',
          clampWhenFinished: false,
          speed: 1,
          paused: false,
        },
      ],
      activeTransitions: [],
    })
    expect(object.position.x).toBeGreaterThan(0)
    expect(manager.pause(object)).toBe(true)
    expect(manager.state.pausedObjectCount).toBe(1)
    expect(manager.listClips(object)).toEqual([
      {
        name: 'Idle',
        duration: 1,
        playing: true,
        paused: true,
      },
    ])
    expect(manager.resume(object)).toBe(true)
    expect(manager.stop(object)).toBe(true)
    expect(manager.state.activeActionCount).toBe(0)
    expect(startedEvents).toEqual([
      {
        objectId: object.uuid,
        objectName: null,
        clipName: 'Idle',
        duration: 1,
        timeSeconds: 0,
        loop: 'repeat',
        clampWhenFinished: false,
        speed: 1,
        paused: false,
      },
    ])
    expect(pausedEvents).toEqual([
      {
        objectId: object.uuid,
        objectName: null,
        clipName: 'Idle',
        duration: 1,
        timeSeconds: 0.5,
        loop: 'repeat',
        clampWhenFinished: false,
        speed: 1,
        paused: true,
      },
    ])
    expect(resumedEvents).toEqual([
      {
        objectId: object.uuid,
        objectName: null,
        clipName: 'Idle',
        duration: 1,
        timeSeconds: 0.5,
        loop: 'repeat',
        clampWhenFinished: false,
        speed: 1,
        paused: false,
      },
    ])
    expect(stoppedEvents).toEqual([
      {
        objectId: object.uuid,
        objectName: null,
        clipName: 'Idle',
        duration: 1,
        timeSeconds: 0.5,
        loop: 'repeat',
        clampWhenFinished: false,
        speed: 1,
        paused: false,
      },
    ])
  })

  it('supports once playback options and clears active state when the clip finishes', () => {
    const eventBus = new EventBus()
    const manager = new AnimationManager(eventBus)
    const object = new Object3D()
    const finishedEvents: unknown[] = []
    const clip = new AnimationClip('Open', 1, [
      new NumberKeyframeTrack('.position[z]', [0, 1], [0, 3]),
    ])

    object.userData[CEREBRO_ANIMATION_CLIPS_KEY] = [clip]

    manager.init()
    manager.registerObject(object)
    eventBus.on('animationFinished', (payload) => {
      finishedEvents.push(payload)
    })

    expect(
      manager.playClip(object, 'Open', {
        loop: 'once',
        speed: 2,
        clampWhenFinished: true,
        startAtSeconds: 0.25,
      })
    ).toBe(true)
    expect(manager.state.activeClips).toEqual([
      {
        objectId: object.uuid,
        objectName: null,
        clipName: 'Open',
        duration: 1,
        timeSeconds: 0.25,
        loop: 'once',
        clampWhenFinished: true,
        speed: 2,
        paused: false,
      },
    ])

    eventBus.emit('frameTick', {
      frame: 1,
      rawDeltaSeconds: 0.4,
      deltaSeconds: 0.4,
      elapsedSeconds: 0.4,
      timeScale: 1,
      paused: false,
    })

    expect(manager.state).toEqual({
      registeredObjectCount: 1,
      playingObjectCount: 0,
      pausedObjectCount: 0,
      activeActionCount: 0,
      transitionCount: 0,
      activeClips: [],
      activeTransitions: [],
    })
    expect(finishedEvents).toEqual([
      {
        objectId: object.uuid,
        objectName: null,
        clipName: 'Open',
        duration: 1,
        timeSeconds: 1,
        loop: 'once',
        clampWhenFinished: true,
        speed: 2,
        paused: false,
      },
    ])
    expect(manager.listClips(object)).toEqual([
      {
        name: 'Open',
        duration: 1,
        playing: false,
        paused: false,
      },
    ])
    expect(object.position.z).toBeCloseTo(3, 5)
  })

  it('emits a stop event before restarting an already active clip', () => {
    const eventBus = new EventBus()
    const manager = new AnimationManager(eventBus)
    const object = new Object3D()
    const startedEvents: unknown[] = []
    const stoppedEvents: unknown[] = []
    const clip = new AnimationClip('Loop', 1, [
      new NumberKeyframeTrack('.position[y]', [0, 1], [0, 1]),
    ])

    object.userData[CEREBRO_ANIMATION_CLIPS_KEY] = [clip]

    manager.init()
    manager.registerObject(object)
    eventBus.on('animationStarted', (payload) => {
      startedEvents.push(payload)
    })
    eventBus.on('animationStopped', (payload) => {
      stoppedEvents.push(payload)
    })

    expect(manager.playClip(object, 'Loop')).toBe(true)
    eventBus.emit('frameTick', {
      frame: 1,
      rawDeltaSeconds: 0.25,
      deltaSeconds: 0.25,
      elapsedSeconds: 0.25,
      timeScale: 1,
      paused: false,
    })

    expect(manager.playClip(object, 'Loop')).toBe(true)
    expect(startedEvents).toEqual([
      {
        objectId: object.uuid,
        objectName: null,
        clipName: 'Loop',
        duration: 1,
        timeSeconds: 0,
        loop: 'repeat',
        clampWhenFinished: false,
        speed: 1,
        paused: false,
      },
      {
        objectId: object.uuid,
        objectName: null,
        clipName: 'Loop',
        duration: 1,
        timeSeconds: 0,
        loop: 'repeat',
        clampWhenFinished: false,
        speed: 1,
        paused: false,
      },
    ])
    expect(stoppedEvents).toEqual([
      {
        objectId: object.uuid,
        objectName: null,
        clipName: 'Loop',
        duration: 1,
        timeSeconds: 0.25,
        loop: 'repeat',
        clampWhenFinished: false,
        speed: 1,
        paused: false,
      },
    ])
  })

  it('keeps the previous clip alive during transition and emits stop after the blend window', () => {
    const eventBus = new EventBus()
    const manager = new AnimationManager(eventBus)
    const object = new Object3D()
    const startedEvents: string[] = []
    const transitionEvents: Array<{
      fromClipName: string
      toClipName: string
      fromTimeSeconds: number
      transitionSeconds: number
    }> = []
    const transitionCompletedEvents: Array<{
      fromClipName: string
      toClipName: string
      fromTimeSeconds: number
      transitionSeconds: number
    }> = []
    const stoppedEvents: Array<{ clipName: string; timeSeconds: number }> = []
    const idleClip = new AnimationClip('Idle', 1, [
      new NumberKeyframeTrack('.position[x]', [0, 1], [0, 1]),
    ])
    const walkClip = new AnimationClip('Walk', 1, [
      new NumberKeyframeTrack('.position[y]', [0, 1], [0, 2]),
    ])

    object.userData[CEREBRO_ANIMATION_CLIPS_KEY] = [idleClip, walkClip]

    manager.init()
    manager.registerObject(object)
    eventBus.on('animationStarted', ({ clipName }) => {
      startedEvents.push(clipName)
    })
    eventBus.on(
      'animationTransitionStarted',
      ({ fromClipName, toClipName, fromTimeSeconds, transitionSeconds }) => {
        transitionEvents.push({
          fromClipName,
          toClipName,
          fromTimeSeconds,
          transitionSeconds,
        })
      }
    )
    eventBus.on(
      'animationTransitionCompleted',
      ({ fromClipName, toClipName, fromTimeSeconds, transitionSeconds }) => {
        transitionCompletedEvents.push({
          fromClipName,
          toClipName,
          fromTimeSeconds,
          transitionSeconds,
        })
      }
    )
    eventBus.on('animationStopped', ({ clipName, timeSeconds }) => {
      stoppedEvents.push({ clipName, timeSeconds })
    })

    expect(manager.playClip(object, 'Idle')).toBe(true)
    eventBus.emit('frameTick', {
      frame: 1,
      rawDeltaSeconds: 0.25,
      deltaSeconds: 0.25,
      elapsedSeconds: 0.25,
      timeScale: 1,
      paused: false,
    })

    expect(
      manager.playClip(object, 'Walk', {
        transitionSeconds: 0.3,
      })
    ).toBe(true)
    expect(transitionEvents).toEqual([
      {
        fromClipName: 'Idle',
        toClipName: 'Walk',
        fromTimeSeconds: 0.25,
        transitionSeconds: 0.3,
      },
    ])
    expect(manager.state.activeClips.map((clip) => clip.clipName).sort()).toEqual(['Idle', 'Walk'])
    expect(manager.state.transitionCount).toBe(1)
    expect(manager.state.activeTransitions).toEqual([
      {
        objectId: object.uuid,
        objectName: null,
        fromClipName: 'Idle',
        toClipName: 'Walk',
        remainingSeconds: 0.3,
        transitionSeconds: 0.3,
        progress: 0,
      },
    ])
    expect(stoppedEvents).toEqual([])

    eventBus.emit('frameTick', {
      frame: 2,
      rawDeltaSeconds: 0.2,
      deltaSeconds: 0.2,
      elapsedSeconds: 0.45,
      timeScale: 1,
      paused: false,
    })

    expect(manager.state.activeClips.map((clip) => clip.clipName).sort()).toEqual(['Idle', 'Walk'])
    expect(manager.state.transitionCount).toBe(1)
    expect(stoppedEvents).toEqual([])

    eventBus.emit('frameTick', {
      frame: 3,
      rawDeltaSeconds: 0.2,
      deltaSeconds: 0.2,
      elapsedSeconds: 0.65,
      timeScale: 1,
      paused: false,
    })

    expect(startedEvents).toEqual(['Idle', 'Walk'])
    expect(manager.state.activeClips.map((clip) => clip.clipName)).toEqual(['Walk'])
    expect(manager.state.transitionCount).toBe(0)
    expect(manager.state.activeTransitions).toEqual([])
    expect(transitionCompletedEvents).toEqual([
      {
        fromClipName: 'Idle',
        toClipName: 'Walk',
        fromTimeSeconds: 0.65,
        transitionSeconds: 0.3,
      },
    ])
    expect(stoppedEvents).toEqual([
      {
        clipName: 'Idle',
        timeSeconds: 0.65,
      },
    ])
  })

  it('uses generated clip names for unnamed clips and clears registration safely', () => {
    const eventBus = new EventBus()
    const manager = new AnimationManager(eventBus)
    const object = new Object3D()
    const clip = new AnimationClip('', 2, [
      new NumberKeyframeTrack('.position[y]', [0, 2], [0, 4]),
    ])

    object.userData[CEREBRO_ANIMATION_CLIPS_KEY] = [clip]

    manager.registerObject(object)

    expect(manager.listClips(object)).toEqual([
      {
        name: 'clip-1',
        duration: 2,
        playing: false,
        paused: false,
      },
    ])
    expect(manager.playClip(object)).toBe(true)
    manager.pauseAll()
    expect(manager.state.pausedObjectCount).toBe(1)
    manager.resumeAll()
    manager.unregisterObject(object)

    expect(manager.state).toEqual({
      registeredObjectCount: 0,
      playingObjectCount: 0,
      pausedObjectCount: 0,
      activeActionCount: 0,
      transitionCount: 0,
      activeClips: [],
      activeTransitions: [],
    })
  })
})
