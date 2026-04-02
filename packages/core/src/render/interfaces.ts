import type { PerspectiveCamera, Scene, WebGLRenderer } from 'three'

export interface RendererFacade {
  readonly instance: WebGLRenderer
  readonly domElement: HTMLCanvasElement
  render(scene: Scene, camera: PerspectiveCamera): void
  resize(width: number, height: number, pixelRatio: number): void
}
