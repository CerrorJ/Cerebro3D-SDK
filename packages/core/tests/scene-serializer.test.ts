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
      platformState: {
        measurements: {
          count: 1,
          measurements: [
            {
              id: 'measure-1',
              kind: 'distance',
              label: 'Span',
              from: {
                objectId: null,
                objectName: null,
                position: [0, 0, 0],
              },
              to: {
                objectId: null,
                objectName: null,
                position: [1, 0, 0],
              },
              distance: 1,
              unit: 'world',
              createdAt: 123,
            },
          ],
        },
        annotations: {
          count: 1,
          visibleCount: 1,
          annotations: [
            {
              id: 'annotation-1',
              layer: 'css2d',
              text: 'Label',
              label: null,
              className: null,
              visible: true,
              anchor: {
                kind: 'world',
                objectId: null,
                objectName: null,
                position: [0, 1, 0],
              },
              createdAt: 123,
              updatedAt: 123,
            },
          ],
        },
        overlays: {
          count: 1,
          visibleCount: 1,
          css3dCount: 0,
          hudCount: 1,
          overlays: [
            {
              id: 'overlay-1',
              layer: 'hud',
              content: 'HUD',
              label: null,
              className: null,
              visible: true,
              anchor: {
                kind: 'screen',
                objectId: null,
                objectName: null,
                position: [8, 12],
              },
              createdAt: 123,
              updatedAt: 123,
            },
          ],
        },
        textures: {
          activeOverrideCount: 1,
          cachedTextureCount: 1,
          registeredTextureCount: 1,
          overrides: [
            {
              objectId: mesh.uuid,
              name: 'body',
              colorMapUrl: '/textures/color.png',
              normalMapUrl: null,
              roughnessMapUrl: null,
              metalnessMapUrl: null,
            },
          ],
          registeredTextures: [
            {
              id: 'data-albedo',
              kind: 'data',
              label: 'Data albedo',
              width: 1,
              height: 1,
              format: 1023,
              colorSpace: 'srgb',
              sourceUrl: null,
              createdAt: 123,
            },
          ],
        },
        assetCache: {
          totalEntryCount: 2,
          textureEntryCount: 1,
          modelEntryCount: 1,
          environmentEntryCount: 0,
          pendingEntryCount: 0,
          failedEntryCount: 0,
          failedTextureEntryCount: 0,
          failedModelEntryCount: 0,
          failedEnvironmentEntryCount: 0,
        },
        assetPipeline: {
          supportedModelExtensions: ['gltf', 'glb', 'fbx', 'obj', 'stl', 'ply', 'dae', '3mf', 'vtk'],
          dracoPath: '/draco/gltf/',
          ktx2TranscoderPath: '/basis/',
          ktx2Configured: true,
          meshoptDecoderConfigured: true,
        },
        inspector: {
          objectCount: 2,
          materialCount: 1,
          textureCount: 0,
          objects: [],
          materials: [],
          textures: [],
        },
        performance: {
          frameCount: 2,
          renderedFrameCount: 1,
          lastDeltaSeconds: 0.016,
          averageDeltaSeconds: 0.016,
          estimatedFps: 60,
          lastFrameAt: 123,
          lastRenderAt: 123,
          renderInfo: {
            calls: 1,
            triangles: 12,
            points: 0,
            lines: 0,
            geometries: 1,
            textures: 0,
          },
        },
      },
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
      platformState: {
        measurements: {
          count: 1,
        },
        annotations: {
          visibleCount: 1,
        },
        overlays: {
          hudCount: 1,
        },
        textures: {
          activeOverrideCount: 1,
          registeredTextureCount: 1,
        },
        assetCache: {
          totalEntryCount: 2,
          modelEntryCount: 1,
        },
        assetPipeline: {
          supportedModelExtensions: ['gltf', 'glb', 'fbx', 'obj', 'stl', 'ply', 'dae', '3mf', 'vtk'],
          ktx2Configured: true,
          meshoptDecoderConfigured: true,
        },
        inspector: {
          objectCount: 2,
        },
        performance: {
          frameCount: 2,
          renderInfo: {
            calls: 1,
          },
        },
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
