import type { Material, Object3D, Skeleton, SkinnedMesh, Texture } from 'three'
import type { EventBus } from '../events/EventBus'
import { isSharedResource } from '../assets/shared-resource'
import { CerebroError } from '../diagnostics/CerebroError'
import { CORE_ERROR_CODES } from '../diagnostics/error-codes'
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
  private readonly disposingObjects = new WeakSet<Object3D>()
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
    if (this.disposingObjects.has(object)) return
    this.disposingObjects.add(object)
    const disposedGeometries = new Set<DisposableGeometry>()
    const disposedMaterials = new Set<Material>()
    const disposedTextures = new Set<Texture>()
    const disposedSkeletons = new Set<Skeleton>()
    const errors: unknown[] = []

    try {
      // dispose events can mutate the scene graph. Snapshot nodes first so
      // removing one child cannot skip or invalidate disposal of its siblings.
      const nodes: Object3D[] = []
      this.attemptDispose(() => object.traverse((node) => { nodes.push(node) }), errors)
      nodes.forEach((node) => {
        this.attemptDispose(() => this.disposeGeometry(node, disposedGeometries), errors)
        this.attemptDispose(() => this.disposeMaterials(node, disposedMaterials, disposedTextures, errors), errors)
        this.attemptDispose(() => this.disposeSkeleton(node, disposedSkeletons), errors)
      })
    } catch (error) {
      errors.push(error)
    } finally {
      this.attemptDispose(() => object.removeFromParent(), errors)
      this.disposingObjects.delete(object)
      this.eventBus?.emit('sceneGraphChanged')
    }

    if (errors.length > 0) {
      throw new CerebroError({
        code: CORE_ERROR_CODES.ENGINE_DISPOSE_FAILED,
        level: 'error',
        message: `Object resource cleanup failed in ${errors.length} operation(s).`,
        module: 'ObjectManager',
        phase: 'dispose',
        action: 'disposeObject',
        context: { objectId: object.uuid, objectName: object.name },
        cause: errors,
      })
    }
  }

  private disposeGeometry(
    object: Object3D,
    disposedGeometries: Set<DisposableGeometry>
  ): void {
    const geometry = (object as ObjectWithGeometry).geometry
    if (!geometry || disposedGeometries.has(geometry) || isSharedResource(geometry)) {
      return
    }

    disposedGeometries.add(geometry)
    geometry.dispose()
  }

  private disposeSkeleton(object: Object3D, disposedSkeletons: Set<Skeleton>): void {
    const skinned = object as SkinnedMesh
    if (!skinned.isSkinnedMesh || !skinned.skeleton || disposedSkeletons.has(skinned.skeleton)) return
    disposedSkeletons.add(skinned.skeleton)
    // SkeletonUtils gives cached model clones their own Skeleton. Its lazily
    // uploaded boneTexture is not a material texture and needs explicit release.
    skinned.skeleton.dispose()
  }

  private disposeMaterials(
    object: Object3D,
    disposedMaterials: Set<Material>,
    disposedTextures: Set<Texture>,
    errors: unknown[]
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

      disposedMaterials.add(item)
      this.attemptDispose(() => this.disposeMaterialTextures(item, disposedTextures, errors), errors)
      this.attemptDispose(() => item.dispose(), errors)
    })
  }

  private disposeMaterialTextures(
    material: Material,
    disposedTextures: Set<Texture>,
    errors: unknown[]
  ): void {
    Object.values(material).forEach((value) => {
      if (
        this.isTexture(value) &&
        !disposedTextures.has(value) &&
        !isSharedResource(value)
      ) {
        disposedTextures.add(value)
        this.attemptDispose(() => value.dispose(), errors)
      }
    })
  }

  private attemptDispose(cleanup: () => void, errors: unknown[]): void {
    try {
      cleanup()
    } catch (error) {
      errors.push(error)
    }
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
