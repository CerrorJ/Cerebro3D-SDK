import { describe, expect, it, vi } from 'vitest'
import { Bone, BoxGeometry, Group, Mesh, MeshStandardMaterial, Skeleton, SkinnedMesh, Texture } from 'three'
import { ObjectManager } from '../src/scene/ObjectManager'
import { SceneManager } from '../src/scene/SceneManager'
import { markSharedObjectResources } from '../src/assets/shared-resource'
import { EventBus } from '../src/events/EventBus'

describe('ObjectManager resource disposal', () => {
  it('releases each skeleton bone texture even when model geometry and materials are shared', () => {
    const objects = new ObjectManager(new SceneManager())
    const skeleton = new Skeleton([new Bone()])
    skeleton.computeBoneTexture()
    const texture = skeleton.boneTexture!
    const textureDispose = vi.spyOn(texture, 'dispose')
    const skeletonDispose = vi.spyOn(skeleton, 'dispose')
    const root = new Group()
    for (let i = 0; i < 2; i++) {
      const mesh = new SkinnedMesh(new BoxGeometry(), new MeshStandardMaterial())
      mesh.skeleton = skeleton
      root.add(mesh)
    }
    markSharedObjectResources(root)
    objects.disposeObject(root)
    expect(skeletonDispose).toHaveBeenCalledExactlyOnceWith()
    expect(textureDispose).toHaveBeenCalledExactlyOnceWith()
    expect(skeleton.boneTexture).toBeNull()
  })

  it('cleans remaining resources and detaches the model when multiple dispose listeners throw', () => {
    const scene = new SceneManager()
    const events = new EventBus()
    const changed = vi.fn()
    events.on('sceneGraphChanged', changed)
    const objects = new ObjectManager(scene, events)
    const root = new Group()
    const geometry = new BoxGeometry()
    const texture = new Texture()
    const material = new MeshStandardMaterial({ map: texture })
    const siblingMaterial = new MeshStandardMaterial()
    root.add(new Mesh(geometry, [material, siblingMaterial]))
    root.add(new Mesh(geometry, material))
    scene.sceneGraph.add(root)
    const geometryDispose = vi.spyOn(geometry, 'dispose')
    const textureDispose = vi.spyOn(texture, 'dispose')
    const materialDispose = vi.spyOn(material, 'dispose')
    const siblingDispose = vi.spyOn(siblingMaterial, 'dispose')
    geometry.addEventListener('dispose', () => { throw new Error('geometry observer') })
    texture.addEventListener('dispose', () => { throw new Error('texture observer') })
    material.addEventListener('dispose', () => { throw new Error('material observer') })
    expect(() => objects.disposeObject(root)).toThrow('3 operation(s)')
    expect(geometryDispose).toHaveBeenCalledTimes(1)
    expect(textureDispose).toHaveBeenCalledTimes(1)
    expect(materialDispose).toHaveBeenCalledTimes(1)
    expect(siblingDispose).toHaveBeenCalledTimes(1)
    expect(root.parent).toBeNull()
    expect(changed).toHaveBeenCalledTimes(1)
  })

  it('retains shared cache resources while detaching the object', () => {
    const objects = new ObjectManager(new SceneManager())
    const texture = new Texture()
    const mesh = new Mesh(new BoxGeometry(), new MeshStandardMaterial({ map: texture }))
    const parent = new Group()
    parent.add(mesh)
    markSharedObjectResources(mesh)
    const geometryDispose = vi.spyOn(mesh.geometry, 'dispose')
    const materialDispose = vi.spyOn(mesh.material, 'dispose')
    const textureDispose = vi.spyOn(texture, 'dispose')
    objects.disposeObject(mesh)
    expect(mesh.parent).toBeNull()
    expect(geometryDispose).not.toHaveBeenCalled()
    expect(materialDispose).not.toHaveBeenCalled()
    expect(textureDispose).not.toHaveBeenCalled()
  })

  it('does not skip sibling resources when a dispose event mutates the scene graph', () => {
    const objects = new ObjectManager(new SceneManager())
    const root = new Group()
    const first = new Mesh(new BoxGeometry(), new MeshStandardMaterial())
    const second = new Mesh(new BoxGeometry(), new MeshStandardMaterial())
    root.add(first, second)
    first.geometry.addEventListener('dispose', () => second.removeFromParent())
    const secondDispose = vi.spyOn(second.geometry, 'dispose')
    objects.disposeObject(root)
    expect(secondDispose).toHaveBeenCalledTimes(1)
  })

  it('prevents a dispose listener from recursively disposing the same object', () => {
    const objects = new ObjectManager(new SceneManager())
    const mesh = new Mesh(new BoxGeometry(), new MeshStandardMaterial())
    mesh.geometry.addEventListener('dispose', () => objects.disposeObject(mesh))
    const geometryDispose = vi.spyOn(mesh.geometry, 'dispose')
    objects.disposeObject(mesh)
    expect(geometryDispose).toHaveBeenCalledTimes(1)
  })
})
