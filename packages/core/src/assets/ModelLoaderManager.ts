import {
  AnimationClip,
  BufferGeometry,
  LoadingManager,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  type Material,
  type Texture,
} from 'three'
import { ThreeMFLoader } from 'three/addons/loaders/3MFLoader.js'
import { ColladaLoader } from 'three/addons/loaders/ColladaLoader.js'
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js'
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js'
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js'
import { PLYLoader } from 'three/addons/loaders/PLYLoader.js'
import { STLLoader } from 'three/addons/loaders/STLLoader.js'
import { VTKLoader } from 'three/addons/loaders/VTKLoader.js'
import { clone as cloneSkeleton } from 'three/addons/utils/SkeletonUtils.js'
import { CEREBRO_ANIMATION_CLIPS_KEY } from '../animation/types'
import { markSharedObjectResources } from './shared-resource'
import type { AssetCacheManager } from './AssetCacheManager'
import { SUPPORTED_MODEL_EXTENSIONS } from './types'
import type {
  ModelLoadRequestContext,
  SupportedModelExtension,
} from './types'
import type { EngineContext } from '../core/EngineContext'
import {
  CerebroError,
  createCerebroErrorFromPayload,
  normalizeToCerebroErrorPayload,
} from '../diagnostics/CerebroError'
import { ASSET_ERROR_CODES } from '../diagnostics/error-codes'

/**
 * 负责根据扩展名选择对应加载器，并统一模型加载诊断语义。
 */
export class ModelLoaderManager {
  private readonly manager = new LoadingManager()

  private gltfLoader: GLTFLoader | null = null
  private dracoLoader: DRACOLoader | null = null
  private ktx2Loader: KTX2Loader | null = null
  private fbxLoader: FBXLoader | null = null
  private objLoader: OBJLoader | null = null
  private stlLoader: STLLoader | null = null
  private plyLoader: PLYLoader | null = null
  private colladaLoader: ColladaLoader | null = null
  private threeMFLoader: ThreeMFLoader | null = null
  private vtkLoader: VTKLoader | null = null

  constructor(
    private readonly context: EngineContext,
    private readonly assetCacheManager: AssetCacheManager
  ) {
    this.manager.onStart = (url, itemsLoaded, itemsTotal) => {
      this.context.eventBus.emit('modelLoadStart', { url, itemsLoaded, itemsTotal })
    }

    this.manager.onProgress = (url, itemsLoaded, itemsTotal) => {
      const progress = (itemsLoaded / itemsTotal) * 100
      this.context.eventBus.emit('modelLoadProgress', {
        url,
        itemsLoaded,
        itemsTotal,
        progress,
      })
    }

    this.manager.onError = (url) => {
      this.context.diagnosticsManager.recordEvent({
        level: 'warn',
        module: 'ModelLoaderManager',
        event: 'resourceLoadError',
        message: 'Underlying loader reported a resource error.',
        phase: 'runtime',
        context: {
          url,
        },
      })
    }
  }

  /**
   * 从远程地址加载模型。
   * 如果未显式传入扩展名，会尝试根据 URL 后缀推断。
   */
  public async loadFromURL(url: string, extension?: string): Promise<Object3D> {
    const ext = extension ?? inferModelExtensionFromUrl(url)

    if (!ext) {
      const error = new CerebroError({
        code: ASSET_ERROR_CODES.UNSUPPORTED_FORMAT,
        level: 'error',
        message: 'Missing model file extension.',
        module: 'ModelLoaderManager',
        phase: 'runtime',
        action: 'loadFromURL',
        context: { url },
      })
      this.context.diagnosticsManager.recordError(error.payload)
      throw error
    }

    return this.loadCachedModel(url, ext, {
      url,
      extension: ext,
    })
  }

