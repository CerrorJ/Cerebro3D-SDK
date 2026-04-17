import type { PerspectiveCamera, Scene, WebGLRenderer } from 'three'
import type { WebGPURenderer } from 'three/webgpu'
import type { CapabilitySummary } from '../diagnostics/types'
import type { RenderBackendKind, RenderBackendState } from './types'

export type NativeRendererInstance = WebGLRenderer | WebGPURenderer

/**
 * 渲染器最小能力接口。
 * 便于上层模块只依赖渲染所需的稳定能力，而不直接耦合具体实现。
 */
export interface RendererFacade {
  readonly domElement: HTMLCanvasElement
  render(scene: Scene, camera: PerspectiveCamera): void
  resize(width: number, height: number, pixelRatio: number): void
}

export interface RenderBackendRuntimeInfo {
  backend: RenderBackendState
  features: string[]
  capabilities: Pick<CapabilitySummary, 'webgl2' | 'antialias' | 'precision'>
}

export interface IRenderBackend extends RendererFacade {
  readonly kind: RenderBackendKind
  init(): void | Promise<void>
  dispose(): void
  getRuntimeInfo(): RenderBackendRuntimeInfo
  getRendererInstance(): NativeRendererInstance
  getWebGLRenderer?(): WebGLRenderer
}

