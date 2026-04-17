import type { PerspectiveCamera, Scene } from 'three'
import { WebGPURenderer } from 'three/webgpu'
import type { EngineContext } from '../core/EngineContext'
import { RENDER_ERROR_CODES } from '../diagnostics/error-codes'
import type { IRenderBackend, RenderBackendRuntimeInfo } from './interfaces'

/**
 * WebGPU 渲染后端最小实现。
 * 当前阶段仅负责打通异步初始化、基础画布渲染与统一生命周期。
 */
export class WebGPURenderBackend implements IRenderBackend {
  public readonly kind = 'webgpu'

  private renderer: WebGPURenderer | null = null

  constructor(private readonly context: EngineContext) {}

  public get domElement(): HTMLCanvasElement {
    return this.getRendererInstance().domElement
  }

  public async init(): Promise<void> {
    if (this.renderer) {
      return
    }

    const renderer = new WebGPURenderer({
      antialias: this.context.configManager.renderer.antialias,
    })

    renderer.domElement.setAttribute('data-engine', 'Cerebro3D Engine v2-alpha')
    renderer.domElement.setAttribute('data-render-backend', 'webgpu')
    this.context.container.appendChild(renderer.domElement)

    try {
      await renderer.init()
      this.renderer = renderer
    } catch (error) {
      renderer.dispose()
      renderer.domElement.remove()
      this.context.diagnosticsManager.recordError({
        code: RENDER_ERROR_CODES.RENDERER_CREATE_FAILED,
        level: 'fatal',
        message: 'Failed to create WebGPU renderer.',
        module: 'WebGPURenderBackend',
        phase: 'init',
        action: 'init',
        cause: error,
      })
      throw error
    }
  }

  public render(scene: Scene, camera: PerspectiveCamera): void {
    this.getRendererInstance().render(scene, camera)
  }

  public resize(width: number, height: number, pixelRatio: number): void {
    const renderer = this.getRendererInstance()
    renderer.setPixelRatio(pixelRatio)
    renderer.setSize(width, height)
  }

  public dispose(): void {
    if (!this.renderer) {
      return
    }

    this.renderer.dispose()
    this.renderer.domElement.remove()
    this.renderer = null
  }

  public getRuntimeInfo(): RenderBackendRuntimeInfo {
    return {
      backend: 'webgpu',
      features: this.collectFeatures(),
      capabilities: {
        webgl2: null,
        antialias: this.context.configManager.renderer.antialias,
        precision: null,
      },
    }
  }

  public getRendererInstance(): WebGPURenderer {
    if (!this.renderer) {
      throw new Error('WebGPU renderer is not initialized.')
    }

    return this.renderer
  }

  private collectFeatures(): string[] {
    const features: string[] = ['backend:webgpu', 'webgpu-async-init']

    if (this.context.configManager.renderer.antialias) {
      features.push('antialias')
    }

    return features
  }
}