  /**
   * 从业务侧提供的本地文件加载模型。
   */
  public async loadFromFile(file: File): Promise<Object3D> {
    const extension = file.name.split('.').pop()?.toLowerCase()
    if (!extension) {
      const error = new CerebroError({
        code: ASSET_ERROR_CODES.UNSUPPORTED_FORMAT,
        level: 'error',
        message: 'No file extension found.',
        module: 'ModelLoaderManager',
        phase: 'runtime',
        action: 'loadFromFile',
        context: { fileName: file.name },
      })
      this.context.diagnosticsManager.recordError(error.payload)
      throw error
    }

    const blobUrl = URL.createObjectURL(file)

    try {
      return await this.loadModel(blobUrl, extension, {
        fileName: file.name,
        extension,
      })
    } finally {
      // 本地文件通过 blob URL 进入 three loader，加载结束后必须主动释放避免长期滞留。
      URL.revokeObjectURL(blobUrl)
    }
  }

  /**
   * 释放内部缓存的各类 loader 实例引用。
   */
  public dispose(): void {
    this.dracoLoader?.dispose()
    this.ktx2Loader?.dispose()
    this.dracoLoader = null
    this.ktx2Loader = null
    this.gltfLoader = null
    this.fbxLoader = null
    this.objLoader = null
    this.stlLoader = null
    this.plyLoader = null
    this.colladaLoader = null
    this.threeMFLoader = null
    this.vtkLoader = null
  }

  /**
   * 释放通过远程 URL 缓存加载得到的模型引用。
   */
  public releaseLoadedModel(model: Object3D): void {
    const cacheUrl = this.getCachedModelUrl(model)

    if (!cacheUrl) {
      return
    }

    this.assetCacheManager.release('model', cacheUrl)
    delete model.userData.__cerebroModelCacheUrl
  }

  private getGLTFLoader(): GLTFLoader {
    if (!this.gltfLoader) {
      this.gltfLoader = this.createGLTFLoaderForRuntime()
      this.dracoLoader = this.createDRACOLoaderForRuntime()
      this.dracoLoader.setDecoderPath(this.context.configManager.dracoPath)
      this.gltfLoader.setDRACOLoader(this.dracoLoader)
      this.configureGLTFKTX2Loader(this.gltfLoader)
      this.configureGLTFMeshoptDecoder(this.gltfLoader)
    }

    return this.gltfLoader
  }

  private configureGLTFKTX2Loader(gltfLoader: GLTFLoader): void {
    const transcoderPath = this.context.configManager.ktx2TranscoderPath

    if (!transcoderPath) {
      return
    }

    const renderer = this.resolveRendererForKTX2()

    if (!renderer) {
      return
    }

    this.ktx2Loader = this.createKTX2LoaderForRuntime()
    this.ktx2Loader.setTranscoderPath(transcoderPath)
    this.ktx2Loader.detectSupport(renderer)
    gltfLoader.setKTX2Loader(this.ktx2Loader)
  }

  private configureGLTFMeshoptDecoder(gltfLoader: GLTFLoader): void {
    const meshoptDecoder = this.context.configManager.meshoptDecoder

    if (!meshoptDecoder) {
      return
    }

    gltfLoader.setMeshoptDecoder(
      meshoptDecoder as Parameters<GLTFLoader['setMeshoptDecoder']>[0]
    )
  }

  private resolveRendererForKTX2(): Parameters<KTX2Loader['detectSupport']>[0] | null {
    return this.context.rendererManager?.nativeInstance ?? null
  }

  private createGLTFLoaderForRuntime(): GLTFLoader {
    return new GLTFLoader(this.manager)
  }

  private createDRACOLoaderForRuntime(): DRACOLoader {
    return new DRACOLoader()
  }

  private createKTX2LoaderForRuntime(): KTX2Loader {
    return new KTX2Loader(this.manager)
  }

  private getFBXLoader(): FBXLoader {
    if (!this.fbxLoader) {
      this.fbxLoader = new FBXLoader(this.manager)
    }

    return this.fbxLoader
  }

