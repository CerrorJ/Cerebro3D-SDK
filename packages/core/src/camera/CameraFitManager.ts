import { gsap } from 'gsap'
import { Vector3 } from 'three'
import { EventBus } from '../events/EventBus'
import { CameraManager } from './CameraManager'
import { ControlsManager } from '../controls/ControlsManager'
import type { ModelBoundsPayload } from '../events/event-map'

/**
 * 根据模型包围盒自动调整相机观察位置。
 */
export class CameraFitManager {
  private isInitialized = false

  constructor(
    private readonly cameraManager: CameraManager,
    private readonly controlsManager: ControlsManager,
    private readonly eventBus: EventBus
  ) {}

  public init(): void {
    if (this.isInitialized) {
      return
    }

    this.eventBus.on('modelBoundsCalculated', this.handleModelBoundsCalculated)
    this.isInitialized = true
  }

  public dispose(): void {
    if (!this.isInitialized) {
      return
    }

    this.eventBus.off('modelBoundsCalculated', this.handleModelBoundsCalculated)
    gsap.killTweensOf(this.cameraManager.activeCamera.position)
    if (this.controlsManager.isReady) {
      gsap.killTweensOf(this.controlsManager.orbitControls.target)
    }
    this.isInitialized = false
  }

  private handleModelBoundsCalculated = (payload: ModelBoundsPayload): void => {
    const { center, maxDim } = payload
    const camera = this.cameraManager.activeCamera
    const controls = this.controlsManager.orbitControls

    const fovRad = (camera.fov * Math.PI) / 180
    let distance = Math.max(maxDim, 1) / (2 * Math.tan(fovRad / 2))

    if (camera.aspect < 1) {
      distance = distance / camera.aspect
    }

    const finalDistance = distance * 1.5
    const targetPosition = new Vector3(
      center.x + finalDistance * 0.5,
      center.y + finalDistance * 0.5,
      center.z + finalDistance
    )

    gsap.to(camera.position, {
      x: targetPosition.x,
      y: targetPosition.y,
      z: targetPosition.z,
      duration: 1.5,
      ease: 'power2.inOut',
      onUpdate: () => {
        camera.lookAt(center)
      },
    })

    gsap.to(controls.target, {
      x: center.x,
      y: center.y,
      z: center.z,
      duration: 1.5,
      ease: 'power2.inOut',
    })
  }
}
