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
    if (this.animationFrameId !== null) {
      return
    }

    const render = (): void => {
      // 先登记下一帧，保持循环节奏稳定；一旦当前帧失败，会在 catch 中统一停表。
      this.animationFrameId = requestAnimationFrame(render)
      try {
        this.eventBus.emit('frameTick', this.timeManager.tick())
        this.eventBus.emit('beforeRender')
        this.postProcessingManager.render()
        this.eventBus.emit('afterRender')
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
      }
    }

    render()
  }

  /**
   * 停止渲染循环。
   */
  public dispose(): void {
    if (this.animationFrameId === null) {
      return
    }

    cancelAnimationFrame(this.animationFrameId)
    this.animationFrameId = null
  }
}
