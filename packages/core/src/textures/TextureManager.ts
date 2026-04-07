import {
  SRGBColorSpace,
  TextureLoader,
  type Texture,
} from 'three'
import type { AssetCacheManager } from '../assets/AssetCacheManager'
import type { EngineContext } from '../core/EngineContext'
import {
  createCerebroErrorFromPayload,
  normalizeToCerebroErrorPayload,
} from '../diagnostics/CerebroError'
import { TEXTURE_ERROR_CODES } from '../diagnostics/error-codes'
import type { MaterialManager } from '../materials/MaterialManager'
import { ObjectManager } from '../scene/ObjectManager'
import type { TextureOverrideSnapshot, TextureState } from './types'

interface TextureLoaderLike {
  loadAsync(url: string): Promise<Texture>
}

interface TextureOverrideRecord {
  objectId: string
  name: string | null
  url: string
}

/**
 * 提供最小纹理加载、缓存与应用能力。
 */
export class TextureManager {
  private readonly loader: TextureLoaderLike
  private readonly overrides = new Map<string, TextureOverrideRecord>()

  constructor(
    private readonly context: EngineContext,
    private readonly assetCacheManager: AssetCacheManager,
    private readonly objectManager: ObjectManager,
    private readonly materialManager: MaterialManager,
    loader?: TextureLoaderLike
  ) {
    this.loader = loader ?? new TextureLoader()
  }

  public async applyColorMapByName(name: string, url: string): Promise<boolean> {
    const object = this.objectManager.findByName(name)

    if (!object) {
      return false
    }

    return this.applyColorMapById(object.uuid, url)
  }

  public async applyColorMapById(objectId: string, url: string): Promise<boolean> {
    const object = this.objectManager.findById(objectId)

    if (!object) {
      return false
    }

    const previousOverrideUrl = this.overrides.get(objectId)?.url

    if (previousOverrideUrl === url) {
      return true
    }

    const texture = await this.loadTexture(url)
    const applied = this.materialManager.applyScopedTextureById(
      'texture:manual',
      objectId,
      texture
    )

    if (!applied) {
      this.assetCacheManager.release('texture', url)
      return false
    }

    if (previousOverrideUrl) {
      this.assetCacheManager.release('texture', previousOverrideUrl)
    }

    this.overrides.set(objectId, {
      objectId,
      name: object.name.length > 0 ? object.name : null,
      url,
    })
    return true
  }

  public clearByName(name: string): boolean {
    const object = this.objectManager.findByName(name)

    if (!object) {
      return false
    }

    return this.clearById(object.uuid)
  }

  public clearById(objectId: string): boolean {
    const overrideRecord = this.overrides.get(objectId)
    const cleared = this.materialManager.clearScopedById('texture:manual', objectId)

    if (!cleared) {
      return false
    }

    if (overrideRecord) {
      this.assetCacheManager.release('texture', overrideRecord.url)
    }

    this.overrides.delete(objectId)
    return true
  }

  public clearAll(): void {
    ;[...this.overrides.keys()].forEach((objectId) => {
      this.clearById(objectId)
    })
  }

  public dispose(): void {
    this.clearAll()
  }

  public get state(): Readonly<TextureState> {
    const overrides: TextureOverrideSnapshot[] = [...this.overrides.values()].map((record) => ({
      objectId: record.objectId,
      name: record.name,
      url: record.url,
    }))

    return {
      activeOverrideCount: overrides.length,
      cachedTextureCount: this.assetCacheManager.getState().textureEntryCount,
      overrides,
    }
  }

  private async loadTexture(url: string): Promise<Texture> {
    return this.assetCacheManager.acquire(
      'texture',
      url,
      async () => {
        try {
          const texture = await this.loader.loadAsync(url)
          texture.colorSpace = SRGBColorSpace
          texture.needsUpdate = true
          return texture
        } catch (error) {
          const normalizedError = normalizeToCerebroErrorPayload(error, {
            code: TEXTURE_ERROR_CODES.LOAD_FAILED,
            level: 'error',
            message: 'Failed to load texture resource.',
            module: 'TextureManager',
            phase: 'runtime',
            action: 'loadTexture',
            context: {
              url,
            },
          })

          this.context.diagnosticsManager.recordError(normalizedError)
          throw createCerebroErrorFromPayload(normalizedError)
        }
      },
      (texture) => {
        texture.dispose()
      }
    )
  }
}
