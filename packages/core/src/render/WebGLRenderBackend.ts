import { WebGLRenderer, type PerspectiveCamera, type Scene } from 'three'
import type { EngineContext } from '../core/EngineContext'
import { RENDER_ERROR_CODES } from '../diagnostics/error-codes'
import type { IRenderBackend, RenderBackendRuntimeInfo } from './interfaces'

export class WebGLRenderBackend implements IRenderBackend {
  public readonly kind = 'webgl'

  private renderer: WebGLRenderer | null = null

  constructor(private readonly context: EngineContext) {}

  public get domElement(): HTMLCanvasElement {
    return this.getWebGLRenderer().domElement
  }

  public init(): void {
    if (this.renderer) {
      return
    }

    try {
      const renderer = new WebGLRenderer({
        antialias: this.context.configManager.renderer.antialias,
      })

      renderer.domElement.setAttribute('data-engine', 'Cerebro3D Engine v2-alpha')
      this.context.container.appendChild(renderer.domElement)
      this.renderer = renderer
    } catch (error) {
      this.context.diagnosticsManager.recordError({
        code: RENDER_ERROR_CODES.RENDERER_CREATE_FAILED,
        level: 'fatal',
        message: 'Failed to create WebGL renderer.',
        module: 'WebGLRenderBackend',
        phase: 'init',
        action: 'init',
        cause: error,
      })
      throw error
    }
  }

  public render(scene: Scene, camera: PerspectiveCamera): void {
    this.getWebGLRenderer().render(scene, camera)
  }

  public resize(width: number, height: number, pixelRatio: number): void {
    const renderer = this.getWebGLRenderer()
    renderer.setPixelRatio(pixelRatio)
    renderer.setSize(width, height)
  }

  public dispose(): void {
    if (!this.renderer) {
      return
    }

    this.renderer.dispose()
    this.renderer.forceContextLoss()
    this.renderer = null
  }

  public getRuntimeInfo(): RenderBackendRuntimeInfo {
    const renderer = this.getWebGLRenderer()

    return {
      backend: 'webgl',
      features: this.collectFeatures(renderer),
      capabilities: {
        webgl2: renderer.capabilities.isWebGL2,
        antialias: this.context.configManager.renderer.antialias,
        precision: renderer.capabilities.precision,
      },
    }
  }

  public getWebGLRenderer(): WebGLRenderer {
    return this.getRendererInstance()
  }

  public getRendererInstance(): WebGLRenderer {
    if (!this.renderer) {
      throw new Error('WebGL renderer is not initialized.')
    }

    return this.renderer
  }

  private collectFeatures(renderer: WebGLRenderer): string[] {
    const features: string[] = ['backend:webgl']

    if (renderer.capabilities.isWebGL2) {
      features.push('webgl2')
    }

    if (this.context.configManager.renderer.antialias) {
      features.push('antialias')
    }

    features.push(`precision:${renderer.capabilities.precision}`)

    return features
  }
}
