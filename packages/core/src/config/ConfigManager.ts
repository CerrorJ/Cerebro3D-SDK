import type { FeatureConfig } from './feature-types'
import { DEFAULT_ENGINE_CONFIG } from './defaults'
import type {
  CameraConfig,
  ControlsConfig,
  DiagnosticsConfig,
  EngineConfig,
  EngineOptions,
  RendererConfig,
} from './types'

/**
 * 负责合并、冻结并分发引擎配置。
 */
export class ConfigManager {
  private readonly resolvedConfig: EngineConfig

  constructor(options: EngineOptions = {}) {
    this.resolvedConfig = deepFreeze({
      dracoPath: options.dracoPath ?? DEFAULT_ENGINE_CONFIG.dracoPath,
      ktx2TranscoderPath:
        options.ktx2TranscoderPath ?? DEFAULT_ENGINE_CONFIG.ktx2TranscoderPath,
      meshoptDecoder: options.meshoptDecoder ?? DEFAULT_ENGINE_CONFIG.meshoptDecoder,
      renderer: this.mergeSection(DEFAULT_ENGINE_CONFIG.renderer, options.renderer),
      camera: this.mergeSection(DEFAULT_ENGINE_CONFIG.camera, options.camera),
      controls: this.mergeSection(DEFAULT_ENGINE_CONFIG.controls, options.controls),
      diagnostics: this.mergeSection(
        DEFAULT_ENGINE_CONFIG.diagnostics,
        options.diagnostics
      ),
      features: this.mergeSection(DEFAULT_ENGINE_CONFIG.features, options.features),
    })
  }

  /**
   * 合并并冻结后的完整配置。
   */
  public get config(): Readonly<EngineConfig> {
    return this.resolvedConfig
  }

  public get dracoPath(): string {
    return this.resolvedConfig.dracoPath
  }

  public get ktx2TranscoderPath(): string | null {
    return this.resolvedConfig.ktx2TranscoderPath
  }

  public get meshoptDecoder(): unknown | null {
    return this.resolvedConfig.meshoptDecoder
  }

  public get renderer(): Readonly<RendererConfig> {
    return this.resolvedConfig.renderer
  }

  public get camera(): Readonly<CameraConfig> {
    return this.resolvedConfig.camera
  }

  public get controls(): Readonly<ControlsConfig> {
    return this.resolvedConfig.controls
  }

  public get diagnostics(): Readonly<DiagnosticsConfig> {
    return this.resolvedConfig.diagnostics
  }

  public get features(): Readonly<FeatureConfig> {
    return this.resolvedConfig.features
  }

  public isFeatureEnabled(feature: keyof FeatureConfig): boolean {
    return this.resolvedConfig.features[feature].enabled
  }

  private mergeSection<T extends object>(
    defaults: T,
    overrides?: Partial<T>
  ): T {
    if (!overrides) {
      return { ...defaults }
    }

    return {
      ...defaults,
      ...overrides,
    }
  }
}

function deepFreeze<T extends object>(value: T): T {
  Object.values(value).forEach((entry) => {
    if (entry && typeof entry === 'object') {
      deepFreeze(entry as object)
    }
  })

  return Object.freeze(value)
}
