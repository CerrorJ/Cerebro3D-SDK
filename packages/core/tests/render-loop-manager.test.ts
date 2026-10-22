import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { EventBus } from '../src/events/EventBus'
import { RenderLoopManager } from '../src/render/RenderLoopManager'
import type { DiagnosticsManager } from '../src/diagnostics/DiagnosticsManager'
import type { PostProcessingManager } from '../src/postprocessing/PostProcessingManager'
import type { TimeManager } from '../src/time/TimeManager'

describe('RenderLoopManager teardown races', () => {
  let frames: Map<number, FrameRequestCallback>
  let nextFrame: number
  beforeEach(() => {
    frames = new Map()
    nextFrame = 0
    vi.stubGlobal('requestAnimationFrame', vi.fn((callback: FrameRequestCallback) => {
      const id = ++nextFrame
      frames.set(id, callback)
      return id
    }))
    vi.stubGlobal('cancelAnimationFrame', vi.fn((id: number) => { frames.delete(id) }))
  })
  afterEach(() => vi.unstubAllGlobals())

  function createLoop() {
    const events = new EventBus()
    const render = vi.fn()
    const recordError = vi.fn()
    const loop = new RenderLoopManager(
      { render } as unknown as PostProcessingManager,
      { tick: () => ({ deltaSeconds: 0.016 }) } as unknown as TimeManager,
      events,
      { recordError } as unknown as DiagnosticsManager
    )
    return { events, render, loop, recordError }
  }

  it.each(['frameTick', 'beforeRender'] as const)('does not render after a %s listener stops the loop', (event) => {
    const { events, render, loop } = createLoop()
    events.on(event, () => loop.dispose())
    loop.start()
    expect(render).not.toHaveBeenCalled()
    expect(frames.size).toBe(0)
  })

  it('ignores a canceled callback delivered after stop and restart', () => {
    const { render, loop } = createLoop()
    loop.start()
    const staleCallback = [...frames.values()][0]!
    loop.dispose()
    loop.start()
    staleCallback(20)
    expect(render).toHaveBeenCalledTimes(2)
    expect(frames.size).toBe(1)
    loop.dispose()
  })

  it('cancels scheduled work on failure and records one diagnostic', () => {
    const { events, render, loop, recordError } = createLoop()
    const failed = vi.fn()
    events.on('renderLoopFailed', failed)
    render.mockImplementation(() => { throw new Error('GPU render failure') })
    loop.start()
    expect(frames.size).toBe(0)
    expect(recordError).toHaveBeenCalledTimes(1)
    expect(recordError).toHaveBeenCalledWith(expect.objectContaining({ action: 'renderFrame' }))
    expect(failed).toHaveBeenCalledExactlyOnceWith({ message: 'GPU render failure' })
  })
})
