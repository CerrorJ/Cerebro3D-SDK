import { AxesHelper, GridHelper, Scene } from 'three'

/**
 * 管理默认调试辅助对象，如网格与坐标轴。
 */
export class HelperManager {
  private gridHelper!: GridHelper
  private axesHelper!: AxesHelper
  private isInitialized = false

  constructor(private readonly scene: Scene) {}

  public init(): void {
    if (this.isInitialized) {
      return
    }

    this.gridHelper = new GridHelper(100, 100, 0x444444, 0x222222)
    this.axesHelper = new AxesHelper(5)

    this.scene.add(this.gridHelper)
    this.scene.add(this.axesHelper)
    this.isInitialized = true
  }

  public setGridVisible(visible: boolean): void {
    if (!this.isInitialized) {
      return
    }

    this.gridHelper.visible = visible
  }

  public setAxesVisible(visible: boolean): void {
    if (!this.isInitialized) {
      return
    }

    this.axesHelper.visible = visible
  }

  public dispose(): void {
    if (!this.isInitialized) {
      return
    }

    this.scene.remove(this.gridHelper)
    this.scene.remove(this.axesHelper)
    this.gridHelper.dispose()
    this.isInitialized = false
  }
}
