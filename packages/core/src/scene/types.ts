import type { Box3, Object3D, Vector3 } from 'three'

/**
 * 对象变换输入。
 */
export interface TransformInput {
  position?: [number, number, number]
  rotation?: [number, number, number]
  scale?: [number, number, number]
}

/**
 * 场景对象包围信息。
 */
export interface SceneBounds {
  box: Box3
  center: Vector3
  size: Vector3
  maxDim: number
  object: Object3D
}
