/**
 * 后处理组合预设。
 */
export type PostProcessingPreset = 'performance' | 'clarity' | 'cinematic'

/**
 * 后处理性能质量档位。
 */
export type PostProcessingQualityProfile = 'performance' | 'balanced' | 'quality'

/**
 * 后处理 pass 排序语义。
 */
export type PostProcessingPassOrder = 'outline-before-bloom' | 'bloom-before-outline'

/**
 * Bloom 风格稳定语义。
 */
export type PostProcessingBloomStyle = 'subtle' | 'balanced' | 'dramatic'

/**
 * Outline 风格稳定语义。
 */
export type PostProcessingOutlineStyle = 'soft' | 'balanced' | 'bold'

/**
 * 后处理分辨率策略。
 */
export type PostProcessingResolutionStrategy =
  | 'manual'
  | 'auto-performance'
  | 'auto-balanced'
  | 'auto-quality'

/**
 * Tone mapping 稳定语义。
 */
export type PostProcessingToneMapping = 'none' | 'linear' | 'aces'

/**
 * 输出色彩空间稳定语义。
 */
export type PostProcessingOutputColorSpace = 'srgb' | 'linear-srgb'

/**
 * 输出风格稳定语义。
 */
export type PostProcessingOutputStyle = 'neutral' | 'vivid' | 'filmic'

/**
 * 抗锯齿风格稳定语义。
 */
export type PostProcessingAntiAliasingStyle = 'disabled' | 'balanced' | 'refined'

/**
 * 视觉组合风格稳定语义。
 */
export type PostProcessingVisualStyle = 'technical' | 'balanced' | 'cinematic'

/**
 * 后处理状态快照。
 */
export interface PostProcessingState {
  enabled: boolean
  preset: PostProcessingPreset | null
  visualStyle: PostProcessingVisualStyle | null
  qualityProfile: PostProcessingQualityProfile | null
  passOrder: PostProcessingPassOrder
  resolutionStrategy: PostProcessingResolutionStrategy
  resolutionScale: number
  effectiveResolutionScale: number
  bloomStyle: PostProcessingBloomStyle | null
  outlineStyle: PostProcessingOutlineStyle | null
  outputStyle: PostProcessingOutputStyle | null
  antiAliasingStyle: PostProcessingAntiAliasingStyle | null
  toneMapping: PostProcessingToneMapping
  toneMappingExposure: number
  outputColorSpace: PostProcessingOutputColorSpace
  outlineEnabled: boolean
  bloomEnabled: boolean
  fxaaEnabled: boolean
  bloomStrength: number
  bloomRadius: number
  bloomThreshold: number
}
