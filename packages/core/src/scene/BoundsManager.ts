import { Box3, Vector3, type Object3D } from 'three'
import type { SceneBounds } from './types'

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
