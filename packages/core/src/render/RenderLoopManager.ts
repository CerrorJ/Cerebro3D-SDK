import type { PerspectiveCamera, Scene } from 'three'
import { EventBus } from '../events/EventBus'
import { RendererManager } from './RendererManager'

export class RenderLoopManager {
  private animationFrameId: number | null = null

  constructor(
    private readonly rendererManager: RendererManager,
    private readonly eventBus: EventBus,
    private readonly scene: Scene,
    private readonly camera: PerspectiveCamera
  ) {}

  public start(): void {
    if (this.animationFrameId !== null) {
      return
    }

    const render = (): void => {
      this.animationFrameId = requestAnimationFrame(render)
      this.eventBus.emit('beforeRender')
      this.rendererManager.render(this.scene, this.camera)
      this.eventBus.emit('afterRender')
    }

    render()
  }

  public dispose(): void {
    if (this.animationFrameId === null) {
      return
    }

    cancelAnimationFrame(this.animationFrameId)
    this.animationFrameId = null
  }
}
