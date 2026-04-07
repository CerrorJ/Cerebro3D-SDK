import { WebGLRenderer, type PerspectiveCamera, type Scene } from 'three'
import type { EngineContext } from '../core/EngineContext'
import { CerebroError } from '../diagnostics/CerebroError'
import { RENDER_ERROR_CODES } from '../diagnostics/error-codes'
import type { RendererFacade } from './interfaces'

/**
 * 负责创建、持有并释放 Three.js 渲染器实例。
 */
export class RendererManager implements RendererFacade {
  private renderer: WebGLRenderer | null = null
  private isInitialized = false

  constructor(private readonly context: EngineContext) {}

  /**
   * 当前渲染器绑定的画布元素。
   */
  public get domElement(): HTMLCanvasElement {
    return this.getRenderer().domElement
  }

  /**
   * 当前底层 WebGLRenderer 实例。
   * 仅供内部模块协作使用，不属于对外业务 API。
   */
  public get instance(): WebGLRenderer {
    return this.getRenderer()
  }

  public init(): void {
    if (this.isInitialized) {
      return
    }

    try {
      this.renderer = new WebGLRenderer({
        antialias: this.context.configManager.renderer.antialias,
      })
      // 给宿主侧预留稳定标识，便于自动化测试或平台埋点定位当前画布来源。
      this.renderer.domElement.setAttribute(
        'data-engine',
        'Cerebro3D Engine v2-alpha'
      )
      this.context.container.appendChild(this.renderer.domElement)
      this.isInitialized = true
      this.context.diagnosticsManager.setRendererState({
        backend: 'webgl',
        features: this.collectRendererFeatures(),
        initialized: true,
        capabilities: this.collectCapabilities(),
      })
      this.context.diagnosticsManager.recordEvent({
        level: 'info',
        module: 'RendererManager',
        event: 'rendererInitialized',
        message: 'WebGL renderer initialized successfully.',
        phase: 'init',
        context: {
          backend: 'webgl',
          features: this.collectRendererFeatures(),
        },
      })
    } catch (error) {
      this.context.diagnosticsManager.recordError({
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
    if (!this.isInitialized) {
      return
    }

    this.getRenderer().render(scene, camera)
  }

  public resize(width: number, height: number, pixelRatio: number): void {
    if (!this.isInitialized) {
      return
    }

    this.getRenderer().setPixelRatio(pixelRatio)
    this.getRenderer().setSize(width, height)
  }

  public dispose(): void {
    if (!this.isInitialized) {
      return
    }

    const renderer = this.getRenderer()
    renderer.dispose()
    // 主动触发上下文丢失，尽量让 GPU 资源在页面仍存活时也能尽快归还。
    renderer.forceContextLoss()
    this.renderer = null
    this.isInitialized = false
    this.context.diagnosticsManager.setRendererState({
      backend: 'unknown',
      features: [],
      initialized: false,
      capabilities: this.collectCapabilities(),
    })
    this.context.diagnosticsManager.recordEvent({
      level: 'info',
      module: 'RendererManager',
      event: 'rendererDisposed',
      message: 'WebGL renderer disposed.',
      phase: 'dispose',
    })
  }

  private collectRendererFeatures(): string[] {
    if (!this.isInitialized) {
      return []
    }

    const features: string[] = []
    const renderer = this.getRenderer()

    if (renderer.capabilities.isWebGL2) {
      features.push('webgl2')
    }

    if (this.context.configManager.renderer.antialias) {
      features.push('antialias')
    }

    features.push(`precision:${renderer.capabilities.precision}`)

    return features
  }

  private collectCapabilities(): {
    webgl2: boolean | null
    antialias: boolean | null
    precision: string | null
  } {
    if (!this.isInitialized) {
      // 未初始化时保留“配置意图”，但不伪造运行时探测结果。
      return {
        webgl2: null,
        antialias: this.context.configManager.renderer.antialias,
        precision: null,
      }
    }

    const renderer = this.getRenderer()

    return {
      webgl2: renderer.capabilities.isWebGL2,
      antialias: this.context.configManager.renderer.antialias,
      precision: renderer.capabilities.precision,
    }
  }

  private getRenderer(): WebGLRenderer {
    if (!this.renderer) {
      throw new CerebroError({
        code: RENDER_ERROR_CODES.RENDERER_NOT_READY,
        level: 'error',
        message: 'Renderer is not initialized.',
        module: 'RendererManager',
        phase: 'runtime',
        action: 'getRenderer',
        suggestion: 'Call renderer-dependent APIs only after engine initialization succeeds.',
      })
    }

    return this.renderer
  }
}
