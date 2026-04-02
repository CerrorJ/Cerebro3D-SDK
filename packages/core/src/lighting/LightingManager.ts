import {
  AmbientLight,
  DirectionalLight,
  HemisphereLight,
  Object3D,
  Scene,
} from 'three'
import type { SceneBounds } from '../scene/types'

export class LightingManager {
  private ambientLight!: AmbientLight
  private mainLight!: DirectionalLight
  private hemisphereLight!: HemisphereLight

  constructor(private readonly scene: Scene) {}

  public init(): void {
    this.hemisphereLight = new HemisphereLight(0xffffff, 0x444444, 1.0)
    this.ambientLight = new AmbientLight(0xffffff, 0.5)
    this.mainLight = new DirectionalLight(0xffffff, 2.0)
    this.mainLight.position.set(5, 10, 7.5)

    this.scene.add(this.hemisphereLight)
    this.scene.add(this.ambientLight)
    this.scene.add(this.mainLight)
  }

  public adjustToBounds(object: Object3D, bounds: SceneBounds): void {
    const { center, maxDim } = bounds

    this.mainLight.position.set(
      center.x + maxDim,
      center.y + maxDim,
      center.z + maxDim
    )
    this.mainLight.target = object
  }

  public dispose(): void {
    this.ambientLight.dispose()
    this.mainLight.dispose()
    this.hemisphereLight.dispose()
  }
}
