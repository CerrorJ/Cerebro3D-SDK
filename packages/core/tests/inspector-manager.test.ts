import {
  BoxGeometry,
  DataTexture,
  Group,
  Mesh,
  MeshStandardMaterial,
  RGBAFormat,
  UnsignedByteType,
} from 'three'
import { describe, expect, it } from 'vitest'
import { InspectorManager } from '../src/inspector/InspectorManager'

describe('InspectorManager', () => {
  it('builds stable scene, material, and texture snapshots', () => {
    const root = new Group()
    root.name = 'root'
    const texture = new DataTexture(
      new Uint8Array([255, 0, 0, 255]),
      1,
      1,
      RGBAFormat,
      UnsignedByteType
    )
    texture.name = 'albedo'
    const material = new MeshStandardMaterial({
      map: texture,
      opacity: 0.75,
      transparent: true,
    })
    material.name = 'paint'
    const mesh = new Mesh(new BoxGeometry(), material)
    mesh.name = 'body'
    root.add(mesh)

    const state = new InspectorManager(root).state

    expect(state).toMatchObject({
      objectCount: 2,
      materialCount: 1,
      textureCount: 1,
      objects: [
        {
          id: root.uuid,
          parentId: null,
          name: 'root',
          type: 'Group',
          visible: true,
          childCount: 1,
          geometryType: null,
          materialIds: [],
        },
        {
          id: mesh.uuid,
          parentId: root.uuid,
          name: 'body',
          type: 'Mesh',
          visible: true,
          childCount: 0,
          geometryType: 'BoxGeometry',
          materialIds: [material.uuid],
        },
      ],
      materials: [
        {
          id: material.uuid,
          name: 'paint',
          type: 'MeshStandardMaterial',
          transparent: true,
          opacity: 0.75,
          textureIds: [texture.uuid],
        },
      ],
      textures: [
        {
          id: texture.uuid,
          name: 'albedo',
          type: texture.type,
        },
      ],
    })

    state.objects[1]?.materialIds.push('mutated')

    expect(new InspectorManager(root).state.objects[1]?.materialIds).toEqual([
      material.uuid,
    ])
  })
})
