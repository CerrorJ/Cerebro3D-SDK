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
import { ConfigManager } from '../config/ConfigManager'
import {
  CerebroError,
  createCerebroErrorFromPayload,
  normalizeToCerebroErrorPayload,
} from '../diagnostics/CerebroError'
import { ASSET_ERROR_CODES } from '../diagnostics/error-codes'
import type { DiagnosticsManager } from '../diagnostics/DiagnosticsManager'
import { EventBus } from '../events/EventBus'

export class ModelLoaderManager {
  private readonly manager = new LoadingManager()

  private gltfLoader: GLTFLoader | null = null
  private fbxLoader: FBXLoader | null = null
  private objLoader: OBJLoader | null = null
  private stlLoader: STLLoader | null = null

  constructor(
    private readonly configManager: ConfigManager,
    private readonly eventBus: EventBus,
    private readonly diagnosticsManager: DiagnosticsManager
  ) {
    this.manager.onStart = (url, itemsLoaded, itemsTotal) => {
      this.eventBus.emit('modelLoadStart', { url, itemsLoaded, itemsTotal })
    }

    this.manager.onProgress = (url, itemsLoaded, itemsTotal) => {
      const progress = (itemsLoaded / itemsTotal) * 100
      this.eventBus.emit('modelLoadProgress', {
        url,
        itemsLoaded,
        itemsTotal,
        progress,
      })
    }

    this.manager.onError = (url) => {
      this.eventBus.emit('modelLoadError', { url })
      this.diagnosticsManager.recordError({
        code: ASSET_ERROR_CODES.LOAD_FAILED,
        level: 'error',
        message: `Failed to load resource: ${url}`,
        module: 'ModelLoaderManager',
        phase: 'runtime',
        action: 'loadResource',
        context: { url },
      })
    }
  }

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
      this.diagnosticsManager.recordError(error.payload)
      throw error
    }

    return this.loadModel(url, ext, {
      url,
      extension: ext,
    })
  }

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
      this.diagnosticsManager.recordError(error.payload)
      throw error
    }

    const blobUrl = URL.createObjectURL(file)

    try {
      return await this.loadModel(blobUrl, extension, {
        fileName: file.name,
        extension,
      })
    } finally {
      URL.revokeObjectURL(blobUrl)
    }
  }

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
      dracoLoader.setDecoderPath(this.configManager.config.dracoPath)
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
    context: Record<string, unknown>
  ): Promise<Object3D> {
    try {
      return await this.loadByExtension(url, extension)
    } catch (error) {
      const normalizedError = normalizeToCerebroErrorPayload(error, {
        code: ASSET_ERROR_CODES.PARSE_FAILED,
        level: 'error',
        message: `Failed to load model resource: ${extension}`,
        module: 'ModelLoaderManager',
        phase: 'runtime',
        action: 'loadModel',
        context,
      })

      this.diagnosticsManager.recordError(normalizedError)
      throw createCerebroErrorFromPayload(normalizedError)
    }
  }

  private loadByExtension(url: string, extension: string): Promise<Object3D> {
    return new Promise<Object3D>((resolve, reject) => {
      switch (extension) {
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
}
