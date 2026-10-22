import type { SceneSummary } from '../core/facades'
import type { AnnotationState } from '../annotation/types'
import type { AssetCacheState } from '../assets/AssetCacheManager'
import type { DebugAssetPipelineState } from '../debug/types'
import type { InspectorState } from '../inspector/types'
import type { MeasurementState } from '../measurement/types'
import type { OverlayState } from '../overlay/types'
import type { PerformanceProfilerState } from '../performance/types'
import type { TextureState } from '../textures/types'

/** Format revision of JSON scene snapshots; independent of the SDK version. */
export const SCENE_SERIALIZATION_SCHEMA_VERSION = 1

export interface SceneSerializationSnapshot {
  schemaVersion: typeof SCENE_SERIALIZATION_SCHEMA_VERSION
  sdkVersion: string
  generatedAt: number
  summary: SceneSummary
  platformState: SceneSerializationPlatformStateSnapshot | null
  objects: SceneSerializationObjectSnapshot[]
}

export interface SceneSerializationPlatformStateSnapshot {
  measurements: MeasurementState
  annotations: AnnotationState
  overlays: OverlayState
  textures: TextureState
  assetCache: AssetCacheState
  assetPipeline: DebugAssetPipelineState
  inspector: InspectorState
  performance: PerformanceProfilerState
}

export interface SceneSerializationObjectSnapshot {
  id: string
  name: string | null
  type: string
  visible: boolean
  childCount: number
  loadedModelRoot: boolean
  transform: SceneSerializationTransformSnapshot
  geometry: SceneSerializationGeometrySnapshot | null
  materials: SceneSerializationMaterialSnapshot[]
  userData: SceneSerializationJsonObject | null
  children: SceneSerializationObjectSnapshot[]
}

export interface SceneSerializationTransformSnapshot {
  position: [number, number, number]
  rotation: [number, number, number]
  scale: [number, number, number]
}

export interface SceneSerializationGeometrySnapshot {
  type: string
  attributeNames: string[]
  indexCount: number | null
}

export interface SceneSerializationMaterialSnapshot {
  id: string
  name: string | null
  type: string
  color: string | null
  opacity: number | null
  transparent: boolean | null
  wireframe: boolean | null
}

export type SceneSerializationJsonValue =
  | null
  | string
  | number
  | boolean
  | SceneSerializationJsonValue[]
  | SceneSerializationJsonObject

export interface SceneSerializationJsonObject {
  [key: string]: SceneSerializationJsonValue
}
