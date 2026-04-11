/**
 * 当前视口状态。
 */
export interface ViewportState {
  width: number
  height: number
  pixelRatio: number
}

export type RenderBackendKind = 'webgl' | 'webgpu'

export type RenderBackendStrategy = 'auto' | RenderBackendKind

export type RenderBackendState = RenderBackendKind | 'unknown'
