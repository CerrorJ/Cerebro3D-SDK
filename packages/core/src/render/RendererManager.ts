import { WebGLRenderer, type PerspectiveCamera, type Scene } from 'three'
import type { ConfigManager } from '../config/ConfigManager'
import { RENDER_ERROR_CODES } from '../diagnostics/error-codes'
import type { DiagnosticsManager } from '../diagnostics/DiagnosticsManager'
import type { RendererFacade } from './interfaces'

export class RendererManager implements RendererFacade {
  public instance!: WebGLRenderer

  constructor(
    private readonly container: HTMLElement,
    private readonly configManager: ConfigManager,
    private readonly diagnosticsManager: DiagnosticsManager
  ) {}

  public get domElement(): HTMLCanvasElement {
    return this.instance.domElement
  }

  public init(): void {
    try {
      this.instance = new WebGLRenderer({
        antialias: this.configManager.renderer.antialias,
      })
      this.instance.domElement.setAttribute(
        'data-engine',
        'Cerebro3D Engine v2-alpha'
      )
      this.container.appendChild(this.instance.domElement)
    } catch (error) {
      this.diagnosticsManager.recordError({
        code: RENDER_ERROR_CODES.RENDERER_CREATE_FAILED,
        level: 'fatal',
        message: 'Failed to create WebGL renderer.',
        module: 'RendererManager',
        phase: 'init',
        action: 'initRenderer',
        cause: error,
      })
      throw error
    }
  }

  public render(scene: Scene, camera: PerspectiveCamera): void {
    this.instance.render(scene, camera)
  }

  public resize(width: number, height: number, pixelRatio: number): void {
    this.instance.setPixelRatio(pixelRatio)
    this.instance.setSize(width, height)
  }

  public dispose(): void {
    this.instance.dispose()
    this.instance.forceContextLoss()
  }
}
