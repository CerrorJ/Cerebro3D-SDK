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
 * 渲染后端解析模式。
 * 用于区分显式请求、自动稳定默认值和自动降级回退。
 */
export type RenderBackendSelectionMode = 'explicit' | 'auto-default' | 'auto-fallback'

/**
 * 渲染后端解析原因。
 * 用于以稳定语义表达当前选择背后的决策口径。
 */
export type RenderBackendSelectionReason =
  | 'explicit-webgl'
  | 'explicit-webgpu'
  | 'auto-prefer-webgl-stable-default'
  | 'auto-fallback-webgpu-when-webgl-unavailable'
  | 'auto-fallback-webgpu-when-webgl-init-failed'
  | 'auto-fallback-webgl-when-webgpu-init-failed'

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
