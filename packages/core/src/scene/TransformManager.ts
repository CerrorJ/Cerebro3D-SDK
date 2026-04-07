import type { Object3D, Vector3Like } from 'three'
import type { TransformInput } from './types'

/**
 * 提供对象变换的便捷封装。
 */
export class TransformManager {
  public dispose(): void {
    // 当前变换层为纯无状态工具，不持有额外运行时资源。
  }

  public setPosition(object: Object3D, position: Vector3Like): void {
    object.position.set(position.x, position.y, position.z)
  }

  public setRotation(object: Object3D, rotation: Vector3Like): void {
    object.rotation.set(rotation.x, rotation.y, rotation.z)
  }

  public setScale(object: Object3D, scale: Vector3Like): void {
    object.scale.set(scale.x, scale.y, scale.z)
  }

  public setTransform(object: Object3D, transform: TransformInput): void {
    if (transform.position) {
      object.position.set(...transform.position)
    }

    if (transform.rotation) {
      object.rotation.set(...transform.rotation)
    }

    if (transform.scale) {
      object.scale.set(...transform.scale)
    }
  }

  public resetTransform(object: Object3D): void {
    object.position.set(0, 0, 0)
    object.rotation.set(0, 0, 0)
    object.scale.set(1, 1, 1)
  }

  public lookAt(object: Object3D, target: Vector3Like): void {
    object.lookAt(target.x, target.y, target.z)
  }
}
