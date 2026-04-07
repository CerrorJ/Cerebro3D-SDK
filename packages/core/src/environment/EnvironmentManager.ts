import {
  Color,
  EquirectangularReflectionMapping,
  HalfFloatType,
  PMREMGenerator,
  SRGBColorSpace,
  TextureLoader,
  type ColorRepresentation,
  type Texture,
  type WebGLRenderTarget,
} from 'three'
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js'
import type { AssetCacheManager } from '../assets/AssetCacheManager'
import type { EngineContext } from '../core/EngineContext'
import {
  createCerebroErrorFromPayload,
  normalizeToCerebroErrorPayload,
} from '../diagnostics/CerebroError'
import { ENVIRONMENT_ERROR_CODES } from '../diagnostics/error-codes'
import type { RendererManager } from '../render/RendererManager'
import { SceneManager } from '../scene/SceneManager'
import type { EnvironmentState } from './types'

/**
 * 管理场景环境入口。
 * 当前阶段支持 background / environment 分离、HDRI 接入与 PMREM 预过滤。
 */
export class EnvironmentManager {
  private readonly textureLoader: EnvironmentTextureLoader
  private readonly hdrLoader: EnvironmentTextureLoader
  private readonly createPmremGenerator: PMREMFactory

  private backgroundColor: string | null = null
  private backgroundMapUrl: string | null = null
  private environmentMapUrl: string | null = null
  private usesPmrem = false
  private pmremGenerator: PMREMGeneratorLike | null = null

  constructor(
    private readonly context: EngineContext,
    private readonly sceneManager: SceneManager,
    private readonly assetCacheManager: AssetCacheManager,
    private readonly rendererManager: RendererManager,
    options: EnvironmentManagerOptions = {}
  ) {
    this.textureLoader = options.textureLoader ?? new TextureLoader()
    this.hdrLoader =
      options.hdrLoader ?? new HDRLoader().setDataType(HalfFloatType)
    this.createPmremGenerator =
      options.createPmremGenerator ??
      ((renderer) => new PMREMGenerator(renderer))
  }

  public init(): void {
    this.pmremGenerator = this.createPmremGenerator(this.rendererManager.instance)
    this.pmremGenerator.compileEquirectangularShader()
    this.setBackgroundColor(this.context.configManager.renderer.clearColor)
  }

  public dispose(): void {
    this.clearEnvironment()
    this.clearBackground()
    this.pmremGenerator?.dispose()
    this.pmremGenerator = null
  }

  public setBackgroundColor(color: ColorRepresentation): void {
    const nextColor = new Color(color)

    this.releaseBackgroundMap()
    this.sceneManager.sceneGraph.background = nextColor
    this.backgroundColor = `#${nextColor.getHexString()}`
  }

  public clearBackground(): void {
    this.releaseBackgroundMap()
    this.sceneManager.sceneGraph.background = null
    this.backgroundColor = null
  }

  public async setBackgroundMapFromURL(url: string): Promise<void> {
    if (this.backgroundMapUrl === url) {
      return
    }

    const resource = await this.loadEnvironmentResource(url)
    const previousBackgroundMapUrl = this.backgroundMapUrl

    this.sceneManager.sceneGraph.background = resource.backgroundTexture
    this.backgroundMapUrl = url
    this.backgroundColor = null

    if (previousBackgroundMapUrl && previousBackgroundMapUrl !== url) {
      this.assetCacheManager.release('environment', previousBackgroundMapUrl)
    }
  }

  public async setEnvironmentMapFromURL(url: string): Promise<void> {
    if (this.environmentMapUrl === url) {
      return
    }

    const resource = await this.loadEnvironmentResource(url)
    const previousEnvironmentMapUrl = this.environmentMapUrl

    this.sceneManager.sceneGraph.environment = resource.environmentTexture
    this.environmentMapUrl = url
    this.usesPmrem = resource.usesPmrem

    if (previousEnvironmentMapUrl && previousEnvironmentMapUrl !== url) {
      this.assetCacheManager.release('environment', previousEnvironmentMapUrl)
    }
  }

  public clearEnvironment(): void {
    this.releaseEnvironmentMap()
    this.sceneManager.sceneGraph.environment = null
    this.usesPmrem = false
  }

  public get state(): Readonly<EnvironmentState> {
    return {
      backgroundColor: this.backgroundColor,
      backgroundMapUrl: this.backgroundMapUrl,
      environmentMapUrl: this.environmentMapUrl,
      usesPmrem: this.usesPmrem,
      cachedEnvironmentCount: this.assetCacheManager.getState().environmentEntryCount,
    }
  }