  private getOBJLoader(): OBJLoader {
    if (!this.objLoader) {
      this.objLoader = new OBJLoader(this.manager)
    }

    return this.objLoader
  }

  private getSTLLoader(): STLLoader {
    if (!this.stlLoader) {
      this.stlLoader = new STLLoader(this.manager)
    }

    return this.stlLoader
  }

  private getPLYLoader(): PLYLoader {
    if (!this.plyLoader) {
      this.plyLoader = new PLYLoader(this.manager)
    }

    return this.plyLoader
  }

  private getColladaLoader(): ColladaLoader {
    if (!this.colladaLoader) {
      this.colladaLoader = new ColladaLoader(this.manager)
    }

    return this.colladaLoader
  }

  private getThreeMFLoader(): ThreeMFLoader {
    if (!this.threeMFLoader) {
      this.threeMFLoader = new ThreeMFLoader(this.manager)
    }

    return this.threeMFLoader
  }

  private getVTKLoader(): VTKLoader {
    if (!this.vtkLoader) {
      this.vtkLoader = new VTKLoader(this.manager)
    }

    return this.vtkLoader
  }

  private async loadModel(
    url: string,
    extension: string,
    context: ModelLoadRequestContext
  ): Promise<Object3D> {
    this.context.diagnosticsManager.trackResourceLoadStart(url)
    this.context.diagnosticsManager.recordEvent({
      level: 'info',
      module: 'ModelLoaderManager',
      event: 'modelLoadStart',
      message: 'Model load request started.',
      phase: 'runtime',
      context,
    })

    try {
      const model = await this.loadByExtension(url, extension)
      this.context.diagnosticsManager.trackResourceLoadSuccess(url)
      this.context.diagnosticsManager.recordEvent({
        level: 'info',
        module: 'ModelLoaderManager',
        event: 'modelLoadSuccess',
        message: 'Model resource loaded successfully.',
        phase: 'runtime',
        context,
      })
      return model
    } catch (error) {
      // three loader 的底层异常类型并不稳定，这里统一折叠为“加载失败”或“解析失败”两条业务语义。
      const isLoadFailure = this.isLoadFailure(error)
      const normalizedError = normalizeToCerebroErrorPayload(error, {
        code: isLoadFailure
          ? ASSET_ERROR_CODES.LOAD_FAILED
          : ASSET_ERROR_CODES.PARSE_FAILED,
        level: 'error',
        message: isLoadFailure
          ? 'Failed to load model resource.'
          : `Failed to parse model resource: ${extension}`,
        module: 'ModelLoaderManager',
        phase: 'runtime',
        action: isLoadFailure ? 'loadResource' : 'parseModel',
        context,
      })

      this.context.diagnosticsManager.trackResourceLoadFailure(url, normalizedError.code)
      this.context.diagnosticsManager.recordError(normalizedError)
      this.context.eventBus.emit('modelLoadError', {
        url,
        error: normalizedError,
      })
      throw createCerebroErrorFromPayload(normalizedError)
    }
  }

