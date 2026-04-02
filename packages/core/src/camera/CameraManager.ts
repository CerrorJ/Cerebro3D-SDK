import { PerspectiveCamera } from 'three'
import type { ConfigManager } from '../config/ConfigManager'
import { EventBus } from '../events/EventBus'

export class CameraManager {
  public readonly instance: PerspectiveCamera

  constructor(
    private readonly container: HTMLElement,
    private readonly configManager: ConfigManager,
    private readonly eventBus: EventBus
  ) {
    const { clientWidth, clientHeight } = this.container
    const cameraConfig = this.configManager.camera

    this.instance = new PerspectiveCamera(
      cameraConfig.fov,
      clientWidth / clientHeight,
      cameraConfig.near,
      cameraConfig.far
    )
    this.instance.position.set(...cameraConfig.position)
  }

  public init(): void {
    this.eventBus.on('resize', this.handleResize)
  }

  public dispose(): void {
    this.eventBus.off('resize', this.handleResize)
  }

  private handleResize = (width: number, height: number): void => {
    this.instance.aspect = width / height
    this.instance.updateProjectionMatrix()
  }
}
