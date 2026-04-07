/**
 * 单个纹理覆盖快照。
 */
export interface TextureOverrideSnapshot {
  objectId: string
  name: string | null
  url: string
}

/**
 * 当前纹理层状态快照。
 */
export interface TextureState {
  activeOverrideCount: number
  cachedTextureCount: number
  overrides: TextureOverrideSnapshot[]
}
