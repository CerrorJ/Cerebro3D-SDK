import type { Material, Object3D } from 'three'
import type { SceneSummary } from '../core/facades'
import type { MeasurementPointSnapshot, MeasurementSnapshot } from '../measurement/types'
import type { AnnotationSnapshot } from '../annotation/types'
import type { OverlaySnapshot } from '../overlay/types'
import { SCENE_SERIALIZATION_SCHEMA_VERSION } from './serialization'
import type {
  SceneSerializationGeometrySnapshot,
  SceneSerializationJsonObject,
  SceneSerializationJsonValue,
  SceneSerializationMaterialSnapshot,
  SceneSerializationObjectSnapshot,
  SceneSerializationPlatformStateSnapshot,
  SceneSerializationSnapshot,
} from './serialization'

type ObjectWithGeometry = Object3D & {
  geometry?: {
    type?: string
    attributes?: Record<string, unknown>
    index?: {
      count?: number
    } | null
  }
}

type ObjectWithMaterial = Object3D & {
  material?: Material | Material[]
}

type MaterialWithSerializableFields = Material & {
  color?: {
    getHexString?(): string
  }
  opacity?: number
  transparent?: boolean
  wireframe?: boolean
}

export class SceneSerializer {
  public serialize(options: {
    root: Object3D
    loadedModels: ReadonlySet<Object3D>
    summary: SceneSummary
    platformState?: SceneSerializationPlatformStateSnapshot | null
    sdkVersion: string
    generatedAt?: number
  }): SceneSerializationSnapshot {
    return {
      schemaVersion: SCENE_SERIALIZATION_SCHEMA_VERSION,
      sdkVersion: options.sdkVersion,
      generatedAt: options.generatedAt ?? Date.now(),
      summary: {
        rootChildren: options.summary.rootChildren,
        totalObjects: options.summary.totalObjects,
        loadedModelCount: options.summary.loadedModelCount,
        loadedModelNames: [...options.summary.loadedModelNames],
      },
      platformState: options.platformState
        ? {
            measurements: {
              count: options.platformState.measurements.count,
              measurements: options.platformState.measurements.measurements.map(
                (measurement) => this.cloneMeasurement(measurement)
              ),
            },
            annotations: {
              count: options.platformState.annotations.count,
              visibleCount: options.platformState.annotations.visibleCount,
              annotations: options.platformState.annotations.annotations.map(
                (annotation): AnnotationSnapshot => ({
                  ...annotation,
                  anchor: {
                    ...annotation.anchor,
                    position: [...annotation.anchor.position],
                  },
                })
              ),
            },
            overlays: {
              count: options.platformState.overlays.count,
              visibleCount: options.platformState.overlays.visibleCount,
              css3dCount: options.platformState.overlays.css3dCount,
              hudCount: options.platformState.overlays.hudCount,
              overlays: options.platformState.overlays.overlays.map((overlay): OverlaySnapshot => ({
                ...overlay,
                anchor: {
                  ...overlay.anchor,
                  position: [...overlay.anchor.position],
                },
              })),
            },
            textures: {
              activeOverrideCount: options.platformState.textures.activeOverrideCount,
              cachedTextureCount: options.platformState.textures.cachedTextureCount,
              registeredTextureCount:
                options.platformState.textures.registeredTextureCount,
              overrides: options.platformState.textures.overrides.map((override) => ({
                ...override,
              })),
              registeredTextures:
                options.platformState.textures.registeredTextures.map((texture) => ({
                  ...texture,
                })),
            },
            assetCache: {
              ...options.platformState.assetCache,
            },
            assetPipeline: {
              ...options.platformState.assetPipeline,
              supportedModelExtensions: [
                ...options.platformState.assetPipeline.supportedModelExtensions,
              ],
            },
            inspector: {
              objectCount: options.platformState.inspector.objectCount,
              materialCount: options.platformState.inspector.materialCount,
              textureCount: options.platformState.inspector.textureCount,
              objects: options.platformState.inspector.objects.map((object) => ({
                ...object,
                materialIds: [...object.materialIds],
              })),
              materials: options.platformState.inspector.materials.map((material) => ({
                ...material,
                textureIds: [...material.textureIds],
              })),
              textures: options.platformState.inspector.textures.map((texture) => ({
                ...texture,
              })),
            },
            performance: {
              ...options.platformState.performance,
              renderInfo: {
                ...options.platformState.performance.renderInfo,
              },
            },
          }
        : null,
      objects: options.root.children.map((object) =>
        this.serializeObject(object, options.loadedModels)
      ),
    }
  }

  private cloneMeasurementPoint(point: MeasurementPointSnapshot): MeasurementPointSnapshot {
    return { ...point, position: [...point.position] }
  }

