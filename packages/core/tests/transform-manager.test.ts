import { Object3D } from 'three'
import { describe, expect, it } from 'vitest'
import { TransformManager } from '../src/scene/TransformManager'

describe('TransformManager', () => {
  it('applies position, rotation, scale and reset through stable helpers', () => {
    const manager = new TransformManager()
    const object = new Object3D()

    manager.setPosition(object, { x: 1, y: 2, z: 3 })
    manager.setRotation(object, { x: 0.1, y: 0.2, z: 0.3 })
    manager.setScale(object, { x: 2, y: 3, z: 4 })

    expect(object.position.toArray()).toEqual([1, 2, 3])
    expect(object.rotation.x).toBeCloseTo(0.1)
    expect(object.rotation.y).toBeCloseTo(0.2)
    expect(object.rotation.z).toBeCloseTo(0.3)
    expect(object.scale.toArray()).toEqual([2, 3, 4])

    manager.resetTransform(object)

    expect(object.position.toArray()).toEqual([0, 0, 0])
    expect(object.rotation.x).toBeCloseTo(0)
    expect(object.rotation.y).toBeCloseTo(0)
    expect(object.rotation.z).toBeCloseTo(0)
    expect(object.scale.toArray()).toEqual([1, 1, 1])
  })

  it('supports batched transform updates and lookAt', () => {
    const manager = new TransformManager()
    const object = new Object3D()

    manager.setTransform(object, {
      position: [4, 5, 6],
      rotation: [0, Math.PI / 2, 0],
      scale: [1.5, 1.5, 1.5],
    })
    manager.lookAt(object, { x: 0, y: 0, z: 0 })

    expect(object.position.toArray()).toEqual([4, 5, 6])
    expect(object.scale.toArray()).toEqual([1.5, 1.5, 1.5])
  })
})
