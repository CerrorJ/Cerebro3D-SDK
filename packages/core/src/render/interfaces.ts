import type { PerspectiveCamera, Scene } from 'three'

/**
 * 渲染器最小能力接口。
 * 便于上层模块只依赖渲染所需的稳定能力，而不直接耦合具体实现。
 */
export interface RendererFacade {
  readonly domElement: HTMLCanvasElement
  render(scene: Scene, camera: PerspectiveCamera): void
  resize(width: number, height: number, pixelRatio: number): void
}
