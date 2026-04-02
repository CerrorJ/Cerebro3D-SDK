import {
  LoadingManager,
  Mesh,
  MeshStandardMaterial,
  Object3D,
} from 'three'
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js'
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js'
import { STLLoader } from 'three/addons/loaders/STLLoader.js'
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
  private fbxLoader: FBXLoader | null = null
  private objLoader: OBJLoader | null = null
  private stlLoader: STLLoader | null = null

  constructor(private readonly context: EngineContext) {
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
    const ext = extension ?? url.split('.').pop()?.toLowerCase()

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

    return this.loadModel(url, ext, {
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
    this.gltfLoader = null
    this.fbxLoader = null
    this.objLoader = null
    this.stlLoader = null
  }

  private getGLTFLoader(): GLTFLoader {
    if (!this.gltfLoader) {
      this.gltfLoader = new GLTFLoader(this.manager)
      const dracoLoader = new DRACOLoader()
      dracoLoader.setDecoderPath(this.context.configManager.dracoPath)
      this.gltfLoader.setDRACOLoader(dracoLoader)
    }

    return this.gltfLoader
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

  private loadByExtension(url: string, extension: string): Promise<Object3D> {
    return new Promise<Object3D>((resolve, reject) => {
      switch (extension as SupportedModelExtension) {
        case 'gltf':
        case 'glb':
          this.getGLTFLoader().load(url, (gltf) => resolve(gltf.scene), undefined, reject)
          return
        case 'fbx':
          this.getFBXLoader().load(url, (fbx) => resolve(fbx), undefined, reject)
          return
        case 'obj':
          this.getOBJLoader().load(url, (obj) => resolve(obj), undefined, reject)
          return
        case 'stl':
          this.getSTLLoader().load(
            url,
            (geometry) => {
              const mesh = new Mesh(
                geometry,
                new MeshStandardMaterial({ color: 0x888888 })
              )
              resolve(mesh)
            },
            undefined,
            reject
          )
          return
        default:
          reject(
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
    })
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
}
