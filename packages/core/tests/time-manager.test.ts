import { describe, expect, it } from 'vitest'
import { TimeManager } from '../src/time/TimeManager'

describe('TimeManager', () => {
  it('tracks frame delta, elapsed time and time scale through stable ticks', () => {
    const manager = new TimeManager()

    manager.init()

    expect(manager.tick(1000)).toMatchObject({
      frame: 1,
      rawDeltaSeconds: 0,
      deltaSeconds: 0,
      elapsedSeconds: 0,
      timeScale: 1,
      paused: false,
    })

    manager.setTimeScale(0.5)

    expect(manager.tick(3000)).toMatchObject({
      frame: 2,
      rawDeltaSeconds: 2,
      deltaSeconds: 1,
      elapsedSeconds: 1,
      timeScale: 0.5,
      paused: false,
    })
  })

  it('pauses, resumes and resets without accumulating hidden wall-clock gaps', () => {
    const manager = new TimeManager()

    manager.tick(1000)
    manager.tick(2000)
    manager.pause()

    expect(manager.tick(5000)).toMatchObject({
      deltaSeconds: 0,
      elapsedSeconds: 1,
      paused: true,
    })

    manager.resume()
    expect(manager.tick(9000)).toMatchObject({
      deltaSeconds: 0,
      elapsedSeconds: 1,
      paused: false,
    })

    manager.reset()

    expect(manager.state).toMatchObject({
      frame: 0,
      rawDeltaSeconds: 0,
      deltaSeconds: 0,
      elapsedSeconds: 0,
      paused: false,
    })
  })
})
