import type { RenderFeatureSupportState } from '../render/types'

/**
 * 环境状态快照。
 * 当前阶段支持 background / environment 分离，并为 HDRI / PMREM 提供稳定语义。
 */
export interface EnvironmentState {
  backgroundColor: string | null
  backgroundMapUrl: string | null
  environmentMapUrl: string | null
  backgroundIntensity: number
  environmentIntensity: number
  backgroundRotationDegrees: number
  environmentRotationDegrees: number
  support: RenderFeatureSupportState
  pmremSupported: boolean
  usesPmrem: boolean
  cachedEnvironmentCount: number
}


