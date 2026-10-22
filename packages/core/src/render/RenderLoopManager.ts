import type { DiagnosticsManager } from '../diagnostics/DiagnosticsManager'
import { RENDER_ERROR_CODES } from '../diagnostics/error-codes'
import { EventBus } from '../events/EventBus'
import type { PostProcessingManager } from '../postprocessing/PostProcessingManager'
import type { TimeManager } from '../time/TimeManager'

/**
 * 维护浏览器侧渲染循环。
 */
export class RenderLoopManager {
  private animationFrameId: number | null = null
  private generation = 0
  private running = false

  constructor(
    private readonly postProcessingManager: PostProcessingManager,
    private readonly timeManager: TimeManager,
    private readonly eventBus: EventBus,
    private readonly diagnosticsManager: DiagnosticsManager
  ) {}

  /**
   * 启动渲染循环。
   */
  public start(): void {
    if (this.running) {
      return
    }

    this.running = true
    const generation = ++this.generation
    const isCurrent = (): boolean => this.running && this.generation === generation

    const render = (): void => {
      if (!isCurrent()) {
        return
      }
      // 先登记下一帧，保持循环节奏稳定；一旦当前帧失败，会在 catch 中统一停表。
      this.animationFrameId = requestAnimationFrame(render)
      this.renderFrame(isCurrent, () => this.postProcessingManager.render())
    }

    render()
  }

  /** Temporarily transfer frame ownership, invalidated by any later dispose(). */
  public beginExternalLoop(): {
    isCurrent(): boolean
    renderFrame(now: number, render: () => void): boolean
    resume(): void
  } {
    const wasRunning = this.running
    this.dispose()
    const generation = this.generation
    const isCurrent = () => this.generation === generation
    return {
      isCurrent,
      renderFrame: (now, render) => this.renderFrame(isCurrent, render, now),
      resume: () => { if (wasRunning && isCurrent()) this.start() },
    }
  }

  private renderFrame(isCurrent: () => boolean, render: () => void, now?: number): boolean {
    if (!isCurrent()) return false
    try {
        this.eventBus.emit('frameTick', this.timeManager.tick(now))
        if (!isCurrent()) return false
        this.eventBus.emit('beforeRender')
        if (!isCurrent()) return false
        render()
        if (!isCurrent()) return false
        this.eventBus.emit('afterRender')
        return true
      } catch (error) {
        // 渲染循环一旦持续抛错，继续下一帧只会放大噪音和资源浪费，因此这里直接停表并转入诊断。
        this.diagnosticsManager.recordError({
          code: RENDER_ERROR_CODES.RENDER_LOOP_FAILED,
          level: 'error',
          message: 'Render loop execution failed.',
          module: 'RenderLoopManager',
          phase: 'runtime',
          action: 'renderFrame',
          cause: error,
        })
        this.dispose()
        this.eventBus.emit('renderLoopFailed', {
          message: error instanceof Error ? error.message : 'Render loop execution failed.',
        })
        return false
      }
  }

  /**
   * 停止渲染循环。
   */
  public dispose(): void {
    this.running = false
    this.generation += 1
    if (this.animationFrameId === null) {
      return
    }

    cancelAnimationFrame(this.animationFrameId)
    this.animationFrameId = null
  }
}
