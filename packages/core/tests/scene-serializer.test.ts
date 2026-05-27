import { BoxGeometry, Group, Mesh, MeshStandardMaterial } from 'three'
import { describe, expect, it } from 'vitest'
import { SceneSerializer } from '../src/scene/SceneSerializer'

describe('SceneSerializer', () => {
  it('serializes a stable json scene snapshot without exposing runtime objects', () => {
    const root = new Group()
    const model = new Group()
    model.name = 'robot'
    model.position.set(1, 2, 3)
    model.userData = {
      role: 'hero',
      score: 42,
      nested: {
        enabled: true,
      },
      skipFunction: () => undefined,
      skipInfinity: Number.POSITIVE_INFINITY,
    }
    model.userData.self = model.userData

    const material = new MeshStandardMaterial({
      color: '#336699',
      opacity: 0.75,
      transparent: true,
      wireframe: true,
    })
    material.name = 'paint'
    const mesh = new Mesh(new BoxGeometry(), material)
    mesh.name = 'body'
    mesh.rotation.set(0.1, 0.2, 0.3)
    mesh.scale.set(2, 2, 2)
    model.add(mesh)
    root.add(model)

    const snapshot = new SceneSerializer().serialize({
      root,
      loadedModels: new Set([model]),
      summary: {
        rootChildren: 1,
        totalObjects: 3,
        loadedModelCount: 1,
        loadedModelNames: ['robot'],
      },
      sdkVersion: 'test-sdk',
      generatedAt: 123,
    })

    expect(snapshot).toMatchObject({
      schemaVersion: 1,
      sdkVersion: 'test-sdk',
      generatedAt: 123,
      summary: {
        rootChildren: 1,
        totalObjects: 3,
        loadedModelCount: 1,
        loadedModelNames: ['robot'],
      },
      objects: [
        {
          id: model.uuid,
          name: 'robot',
          type: 'Group',
          visible: true,
          childCount: 1,
          loadedModelRoot: true,
          transform: {
            position: [1, 2, 3],
            rotation: [0, 0, 0],
            scale: [1, 1, 1],
          },
          geometry: null,
          userData: {
            role: 'hero',
            score: 42,
            nested: {
              enabled: true,
            },
          },
          children: [
            {
              id: mesh.uuid,
              name: 'body',
              type: 'Mesh',
              loadedModelRoot: false,
              transform: {
                position: [0, 0, 0],
                rotation: [0.1, 0.2, 0.3],
                scale: [2, 2, 2],
              },
              geometry: {
                type: 'BoxGeometry',
                attributeNames: expect.arrayContaining(['normal', 'position', 'uv']),
                indexCount: expect.any(Number),
              },
              materials: [
                {
                  id: material.uuid,
                  name: 'paint',
                  type: 'MeshStandardMaterial',
                  color: '#336699',
                  opacity: 0.75,
                  transparent: true,
                  wireframe: true,
                },
              ],
              userData: null,
              children: [],
            },
          ],
        },
      ],
    })
    expect(JSON.stringify(snapshot)).not.toContain('skipFunction')
    expect(JSON.stringify(snapshot)).not.toContain('skipInfinity')
  })
})
