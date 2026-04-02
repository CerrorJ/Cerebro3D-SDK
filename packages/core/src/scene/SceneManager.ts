import { Color, Scene } from 'three'
import type { EngineContext } from '../core/EngineContext'

/**
 * 持有根场景并负责场景级初始化。
 */
export class SceneManager {
  private readonly scene = new Scene()

  constructor(private readonly context: EngineContext) {}

  /**
   * 根场景对象。
   */
  public get sceneGraph(): Scene {
    return this.scene
  }

  public init(): void {
    this.scene.background = new Color(this.context.configManager.renderer.clearColor)
  }

  public dispose(): void {
    this.scene.clear()
  }
}
