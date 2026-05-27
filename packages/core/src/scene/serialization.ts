import type { SceneSummary } from '../core/facades'

export interface SceneSerializationSnapshot {
  schemaVersion: 1
  sdkVersion: string
  generatedAt: number
  summary: SceneSummary
  objects: SceneSerializationObjectSnapshot[]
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
