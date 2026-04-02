import {
  AmbientLight,
  DirectionalLight,
  HemisphereLight,
  Object3D,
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

  public init(): void {
    if (this.isInitialized) {
      return
    }

    this.hemisphereLight = new HemisphereLight(0xffffff, 0x444444, 1.0)
    this.ambientLight = new AmbientLight(0xffffff, 0.5)
    this.mainLight = new DirectionalLight(0xffffff, 2.0)
    this.mainLight.position.set(5, 10, 7.5)

    this.scene.add(this.hemisphereLight)
    this.scene.add(this.ambientLight)
    this.scene.add(this.mainLight)
    this.isInitialized = true
  }

  public adjustToBounds(object: Object3D, bounds: SceneBounds): void {
    if (!this.isInitialized) {
      return
    }

    const { center, maxDim } = bounds

    this.mainLight.position.set(
      center.x + maxDim,
      center.y + maxDim,
      center.z + maxDim
    )
    this.mainLight.target = object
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
