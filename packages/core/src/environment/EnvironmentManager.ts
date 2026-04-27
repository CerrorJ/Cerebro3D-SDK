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
  type WebGLRenderer,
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
import type { RenderBackendState, RenderFeatureSupportState } from '../render/types'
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
  private readonly featureEnabled: boolean

  private backgroundColor: string | null = null
  private backgroundMapUrl: string | null = null
  private environmentMapUrl: string | null = null
  private backgroundIntensity = 1
  private environmentIntensity = 1
  private backgroundRotationDegrees = 0
  private environmentRotationDegrees = 0
  private usesPmrem = false
  private pmremGenerator: PMREMGeneratorLike | null = null
  private disposed = false
  private backgroundRequestVersion = 0
  private environmentRequestVersion = 0
  private lastDegradationSignature: string | null = null

  constructor(
    private readonly context: EngineContext,
    private readonly sceneManager: SceneManager,
    private readonly assetCacheManager: AssetCacheManager,
    private readonly rendererManager: RendererManager,
    options: EnvironmentManagerOptions = {}
  ) {
    this.featureEnabled =
      options.featureEnabled ?? this.context.configManager.isFeatureEnabled('environment')
    this.textureLoader = options.textureLoader ?? new TextureLoader()
    this.hdrLoader =
      options.hdrLoader ?? new HDRLoader().setDataType(HalfFloatType)
    this.createPmremGenerator =
      options.createPmremGenerator ??
      ((renderer) => new PMREMGenerator(renderer))
  }

  public init(): void {
    this.disposed = false
    if (!this.isFeatureEnabled()) {
      this.pmremGenerator?.dispose()
      this.pmremGenerator = null
      this.clearEnvironmentState()
      this.clearBackgroundState()
      const support = this.getSupportState()

      if (support.reason) {
        this.context.diagnosticsManager.recordEvent({
          level: 'info',
          module: 'EnvironmentManager',
          event: 'environmentFeatureDisabled',
          message: support.reason,
          phase: 'init',
          context: {
            backend: support.activeBackend,
            supportMode: support.mode,
          },
        })
        this.context.diagnosticsManager.recordDegradation({
          module: 'EnvironmentManager',
          target: 'environment',
          kind: 'feature-disabled',
          backend: support.activeBackend,
          reason: support.reason,
          phase: 'init',
          context: {
            backend: support.activeBackend,
            supportMode: support.mode,
          },
        })
      }

      return
    }
    const webglRenderer = this.resolveWebGLRenderer()
    if (webglRenderer) {
      this.pmremGenerator = this.createPmremGenerator(webglRenderer)
      this.pmremGenerator.compileEquirectangularShader()
    } else {
      this.pmremGenerator = null
    }
    const support = this.getSupportState()
    if (support.mode === 'degraded' && support.reason) {
      this.context.diagnosticsManager.recordEvent({
        level: 'info',
        module: 'EnvironmentManager',
        event: 'environmentCapabilityDegraded',
        message: support.reason,
        phase: 'init',
        context: {
          backend: support.activeBackend,
          supportMode: support.mode,
        },
      })
      this.context.diagnosticsManager.recordDegradation({
        module: 'EnvironmentManager',
        target: 'environment',
        kind: 'degraded',
        backend: support.activeBackend,
        reason: support.reason,
        phase: 'init',
        context: {
          backend: support.activeBackend,
          supportMode: support.mode,
        },
      })
    }
    this.syncSceneEnvironmentTuning()
    this.setBackgroundColor(this.context.configManager.renderer.clearColor)
  }

  public dispose(): void {
    this.disposed = true
    this.backgroundRequestVersion += 1
    this.environmentRequestVersion += 1
    this.clearEnvironmentState()
    this.clearBackgroundState()
    this.pmremGenerator?.dispose()
    this.pmremGenerator = null
  }

  public setBackgroundColor(color: ColorRepresentation): void {
    if (!this.isFeatureEnabled()) {
      this.recordRuntimeEnvironmentSupport('setBackgroundColor', {
        color: normalizeColorRepresentation(color),
      })
      return
    }

    const nextColor = new Color(color)

    this.backgroundRequestVersion += 1
    this.releaseBackgroundMap()
    this.sceneManager.sceneGraph.background = nextColor
    this.backgroundColor = `#${nextColor.getHexString()}`
  }

  public clearBackground(): void {
    if (!this.isFeatureEnabled()) {
      this.recordRuntimeEnvironmentSupport('clearBackground')
      return
    }

    this.clearBackgroundState()
  }

  public async setBackgroundMapFromURL(url: string): Promise<void> {
    if (this.disposed || !this.isFeatureEnabled()) {
      if (!this.isFeatureEnabled()) {
        this.recordRuntimeEnvironmentSupport('setBackgroundMapFromURL', {
          url,
        })
      }
      return
    }

    if (this.backgroundMapUrl === url) {
      return
    }

    const requestVersion = ++this.backgroundRequestVersion
    const resource = await this.loadEnvironmentResource(url)

    if (this.disposed || requestVersion !== this.backgroundRequestVersion) {
      this.assetCacheManager.release('environment', url)
      return
    }

    const previousBackgroundMapUrl = this.backgroundMapUrl

    this.sceneManager.sceneGraph.background = resource.backgroundTexture
    this.backgroundMapUrl = url
    this.backgroundColor = null
    this.syncSceneBackgroundTuning()

    if (previousBackgroundMapUrl && previousBackgroundMapUrl !== url) {
      this.assetCacheManager.release('environment', previousBackgroundMapUrl)
    }
  }

  public async setEnvironmentMapFromURL(url: string): Promise<void> {
    if (this.disposed || !this.isFeatureEnabled()) {
      if (!this.isFeatureEnabled()) {
        this.recordRuntimeEnvironmentSupport('setEnvironmentMapFromURL', {
          url,
        })
      }
      return
    }

    if (this.environmentMapUrl === url) {
      return
    }

    const requestVersion = ++this.environmentRequestVersion
    const resource = await this.loadEnvironmentResource(url)

    if (this.disposed || requestVersion !== this.environmentRequestVersion) {
      this.assetCacheManager.release('environment', url)
      return
    }

    const previousEnvironmentMapUrl = this.environmentMapUrl

    this.sceneManager.sceneGraph.environment = resource.environmentTexture
    this.environmentMapUrl = url
    this.usesPmrem = resource.usesPmrem
    this.syncSceneEnvironmentTuning()
    this.recordRuntimeEnvironmentSupport('setEnvironmentMapFromURL', {
      url,
      usesPmrem: resource.usesPmrem,
    })

    if (previousEnvironmentMapUrl && previousEnvironmentMapUrl !== url) {
      this.assetCacheManager.release('environment', previousEnvironmentMapUrl)
    }
  }

  public clearEnvironment(): void {
    if (!this.isFeatureEnabled()) {
      this.recordRuntimeEnvironmentSupport('clearEnvironment')
      return
    }

    this.clearEnvironmentState()
  }

  public setBackgroundIntensity(intensity: number): void {
    if (!this.isFeatureEnabled()) {
      this.recordRuntimeEnvironmentSupport('setBackgroundIntensity', {
        intensity,
      })
      return
    }

    this.backgroundIntensity = clampIntensity(intensity)
    this.syncSceneBackgroundTuning()
  }

  public setEnvironmentIntensity(intensity: number): void {
    if (!this.isFeatureEnabled()) {
      this.recordRuntimeEnvironmentSupport('setEnvironmentIntensity', {
        intensity,
      })
      return
    }

    this.environmentIntensity = clampIntensity(intensity)
    this.syncSceneEnvironmentTuning()
  }

  public setBackgroundRotationDegrees(rotationDegrees: number): void {
    if (!this.isFeatureEnabled()) {
      this.recordRuntimeEnvironmentSupport('setBackgroundRotationDegrees', {
        rotationDegrees,
      })
      return
    }

    this.backgroundRotationDegrees = sanitizeDegrees(rotationDegrees)
    this.syncSceneBackgroundTuning()
  }

  public setEnvironmentRotationDegrees(rotationDegrees: number): void {
    if (!this.isFeatureEnabled()) {
      this.recordRuntimeEnvironmentSupport('setEnvironmentRotationDegrees', {
        rotationDegrees,
      })
      return
    }

    this.environmentRotationDegrees = sanitizeDegrees(rotationDegrees)
    this.syncSceneEnvironmentTuning()
  }

  private clearBackgroundState(): void {
    this.backgroundRequestVersion += 1
    this.releaseBackgroundMap()
    this.sceneManager.sceneGraph.background = null
    this.backgroundColor = null
  }

  private clearEnvironmentState(): void {
    this.environmentRequestVersion += 1
    this.releaseEnvironmentMap()
    this.sceneManager.sceneGraph.environment = null
    this.usesPmrem = false
  }

  public get state(): Readonly<EnvironmentState> {
    return {
      backgroundColor: this.backgroundColor,
      backgroundMapUrl: this.backgroundMapUrl,
      environmentMapUrl: this.environmentMapUrl,
      backgroundIntensity: this.backgroundIntensity,
      environmentIntensity: this.environmentIntensity,
      backgroundRotationDegrees: this.backgroundRotationDegrees,
      environmentRotationDegrees: this.environmentRotationDegrees,
      support: this.getSupportState(),
      pmremSupported: this.pmremGenerator !== null,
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

  private getSupportState(): RenderFeatureSupportState {
    const activeBackend = this.getActiveBackendState()
    if (!this.isFeatureEnabled()) {
      return {
        activeBackend,
        mode: 'unsupported',
        reason: 'EnvironmentManager is disabled by config.features.environment.enabled.',
      }
    }
    if (activeBackend === 'webgl') {
      return {
        activeBackend,
        mode: 'native',
        reason: null,
      }
    }
    return {
      activeBackend,
      mode: 'degraded',
      reason:
        activeBackend === 'webgpu'
          ? 'EnvironmentManager falls back to direct equirectangular environment textures on the WebGPU backend because PMREM generation is not available in the current phase.'
          : 'EnvironmentManager is running without a resolved WebGL backend, so PMREM preprocessing is unavailable and environment textures stay on the direct texture path.',
    }
  }

  private recordRuntimeEnvironmentSupport(
    action: string,
    context?: Record<string, unknown>
  ): void {
    const support = this.getSupportState()

    if (support.mode === 'native' || !support.reason) {
      return
    }

    if (!this.shouldRecordRuntimeEnvironmentSupport(action, support, context)) {
      return
    }

    const kind: 'feature-disabled' | 'degraded' =
      support.mode === 'unsupported' ? 'feature-disabled' : 'degraded'
    const signature = `runtime:${kind}:${action}:${support.activeBackend}:${support.reason}:${JSON.stringify(context ?? {})}`

    if (this.lastDegradationSignature === signature) {
      return
    }

    this.lastDegradationSignature = signature
    this.context.diagnosticsManager.recordEvent({
      level: 'info',
      module: 'EnvironmentManager',
      event:
        kind === 'feature-disabled'
          ? 'environmentFeatureDisabled'
          : 'environmentRuntimeDegraded',
      message: support.reason,
      phase: 'runtime',
      context: {
        action,
        backend: support.activeBackend,
        supportMode: support.mode,
        ...context,
      },
    })
    this.context.diagnosticsManager.recordDegradation({
      module: 'EnvironmentManager',
      target: 'environment',
      kind,
      backend: support.activeBackend,
      reason: support.reason,
      phase: 'runtime',
      context: {
        action,
        backend: support.activeBackend,
        supportMode: support.mode,
        ...context,
      },
    })
  }

  private shouldRecordRuntimeEnvironmentSupport(
    action: string,
    support: RenderFeatureSupportState,
    context?: Record<string, unknown>
  ): boolean {
    if (support.mode === 'unsupported') {
      return true
    }

    if (support.mode !== 'degraded') {
      return false
    }

    return (
      action === 'setEnvironmentMapFromURL' &&
      context?.usesPmrem === false
    )
  }

  private isFeatureEnabled(): boolean {
    return this.featureEnabled
  }

  private getActiveBackendState(): RenderBackendState {
    try {
      const backendKind = (this.rendererManager as RendererManager & {
        backendKind?: RenderBackendState
      }).backendKind
      if (backendKind) {
        return backendKind
      }
    } catch {
      // Ignore unresolved backend getters in tests and fall back to instance-based inference.
    }
    try {
      if (typeof this.rendererManager.getWebGLRenderer === 'function') {
        return this.rendererManager.getWebGLRenderer() ? 'webgl' : 'unknown'
      }
    } catch {
      // Ignore and continue to the instance-based inference path.
    }
    return (this.rendererManager as RendererManager & {
      instance?: WebGLRenderer
    }).instance
      ? 'webgl'
      : 'unknown'
  }
  private resolveWebGLRenderer(): WebGLRenderer | null {
    if (this.getActiveBackendState() !== 'webgl') {
      return null
    }
    if (typeof this.rendererManager.getWebGLRenderer === 'function') {
      return this.rendererManager.getWebGLRenderer()
    }
    return (this.rendererManager as RendererManager & {
      instance?: WebGLRenderer
    }).instance ?? null
  }

  private syncSceneBackgroundTuning(): void {
    const sceneGraph = this.sceneManager.sceneGraph as SceneEnvironmentControls

    sceneGraph.backgroundIntensity = this.backgroundIntensity
    sceneGraph.backgroundRotation?.set(0, degreesToRadians(this.backgroundRotationDegrees), 0)
  }

  private syncSceneEnvironmentTuning(): void {
    const sceneGraph = this.sceneManager.sceneGraph as SceneEnvironmentControls

    sceneGraph.environmentIntensity = this.environmentIntensity
    sceneGraph.environmentRotation?.set(0, degreesToRadians(this.environmentRotationDegrees), 0)
    this.syncSceneBackgroundTuning()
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

type PMREMFactory = (renderer: WebGLRenderer) => PMREMGeneratorLike

interface EnvironmentManagerOptions {
  featureEnabled?: boolean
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

interface SceneEnvironmentControls {
  backgroundIntensity?: number
  environmentIntensity?: number
  backgroundRotation?: {
    set(x: number, y: number, z: number): void
  }
  environmentRotation?: {
    set(x: number, y: number, z: number): void
  }
}

function isHDRTextureUrl(url: string): boolean {
  return /\.hdr(?:$|\?)/i.test(url)
}

function clampIntensity(value: number): number {
  if (!Number.isFinite(value)) {
    return 1
  }

  return Math.min(5, Math.max(0, value))
}

function sanitizeDegrees(value: number): number {
  if (!Number.isFinite(value)) {
    return 0
  }

  return value
}

function degreesToRadians(value: number): number {
  return (value * Math.PI) / 180
}

function normalizeColorRepresentation(color: ColorRepresentation): string | number {
  return typeof color === 'string' || typeof color === 'number' ? color : String(color)
}

