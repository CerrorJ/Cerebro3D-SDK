import { AssetCacheManager } from '../src/assets/AssetCacheManager'
import {
  BoxGeometry,
  Mesh,
  MeshStandardMaterial,
  SRGBColorSpace,
  Texture,
} from 'three'
import { describe, expect, it, vi } from 'vitest'
import { ConfigManager } from '../src/config/ConfigManager'
import { EngineContext } from '../src/core/EngineContext'
import { DiagnosticsManager } from '../src/diagnostics/DiagnosticsManager'
import { Logger } from '../src/diagnostics/Logger'
import { EventBus } from '../src/events/EventBus'
import { MaterialManager } from '../src/materials/MaterialManager'
import { ObjectManager } from '../src/scene/ObjectManager'
import { SceneManager } from '../src/scene/SceneManager'
import { TextureManager } from '../src/textures/TextureManager'

function createHarness(loadAsync = vi.fn(async () => new Texture())) {
  const diagnosticsManager = new DiagnosticsManager(new Logger('debug'), {
    enabled: true,
    maxStoredErrors: 10,
    maxStoredEvents: 10,
    sdkVersion: 'test-sdk',
  })
  const eventBus = new EventBus(diagnosticsManager)
  const context = new EngineContext(
    { innerHTML: '' } as HTMLElement,
    new ConfigManager(),
    eventBus,
    diagnosticsManager
  )
  const sceneManager = new SceneManager()
  const objectManager = new ObjectManager(sceneManager)
  const materialManager = new MaterialManager(objectManager)
  const assetCacheManager = new AssetCacheManager()
  const textureManager = new TextureManager(
    context,
    assetCacheManager,
    objectManager,
    materialManager,
    {
      loadAsync,
    }
  )

  return {
    diagnosticsManager,
    assetCacheManager,
    objectManager,
    materialManager,
    textureManager,
    loadAsync,
  }
}

function createMesh(name: string): Mesh {
  const mesh = new Mesh(
    new BoxGeometry(),
    new MeshStandardMaterial({
      color: '#224466',
    })
  )
  mesh.name = name
  return mesh
}

