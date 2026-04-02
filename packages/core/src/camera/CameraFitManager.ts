import { gsap } from 'gsap'
import { Vector3 } from 'three'
import { EventBus } from '../events/EventBus'
import { CameraManager } from './CameraManager'
import { ControlsManager } from '../controls/ControlsManager'
import type { ModelBoundsPayload } from '../events/event-map'

export class CameraFitManager {
  constructor(
    private readonly cameraManager: CameraManager,
    private readonly controlsManager: ControlsManager,
    private readonly eventBus: EventBus
  ) {}

  public init(): void {
    this.eventBus.on('modelBoundsCalculated', this.handleModelBoundsCalculated)
  }

  public dispose(): void {
    this.eventBus.off('modelBoundsCalculated', this.handleModelBoundsCalculated)
    gsap.killTweensOf(this.cameraManager.instance.position)
    if (this.controlsManager.instance) {
      gsap.killTweensOf(this.controlsManager.instance.target)
    }
  }

  private handleModelBoundsCalculated = (payload: ModelBoundsPayload): void => {
    const { center, maxDim } = payload
    const camera = this.cameraManager.instance
    const controls = this.controlsManager.instance

    const fovRad = (camera.fov * Math.PI) / 180
    let distance = maxDim / (2 * Math.tan(fovRad / 2))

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
