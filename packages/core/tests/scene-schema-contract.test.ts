import { BoxGeometry, Group, Mesh, MeshBasicMaterial } from 'three'
import { describe, expect, it } from 'vitest'
import { SCENE_SERIALIZATION_SCHEMA_VERSION } from '../src/index'
import type { SceneSerializationPlatformStateSnapshot } from '../src/index'
import { SceneSerializer } from '../src/scene/SceneSerializer'

const point = () => ({ objectId: null, objectName: null, position: [1, 2, 3] as [number, number, number] })

function platformFixture(): SceneSerializationPlatformStateSnapshot {
  return {
    measurements: {
      count: 3,
      measurements: [
        { id: 'distance', kind: 'distance', label: null, from: point(), to: point(), distance: 0, unit: 'world', createdAt: 1 },
        { id: 'angle', kind: 'angle', label: null, from: point(), vertex: point(), to: point(), angleRadians: 0, angleDegrees: 0, unit: 'degree', createdAt: 1 },
        { id: 'area', kind: 'area', label: null, points: [point(), point(), point()], area: 0, unit: 'world-square', createdAt: 1 },
      ],
    },
    annotations: {
      count: 1, visibleCount: 1,
      annotations: [{ id: 'label', layer: 'css2d', text: 'Label', label: null, className: null, visible: true, anchor: { kind: 'world', ...point() }, createdAt: 1, updatedAt: 1 }],
    },
    overlays: {
      count: 2, visibleCount: 2, css3dCount: 1, hudCount: 1,
      overlays: [
        { id: 'hud', layer: 'hud', content: 'HUD', label: null, className: null, visible: true, anchor: { kind: 'screen', objectId: null, objectName: null, position: [10, 20] }, createdAt: 1, updatedAt: 1 },
        { id: 'world', layer: 'css3d', content: 'World', label: null, className: null, visible: true, anchor: { kind: 'world', ...point() }, createdAt: 1, updatedAt: 1 },
      ],
    },
    textures: {
      activeOverrideCount: 1, cachedTextureCount: 1, registeredTextureCount: 1,
      overrides: [{ objectId: 'mesh', name: 'Mesh', colorMapUrl: '/color.png', normalMapUrl: null, roughnessMapUrl: null, metalnessMapUrl: null }],
      registeredTextures: [{ id: 'texture', kind: 'data', label: null, width: 1, height: 1, format: null, colorSpace: null, sourceUrl: null, createdAt: 1 }],
    },
    assetCache: { totalEntryCount: 1, textureEntryCount: 1, modelEntryCount: 0, environmentEntryCount: 0, pendingEntryCount: 0, failedEntryCount: 0, failedTextureEntryCount: 0, failedModelEntryCount: 0, failedEnvironmentEntryCount: 0 },
    assetPipeline: { supportedModelExtensions: ['gltf'], dracoPath: '/draco/', ktx2TranscoderPath: null, ktx2Configured: false, meshoptDecoderConfigured: false },
    inspector: {
      objectCount: 1, materialCount: 1, textureCount: 1,
      objects: [{ id: 'mesh', parentId: null, name: 'Mesh', type: 'Mesh', visible: true, childCount: 0, geometryType: 'BoxGeometry', materialIds: ['material'] }],
      materials: [{ id: 'material', name: null, type: 'MeshBasicMaterial', transparent: false, opacity: 1, textureIds: ['texture'] }],
      textures: [{ id: 'texture', name: null, type: 1009 }],
    },
    performance: { frameCount: 1, renderedFrameCount: 1, lastDeltaSeconds: 0.01, averageDeltaSeconds: 0.01, estimatedFps: 100, lastFrameAt: 1, lastRenderAt: 1, renderInfo: { calls: 1, triangles: 12, points: 0, lines: 0, geometries: 1, textures: 1 } },
  }
}

function expectDetached(original: unknown, copy: unknown): void {
  expect(copy).toEqual(original)
  if (original !== null && typeof original === 'object') {
    expect(copy).not.toBe(original)
    for (const key of Object.keys(original)) {
      expectDetached((original as Record<string, unknown>)[key], (copy as Record<string, unknown>)[key])
    }
  }
}

function serialize(root: Group, platformState?: SceneSerializationPlatformStateSnapshot) {
  return new SceneSerializer().serialize({
    root, loadedModels: new Set(root.children), sdkVersion: 'contract-fixture', generatedAt: 123,
    summary: { rootChildren: root.children.length, totalObjects: root.children.length + 1, loadedModelCount: root.children.length, loadedModelNames: root.children.map((child) => child.name) },
    platformState,
  })
}

