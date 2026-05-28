import type { FeatureConfig } from './feature-types'
import type { LogLevel } from '../diagnostics/types'
import type { RenderBackendStrategy } from '../render/types'

/**
 * 渲染器相关配置。
 */
export interface RendererConfig {
  /**
   * 渲染后端选择策略。
   * `auto` 会按当前环境能力选择可用后端；显式请求 `webgpu` 时若后端尚未实现会直接报错。
   */
  backend: RenderBackendStrategy
  /**
   * 是否启用抗锯齿。
   */
  antialias: boolean
  /**
   * 渲染像素比。
   * 传入 `'auto'` 时由 SDK 根据设备像素比自动选择。
   */
  pixelRatio: number | 'auto'
  /**
   * 画布清屏颜色，使用十六进制数值表示。
   */
  clearColor: number
}

/**
 * 默认透视相机配置。
 */
export interface CameraConfig {
  /**
   * 视野角度，单位为度。
   */
  fov: number
  /**
   * 近裁剪面距离。
   */
  near: number
  /**
   * 远裁剪面距离。
   */
  far: number
  /**
   * 相机初始位置 `[x, y, z]`。
   */
  position: [number, number, number]
}

/**
 * 默认交互控制器配置。
 */
export interface ControlsConfig {
  /**
   * 是否启用默认轨道控制器。
   */
  enabled: boolean
  /**
   * 是否启用阻尼，让镜头运动更平滑。
   */
  enableDamping: boolean
  /**
   * 阻尼系数，仅在启用阻尼时生效。
   */
  dampingFactor: number
  /**
   * 是否使用屏幕空间平移。
   */
  screenSpacePanning: boolean
}

/**
 * 诊断系统配置。
 */
export interface DiagnosticsConfig {
  /**
   * 是否启用诊断记录与日志输出。
   */
  enabled: boolean
  /**
   * 控制台日志输出级别阈值。
   */
  logLevel: LogLevel
  /**
   * 内存中保留的最近事件数量上限。
   */
  maxStoredEvents: number
  /**
   * 内存中保留的最近错误数量上限。
   */
  maxStoredErrors: number
}

/**
 * 引擎完整配置。
 * 通常由 SDK 默认值与 `EngineOptions` 合并后得到。
 */
export interface EngineConfig {
  /**
   * Draco 解码器静态资源路径。
   */
  dracoPath: string
  ktx2TranscoderPath: string | null
  meshoptDecoder: unknown | null
  renderer: RendererConfig
  camera: CameraConfig
  controls: ControlsConfig
  diagnostics: DiagnosticsConfig
  /**
   * 当前启用的最小 feature 配置骨架。
   */
  features: FeatureConfig
}

/**
 * 创建引擎时允许业务侧覆盖的配置项。
 * 每个分区都支持局部传入，由 SDK 与默认配置合并。
 */
export interface EngineOptions {
  dracoPath?: string
  ktx2TranscoderPath?: string | null
  meshoptDecoder?: unknown | null
  renderer?: Partial<RendererConfig>
  camera?: Partial<CameraConfig>
  controls?: Partial<ControlsConfig>
  diagnostics?: Partial<DiagnosticsConfig>
  features?: Partial<FeatureConfig>
}
