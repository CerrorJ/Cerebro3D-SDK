import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { CerebroError } from '../diagnostics/CerebroError'
import { CONTROL_ERROR_CODES } from '../diagnostics/error-codes'
import type { EngineContext } from '../core/EngineContext'
import { CameraManager } from '../camera/CameraManager'
import { RendererManager } from '../render/RendererManager'

/**
 * 管理默认轨道控制器的创建、更新与释放。
 */
export class ControlsManager {
  private controls: OrbitControls | null = null
  private isInitialized = false

  constructor(
    private readonly context: EngineContext,
    private readonly cameraManager: CameraManager,
    private readonly rendererManager: RendererManager,
  ) {}

  /**
   * 当前轨道控制器实例。
   */
  public get orbitControls(): OrbitControls {
    return this.getControls()
  }

  /**
   * 控制器是否已经完成初始化并可安全访问。
   */
  public get isReady(): boolean {
    return this.isInitialized && this.controls !== null
  }

  public init(): void {
    if (this.isInitialized) {
      return
    }

    const controlsConfig = this.context.configManager.controls

    this.controls = new OrbitControls(
      this.cameraManager.activeCamera,
      this.rendererManager.domElement
    )
    this.controls.enabled = controlsConfig.enabled
    this.controls.enableDamping = controlsConfig.enableDamping
    this.controls.dampingFactor = controlsConfig.dampingFactor
    this.controls.screenSpacePanning = controlsConfig.screenSpacePanning

    this.context.eventBus.on('beforeRender', this.handleBeforeRender)
    this.isInitialized = true
  }

  public dispose(): void {
    if (!this.isInitialized) {
      return
    }

    this.context.eventBus.off('beforeRender', this.handleBeforeRender)
    this.getControls().dispose()
    this.controls = null
    this.isInitialized = false
  }

  private handleBeforeRender = (): void => {
    if (!this.controls) {
      return
    }

    if (this.controls.enableDamping) {
      this.controls.update()
    }
  }

  private getControls(): OrbitControls {
    if (!this.controls) {
      throw new CerebroError({
        code: CONTROL_ERROR_CODES.CONTROLS_NOT_READY,
        level: 'error',
        message: 'Controls are not initialized.',
        module: 'ControlsManager',
        phase: 'runtime',
        action: 'getControls',
        suggestion: 'Access controls only after engine initialization succeeds.',
      })
    }

    return this.controls
  }
}