  private async loadCachedModel(
    url: string,
    extension: string,
    context: ModelLoadRequestContext
  ): Promise<Object3D> {
    this.context.diagnosticsManager.trackResourceLoadStart(url)
    this.context.diagnosticsManager.recordEvent({
      level: 'info',
      module: 'ModelLoaderManager',
      event: 'modelLoadStart',
      message: 'Model load request started.',
      phase: 'runtime',
      context,
    })

    try {
      const sourceModel = await this.assetCacheManager.acquire(
        'model',
        url,
        () => this.loadByExtension(url, extension),
        (model) => {
          this.disposeCachedModel(model)
        }
      )
      markSharedObjectResources(sourceModel)
      const clonedModel = this.cloneLoadedModel(sourceModel)

      clonedModel.userData.__cerebroModelCacheUrl = url

      this.context.diagnosticsManager.trackResourceLoadSuccess(url)
      this.context.diagnosticsManager.recordEvent({
        level: 'info',
        module: 'ModelLoaderManager',
        event: 'modelLoadSuccess',
        message: 'Model resource loaded successfully.',
        phase: 'runtime',
        context,
      })

      return clonedModel
    } catch (error) {
      const isLoadFailure = this.isLoadFailure(error)
      const normalizedError = normalizeToCerebroErrorPayload(error, {
        code: isLoadFailure
          ? ASSET_ERROR_CODES.LOAD_FAILED
          : ASSET_ERROR_CODES.PARSE_FAILED,
        level: 'error',
        message: isLoadFailure
          ? 'Failed to load model resource.'
          : `Failed to parse model resource: ${extension}`,
        module: 'ModelLoaderManager',
        phase: 'runtime',
        action: isLoadFailure ? 'loadResource' : 'parseModel',
        context,
      })

      this.context.diagnosticsManager.trackResourceLoadFailure(url, normalizedError.code)
      this.context.diagnosticsManager.recordError(normalizedError)
      this.context.eventBus.emit('modelLoadError', {
        url,
        error: normalizedError,
      })
      throw createCerebroErrorFromPayload(normalizedError)
    }
  }

  private loadByExtension(url: string, extension: string): Promise<Object3D> {
    if (!this.isSupportedModelExtension(extension)) {
      return Promise.reject(
        new CerebroError({
          code: ASSET_ERROR_CODES.UNSUPPORTED_FORMAT,
          level: 'error',
          message: `Unsupported model extension: ${extension}`,
          module: 'ModelLoaderManager',
          phase: 'runtime',
          action: 'loadModel',
          context: { url, extension },
        })
      )
    }

    return new Promise<Object3D>((resolve, reject) => {
      switch (extension) {
        case 'gltf':
        case 'glb':
          this.getGLTFLoader().load(
            url,
            (gltf) => resolve(this.attachAnimationClips(gltf.scene, gltf.animations)),
            undefined,
            reject
          )
          return
        case 'fbx':
          this.getFBXLoader().load(
            url,
            (fbx) =>
              resolve(
                this.attachAnimationClips(
                  fbx,
                  (fbx as Object3D & { animations?: AnimationClip[] }).animations ?? []
                )
              ),
            undefined,
            reject
          )
          return
        case 'obj':
          this.getOBJLoader().load(
            url,
            (obj) => resolve(this.attachAnimationClips(obj, [])),
            undefined,
            reject
          )
          return
        case 'stl':
          this.getSTLLoader().load(
            url,
            (geometry) =>
              resolve(this.attachAnimationClips(this.createGeometryMesh(geometry), [])),
            undefined,
            reject
          )
          return
        case 'ply':
          this.getPLYLoader().load(
            url,
            (geometry) =>
              resolve(this.attachAnimationClips(this.createGeometryMesh(geometry), [])),
            undefined,
            reject
          )
          return
        case 'dae':
          this.getColladaLoader().load(
            url,
            (collada) => {
              const result = this.normalizeColladaResult(collada)
              resolve(this.attachAnimationClips(result.scene, result.animations))
            },
            undefined,
            reject
          )
          return
        case '3mf':
          this.getThreeMFLoader().load(
            url,
            (group) => resolve(this.attachAnimationClips(group, [])),
            undefined,
            reject
          )
          return
        case 'vtk':
          this.getVTKLoader().load(
            url,
            (geometry) =>
              resolve(this.attachAnimationClips(this.createGeometryMesh(geometry), [])),
            undefined,
            reject
          )
          return
      }
    })
  }

  private isSupportedModelExtension(extension: string): extension is SupportedModelExtension {
    return SUPPORTED_MODEL_EXTENSIONS.includes(extension as SupportedModelExtension)
  }

