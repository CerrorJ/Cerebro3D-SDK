import { AxesHelper, GridHelper, Scene } from 'three'

export class HelperManager {
  private gridHelper!: GridHelper
  private axesHelper!: AxesHelper

  constructor(private readonly scene: Scene) {}

  public init(): void {
    this.gridHelper = new GridHelper(100, 100, 0x444444, 0x222222)
    this.axesHelper = new AxesHelper(5)

    this.scene.add(this.gridHelper)
    this.scene.add(this.axesHelper)
  }

  public setGridVisible(visible: boolean): void {
    this.gridHelper.visible = visible
  }

  public setAxesVisible(visible: boolean): void {
    this.axesHelper.visible = visible
  }

  public dispose(): void {
    this.scene.remove(this.gridHelper)
    this.scene.remove(this.axesHelper)
    this.gridHelper.dispose()
  }
}
