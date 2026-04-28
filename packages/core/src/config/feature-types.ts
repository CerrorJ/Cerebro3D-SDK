/**
 * 单个功能分区的最小配置骨架。
 * 当前仅承接显式启用开关，为后续灰度与后端门控预留稳定入口。
 */
export interface FeatureToggleConfig {
  enabled: boolean
}

/**
 * 面向双后端能力治理的最小 feature 配置骨架。
 */
export interface FeatureConfig {
  environment: FeatureToggleConfig
  postprocessing: FeatureToggleConfig
  shadow: FeatureToggleConfig
  webgpuPostfx: FeatureToggleConfig
  xr: FeatureToggleConfig
  physics: FeatureToggleConfig
}
export type FeatureName = keyof FeatureConfig
