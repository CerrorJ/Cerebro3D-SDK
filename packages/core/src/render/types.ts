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

/**
 * 渲染相关能力在当前后端下的支持模式。
 */
export type RenderFeatureSupportMode = 'native' | 'degraded' | 'unsupported'

/**
 * 对外暴露的后端能力支持状态。
 */
export interface RenderFeatureSupportState {
  activeBackend: RenderBackendState
  mode: RenderFeatureSupportMode
  reason: string | null
}
