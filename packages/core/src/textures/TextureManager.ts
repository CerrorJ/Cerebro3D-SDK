import {
  CanvasTexture,
  DataTexture,
  RGBAFormat,
  SRGBColorSpace,
  TextureLoader,
  VideoTexture,
  type Texture,
} from 'three'
import type { AssetCacheManager } from '../assets/AssetCacheManager'
import type { EngineContext } from '../core/EngineContext'
import {
  createCerebroErrorFromPayload,
  normalizeToCerebroErrorPayload,
} from '../diagnostics/CerebroError'
import { TEXTURE_ERROR_CODES } from '../diagnostics/error-codes'
import { markSharedResource } from '../assets/shared-resource'
import type { MaterialManager } from '../materials/MaterialManager'
import { ObjectManager } from '../scene/ObjectManager'
import type {
  DataTextureRegistrationOptions,
  MediaTextureRegistrationOptions,
  RegisteredTextureSnapshot,
  TextureChannel,
  TextureOverrideSnapshot,
  TextureState,
} from './types'

interface TextureLoaderLike {
  loadAsync(url: string): Promise<Texture>
}

interface TextureOverrideRecord {
  objectId: string
  name: string | null
  colorMapUrl: string | null
  normalMapUrl: string | null
  roughnessMapUrl: string | null
  metalnessMapUrl: string | null
}

interface RegisteredTextureRecord {
  id: string
  texture: Texture
  snapshot: RegisteredTextureSnapshot
}

interface RuntimeTextureRegistrationInput {
  id?: string
  kind: RegisteredTextureSnapshot['kind']
  label?: string | null
  width: number | null
  height: number | null
  format: number | null
  colorSpace?: string | null
  sourceUrl?: string | null
  createdAt?: number
}

/**
 * 提供最小纹理加载、缓存与应用能力。
 */
