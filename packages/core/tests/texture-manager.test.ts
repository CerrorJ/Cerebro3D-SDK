import {
  AssetCacheManager,
} from '../src/assets/AssetCacheManager'
import {
  BoxGeometry,
  Mesh,
  MeshStandardMaterial,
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

describe('TextureManager', () => {
  it('loads textures once, applies them by object name, and tracks cache state', async () => {
    const texture = new Texture()
    const { objectManager, textureManager, loadAsync } = createHarness(
      vi.fn(async () => texture)
    )
    const mesh = new Mesh(
      new BoxGeometry(),
      new MeshStandardMaterial({
        color: '#224466',
      })
    )
    mesh.name = 'robot'
    const originalMaterial = mesh.material as MeshStandardMaterial

    objectManager.add(mesh)

    await expect(textureManager.applyColorMapByName('robot', '/textures/checker.png'))
      .resolves.toBe(true)
    await expect(textureManager.applyColorMapByName('robot', '/textures/checker.png'))
      .resolves.toBe(true)

    expect(loadAsync).toHaveBeenCalledTimes(1)
    expect((mesh.material as MeshStandardMaterial).map).toBe(texture)
    expect(originalMaterial.map).toBeNull()
    expect(textureManager.state).toEqual({
      activeOverrideCount: 1,
      cachedTextureCount: 1,
      overrides: [
        {
          objectId: mesh.uuid,
          name: 'robot',
          url: '/textures/checker.png',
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
    const mesh = new Mesh(
      new BoxGeometry(),
      new MeshStandardMaterial({
        color: '#223344',
      })
    )
    mesh.name = 'robot'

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
    const firstMesh = new Mesh(
      new BoxGeometry(),
      new MeshStandardMaterial({
        color: '#223344',
      })
    )
    firstMesh.name = 'robot-a'
    const secondMesh = new Mesh(
      new BoxGeometry(),
      new MeshStandardMaterial({
        color: '#556677',
      })
    )
    secondMesh.name = 'robot-b'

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
          url: '/textures/shared.png',
        },
        {
          objectId: secondMesh.uuid,
          name: 'robot-b',
          url: '/textures/shared.png',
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

    await expect(
      textureManager['loadTexture']('/textures/missing.png')
    ).rejects.toMatchObject({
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
})