  private cloneMeasurement(measurement: MeasurementSnapshot): MeasurementSnapshot {
    if (measurement.kind === 'area') {
      return {
        ...measurement,
        points: [
          this.cloneMeasurementPoint(measurement.points[0]),
          this.cloneMeasurementPoint(measurement.points[1]),
          this.cloneMeasurementPoint(measurement.points[2]),
        ],
      }
    }
    const from = this.cloneMeasurementPoint(measurement.from)
    const to = this.cloneMeasurementPoint(measurement.to)
    return measurement.kind === 'angle'
      ? { ...measurement, from, to, vertex: this.cloneMeasurementPoint(measurement.vertex) }
      : { ...measurement, from, to }
  }

  private serializeObject(
    object: Object3D,
    loadedModels: ReadonlySet<Object3D>
  ): SceneSerializationObjectSnapshot {
    return {
      id: object.uuid,
      name: object.name.length > 0 ? object.name : null,
      type: object.type,
      visible: object.visible,
      childCount: object.children.length,
      loadedModelRoot: loadedModels.has(object),
      transform: {
        position: [object.position.x, object.position.y, object.position.z],
        rotation: [object.rotation.x, object.rotation.y, object.rotation.z],
        scale: [object.scale.x, object.scale.y, object.scale.z],
      },
      geometry: this.serializeGeometry(object),
      materials: this.serializeMaterials(object),
      userData: this.serializeUserData(object.userData),
      children: object.children.map((child) => this.serializeObject(child, loadedModels)),
    }
  }

  private serializeGeometry(object: Object3D): SceneSerializationGeometrySnapshot | null {
    const geometry = (object as ObjectWithGeometry).geometry

    if (!geometry) {
      return null
    }

    return {
      type: geometry.type ?? 'BufferGeometry',
      attributeNames: Object.keys(geometry.attributes ?? {}).sort(),
      indexCount: Number.isFinite(geometry.index?.count)
        ? Number(geometry.index?.count)
        : null,
    }
  }

  private serializeMaterials(object: Object3D): SceneSerializationMaterialSnapshot[] {
    const material = (object as ObjectWithMaterial).material

    if (!material) {
      return []
    }

    const materials = Array.isArray(material) ? material : [material]
    return materials.map((item) => this.serializeMaterial(item))
  }

  private serializeMaterial(material: Material): SceneSerializationMaterialSnapshot {
    const serializable = material as MaterialWithSerializableFields

    return {
      id: material.uuid,
      name: material.name.length > 0 ? material.name : null,
      type: material.type,
      color: serializable.color?.getHexString
        ? `#${serializable.color.getHexString()}`
        : null,
      opacity: Number.isFinite(serializable.opacity) ? Number(serializable.opacity) : null,
      transparent:
        typeof serializable.transparent === 'boolean' ? serializable.transparent : null,
      wireframe: typeof serializable.wireframe === 'boolean' ? serializable.wireframe : null,
    }
  }

  private serializeUserData(userData: Record<string, unknown>): SceneSerializationJsonObject | null {
    const serialized = this.toJsonObject(userData, new WeakSet())
    return serialized && Object.keys(serialized).length > 0 ? serialized : null
  }

  private toJsonObject(
    value: Record<string, unknown>,
    seen: WeakSet<object>
  ): SceneSerializationJsonObject | null {
    if (seen.has(value)) {
      return null
    }

    seen.add(value)
    const output: SceneSerializationJsonObject = {}

    for (const [key, item] of Object.entries(value)) {
      const serialized = this.toJsonValue(item, seen)
      if (serialized !== undefined) {
        // A JSON key named __proto__ is data, not a prototype mutation.
        Object.defineProperty(output, key, {
          value: serialized,
          enumerable: true,
          configurable: true,
          writable: true,
        })
      }
    }

    seen.delete(value)
    return output
  }

  private toJsonValue(
    value: unknown,
    seen: WeakSet<object>
  ): SceneSerializationJsonValue | undefined {
    if (
      value === null ||
      typeof value === 'string' ||
      typeof value === 'boolean'
    ) {
      return value
    }

    if (typeof value === 'number') {
      return Number.isFinite(value) ? value : undefined
    }

    if (Array.isArray(value)) {
      if (seen.has(value)) return undefined
      seen.add(value)
      const output = value
        .map((item) => this.toJsonValue(item, seen))
        .filter((item): item is SceneSerializationJsonValue => item !== undefined)
      seen.delete(value)
      return output
    }

    if (typeof value === 'object' && value !== null) {
      return this.toJsonObject(value as Record<string, unknown>, seen) ?? undefined
    }

    return undefined
  }
}
