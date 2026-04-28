import { BoxGeometry, Group, Mesh, MeshStandardMaterial } from 'three'
import { describe, expect, it } from 'vitest'
import { MaterialManager } from '../src/materials/MaterialManager'
import { ObjectManager } from '../src/scene/ObjectManager'
import { SceneManager } from '../src/scene/SceneManager'

describe('MaterialManager', () => {
  it('applies color overrides without mutating the original material and restores on clear', () => {
    const sceneManager = new SceneManager()
    const objectManager = new ObjectManager(sceneManager)
    const materialManager = new MaterialManager(objectManager)
    const root = new Mesh(
      new BoxGeometry(),
      new MeshStandardMaterial({
        color: '#336699',
      })
    )
    root.name = 'robot'
    const originalMaterial = root.material

    objectManager.add(root)

    expect(materialManager.applyColorByName('robot', '#ff8800')).toBe(true)
    expect(materialManager.state).toEqual({
      activeOverrideCount: 1,
      overrides: [
        {
          objectId: root.uuid,
          name: 'robot',
          color: '#ff8800',
          wireframe: null,
        },
      ],
    })
    expect(root.material).not.toBe(originalMaterial)
    expect((root.material as MeshStandardMaterial).color.getHexString()).toBe('ff8800')
    expect((originalMaterial as MeshStandardMaterial).color.getHexString()).toBe('336699')

    expect(materialManager.clearByName('robot')).toBe(true)
    expect(root.material).toBe(originalMaterial)
    expect(materialManager.state).toEqual({
      activeOverrideCount: 0,
      overrides: [],
    })

    objectManager.disposeObject(root)
  })

  it('supports wireframe overrides by object id and clears all overrides together', () => {
    const sceneManager = new SceneManager()
    const objectManager = new ObjectManager(sceneManager)
    const materialManager = new MaterialManager(objectManager)
    const root = new Mesh(
      new BoxGeometry(),
      new MeshStandardMaterial({
        color: '#224466',
      })
    )
    root.name = 'crate'

    objectManager.add(root)

    expect(materialManager.setWireframeById(root.uuid, true)).toBe(true)
    expect((root.material as MeshStandardMaterial).wireframe).toBe(true)
    expect(materialManager.state.overrides[0]).toMatchObject({
      objectId: root.uuid,
      name: 'crate',
      color: null,
      wireframe: true,
    })

    materialManager.clearAll()

    expect((root.material as MeshStandardMaterial).wireframe).toBe(false)
    expect(materialManager.state.activeOverrideCount).toBe(0)

    objectManager.disposeObject(root)
  })

  it('restores manual material overrides after transient highlight scopes are cleared', () => {
    const sceneManager = new SceneManager()
    const objectManager = new ObjectManager(sceneManager)
    const materialManager = new MaterialManager(objectManager)
    const root = new Mesh(
      new BoxGeometry(),
      new MeshStandardMaterial({
        color: '#224466',
      })
    )
    root.name = 'robot'
    const originalMaterial = root.material as MeshStandardMaterial

    objectManager.add(root)

    expect(materialManager.applyColorByName('robot', '#336699')).toBe(true)
    expect(materialManager.applyScopedColorById('highlight:hover', root.uuid, '#ffee88')).toBe(
      true
    )
    expect((root.material as MeshStandardMaterial).color.getHexString()).toBe('ffee88')

    expect(materialManager.clearScopedById('highlight:hover', root.uuid)).toBe(true)
    expect((root.material as MeshStandardMaterial).color.getHexString()).toBe('336699')
    expect(originalMaterial.color.getHexString()).toBe('224466')
    expect(materialManager.state).toEqual({
      activeOverrideCount: 1,
      overrides: [
        {
          objectId: root.uuid,
          name: 'robot',
          color: '#336699',
          wireframe: null,
        },
      ],
    })

    objectManager.disposeObject(root)
  })

  it('keeps tsl graph overrides below manual and highlight scopes', () => {
    const sceneManager = new SceneManager()
    const objectManager = new ObjectManager(sceneManager)
    const materialManager = new MaterialManager(objectManager)
    const root = new Mesh(
      new BoxGeometry(),
      new MeshStandardMaterial({
        color: '#223344',
      })
    )
    root.name = 'robot'

    objectManager.add(root)

    expect(materialManager.applyScopedColorById('tsl:graph:toon-surface', root.uuid, '#335577')).toBe(
      true
    )
    expect((root.material as MeshStandardMaterial).color.getHexString()).toBe('335577')

    expect(materialManager.applyColorByName('robot', '#ff8800')).toBe(true)
    expect((root.material as MeshStandardMaterial).color.getHexString()).toBe('ff8800')

    expect(materialManager.applyScopedColorById('highlight:selection', root.uuid, '#ffee88')).toBe(
      true
    )
    expect((root.material as MeshStandardMaterial).color.getHexString()).toBe('ffee88')

    expect(materialManager.clearScopedById('highlight:selection', root.uuid)).toBe(true)
    expect((root.material as MeshStandardMaterial).color.getHexString()).toBe('ff8800')

    expect(materialManager.clearById(root.uuid)).toBe(true)
    expect((root.material as MeshStandardMaterial).color.getHexString()).toBe('335577')

    expect(materialManager.clearScopedById('tsl:graph:toon-surface', root.uuid)).toBe(true)
    expect((root.material as MeshStandardMaterial).color.getHexString()).toBe('223344')

    objectManager.disposeObject(root)
  })

  it('returns false when the target object has no material-bearing descendants', () => {
    const sceneManager = new SceneManager()
    const objectManager = new ObjectManager(sceneManager)
    const materialManager = new MaterialManager(objectManager)
    const root = new Group()
    root.name = 'empty'

    objectManager.add(root)

    expect(materialManager.applyColorByName('empty', '#ffffff')).toBe(false)
    expect(materialManager.setWireframeByName('empty', true)).toBe(false)
    expect(materialManager.state.activeOverrideCount).toBe(0)

    objectManager.remove(root)
  })
})
