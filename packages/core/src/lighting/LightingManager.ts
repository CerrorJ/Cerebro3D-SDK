import {
  AmbientLight,
  DirectionalLight,
  HemisphereLight,
  OrthographicCamera,
  Scene,
} from 'three'
import type { SceneBounds } from '../scene/types'

/**
 * 管理默认灯光组合，并根据模型范围调整主光位置。
 */
export class LightingManager {
  private ambientLight!: AmbientLight
  private mainLight!: DirectionalLight
  private hemisphereLight!: HemisphereLight
  private isInitialized = false

  constructor(private readonly scene: Scene) {}

  /**
   * 主方向光。
   * 仅供内部增强模块协作使用。
   */
  public get mainDirectionalLight(): DirectionalLight {
    return this.mainLight
  }

  public init(): void {
    if (this.isInitialized) {
      return
    }

    this.hemisphereLight = new HemisphereLight(0xffffff, 0x444444, 1.0)
    this.ambientLight = new AmbientLight(0xffffff, 0.5)
    this.mainLight = new DirectionalLight(0xffffff, 2.0)
    this.mainLight.position.set(5, 10, 7.5)
    this.mainLight.castShadow = false

    this.scene.add(this.hemisphereLight)
    this.scene.add(this.ambientLight)
    this.scene.add(this.mainLight)
    this.scene.add(this.mainLight.target)
    this.isInitialized = true
  }

  public adjustToBounds(bounds: SceneBounds): void {
    if (!this.isInitialized) {
      return
    }

    const { center, maxDim } = bounds

    this.mainLight.position.set(
      center.x + maxDim,
      center.y + maxDim,
      center.z + maxDim
    )
    this.mainLight.target.position.copy(center)
    this.mainLight.target.updateMatrixWorld()
    const shadowCamera = this.mainLight.shadow.camera as OrthographicCamera
    const shadowRange = Math.max(maxDim * 1.5, 10)

    shadowCamera.left = -shadowRange
    shadowCamera.right = shadowRange
    shadowCamera.top = shadowRange
    shadowCamera.bottom = -shadowRange
    shadowCamera.near = 0.5
    shadowCamera.far = Math.max(maxDim * 6, 50)
    shadowCamera.updateProjectionMatrix()
  }

  public dispose(): void {
    if (!this.isInitialized) {
      return
    }

    this.scene.remove(this.ambientLight)
    this.scene.remove(this.mainLight)
    this.scene.remove(this.hemisphereLight)
    this.mainLight.removeFromParent()
    this.mainLight.target.removeFromParent()
    this.isInitialized = false
  }
}
