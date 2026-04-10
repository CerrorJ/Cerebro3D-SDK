import type { Material, Object3D, Texture } from 'three'
import type { EventBus } from '../events/EventBus'
import { isSharedResource } from '../assets/shared-resource'
import { SceneManager } from './SceneManager'

type DisposableGeometry = {
  dispose(): void
}

type ObjectWithGeometry = Object3D & {
  geometry?: DisposableGeometry
}

type ObjectWithMaterial = Object3D & {
  material?: Material | Material[]
}

/**
 * 提供场景对象增删查与资源释放能力。
 */
export class ObjectManager {
  constructor(
    private readonly sceneManager: SceneManager,
    private readonly eventBus?: EventBus
  ) {}

  /**
   * 将对象加入根场景。
   */
  public add(object: Object3D): void {
    this.sceneManager.sceneGraph.add(object)
    this.eventBus?.emit('sceneGraphChanged')
  }

  /**
   * 将对象从根场景移除。
   */
  public remove(object: Object3D): void {
    this.sceneManager.sceneGraph.remove(object)
    this.eventBus?.emit('sceneGraphChanged')
  }

  /**
   * 按名称查找场景对象。
   */
  public findByName(name: string): Object3D | null {
    return this.sceneManager.sceneGraph.getObjectByName(name) ?? null
  }

  /**
   * 按稳定对象 ID 查找场景对象。
   */
  public findById(objectId: string): Object3D | null {
    return this.sceneManager.sceneGraph.getObjectByProperty('uuid', objectId) ?? null
  }

  /**
   * 遍历根场景中的全部对象。
   */
  public traverse(callback: (object: Object3D) => void): void {
    this.sceneManager.sceneGraph.traverse(callback)
  }

  /**
   * 深度释放对象关联的几何体、材质与纹理资源。
   */
  public disposeObject(object: Object3D): void {
    const disposedGeometries = new Set<DisposableGeometry>()
    const disposedMaterials = new Set<Material>()
    const disposedTextures = new Set<Texture>()

    object.traverse((node) => {
      this.disposeGeometry(node, disposedGeometries)
      this.disposeMaterials(node, disposedMaterials, disposedTextures)
    })

    object.removeFromParent()
    this.eventBus?.emit('sceneGraphChanged')
  }

  private disposeGeometry(
    object: Object3D,
    disposedGeometries: Set<DisposableGeometry>
  ): void {
    const geometry = (object as ObjectWithGeometry).geometry
    if (!geometry || disposedGeometries.has(geometry) || isSharedResource(geometry)) {
      return
    }

    geometry.dispose()
    disposedGeometries.add(geometry)
  }

  private disposeMaterials(
    object: Object3D,
    disposedMaterials: Set<Material>,
    disposedTextures: Set<Texture>
  ): void {
    const material = (object as ObjectWithMaterial).material
    if (!material) {
      return
    }

    const materials = Array.isArray(material) ? material : [material]
    materials.forEach((item) => {
      if (disposedMaterials.has(item) || isSharedResource(item)) {
        return
      }

      this.disposeMaterialTextures(item, disposedTextures)
      item.dispose()
      disposedMaterials.add(item)
    })
  }

  private disposeMaterialTextures(
    material: Material,
    disposedTextures: Set<Texture>
  ): void {
    Object.values(material).forEach((value) => {
      if (
        this.isTexture(value) &&
        !disposedTextures.has(value) &&
        !isSharedResource(value)
      ) {
        value.dispose()
        disposedTextures.add(value)
      }
    })
  }

  private isTexture(value: unknown): value is Texture {
    return (
      typeof value === 'object' &&
      value !== null &&
      'isTexture' in value &&
      value.isTexture === true
    )
  }
}
