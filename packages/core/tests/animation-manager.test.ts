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
  it('controls an unnamed imported animation root through a selected descendant mesh', () => {
    const events = new EventBus()
    const manager = new AnimationManager(events)
    manager.init()
    const root = new Object3D()
    const mesh = new Object3D()
    mesh.name = 'SelectedMesh'
    root.add(mesh)
    root.userData[CEREBRO_ANIMATION_CLIPS_KEY] = [new AnimationClip('Walk', 1, [
      new NumberKeyframeTrack('.position[x]', [0, 1], [0, 2]),
    ])]
    manager.registerObject(root)
    expect(manager.listClips(mesh)[0]?.name).toBe('Walk')
    expect(manager.playClip(mesh, 'Walk')).toBe(true)
    events.emit('frameTick', { frame: 1, rawDeltaSeconds: 0.25, deltaSeconds: 0.25, elapsedSeconds: 0.25, timeScale: 1, paused: false })
    expect(root.position.x).toBeCloseTo(0.5)
    expect(manager.state.activeClips[0]?.objectId).toBe(root.uuid)
    expect(manager.pause(mesh)).toBe(true)
    expect(manager.resume(mesh)).toBe(true)
    expect(manager.stop(mesh)).toBe(true)
    expect(manager.playSequence(mesh, ['Walk'])).toBe(true)
    expect(manager.stop(mesh)).toBe(true)
    manager.unregisterObject(root)
    expect(manager.listClips(mesh)).toEqual([])
    manager.dispose()
  })

  it('prefers the nearest registered ancestor and does not resolve unrelated objects', () => {
    const manager = new AnimationManager(new EventBus())
    const outer = new Object3D()
    const inner = new Object3D()
    const child = new Object3D()
    outer.add(inner)
    inner.add(child)
    outer.userData[CEREBRO_ANIMATION_CLIPS_KEY] = [new AnimationClip('Outer', 1, [])]
    inner.userData[CEREBRO_ANIMATION_CLIPS_KEY] = [new AnimationClip('Inner', 1, [])]
    manager.registerObject(outer)
    manager.registerObject(inner)
    expect(manager.listClips(child)[0]?.name).toBe('Inner')
    expect(manager.listClips(new Object3D())).toEqual([])
    manager.dispose()
  })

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
      sequenceCount: 0,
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
      activeSequences: [],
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
      sequenceCount: 0,
      activeClips: [],
      activeTransitions: [],
      activeSequences: [],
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
    expect(manager.state.sequenceCount).toBe(0)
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
      sequenceCount: 0,
      activeClips: [],
      activeTransitions: [],
      activeSequences: [],
    })
  })

  it('plays a clip sequence in order and clears the active sequence when finished', () => {
    const eventBus = new EventBus()
    const manager = new AnimationManager(eventBus)
    const object = new Object3D()
    const startedEvents: string[] = []
    const finishedEvents: string[] = []
    const sequenceStartedEvents: Array<{
      currentClipName: string
      currentStepIndex: number
      sequenceIteration: number
    }> = []
    const sequenceStepEvents: Array<{
      currentClipName: string
      currentStepIndex: number
      sequenceIteration: number
    }> = []
    const sequenceCompletedEvents: Array<{
      currentClipName: string
      currentStepIndex: number
      sequenceIteration: number
    }> = []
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
    eventBus.on('animationFinished', ({ clipName }) => {
      finishedEvents.push(clipName)
    })
    eventBus.on(
      'animationSequenceStarted',
      ({ currentClipName, currentStepIndex, sequenceIteration }) => {
        sequenceStartedEvents.push({
          currentClipName,
          currentStepIndex,
          sequenceIteration,
        })
      }
    )
    eventBus.on(
      'animationSequenceStepChanged',
      ({ currentClipName, currentStepIndex, sequenceIteration }) => {
        sequenceStepEvents.push({
          currentClipName,
          currentStepIndex,
          sequenceIteration,
        })
      }
    )
    eventBus.on(
      'animationSequenceCompleted',
      ({ currentClipName, currentStepIndex, sequenceIteration }) => {
        sequenceCompletedEvents.push({
          currentClipName,
          currentStepIndex,
          sequenceIteration,
        })
      }
    )

    expect(
      manager.playSequence(object, ['Idle', 'Walk'], {
        mode: 'once',
        speed: 1.25,
      })
    ).toBe(true)
    expect(manager.state.activeSequences).toEqual([
      {
        objectId: object.uuid,
        objectName: null,
        clipNames: ['Idle', 'Walk'],
        currentStepIndex: 0,
        currentClipName: 'Idle',
        sequenceIteration: 1,
        iterationCount: 1,
        mode: 'once',
        clampWhenFinished: true,
      },
    ])

    eventBus.emit('frameTick', {
      frame: 1,
      rawDeltaSeconds: 1.05,
      deltaSeconds: 1.05,
      elapsedSeconds: 1.05,
      timeScale: 1,
      paused: false,
    })

    expect(manager.state.activeSequences).toEqual([
      {
        objectId: object.uuid,
        objectName: null,
        clipNames: ['Idle', 'Walk'],
        currentStepIndex: 1,
        currentClipName: 'Walk',
        sequenceIteration: 1,
        iterationCount: 1,
        mode: 'once',
        clampWhenFinished: true,
      },
    ])
    expect(manager.state.activeClips).toEqual([
      {
        objectId: object.uuid,
        objectName: null,
        clipName: 'Walk',
        duration: 1,
        timeSeconds: 0,
        loop: 'once',
        clampWhenFinished: true,
        speed: 1.25,
        paused: false,
      },
    ])

    eventBus.emit('frameTick', {
      frame: 2,
      rawDeltaSeconds: 1.05,
      deltaSeconds: 1.05,
      elapsedSeconds: 2.1,
      timeScale: 1,
      paused: false,
    })

    expect(manager.state.sequenceCount).toBe(0)
    expect(manager.state.activeSequences).toEqual([])
    expect(startedEvents).toEqual(['Idle', 'Walk'])
    expect(finishedEvents).toEqual(['Idle', 'Walk'])
    expect(sequenceStartedEvents).toEqual([
      {
        currentClipName: 'Idle',
        currentStepIndex: 0,
        sequenceIteration: 1,
      },
    ])
    expect(sequenceStepEvents).toEqual([
      {
        currentClipName: 'Walk',
        currentStepIndex: 1,
        sequenceIteration: 1,
      },
    ])
    expect(sequenceCompletedEvents).toEqual([
      {
        currentClipName: 'Walk',
        currentStepIndex: 1,
        sequenceIteration: 1,
      },
    ])
  })

  it('supports repeating animation sequences and keeps choreography state active', () => {
    const eventBus = new EventBus()
    const manager = new AnimationManager(eventBus)
    const object = new Object3D()
    const startedEvents: string[] = []
    const sequenceStartedEvents: Array<{
      currentClipName: string
      currentStepIndex: number
      sequenceIteration: number
    }> = []
    const sequenceStepEvents: Array<{
      currentClipName: string
      currentStepIndex: number
      sequenceIteration: number
    }> = []
    const sequenceCompletedEvents: Array<{
      currentClipName: string
      currentStepIndex: number
      sequenceIteration: number
    }> = []
    const idleClip = new AnimationClip('Idle', 0.5, [
      new NumberKeyframeTrack('.position[x]', [0, 0.5], [0, 1]),
    ])
    const walkClip = new AnimationClip('Walk', 0.5, [
      new NumberKeyframeTrack('.position[y]', [0, 0.5], [0, 1]),
    ])

    object.userData[CEREBRO_ANIMATION_CLIPS_KEY] = [idleClip, walkClip]

    manager.init()
    manager.registerObject(object)
    eventBus.on('animationStarted', ({ clipName }) => {
      startedEvents.push(clipName)
    })
    eventBus.on(
      'animationSequenceStarted',
      ({ currentClipName, currentStepIndex, sequenceIteration }) => {
        sequenceStartedEvents.push({
          currentClipName,
          currentStepIndex,
          sequenceIteration,
        })
      }
    )
    eventBus.on(
      'animationSequenceStepChanged',
      ({ currentClipName, currentStepIndex, sequenceIteration }) => {
        sequenceStepEvents.push({
          currentClipName,
          currentStepIndex,
          sequenceIteration,
        })
      }
    )
    eventBus.on(
      'animationSequenceCompleted',
      ({ currentClipName, currentStepIndex, sequenceIteration }) => {
        sequenceCompletedEvents.push({
          currentClipName,
          currentStepIndex,
          sequenceIteration,
        })
      }
    )

    expect(
      manager.playSequence(object, ['Idle', 'Walk'], {
        mode: 'repeat-sequence',
        clampWhenFinished: false,
      })
    ).toBe(true)

    eventBus.emit('frameTick', {
      frame: 1,
      rawDeltaSeconds: 0.6,
      deltaSeconds: 0.6,
      elapsedSeconds: 0.6,
      timeScale: 1,
      paused: false,
    })
    eventBus.emit('frameTick', {
      frame: 2,
      rawDeltaSeconds: 0.6,
      deltaSeconds: 0.6,
      elapsedSeconds: 1.2,
      timeScale: 1,
      paused: false,
    })

    expect(manager.state.sequenceCount).toBe(1)
    expect(manager.state.activeSequences).toEqual([
      {
        objectId: object.uuid,
        objectName: null,
        clipNames: ['Idle', 'Walk'],
        currentStepIndex: 0,
        currentClipName: 'Idle',
        sequenceIteration: 2,
        iterationCount: null,
        mode: 'repeat-sequence',
        clampWhenFinished: false,
      },
    ])
    expect(startedEvents).toEqual(['Idle', 'Walk', 'Idle'])
    expect(sequenceStartedEvents).toEqual([
      {
        currentClipName: 'Idle',
        currentStepIndex: 0,
        sequenceIteration: 1,
      },
    ])
    expect(sequenceStepEvents).toEqual([
      {
        currentClipName: 'Walk',
        currentStepIndex: 1,
        sequenceIteration: 1,
      },
      {
        currentClipName: 'Idle',
        currentStepIndex: 0,
        sequenceIteration: 2,
      },
    ])
    expect(sequenceCompletedEvents).toEqual([
      {
        currentClipName: 'Walk',
        currentStepIndex: 1,
        sequenceIteration: 1,
      },
    ])
  })

  it('supports bounded sequence iteration counts and stops after the requested cycles', () => {
    const eventBus = new EventBus()
    const manager = new AnimationManager(eventBus)
    const object = new Object3D()
    const sequenceCompletedEvents: number[] = []
    const idleClip = new AnimationClip('Idle', 0.5, [
      new NumberKeyframeTrack('.position[x]', [0, 0.5], [0, 1]),
    ])
    const walkClip = new AnimationClip('Walk', 0.5, [
      new NumberKeyframeTrack('.position[y]', [0, 0.5], [0, 1]),
    ])

    object.userData[CEREBRO_ANIMATION_CLIPS_KEY] = [idleClip, walkClip]

    manager.init()
    manager.registerObject(object)
    eventBus.on('animationSequenceCompleted', ({ sequenceIteration }) => {
      sequenceCompletedEvents.push(sequenceIteration)
    })

    expect(
      manager.playSequence(object, ['Idle', 'Walk'], {
        mode: 'repeat-sequence',
        iterationCount: 2,
      })
    ).toBe(true)

    eventBus.emit('frameTick', {
      frame: 1,
      rawDeltaSeconds: 0.6,
      deltaSeconds: 0.6,
      elapsedSeconds: 0.6,
      timeScale: 1,
      paused: false,
    })
    eventBus.emit('frameTick', {
      frame: 2,
      rawDeltaSeconds: 0.6,
      deltaSeconds: 0.6,
      elapsedSeconds: 1.2,
      timeScale: 1,
      paused: false,
    })

    expect(manager.state.activeSequences).toEqual([
      {
        objectId: object.uuid,
        objectName: null,
        clipNames: ['Idle', 'Walk'],
        currentStepIndex: 0,
        currentClipName: 'Idle',
        sequenceIteration: 2,
        iterationCount: 2,
        mode: 'repeat-sequence',
        clampWhenFinished: true,
      },
    ])

    eventBus.emit('frameTick', {
      frame: 3,
      rawDeltaSeconds: 0.6,
      deltaSeconds: 0.6,
      elapsedSeconds: 1.8,
      timeScale: 1,
      paused: false,
    })
    eventBus.emit('frameTick', {
      frame: 4,
      rawDeltaSeconds: 0.6,
      deltaSeconds: 0.6,
      elapsedSeconds: 2.4,
      timeScale: 1,
      paused: false,
    })

    expect(manager.state.sequenceCount).toBe(0)
    expect(manager.state.activeSequences).toEqual([])
    expect(sequenceCompletedEvents).toEqual([1, 2])
  })
})
