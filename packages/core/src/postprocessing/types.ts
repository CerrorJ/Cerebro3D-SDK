/**
 * 后处理状态快照。
 */
export interface PostProcessingState {
  enabled: boolean
  outlineEnabled: boolean
  bloomEnabled: boolean
  fxaaEnabled: boolean
  bloomStrength: number
  bloomRadius: number
  bloomThreshold: number
}
