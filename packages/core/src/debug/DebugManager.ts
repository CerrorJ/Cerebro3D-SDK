import type { AssetCacheManager } from '../assets/AssetCacheManager'
import { SUPPORTED_MODEL_EXTENSIONS } from '../assets/types'
import type { CapabilityManager } from '../capabilities/CapabilityManager'
import type { ConfigManager } from '../config/ConfigManager'
import type { DiagnosticsManager } from '../diagnostics/DiagnosticsManager'
import type { InspectorManager } from '../inspector/InspectorManager'
import type { PerformanceProfiler } from '../performance/PerformanceProfiler'
import type { ViewportManager } from '../render/ViewportManager'
import type { DebugPanelState } from './types'

export class DebugManager {
  constructor(
    private readonly diagnosticsManager: DiagnosticsManager,
    private readonly configManager: ConfigManager,
    private readonly capabilityManager: CapabilityManager,
    private readonly inspectorManager: InspectorManager,
    private readonly performanceProfiler: PerformanceProfiler,
    private readonly assetCacheManager: AssetCacheManager,
    private readonly viewportManager: ViewportManager
  ) {}

  public get state(): Readonly<DebugPanelState> {
    const diagnostics = this.diagnosticsManager.getSnapshot()
    const inspector = this.inspectorManager.state
    const assetCache = this.assetCacheManager.getState()

    return {
      capturedAt: Date.now(),
      runtimeState: diagnostics.runtime,
      backend: diagnostics.backend,
      viewport: diagnostics.runtime.viewport ?? this.viewportManager.state,
      capability: this.capabilityManager.state,
      diagnostics,
      inspector,
      performance: this.performanceProfiler.state,
      assetCache,
      assetPipeline: {
        supportedModelExtensions: [...SUPPORTED_MODEL_EXTENSIONS],
        dracoPath: this.configManager.dracoPath,
        ktx2TranscoderPath: this.configManager.ktx2TranscoderPath,
        ktx2Configured: this.configManager.ktx2TranscoderPath !== null,
        meshoptDecoderConfigured: this.configManager.meshoptDecoder !== null,
      },
      counters: {
        objects: inspector.objectCount,
        materials: inspector.materialCount,
        textures: inspector.textureCount,
        assetCacheEntries: assetCache.totalEntryCount,
        pendingAssetCacheEntries: assetCache.pendingEntryCount,
        failedAssetCacheEntries: assetCache.failedEntryCount,
        recentEvents: diagnostics.recentEvents.length,
        recentErrors: diagnostics.recentErrors.length,
        recentDegradations: diagnostics.recentDegradations.length,
      },
    }
  }

  public dispose(): void {}
}
