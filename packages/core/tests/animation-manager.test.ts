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
    const clip = new AnimationClip('Idle', 1, [
      new NumberKeyframeTrack('.position[x]', [0, 1], [0, 2]),
    ])

    object.userData[CEREBRO_ANIMATION_CLIPS_KEY] = [clip]

    manager.init()
    manager.registerObject(object)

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
      activeClips: [
        {
          objectId: object.uuid,
          objectName: null,
          clipName: 'Idle',
          paused: false,
        },
      ],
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
      activeClips: [],
    })
  })
})
