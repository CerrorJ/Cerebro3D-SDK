import { PerspectiveCamera } from 'three'
import type { EngineContext } from '../core/EngineContext'

/**
 * 管理默认透视相机及其尺寸同步。
 */
export class CameraManager {
  private readonly camera: PerspectiveCamera

  constructor(private readonly context: EngineContext) {
    const { clientWidth, clientHeight } = this.context.container
    const cameraConfig = this.context.configManager.camera

    this.camera = new PerspectiveCamera(
      cameraConfig.fov,
      this.resolveAspect(clientWidth, clientHeight),
      cameraConfig.near,
      cameraConfig.far
    )
    this.camera.position.set(...cameraConfig.position)
  }

  /**
   * 当前默认透视相机。
   */
  public get activeCamera(): PerspectiveCamera {
    return this.camera
  }

  public init(): void {
    this.context.eventBus.on('resize', this.handleResize)
  }

  public dispose(): void {
    this.context.eventBus.off('resize', this.handleResize)
  }

  private handleResize = (width: number, height: number): void => {
    this.camera.aspect = this.resolveAspect(width, height)
    this.camera.updateProjectionMatrix()
  }

  private resolveAspect(width: number, height: number): number {
    return width / Math.max(height, 1)
  }
}
