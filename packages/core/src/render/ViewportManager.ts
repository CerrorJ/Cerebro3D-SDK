import { EventBus } from '../events/EventBus'
import type { ConfigManager } from '../config/ConfigManager'
import { RendererManager } from './RendererManager'
import type { ViewportState } from './types'

export class ViewportManager {
  private state: ViewportState

  constructor(
    private readonly container: HTMLElement,
    private readonly configManager: ConfigManager,
    private readonly rendererManager: RendererManager,
    private readonly eventBus: EventBus
  ) {
    this.state = {
      width: container.clientWidth,
      height: container.clientHeight,
      pixelRatio: 1,
    }
  }

  public init(): void {
    window.addEventListener('resize', this.handleResize)
  }

  public sync(): void {
    this.updateViewport()
  }

  public getState(): ViewportState {
    return this.state
  }

  public dispose(): void {
    window.removeEventListener('resize', this.handleResize)
  }

  private handleResize = (): void => {
    this.updateViewport()
  }

  private updateViewport(): void {
    const width = this.container.clientWidth
    const height = this.container.clientHeight
    const pixelRatioSetting = this.configManager.renderer.pixelRatio
    const pixelRatio =
      pixelRatioSetting === 'auto'
        ? Math.min(window.devicePixelRatio, 2)
        : pixelRatioSetting

    this.state = { width, height, pixelRatio }
    this.rendererManager.resize(width, height, pixelRatio)
    this.eventBus.emit('resize', width, height)
  }
}
