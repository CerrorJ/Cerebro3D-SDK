import { Color, Scene } from 'three'
import type { ConfigManager } from '../config/ConfigManager'

export class SceneManager {
  public readonly instance = new Scene()

  constructor(private readonly configManager: ConfigManager) {}

  public init(): void {
    this.instance.background = new Color(this.configManager.renderer.clearColor)
  }

  public dispose(): void {
    this.instance.clear()
  }
}
