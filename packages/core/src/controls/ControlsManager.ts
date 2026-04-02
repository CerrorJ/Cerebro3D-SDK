import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import type { ConfigManager } from '../config/ConfigManager'
import { EventBus } from '../events/EventBus'
import { CameraManager } from '../camera/CameraManager'
import { RendererManager } from '../render/RendererManager'

export class ControlsManager {
  public instance!: OrbitControls

  constructor(
    private readonly cameraManager: CameraManager,
    private readonly rendererManager: RendererManager,
    private readonly configManager: ConfigManager,
    private readonly eventBus: EventBus
  ) {}

  public init(): void {
    const controlsConfig = this.configManager.controls

    this.instance = new OrbitControls(
      this.cameraManager.instance,
      this.rendererManager.domElement
    )
    this.instance.enabled = controlsConfig.enabled
    this.instance.enableDamping = controlsConfig.enableDamping
    this.instance.dampingFactor = controlsConfig.dampingFactor
    this.instance.screenSpacePanning = controlsConfig.screenSpacePanning

    this.eventBus.on('beforeRender', this.handleBeforeRender)
  }

  public dispose(): void {
    this.eventBus.off('beforeRender', this.handleBeforeRender)
    this.instance.dispose()
  }

  private handleBeforeRender = (): void => {
    if (this.instance.enableDamping) {
      this.instance.update()
    }
  }
}