export class TextureManager {
  private readonly loader: TextureLoaderLike
  private readonly overrides = new Map<string, TextureOverrideRecord>()
  private readonly registeredTextures = new Map<string, RegisteredTextureRecord>()
  private readonly requestVersions = new Map<string, number>()
  private registeredTextureSequence = 0
  private disposed = false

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
    return this.applyTextureByName(name, 'color-map', url)
  }

  public async applyColorMapById(objectId: string, url: string): Promise<boolean> {
    return this.applyTextureById(objectId, 'color-map', url)
  }

  public async applyNormalMapByName(name: string, url: string): Promise<boolean> {
    return this.applyTextureByName(name, 'normal-map', url)
  }

  public async applyNormalMapById(objectId: string, url: string): Promise<boolean> {
    return this.applyTextureById(objectId, 'normal-map', url)
  }

  public async applyRoughnessMapByName(name: string, url: string): Promise<boolean> {
    return this.applyTextureByName(name, 'roughness-map', url)
  }

  public async applyRoughnessMapById(objectId: string, url: string): Promise<boolean> {
    return this.applyTextureById(objectId, 'roughness-map', url)
  }

  public async applyMetalnessMapByName(name: string, url: string): Promise<boolean> {
    return this.applyTextureByName(name, 'metalness-map', url)
  }

  public async applyMetalnessMapById(objectId: string, url: string): Promise<boolean> {
    return this.applyTextureById(objectId, 'metalness-map', url)
  }

  public clearChannelByName(name: string, channel: TextureChannel): boolean {
    const object = this.objectManager.findByName(name)

    if (!object) {
      return false
    }

    return this.clearChannelById(object.uuid, channel)
  }

  public clearChannelById(objectId: string, channel: TextureChannel): boolean {
    this.invalidateChannelRequest(objectId, channel)
    const overrideRecord = this.overrides.get(objectId)

    if (!overrideRecord) {
      return false
    }

    const previousUrl = this.getChannelUrl(overrideRecord, channel)

    if (!previousUrl) {
      return false
    }

    const cleared = this.materialManager.clearScopedTextureById(
      'texture:manual',
      objectId,
      channel
    )

    if (!cleared) {
      return false
    }

    this.assetCacheManager.release('texture', this.getTextureCacheKey(channel, previousUrl))

    const nextRecord = this.setChannelUrl(overrideRecord, channel, null)

    if (this.hasNoTextureChannels(nextRecord)) {
      this.overrides.delete(objectId)
      return true
    }

    this.overrides.set(objectId, nextRecord)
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
    this.invalidateObjectRequests(objectId)
    const overrideRecord = this.overrides.get(objectId)
    const cleared = this.materialManager.clearScopedById('texture:manual', objectId)

    if (!cleared) {
      return false
    }

    this.releaseOverrideRecord(overrideRecord)

    this.overrides.delete(objectId)
    return true
  }

  public clearAll(): void {
    ;[...this.overrides.keys()].forEach((objectId) => {
      this.clearById(objectId)
    })
  }

  public dispose(): void {
    this.disposed = true
    this.requestVersions.clear()
    this.clearAll()
    this.clearRegisteredTextures()
  }

  public registerDataTexture(
    data: BufferSource,
    options: DataTextureRegistrationOptions
  ): RegisteredTextureSnapshot {
    const format = options.format ?? RGBAFormat
    const texture = new DataTexture(
      this.toDataTextureData(data),
      options.width,
      options.height,
      format as ConstructorParameters<typeof DataTexture>[3]
    )

    texture.colorSpace = options.colorSpace ?? SRGBColorSpace
    texture.needsUpdate = true

    return this.registerRuntimeTexture(texture, {
      id: options.id,
      kind: 'data',
      label: options.label,
      width: options.width,
      height: options.height,
      format,
      colorSpace: texture.colorSpace || null,
      sourceUrl: null,
      createdAt: options.createdAt,
    })
  }

  public registerCanvasTexture(
    canvas: HTMLCanvasElement | OffscreenCanvas,
    options: MediaTextureRegistrationOptions = {}
  ): RegisteredTextureSnapshot {
    const texture = new CanvasTexture(canvas)
    texture.colorSpace = options.colorSpace ?? SRGBColorSpace
    texture.needsUpdate = true

    return this.registerRuntimeTexture(texture, {
      id: options.id,
      kind: 'canvas',
      label: options.label,
      width: options.width ?? canvas.width ?? null,
      height: options.height ?? canvas.height ?? null,
      format: null,
      colorSpace: texture.colorSpace || null,
      sourceUrl: options.sourceUrl ?? null,
      createdAt: options.createdAt,
    })
  }

  public registerVideoTexture(
    video: HTMLVideoElement,
    options: MediaTextureRegistrationOptions = {}
  ): RegisteredTextureSnapshot {
    const texture = new VideoTexture(video)
    texture.colorSpace = options.colorSpace ?? SRGBColorSpace
    texture.needsUpdate = true

    return this.registerRuntimeTexture(texture, {
      id: options.id,
      kind: 'video',
      label: options.label,
      width: options.width ?? (video.videoWidth || null),
      height: options.height ?? (video.videoHeight || null),
      format: null,
      colorSpace: texture.colorSpace || null,
      sourceUrl: options.sourceUrl ?? (video.currentSrc || video.src || null),
      createdAt: options.createdAt,
    })
  }

  public getRegisteredTexture(id: string): Texture | null {
    return this.registeredTextures.get(id)?.texture ?? null
  }

  public clearRegisteredTexture(id: string): boolean {
    const record = this.registeredTextures.get(id)

    if (!record) {
      return false
    }

    record.texture.dispose()
    return this.registeredTextures.delete(id)
  }

  public clearRegisteredTextures(): void {
    ;[...this.registeredTextures.keys()].forEach((id) => {
      this.clearRegisteredTexture(id)
    })
  }

  public get state(): Readonly<TextureState> {
    const overrides: TextureOverrideSnapshot[] = [...this.overrides.values()].map((record) => ({
      objectId: record.objectId,
      name: record.name,
      colorMapUrl: record.colorMapUrl,
      normalMapUrl: record.normalMapUrl,
      roughnessMapUrl: record.roughnessMapUrl,
      metalnessMapUrl: record.metalnessMapUrl,
    }))

    return {
      activeOverrideCount: overrides.length,
      cachedTextureCount: this.assetCacheManager.getState().textureEntryCount,
      registeredTextureCount: this.registeredTextures.size,
      overrides,
      registeredTextures: [...this.registeredTextures.values()].map((record) => ({
        ...record.snapshot,
      })),
    }
  }

  private registerRuntimeTexture(
    texture: Texture,
    input: RuntimeTextureRegistrationInput
  ): RegisteredTextureSnapshot {
    const id = input.id?.trim() || this.createRegisteredTextureId()
    const snapshot: RegisteredTextureSnapshot = {
      id,
      kind: input.kind,
      label: input.label ?? null,
      width: input.width,
      height: input.height,
      format: input.format,
      colorSpace: input.colorSpace ?? null,
      sourceUrl: input.sourceUrl ?? null,
      createdAt: input.createdAt ?? Date.now(),
    }
    const previous = this.registeredTextures.get(id)

    previous?.texture.dispose()
    markSharedResource(texture)
    this.registeredTextures.set(id, {
      id,
      texture,
      snapshot,
    })

    return { ...snapshot }
  }

  private createRegisteredTextureId(): string {
    this.registeredTextureSequence += 1
    return `texture-${this.registeredTextureSequence}`
  }

  private toDataTextureData(data: BufferSource): ConstructorParameters<typeof DataTexture>[0] {
    if (ArrayBuffer.isView(data)) {
      if (data instanceof DataView) {
        return new Uint8Array(data.buffer, data.byteOffset, data.byteLength)
      }

      return data as ConstructorParameters<typeof DataTexture>[0]
    }

    return new Uint8Array(data)
  }

  private async loadTexture(url: string): Promise<Texture> {
    return this.loadTextureByChannel('color-map', url)
  }

  private async applyTextureByName(
    name: string,
    channel: TextureChannel,
    url: string
  ): Promise<boolean> {
    const object = this.objectManager.findByName(name)

    if (!object) {
      return false
    }

    return this.applyTextureById(object.uuid, channel, url)
  }

  private async applyTextureById(
    objectId: string,
    channel: TextureChannel,
    url: string
  ): Promise<boolean> {
    if (this.disposed) {
      return false
    }

    const object = this.objectManager.findById(objectId)

    if (!object) {
      return false
    }

    const previousOverride = this.overrides.get(objectId)
    const previousOverrideUrl = previousOverride
      ? this.getChannelUrl(previousOverride, channel)
      : null

    if (previousOverrideUrl === url) {
      return true
    }

    const requestKey = this.getRequestKey(objectId, channel)
    const requestVersion = (this.requestVersions.get(requestKey) ?? 0) + 1
    this.requestVersions.set(requestKey, requestVersion)
    const texture =
      channel === 'color-map'
        ? await this.loadTexture(url)
        : await this.loadTextureByChannel(channel, url)

    if (this.disposed || this.requestVersions.get(requestKey) !== requestVersion) {
      this.assetCacheManager.release('texture', this.getTextureCacheKey(channel, url))
      return false
    }

    const applied = this.materialManager.applyScopedTextureById(
      'texture:manual',
      objectId,
      channel,
      texture
    )

    if (!applied) {
      this.assetCacheManager.release('texture', this.getTextureCacheKey(channel, url))
      return false
    }

    if (previousOverrideUrl) {
      this.assetCacheManager.release(
        'texture',
        this.getTextureCacheKey(channel, previousOverrideUrl)
      )
    }

    const nextRecord = this.setChannelUrl(
      previousOverride ?? {
        objectId,
        name: object.name.length > 0 ? object.name : null,
        colorMapUrl: null,
        normalMapUrl: null,
        roughnessMapUrl: null,
        metalnessMapUrl: null,
      },
      channel,
      url
    )

    nextRecord.name = object.name.length > 0 ? object.name : null
    this.overrides.set(objectId, nextRecord)
    return true
  }

  private async loadTextureByChannel(
    channel: TextureChannel,
    url: string
  ): Promise<Texture> {
    const cacheUrl = this.getTextureCacheKey(channel, url)

    return this.assetCacheManager.acquire(
      'texture',
      cacheUrl,
      async () => {
        try {
          const texture = await this.loader.loadAsync(url)
          if (channel === 'color-map') {
            texture.colorSpace = SRGBColorSpace
          }
          markSharedResource(texture)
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

  private getTextureCacheKey(channel: TextureChannel, url: string): string {
    return `${channel}:${url}`
  }

  private getRequestKey(objectId: string, channel: TextureChannel): string {
    return `${objectId}:${channel}`
  }

  private getChannelUrl(
    overrideRecord: TextureOverrideRecord,
    channel: TextureChannel
  ): string | null {
    switch (channel) {
      case 'normal-map':
        return overrideRecord.normalMapUrl
      case 'roughness-map':
        return overrideRecord.roughnessMapUrl
      case 'metalness-map':
        return overrideRecord.metalnessMapUrl
      case 'color-map':
      default:
        return overrideRecord.colorMapUrl
    }
  }

  private setChannelUrl(
    overrideRecord: TextureOverrideRecord,
    channel: TextureChannel,
    url: string | null
  ): TextureOverrideRecord {
    switch (channel) {
      case 'normal-map':
        return {
          ...overrideRecord,
          normalMapUrl: url,
        }
      case 'roughness-map':
        return {
          ...overrideRecord,
          roughnessMapUrl: url,
        }
      case 'metalness-map':
        return {
          ...overrideRecord,
          metalnessMapUrl: url,
        }
      case 'color-map':
      default:
        return {
          ...overrideRecord,
          colorMapUrl: url,
        }
    }
  }

  private releaseOverrideRecord(overrideRecord?: TextureOverrideRecord): void {
    if (!overrideRecord) {
      return
    }

    this.toTextureChannelEntries(overrideRecord).forEach(([channel, url]) => {
      if (!url) {
        return
      }

      this.assetCacheManager.release('texture', this.getTextureCacheKey(channel, url))
    })
  }

  private hasNoTextureChannels(overrideRecord: TextureOverrideRecord): boolean {
    return this.toTextureChannelEntries(overrideRecord).every(([, url]) => url === null)
  }

  private toTextureChannelEntries(
    overrideRecord: TextureOverrideRecord
  ): Array<[TextureChannel, string | null]> {
    return [
      ['color-map', overrideRecord.colorMapUrl],
      ['normal-map', overrideRecord.normalMapUrl],
      ['roughness-map', overrideRecord.roughnessMapUrl],
      ['metalness-map', overrideRecord.metalnessMapUrl],
    ]
  }

  private invalidateChannelRequest(objectId: string, channel: TextureChannel): void {
    const requestKey = this.getRequestKey(objectId, channel)
    this.requestVersions.set(requestKey, (this.requestVersions.get(requestKey) ?? 0) + 1)
  }

  private invalidateObjectRequests(objectId: string): void {
    const channels: TextureChannel[] = [
      'color-map',
      'normal-map',
      'roughness-map',
      'metalness-map',
    ]

    channels.forEach((channel) => {
      this.invalidateChannelRequest(objectId, channel)
    })
  }
}
