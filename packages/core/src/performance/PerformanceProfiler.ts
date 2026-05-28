import type { EventBus } from '../events/EventBus'
import type { FrameTickPayload } from '../time/types'
import type { RendererManager } from '../render/RendererManager'
import type {
  PerformanceProfilerState,
  PerformanceRenderInfoSnapshot,
} from './types'

type RendererInfoLike = {
  render?: {
    calls?: number
    triangles?: number
    points?: number
    lines?: number
  }
  memory?: {
    geometries?: number
    textures?: number
  }
}

export class PerformanceProfiler {
  private readonly frameWindow: number[] = []
  private frameCount = 0
  private renderedFrameCount = 0
  private lastDeltaSeconds: number | null = null
  private lastFrameAt: number | null = null
  private lastRenderAt: number | null = null
  private readonly onFrameTick = (payload: FrameTickPayload): void => {
    this.recordFrameTick(payload)
  }
  private readonly onAfterRender = (): void => {
    this.recordRender()
  }

  constructor(
    private readonly eventBus: EventBus,
    private readonly rendererManager: RendererManager,
    private readonly maxFrameWindow = 60
  ) {}

  public get state(): PerformanceProfilerState {
    const averageDeltaSeconds = this.calculateAverageDeltaSeconds()

    return {
      frameCount: this.frameCount,
      renderedFrameCount: this.renderedFrameCount,
      lastDeltaSeconds: this.lastDeltaSeconds,
      averageDeltaSeconds,
      estimatedFps:
        averageDeltaSeconds && averageDeltaSeconds > 0
          ? 1 / averageDeltaSeconds
          : null,
      lastFrameAt: this.lastFrameAt,
      lastRenderAt: this.lastRenderAt,
      renderInfo: this.captureRenderInfo(),
    }
  }

  public init(): void {
    this.reset()
  }

  public start(): void {
    this.eventBus.on('frameTick', this.onFrameTick)
    this.eventBus.on('afterRender', this.onAfterRender)
  }

  public dispose(): void {
    this.eventBus.off('frameTick', this.onFrameTick)
    this.eventBus.off('afterRender', this.onAfterRender)
    this.reset()
  }

  private recordFrameTick(payload: FrameTickPayload): void {
    this.frameCount = payload.frame
    this.lastDeltaSeconds = payload.rawDeltaSeconds
    this.lastFrameAt = Date.now()

    if (payload.rawDeltaSeconds <= 0) {
      return
    }

    this.frameWindow.push(payload.rawDeltaSeconds)

    if (this.frameWindow.length > this.maxFrameWindow) {
      this.frameWindow.shift()
    }
  }

  private recordRender(): void {
    this.renderedFrameCount += 1
    this.lastRenderAt = Date.now()
  }

  private calculateAverageDeltaSeconds(): number | null {
    if (this.frameWindow.length === 0) {
      return null
    }

    return (
      this.frameWindow.reduce((total, value) => total + value, 0) /
      this.frameWindow.length
    )
  }

  private captureRenderInfo(): PerformanceRenderInfoSnapshot {
    const info = this.getRendererInfo()

    return {
      calls: this.toFiniteNumber(info?.render?.calls),
      triangles: this.toFiniteNumber(info?.render?.triangles),
      points: this.toFiniteNumber(info?.render?.points),
      lines: this.toFiniteNumber(info?.render?.lines),
      geometries: this.toFiniteNumber(info?.memory?.geometries),
      textures: this.toFiniteNumber(info?.memory?.textures),
    }
  }

  private getRendererInfo(): RendererInfoLike | null {
    try {
      const nativeInstance = this.rendererManager.nativeInstance as {
        info?: RendererInfoLike
      }

      return nativeInstance.info ?? null
    } catch {
      return null
    }
  }

  private toFiniteNumber(value: unknown): number | null {
    return typeof value === 'number' && Number.isFinite(value) ? value : null
  }

  private reset(): void {
    this.frameWindow.length = 0
    this.frameCount = 0
    this.renderedFrameCount = 0
    this.lastDeltaSeconds = null
    this.lastFrameAt = null
    this.lastRenderAt = null
  }
}
