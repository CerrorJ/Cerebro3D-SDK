import { describe, expect, it } from 'vitest'
import { ExporterManager } from '../src/exporters/ExporterManager'

describe('ExporterManager', () => {
  it('exports scene snapshots as stable json artifacts', () => {
    const manager = new ExporterManager({
      serializeScene: () => ({
        schemaVersion: 1,
        sdkVersion: 'test-sdk',
        generatedAt: 123,
        summary: {
          rootChildren: 1,
          totalObjects: 1,
          loadedModelCount: 1,
          loadedModelNames: ['robot'],
        },
        platformState: null,
        objects: [
          {
            id: 'mesh-1',
            name: 'robot',
            type: 'Group',
            visible: true,
            childCount: 0,
            loadedModelRoot: true,
            transform: {
              position: [0, 0, 0],
              rotation: [0, 0, 0],
              scale: [1, 1, 1],
            },
            geometry: null,
            materials: [],
            userData: null,
            children: [],
          },
        ],
      }),
    })

    expect(manager.state).toEqual({
      supportedKinds: ['scene-json'],
      lastExport: null,
    })
    expect(manager.supports('scene-json')).toBe(true)

    const artifact = manager.exportSceneJson({
      filename: 'robot.scene.json',
      pretty: false,
      createdAt: 456,
    })

    expect(artifact).toMatchObject({
      kind: 'scene-json',
      filename: 'robot.scene.json',
      mimeType: 'application/vnd.cerebro3d.scene+json',
      createdAt: 456,
    })
    expect(JSON.parse(artifact.text)).toMatchObject({
      schemaVersion: 1,
      sdkVersion: 'test-sdk',
      objects: [
        {
          id: 'mesh-1',
          name: 'robot',
        },
      ],
    })
    expect(new TextDecoder().decode(artifact.bytes)).toBe(artifact.text)
    artifact.bytes[0] = 0

    const secondArtifact = manager.exportSceneJson({ createdAt: 789 })
    expect(secondArtifact.filename).toBe('scene.cerebro3d.json')
    expect(manager.state.lastExport).toMatchObject({
      kind: 'scene-json',
      filename: 'scene.cerebro3d.json',
      mimeType: 'application/vnd.cerebro3d.scene+json',
      byteLength: secondArtifact.bytes.byteLength,
      createdAt: 789,
    })

    manager.dispose()
    expect(manager.state.lastExport).toBeNull()
  })
})
