import type { AssetCacheState } from '../assets/AssetCacheManager'
import type { CapabilityState } from '../core/facades'
import type { DiagnosticsSnapshot } from '../diagnostics/types'
import type { InspectorState } from '../inspector/types'
import type { PerformanceProfilerState } from '../performance/types'
import type { ViewportState } from '../render/types'

export interface DebugCounterState {
  objects: number
  materials: number
  textures: number
  assetCacheEntries: number
  pendingAssetCacheEntries: number
  failedAssetCacheEntries: number
  recentEvents: number
  recentErrors: number
  recentDegradations: number
}

export interface DebugAssetPipelineState {
  supportedModelExtensions: string[]
  dracoPath: string
  ktx2TranscoderPath: string | null
  ktx2Configured: boolean
  meshoptDecoderConfigured: boolean
}

export interface DebugPanelState {
  capturedAt: number
  runtimeState: DiagnosticsSnapshot['runtime']
  backend: DiagnosticsSnapshot['backend']
  viewport: ViewportState | null
  capability: CapabilityState
  diagnostics: DiagnosticsSnapshot
  inspector: InspectorState
  performance: PerformanceProfilerState
  assetCache: AssetCacheState
  assetPipeline: DebugAssetPipelineState
  counters: DebugCounterState
}
