import { describe, expect, it, vi } from 'vitest'
import { EventBus } from '../src/events/EventBus'
import { PerformanceProfiler } from '../src/performance/PerformanceProfiler'

describe('PerformanceProfiler', () => {
  it('tracks frame timing, render counts, fps, and renderer info', () => {
    vi.spyOn(Date, 'now')
      .mockReturnValueOnce(100)
      .mockReturnValueOnce(116)
      .mockReturnValueOnce(132)
      .mockReturnValueOnce(148)
      .mockReturnValueOnce(164)

    const eventBus = new EventBus()
    const profiler = new PerformanceProfiler(
      eventBus,
      {
        nativeInstance: {
          info: {
            render: {
              calls: 2,
              triangles: 120,
              points: 3,
              lines: 4,
            },
            memory: {
              geometries: 5,
              textures: 6,
            },
          },
        },
      } as never,
      2
    )

    profiler.init()
    profiler.start()
    eventBus.emit('frameTick', {
      frame: 1,
      rawDeltaSeconds: 0,
      deltaSeconds: 0,
      elapsedSeconds: 0,
      timeScale: 1,
      paused: false,
    })
    eventBus.emit('afterRender')
    eventBus.emit('frameTick', {
      frame: 2,
      rawDeltaSeconds: 0.016,
      deltaSeconds: 0.016,
      elapsedSeconds: 0.016,
      timeScale: 1,
      paused: false,
    })
    eventBus.emit('frameTick', {
      frame: 3,
      rawDeltaSeconds: 0.024,
      deltaSeconds: 0.024,
      elapsedSeconds: 0.04,
      timeScale: 1,
      paused: false,
    })
    eventBus.emit('afterRender')

    expect(profiler.state).toMatchObject({
      frameCount: 3,
      renderedFrameCount: 2,
      lastDeltaSeconds: 0.024,
      averageDeltaSeconds: 0.02,
      estimatedFps: 50,
      lastFrameAt: 148,
      lastRenderAt: 164,
      renderInfo: {
        calls: 2,
        triangles: 120,
        points: 3,
        lines: 4,
        geometries: 5,
        textures: 6,
      },
    })

    profiler.dispose()
    eventBus.emit('frameTick', {
      frame: 4,
      rawDeltaSeconds: 0.1,
      deltaSeconds: 0.1,
      elapsedSeconds: 0.14,
      timeScale: 1,
      paused: false,
    })

    expect(profiler.state).toMatchObject({
      frameCount: 0,
      renderedFrameCount: 0,
      averageDeltaSeconds: null,
    })
  })
})
