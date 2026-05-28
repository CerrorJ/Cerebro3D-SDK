import type { Material, Object3D, Texture } from 'three'
import type {
  InspectorMaterialSnapshot,
  InspectorObjectSnapshot,
  InspectorState,
  InspectorTextureSnapshot,
} from './types'

type ObjectWithGeometry = Object3D & {
  geometry?: {
    type?: string
  }
}

type ObjectWithMaterial = Object3D & {
  material?: Material | Material[]
}

type MaterialWithSerializableFields = Material & {
  opacity?: number
  transparent?: boolean
}

export class InspectorManager {
  constructor(private readonly root: Object3D) {}

  public get state(): InspectorState {
    const materials = new Map<string, Material>()
    const textures = new Map<string, Texture>()
    const objects: InspectorObjectSnapshot[] = []

    this.root.traverse((object) => {
      const objectMaterials = this.getObjectMaterials(object)
      const materialIds = objectMaterials.map((material) => material.uuid)

      objectMaterials.forEach((material) => {
        materials.set(material.uuid, material)
        this.getMaterialTextures(material).forEach((texture) => {
          textures.set(texture.uuid, texture)
        })
      })

      objects.push({
        id: object.uuid,
        parentId: object.parent?.uuid ?? null,
        name: object.name.length > 0 ? object.name : null,
        type: object.type,
        visible: object.visible,
        childCount: object.children.length,
        geometryType: (object as ObjectWithGeometry).geometry?.type ?? null,
        materialIds,
      })
    })

    const materialSnapshots = [...materials.values()].map((material) =>
      this.toMaterialSnapshot(material)
    )
    const textureSnapshots = [...textures.values()].map((texture) =>
      this.toTextureSnapshot(texture)
    )

    return {
      objectCount: objects.length,
      materialCount: materialSnapshots.length,
      textureCount: textureSnapshots.length,
      objects,
      materials: materialSnapshots,
      textures: textureSnapshots,
    }
  }

  public dispose(): void {
    // Inspector state is derived from the scene graph and owns no runtime resources.
  }

  private getObjectMaterials(object: Object3D): Material[] {
    const material = (object as ObjectWithMaterial).material

    if (!material) {
      return []
    }

    return Array.isArray(material) ? material : [material]
  }

  private getMaterialTextures(material: Material): Texture[] {
    return Object.values(material).filter((value): value is Texture =>
      this.isTexture(value)
    )
  }

  private toMaterialSnapshot(material: Material): InspectorMaterialSnapshot {
    const serializable = material as MaterialWithSerializableFields

    return {
      id: material.uuid,
      name: material.name.length > 0 ? material.name : null,
      type: material.type,
      transparent:
        typeof serializable.transparent === 'boolean' ? serializable.transparent : null,
      opacity: Number.isFinite(serializable.opacity) ? Number(serializable.opacity) : null,
      textureIds: this.getMaterialTextures(material).map((texture) => texture.uuid),
    }
  }

  private toTextureSnapshot(texture: Texture): InspectorTextureSnapshot {
    return {
      id: texture.uuid,
      name: texture.name.length > 0 ? texture.name : null,
      type: texture.type,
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
