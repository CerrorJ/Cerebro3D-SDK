import { Box3, Vector3, type Object3D } from 'three'
import type { SceneBounds } from './types'

/**
 * 负责计算场景对象的包围信息。
 */
export class BoundsManager {
  public calculate(object: Object3D): SceneBounds {
    const box = new Box3().setFromObject(object)
    const center = box.getCenter(new Vector3())
    const size = box.getSize(new Vector3())
    const maxDim = Math.max(size.x, size.y, size.z)

    return {
      box,
      center,
      size,
      maxDim,
      object,
    }
  }
}
