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

export type RegisteredTextureKind = 'data' | 'canvas' | 'video'

export interface RegisteredTextureSnapshot {
  id: string
  kind: RegisteredTextureKind
  label: string | null
  width: number | null
  height: number | null
  format: number | null
  colorSpace: string | null
  sourceUrl: string | null
  createdAt: number
}

export interface DataTextureRegistrationOptions {
  id?: string
  label?: string | null
  width: number
  height: number
  format?: number
  colorSpace?: string | null
  createdAt?: number
}

export interface MediaTextureRegistrationOptions {
  id?: string
  label?: string | null
  width?: number | null
  height?: number | null
  colorSpace?: string | null
  sourceUrl?: string | null
  createdAt?: number
}

/**
 * 当前纹理层状态快照。
 */
export interface TextureState {
  activeOverrideCount: number
  cachedTextureCount: number
  registeredTextureCount: number
  overrides: TextureOverrideSnapshot[]
  registeredTextures: RegisteredTextureSnapshot[]
}