  private async loadEnvironmentResource(
    url: string
  ): Promise<LoadedEnvironmentResource> {
    return this.assetCacheManager.acquire(
      'environment',
      url,
      async () => {
        this.context.diagnosticsManager.trackResourceLoadStart(url)
        let sourceTexture: Texture | null = null

        try {
          sourceTexture = await this.loadSourceTexture(url)
          sourceTexture.mapping = EquirectangularReflectionMapping

          const pmremResult = this.createPmremEnvironment(sourceTexture, url)

          this.context.diagnosticsManager.trackResourceLoadSuccess(url)

          return {
            backgroundTexture: sourceTexture,
            environmentTexture: pmremResult.texture,
            renderTarget: pmremResult.renderTarget,
            usesPmrem: pmremResult.usesPmrem,
          }
        } catch (error) {
          const normalizedError = normalizeToCerebroErrorPayload(error, {
            code: ENVIRONMENT_ERROR_CODES.LOAD_FAILED,
            level: 'error',
            message: 'Failed to load environment resource.',
            module: 'EnvironmentManager',
            phase: 'runtime',
            action: 'loadEnvironmentResource',
            context: {
              url,
            },
          })

          sourceTexture?.dispose()
          this.context.diagnosticsManager.trackResourceLoadFailure(url, normalizedError.code)
          this.context.diagnosticsManager.recordError(normalizedError)
          throw createCerebroErrorFromPayload(normalizedError)
        }
      },
      (resource) => {
        resource.backgroundTexture.dispose()
        resource.renderTarget?.dispose()

        if (!resource.renderTarget && resource.environmentTexture !== resource.backgroundTexture) {
          resource.environmentTexture.dispose()
        }
      }
    )
  }

  private async loadSourceTexture(url: string): Promise<Texture> {
    if (isHDRTextureUrl(url)) {
      return this.hdrLoader.loadAsync(url)
    }

    const texture = await this.textureLoader.loadAsync(url)
    texture.colorSpace = SRGBColorSpace
    return texture
  }

  private createPmremEnvironment(
    sourceTexture: Texture,
    url: string
  ): {
    texture: Texture
    renderTarget: WebGLRenderTarget<Texture> | null
    usesPmrem: boolean
  } {
    if (!this.pmremGenerator) {
      return {
        texture: sourceTexture,
        renderTarget: null,
        usesPmrem: false,
      }
    }

    try {
      const renderTarget = this.pmremGenerator.fromEquirectangular(sourceTexture)

      return {
        texture: renderTarget.texture,
        renderTarget,
        usesPmrem: true,
      }
    } catch (error) {
      throw createCerebroErrorFromPayload(
        normalizeToCerebroErrorPayload(error, {
          code: ENVIRONMENT_ERROR_CODES.PMREM_FAILED,
          level: 'error',
          message: 'Failed to generate PMREM environment texture.',
          module: 'EnvironmentManager',
          phase: 'runtime',
          action: 'createPmremEnvironment',
          context: {
            url,
          },
        })
      )
    }
  }

  private releaseBackgroundMap(): void {
    if (!this.backgroundMapUrl) {
      return
    }

    this.assetCacheManager.release('environment', this.backgroundMapUrl)
    this.backgroundMapUrl = null
  }

  private releaseEnvironmentMap(): void {
    if (!this.environmentMapUrl) {
      return
    }

    this.assetCacheManager.release('environment', this.environmentMapUrl)
    this.environmentMapUrl = null
  }
}

interface EnvironmentTextureLoader {
  loadAsync(url: string): Promise<Texture>
}

interface PMREMGeneratorLike {
  compileEquirectangularShader(): void
  fromEquirectangular(texture: Texture): WebGLRenderTarget<Texture>
  dispose(): void
}

type PMREMFactory = (renderer: RendererManager['instance']) => PMREMGeneratorLike

interface EnvironmentManagerOptions {
  textureLoader?: EnvironmentTextureLoader
  hdrLoader?: EnvironmentTextureLoader
  createPmremGenerator?: PMREMFactory
}

interface LoadedEnvironmentResource {
  backgroundTexture: Texture
  environmentTexture: Texture
  renderTarget: WebGLRenderTarget<Texture> | null
  usesPmrem: boolean
}

function isHDRTextureUrl(url: string): boolean {
  return /\.hdr(?:$|\?)/i.test(url)
}
