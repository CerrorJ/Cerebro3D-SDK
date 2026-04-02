import type { EngineContext } from '../core/EngineContext'
import { RendererManager } from './RendererManager'
import type { ViewportState } from './types'

/**
 * 管理画布尺寸与像素比同步。
 */
export class ViewportManager {
  private viewportState: ViewportState

  constructor(
    private readonly context: EngineContext,
    private readonly rendererManager: RendererManager,
  ) {
    this.viewportState = {
      width: this.context.container.clientWidth,
      height: this.context.container.clientHeight,
      pixelRatio: 1,
    }
  }

  public init(): void {
    window.addEventListener('resize', this.handleResize)
  }

  /**
   * 立即同步一次容器尺寸与像素比。
   */
  public sync(): void {
    this.updateViewport()
  }

  /**
   * 当前视口状态快照。
   */
  public get state(): Readonly<ViewportState> {
    return { ...this.viewportState }
  }

  public dispose(): void {
    window.removeEventListener('resize', this.handleResize)
  }

  private handleResize = (): void => {
    this.updateViewport()
  }

  private updateViewport(): void {
    const width = this.context.container.clientWidth
    const height = this.context.container.clientHeight
    const pixelRatioSetting = this.context.configManager.renderer.pixelRatio
    const pixelRatio =
      pixelRatioSetting === 'auto'
        // 自动模式下限制到 2，避免高 DPI 设备把离屏缓冲区放大得过于激进。
        ? Math.min(window.devicePixelRatio, 2)
        : pixelRatioSetting

    this.viewportState = { width, height, pixelRatio }
    this.context.diagnosticsManager.setViewportState(this.viewportState)
    this.rendererManager.resize(width, height, pixelRatio)
    this.context.eventBus.emit('resize', width, height)
  }
}
