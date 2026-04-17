import type { RenderFeatureSupportState } from '../render/types'

/**
 * 阴影质量预设。
 */
export type ShadowQualityPreset = 'low' | 'medium' | 'high'

/**
 * 单个对象的阴影状态快照。
 */
export interface ShadowObjectSnapshot {
  objectId: string
  name: string | null
  castShadow: boolean
  receiveShadow: boolean
}

/**
 * 对外暴露的阴影状态。
 */
export interface ShadowState {
  enabled: boolean
  support: RenderFeatureSupportState
  quality: ShadowQualityPreset
  bias: number
  normalBias: number
  coverage: number
  maxDistance: number
  castObjectCount: number
  receiveObjectCount: number
  objects: ShadowObjectSnapshot[]
}
