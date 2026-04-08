/**
 * 稳定纹理通道语义。
 */
export type TextureChannel =
  | 'color-map'
  | 'normal-map'
  | 'roughness-map'
  | 'metalness-map'

/**
 * 单个纹理覆盖快照。
 */
export interface TextureOverrideSnapshot {
  objectId: string
  name: string | null
  colorMapUrl: string | null
  normalMapUrl: string | null
  roughnessMapUrl: string | null
  metalnessMapUrl: string | null
}

/**
 * 当前纹理层状态快照。
 */
export interface TextureState {
  activeOverrideCount: number
  cachedTextureCount: number
  overrides: TextureOverrideSnapshot[]
}
