import type { Box3, Object3D, Vector3 } from 'three'

export interface ObjectQueryOptions {
  name?: string
}

export interface TransformInput {
  position?: [number, number, number]
  rotation?: [number, number, number]
  scale?: [number, number, number]
}

export interface SceneBounds {
  box: Box3
  center: Vector3
  size: Vector3
  maxDim: number
  object: Object3D
}
