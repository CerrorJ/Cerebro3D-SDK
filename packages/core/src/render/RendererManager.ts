import type { PerspectiveCamera, Scene, WebGLRenderer } from 'three'
import { RenderBackendManager } from './RenderBackendManager'
import type { NativeRendererInstance, RendererFacade } from './interfaces'
import type { RenderBackendKind } from './types'

/**
 * 面向内部模块暴露统一渲染入口。
 * 通用模块通过它协作，而不直接感知具体后端选择逻辑。
 */
export class RendererManager implements RendererFacade {
  constructor(private readonly renderBackendManager: RenderBackendManager) {}

  /**
   * 当前激活的渲染后端类型。
   */
  public get backendKind(): RenderBackendKind {
    return this.renderBackendManager.getActiveBackend().kind
  }

  /**
   * 当前底层原生渲染器实例。
   * 仅供内部模块按能力判断后使用，不属于业务 API。
   */
  public get nativeInstance(): NativeRendererInstance {
    return this.renderBackendManager.getRendererInstance()
  }

  /**
   * 当前渲染器绑定的画布元素。
   */
  public get domElement(): HTMLCanvasElement {
    return this.renderBackendManager.getActiveBackend().domElement
  }

  /**
   * 当前底层 `WebGLRenderer` 实例。
   * 仅供内部仍依赖 WebGL 专属能力的模块协作使用，不属于对外业务 API。
   */
  public getWebGLRenderer(): WebGLRenderer | null {
    if (this.backendKind !== 'webgl') {
      return null
    }

    return this.renderBackendManager.getWebGLBackend().getWebGLRenderer!()
  }

  public render(scene: Scene, camera: PerspectiveCamera): void {
    this.renderBackendManager.getActiveBackend().render(scene, camera)
  }

  public resize(width: number, height: number, pixelRatio: number): void {
    this.renderBackendManager.getActiveBackend().resize(width, height, pixelRatio)
  }
}
