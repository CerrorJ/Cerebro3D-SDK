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
  private initialization: Promise<void> | null = null
  private pendingRenderer: WebGPURenderer | null = null
  private generation = 0

  constructor(private readonly context: EngineContext) {}

  public get domElement(): HTMLCanvasElement {
    return this.getRendererInstance().domElement
  }

  public async init(): Promise<void> {
    if (this.initialization) return this.initialization
    if (this.renderer) {
      return
    }

    const generation = ++this.generation
    this.initialization = this.initializeRenderer(generation)
    try {
      await this.initialization
    } finally {
      this.initialization = null
    }
  }

  private async initializeRenderer(generation: number): Promise<void> {
    const renderer = new WebGPURenderer({
      antialias: this.context.configManager.renderer.antialias,
    })
    this.pendingRenderer = renderer

    try {
      renderer.domElement.setAttribute('data-engine', 'Cerebro3D Engine v2-alpha')
      renderer.domElement.setAttribute('data-render-backend', 'webgpu')
      renderer.onDeviceLost = (info) => {
        if (this.generation !== generation) return
        this.context.diagnosticsManager.recordError({
          code: RENDER_ERROR_CODES.RENDER_LOOP_FAILED,
          level: 'error',
          message: `WebGPU rendering device was lost: ${info.message}`,
          module: 'WebGPURenderBackend',
          phase: 'runtime',
          action: 'deviceLost',
        })
        this.context.eventBus.emit('renderContextLost', {
          backend: 'webgpu',
          message: info.message,
        })
      }
      this.context.container.appendChild(renderer.domElement)
      await renderer.init()
      if (this.generation !== generation) {
        throw new Error('WebGPU renderer initialization was cancelled by disposal.')
      }
      this.renderer = renderer
    } catch (error) {
      if (this.generation === generation) this.generation += 1
      try {
        renderer.dispose()
      } catch {
        // Preserve the initialization failure, even if partial cleanup fails.
      } finally {
        renderer.domElement.remove()
      }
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
    } finally {
      if (this.pendingRenderer === renderer) this.pendingRenderer = null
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
    this.generation += 1
    // Initialization cannot be aborted through Three.js. Detach immediately;
    // the generation check disposes the native renderer once init settles.
    this.pendingRenderer?.domElement.remove()
    if (!this.renderer) {
      return
    }

    const renderer = this.renderer
    this.renderer = null
    try {
      renderer.dispose()
    } finally {
      renderer.domElement.remove()
    }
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

