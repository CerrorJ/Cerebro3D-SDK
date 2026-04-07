import { Scene } from 'three'

/**
 * 持有根场景并负责场景级初始化。
 */
export class SceneManager {
  private readonly scene = new Scene()

  /**
   * 根场景对象。
   */
  public get sceneGraph(): Scene {
    return this.scene
  }

  public dispose(): void {
    this.scene.clear()
  }
}