describe('scene schema v1 contract', () => {
  it('retains the complete object and material wire format across JSON transport', () => {
    const root = new Group()
    const material = new MeshBasicMaterial({ color: '#336699' })
    const mesh = new Mesh(new BoxGeometry(), material)
    mesh.name = 'Cube'
    mesh.position.set(1, 2, 3)
    mesh.userData = { label: 'fixture', flags: [true, null, 2] }
    root.add(mesh)
    const snapshot = serialize(root)
    expect(SCENE_SERIALIZATION_SCHEMA_VERSION).toBe(1)
    expect(snapshot).toEqual({
      schemaVersion: 1, sdkVersion: 'contract-fixture', generatedAt: 123,
      summary: { rootChildren: 1, totalObjects: 2, loadedModelCount: 1, loadedModelNames: ['Cube'] },
      platformState: null,
      objects: [{
        id: mesh.uuid, name: 'Cube', type: 'Mesh', visible: true, childCount: 0, loadedModelRoot: true,
        transform: { position: [1, 2, 3], rotation: [0, 0, 0], scale: [1, 1, 1] },
        geometry: { type: 'BoxGeometry', attributeNames: ['normal', 'position', 'uv'], indexCount: 36 },
        materials: [{ id: material.uuid, name: null, type: 'MeshBasicMaterial', color: '#336699', opacity: 1, transparent: false, wireframe: false }],
        userData: { label: 'fixture', flags: [true, null, 2] }, children: [],
      }],
    })
    expect(JSON.parse(JSON.stringify(snapshot))).toEqual(snapshot)
    mesh.position.x = 99
    material.opacity = 0.5
    mesh.userData.flags[0] = false
    expect(snapshot.objects[0]?.transform.position[0]).toBe(1)
    expect(snapshot.objects[0]?.materials[0]?.opacity).toBe(1)
    expect(snapshot.objects[0]?.userData?.flags).toEqual([true, null, 2])
    mesh.geometry.dispose()
    material.dispose()
  })

  it('detaches every nested platform value in both mutation directions', () => {
    const original = platformFixture()
    const snapshot = serialize(new Group(), original)
    const copy = snapshot.platformState!
    expectDetached(original, copy)
    expect(JSON.parse(JSON.stringify(snapshot))).toEqual(snapshot)
    copy.annotations.annotations[0]!.anchor.position[0] = 999
    copy.inspector.objects[0]!.materialIds.push('mutated')
    expect(original.annotations.annotations[0]!.anchor.position[0]).toBe(1)
    expect(original.inspector.objects[0]!.materialIds).toEqual(['material'])
    original.overlays.overlays[0]!.anchor.position[0] = 999
    original.inspector.materials[0]!.textureIds.push('mutated')
    expect(copy.overlays.overlays[0]!.anchor.position[0]).toBe(10)
    expect(copy.inspector.materials[0]!.textureIds).toEqual(['texture'])
  })

  it('removes cyclic array edges and unsupported JSON values while preserving shared values', () => {
    const root = new Group()
    const model = new Group()
    const cyclic: unknown[] = [1]
    cyclic.push(cyclic)
    const shared = { value: 2 }
    const mixedArray: unknown[] = []
    const mixed: Record<string, unknown> = { array: mixedArray }
    mixedArray.push(mixed, 3)
    model.userData = { cyclic, mixed, shared: [shared, shared], unsupported: [undefined, () => 1, Symbol('x'), BigInt(1), Infinity, NaN] }
    root.add(model)
    const snapshot = serialize(root)
    expect(snapshot.objects[0]?.userData).toEqual({ cyclic: [1], mixed: { array: [3] }, shared: [{ value: 2 }, { value: 2 }], unsupported: [] })
    expect(JSON.parse(JSON.stringify(snapshot))).toEqual(snapshot)
  })

  it('preserves reserved JSON keys as own data without altering prototypes', () => {
    const root = new Group()
    const model = new Group()
    model.userData = JSON.parse('{"__proto__":{"polluted":true},"constructor":{"name":"data"},"prototype":"value"}')
    root.add(model)
    const data = serialize(root).objects[0]!.userData!
    expect(Object.getPrototypeOf(data)).toBe(Object.prototype)
    expect(Object.prototype.hasOwnProperty.call(data, '__proto__')).toBe(true)
    expect(Object.prototype).not.toHaveProperty('polluted')
    expect(JSON.parse(JSON.stringify(data))).toEqual(model.userData)
  })
})