  private isLoadFailure(error: unknown): boolean {
    if (error instanceof CerebroError) {
      return error.payload.code === ASSET_ERROR_CODES.LOAD_FAILED
    }

    if (typeof ProgressEvent !== 'undefined' && error instanceof ProgressEvent) {
      return true
    }

    if (typeof ErrorEvent !== 'undefined' && error instanceof ErrorEvent) {
      return true
    }

    if (error instanceof Event) {
      return error.type === 'error'
    }

    if (error instanceof Error) {
      return /failed to fetch|network|load|loading|404|not found|response|status/i.test(
        error.message
      )
    }

    return false
  }

  private createGeometryMesh(geometry: BufferGeometry): Mesh {
    return new Mesh(geometry, new MeshStandardMaterial({ color: 0x888888 }))
  }

  private normalizeColladaResult(collada: unknown): {
    scene: Object3D
    animations: AnimationClip[]
  } {
    const result = collada as {
      scene?: Object3D | null
      animations?: AnimationClip[]
    } | null

    if (!result?.scene) {
      throw new CerebroError({
        code: ASSET_ERROR_CODES.PARSE_FAILED,
        level: 'error',
        message: 'Failed to parse collada scene.',
        module: 'ModelLoaderManager',
        phase: 'runtime',
        action: 'parseModel',
      })
    }

    return {
      scene: result.scene,
      animations: Array.isArray(result.animations) ? result.animations : [],
    }
  }

  private cloneLoadedModel(model: Object3D): Object3D {
    const clonedModel = cloneSkeleton(model)
    const clips = this.getAnimationClips(model)

    if (clips.length > 0) {
      clonedModel.userData[CEREBRO_ANIMATION_CLIPS_KEY] = [...clips]
    }

    return clonedModel
  }

  private getCachedModelUrl(model: Object3D): string | null {
    const cacheUrl = model.userData.__cerebroModelCacheUrl

    return typeof cacheUrl === 'string' ? cacheUrl : null
  }

  private disposeCachedModel(model: Object3D): void {
    const disposedGeometries = new Set<{ dispose(): void }>()
    const disposedMaterials = new Set<Material>()
    const disposedTextures = new Set<Texture>()

    model.traverse((node) => {
      const geometry = (node as Object3D & { geometry?: { dispose(): void } }).geometry

      if (geometry && !disposedGeometries.has(geometry)) {
        geometry.dispose()
        disposedGeometries.add(geometry)
      }

      const material = (node as Object3D & { material?: Material | Material[] }).material

      if (!material) {
        return
      }

      const materials = Array.isArray(material) ? material : [material]
      materials.forEach((item) => {
        if (disposedMaterials.has(item)) {
          return
        }

        Object.values(item).forEach((value) => {
          if (
            typeof value === 'object' &&
            value !== null &&
            'isTexture' in value &&
            value.isTexture === true &&
            !disposedTextures.has(value as Texture)
          ) {
            ;(value as Texture).dispose()
            disposedTextures.add(value as Texture)
          }
        })

        item.dispose()
        disposedMaterials.add(item)
      })
    })
  }

  private attachAnimationClips<TModel extends Object3D>(
    model: TModel,
    clips: AnimationClip[]
  ): TModel {
    if (clips.length > 0) {
      model.userData[CEREBRO_ANIMATION_CLIPS_KEY] = [...clips]
    } else {
      delete model.userData[CEREBRO_ANIMATION_CLIPS_KEY]
    }

    return model
  }

  private getAnimationClips(model: Object3D): AnimationClip[] {
    const clips = model.userData[CEREBRO_ANIMATION_CLIPS_KEY]

    if (!Array.isArray(clips)) {
      return []
    }

    return clips.filter((clip): clip is AnimationClip => clip instanceof AnimationClip)
  }
}

function inferModelExtensionFromUrl(url: string): string | undefined {
  const sanitizedUrl = url.split(/[?#]/, 1)[0]

  if (!sanitizedUrl) {
    return undefined
  }

  return sanitizedUrl.split('.').pop()?.toLowerCase()
}