describe('TextureManager', () => {
  it('loads color maps once, applies them by object name, and tracks cache state', async () => {
    const texture = new Texture()
    const { objectManager, textureManager, loadAsync } = createHarness(
      vi.fn(async () => texture)
    )
    const mesh = createMesh('robot')
    const originalMaterial = mesh.material as MeshStandardMaterial

    objectManager.add(mesh)

    await expect(textureManager.applyColorMapByName('robot', '/textures/checker.png'))
      .resolves.toBe(true)
    await expect(textureManager.applyColorMapByName('robot', '/textures/checker.png'))
      .resolves.toBe(true)

    expect(loadAsync).toHaveBeenCalledTimes(1)
    expect(texture.colorSpace).toBe(SRGBColorSpace)
    expect((mesh.material as MeshStandardMaterial).map).toBe(texture)
    expect(originalMaterial.map).toBeNull()
    expect(textureManager.state).toEqual({
      activeOverrideCount: 1,
      cachedTextureCount: 1,
      overrides: [
        {
          objectId: mesh.uuid,
          name: 'robot',
          colorMapUrl: '/textures/checker.png',
          normalMapUrl: null,
          roughnessMapUrl: null,
          metalnessMapUrl: null,
        },
      ],
    })

    expect(textureManager.clearByName('robot')).toBe(true)
    expect((mesh.material as MeshStandardMaterial).map).toBeNull()

    objectManager.disposeObject(mesh)
  })

  it('preserves manual material color while applying and clearing texture overrides', async () => {
    const texture = new Texture()
    const { objectManager, materialManager, textureManager } = createHarness(
      vi.fn(async () => texture)
    )
    const mesh = createMesh('robot')

    objectManager.add(mesh)
    materialManager.applyColorByName('robot', '#335577')
    await textureManager.applyColorMapByName('robot', '/textures/grid.png')

    expect((mesh.material as MeshStandardMaterial).color.getHexString()).toBe('335577')
    expect((mesh.material as MeshStandardMaterial).map).toBe(texture)

    textureManager.clearAll()

    expect((mesh.material as MeshStandardMaterial).color.getHexString()).toBe('335577')
    expect((mesh.material as MeshStandardMaterial).map).toBeNull()
    expect(textureManager.state.activeOverrideCount).toBe(0)

    objectManager.disposeObject(mesh)
  })

  it('shares cached textures across multiple objects until all references are released', async () => {
    const texture = new Texture()
    const { objectManager, textureManager, loadAsync } = createHarness(
      vi.fn(async () => texture)
    )
    const firstMesh = createMesh('robot-a')
    const secondMesh = createMesh('robot-b')

    objectManager.add(firstMesh)
    objectManager.add(secondMesh)

    await textureManager.applyColorMapByName('robot-a', '/textures/shared.png')
    await textureManager.applyColorMapByName('robot-b', '/textures/shared.png')

    expect(loadAsync).toHaveBeenCalledTimes(1)
    expect(textureManager.state).toEqual({
      activeOverrideCount: 2,
      cachedTextureCount: 1,
      overrides: [
        {
          objectId: firstMesh.uuid,
          name: 'robot-a',
          colorMapUrl: '/textures/shared.png',
          normalMapUrl: null,
          roughnessMapUrl: null,
          metalnessMapUrl: null,
        },
        {
          objectId: secondMesh.uuid,
          name: 'robot-b',
          colorMapUrl: '/textures/shared.png',
          normalMapUrl: null,
          roughnessMapUrl: null,
          metalnessMapUrl: null,
        },
      ],
    })

    expect(textureManager.clearByName('robot-a')).toBe(true)
    expect(textureManager.state.cachedTextureCount).toBe(1)
    expect(textureManager.clearByName('robot-b')).toBe(true)
    expect(textureManager.state.cachedTextureCount).toBe(0)

    objectManager.disposeObject(firstMesh)
    objectManager.disposeObject(secondMesh)
  })

  it('uses channel-specific cache keys when the same url is applied to different texture channels', async () => {
    const colorTexture = new Texture()
    const normalTexture = new Texture()
    const loadAsync = vi
      .fn<() => Promise<Texture>>()
      .mockResolvedValueOnce(colorTexture)
      .mockResolvedValueOnce(normalTexture)
    const { objectManager, textureManager } = createHarness(loadAsync)
    const mesh = createMesh('robot')

    objectManager.add(mesh)

    await expect(textureManager.applyColorMapByName('robot', '/textures/shared.png'))
      .resolves.toBe(true)
    await expect(textureManager.applyNormalMapByName('robot', '/textures/shared.png'))
      .resolves.toBe(true)

    expect(loadAsync).toHaveBeenCalledTimes(2)
    expect(colorTexture.colorSpace).toBe(SRGBColorSpace)
    expect(normalTexture.colorSpace).not.toBe(SRGBColorSpace)
    expect((mesh.material as MeshStandardMaterial).map).toBe(colorTexture)
    expect((mesh.material as MeshStandardMaterial).normalMap).toBe(normalTexture)
    expect(textureManager.state.cachedTextureCount).toBe(2)

    objectManager.disposeObject(mesh)
  })

  it('applies semantic multi-channel textures and clears one channel without affecting the others', async () => {
    const colorTexture = new Texture()
    const normalTexture = new Texture()
    const roughnessTexture = new Texture()
    const metalnessTexture = new Texture()
    const loadAsync = vi
      .fn<() => Promise<Texture>>()
      .mockResolvedValueOnce(colorTexture)
      .mockResolvedValueOnce(normalTexture)
      .mockResolvedValueOnce(roughnessTexture)
      .mockResolvedValueOnce(metalnessTexture)
    const { objectManager, textureManager } = createHarness(loadAsync)
    const mesh = createMesh('robot')

    objectManager.add(mesh)

    await textureManager.applyColorMapByName('robot', '/textures/color.png')
    await textureManager.applyNormalMapByName('robot', '/textures/normal.png')
    await textureManager.applyRoughnessMapByName('robot', '/textures/roughness.png')
    await textureManager.applyMetalnessMapById(mesh.uuid, '/textures/metalness.png')

    const material = mesh.material as MeshStandardMaterial
    expect(material.map).toBe(colorTexture)
    expect(material.normalMap).toBe(normalTexture)
    expect(material.roughnessMap).toBe(roughnessTexture)
    expect(material.metalnessMap).toBe(metalnessTexture)
    expect(textureManager.state.overrides).toEqual([
      {
        objectId: mesh.uuid,
        name: 'robot',
        colorMapUrl: '/textures/color.png',
        normalMapUrl: '/textures/normal.png',
        roughnessMapUrl: '/textures/roughness.png',
        metalnessMapUrl: '/textures/metalness.png',
      },
    ])

    expect(textureManager.clearChannelByName('robot', 'normal-map')).toBe(true)

    expect((mesh.material as MeshStandardMaterial).map).toBe(colorTexture)
    expect((mesh.material as MeshStandardMaterial).normalMap).toBeNull()
    expect((mesh.material as MeshStandardMaterial).roughnessMap).toBe(roughnessTexture)
    expect((mesh.material as MeshStandardMaterial).metalnessMap).toBe(metalnessTexture)
    expect(textureManager.state).toEqual({
      activeOverrideCount: 1,
      cachedTextureCount: 3,
      overrides: [
        {
          objectId: mesh.uuid,
          name: 'robot',
          colorMapUrl: '/textures/color.png',
          normalMapUrl: null,
          roughnessMapUrl: '/textures/roughness.png',
          metalnessMapUrl: '/textures/metalness.png',
        },
      ],
    })

    objectManager.disposeObject(mesh)
  })

  it('records a structured diagnostics error when texture loading fails', async () => {
    const cause = new Error('texture 404')
    const { diagnosticsManager, textureManager } = createHarness(
      vi.fn(async () => {
        throw cause
      })
    )

    await expect(
      textureManager.applyColorMapById('missing-object', '/textures/missing.png')
    ).resolves.toBe(false)

    await expect(textureManager['loadTexture']('/textures/missing.png')).rejects.toMatchObject({
      payload: {
        code: 'C3D-TEXTURE-001',
        module: 'TextureManager',
        action: 'loadTexture',
        cause,
      },
    })

    const snapshot = diagnosticsManager.getSnapshot()
    const lastError = snapshot.recentErrors[snapshot.recentErrors.length - 1]

    expect(lastError).toMatchObject({
      code: 'C3D-TEXTURE-001',
      module: 'TextureManager',
      context: {
        url: '/textures/missing.png',
      },
    })
  })

  it('ignores late texture loads after dispose to avoid reviving cleared overrides', async () => {
    let resolveTexture: ((texture: Texture) => void) | null = null
    const { assetCacheManager, objectManager, textureManager } = createHarness(
      vi.fn(
        () =>
          new Promise<Texture>((resolve) => {
            resolveTexture = resolve
          })
      )
    )
    const mesh = createMesh('robot')

    objectManager.add(mesh)
    const pendingApply = textureManager.applyColorMapByName('robot', '/textures/checker.png')

    await Promise.resolve()
    textureManager.dispose()
    expect(resolveTexture).not.toBeNull()
    resolveTexture!(new Texture())

    await expect(pendingApply).resolves.toBe(false)
    expect((mesh.material as MeshStandardMaterial).map).toBeNull()
    expect(textureManager.state.activeOverrideCount).toBe(0)
    expect(assetCacheManager.getState().textureEntryCount).toBe(0)

    objectManager.disposeObject(mesh)
  })
})
