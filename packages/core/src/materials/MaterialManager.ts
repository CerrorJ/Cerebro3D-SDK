import {
  Color,
  type ColorRepresentation,
  type Material,
  type Object3D,
  type Texture,
} from 'three'
import { ObjectManager } from '../scene/ObjectManager'
import type { MaterialOverrideSnapshot, MaterialState } from './types'

export type MaterialOverrideScope =
  | 'manual'
  | 'texture:manual'
  | 'highlight:hover'
  | 'highlight:selection'

type ObjectWithMaterial = Object3D & {
  material?: Material | Material[]
}

interface MaterialOverrideEntry {
  node: ObjectWithMaterial
  originalMaterial: Material | Material[]
  overrideMaterials: Material[]
}

interface MaterialOverrideLayer {
  color: string | null
  texture: Texture | null
  wireframe: boolean | null
}

interface MaterialOverrideRecord {
  objectId: string
  name: string | null
  entries: MaterialOverrideEntry[]
  layers: Map<MaterialOverrideScope, MaterialOverrideLayer>
}

interface ResolvedMaterialOverrideState {
  color: string | null
  texture: Texture | null
  wireframe: boolean | null
}

const MATERIAL_OVERRIDE_PRIORITY: MaterialOverrideScope[] = [
  'manual',
  'texture:manual',
  'highlight:hover',
  'highlight:selection',
]

/**
 * 提供最小材质覆盖能力。
 * 当前支持手动材质覆盖与高亮层叠加，避免不同业务语义互相覆盖。
 */
export class MaterialManager {
  private readonly records = new Map<string, MaterialOverrideRecord>()
  private readonly nodeOwners = new Map<string, string>()

  constructor(private readonly objectManager: ObjectManager) {}

  public applyColorByName(name: string, color: ColorRepresentation): boolean {
    return this.applyScopedColorByName('manual', name, color)
  }

  public applyColorById(objectId: string, color: ColorRepresentation): boolean {
    return this.applyScopedColorById('manual', objectId, color)
  }

  public setWireframeByName(name: string, enabled: boolean): boolean {
    return this.setScopedWireframeByName('manual', name, enabled)
  }

  public setWireframeById(objectId: string, enabled: boolean): boolean {
    return this.setScopedWireframeById('manual', objectId, enabled)
  }

  public clearByName(name: string): boolean {
    return this.clearScopedByName('manual', name)
  }

  public clearById(objectId: string): boolean {
    return this.clearScopedById('manual', objectId)
  }

  public clearAll(): void {
    this.clearScope('manual')
  }

  public clearAllScopes(): void {
    ;[...this.records.keys()].forEach((objectId) => {
      this.restoreOriginalMaterials(objectId)
    })
  }

  public dispose(): void {
    this.clearAllScopes()
  }

  public applyScopedTextureByName(
    scope: MaterialOverrideScope,
    name: string,
    texture: Texture
  ): boolean {
    const object = this.objectManager.findByName(name)

    if (!object) {
      return false
    }

    return this.applyScopedState(scope, object, {
      texture,
    })
  }

  public applyScopedTextureById(
    scope: MaterialOverrideScope,
    objectId: string,
    texture: Texture
  ): boolean {
    const object = this.objectManager.findById(objectId)

    if (!object) {
      return false
    }

    return this.applyScopedState(scope, object, {
      texture,
    })
  }

  public applyScopedColorByName(
    scope: MaterialOverrideScope,
    name: string,
    color: ColorRepresentation
  ): boolean {
    const object = this.objectManager.findByName(name)

    if (!object) {
      return false
    }

    return this.applyScopedState(scope, object, {
      color: this.normalizeColor(color),
    })
  }

  public applyScopedColorById(
    scope: MaterialOverrideScope,
    objectId: string,
    color: ColorRepresentation
  ): boolean {
    const object = this.objectManager.findById(objectId)

    if (!object) {
      return false
    }

    return this.applyScopedState(scope, object, {
      color: this.normalizeColor(color),
    })
  }

  public setScopedWireframeByName(
    scope: MaterialOverrideScope,
    name: string,
    enabled: boolean
  ): boolean {
    const object = this.objectManager.findByName(name)

    if (!object) {
      return false
    }

    return this.applyScopedState(scope, object, {
      wireframe: enabled,
    })
  }

  public setScopedWireframeById(
    scope: MaterialOverrideScope,
    objectId: string,
    enabled: boolean
  ): boolean {
    const object = this.objectManager.findById(objectId)

    if (!object) {
      return false
    }

    return this.applyScopedState(scope, object, {
      wireframe: enabled,
    })
  }

  public clearScopedByName(scope: MaterialOverrideScope, name: string): boolean {
    const object = this.objectManager.findByName(name)

    if (!object) {
      return false
    }

    return this.clearScopedById(scope, object.uuid)
  }

  public clearScopedById(
    scope: MaterialOverrideScope,
    objectId: string
  ): boolean {
    const record = this.records.get(objectId)

    if (!record || !record.layers.has(scope)) {
      return false
    }

    record.layers.delete(scope)

    if (record.layers.size === 0) {
      this.restoreOriginalMaterials(objectId)
      return true
    }

    this.reapplyResolvedMaterials(record)
    return true
  }

  public clearScope(scope: MaterialOverrideScope): void {
    ;[...this.records.keys()].forEach((objectId) => {
      this.clearScopedById(scope, objectId)
    })
  }

  public get state(): Readonly<MaterialState> {
    const overrides = [...this.records.values()]
      .map((record) => this.toManualSnapshot(record))
      .filter((snapshot): snapshot is MaterialOverrideSnapshot => snapshot !== null)

    return {
      activeOverrideCount: overrides.length,
      overrides,
    }
  }

  private applyScopedState(
    scope: MaterialOverrideScope,
    object: Object3D,
    nextState: Partial<MaterialOverrideLayer>
  ): boolean {
    const record = this.getOrCreateRecord(object)

    if (!record) {
      return false
    }

    const existingLayer = record.layers.get(scope) ?? {
      color: null,
      texture: null,
      wireframe: null,
    }

    record.name = object.name.length > 0 ? object.name : null
    record.layers.set(scope, {
      color: nextState.color ?? existingLayer.color,
      texture: nextState.texture ?? existingLayer.texture,
      wireframe: nextState.wireframe ?? existingLayer.wireframe,
    })

    this.reapplyResolvedMaterials(record)
    return true
  }

  private getOrCreateRecord(object: Object3D): MaterialOverrideRecord | null {
    const existingRecord = this.records.get(object.uuid)

    if (existingRecord) {
      existingRecord.name = object.name.length > 0 ? object.name : null
      return existingRecord
    }

    const entries = this.collectMaterialEntries(object)

    if (entries.length === 0) {
      return null
    }

    this.releaseConflictingOverrides(object.uuid, entries)

    const record: MaterialOverrideRecord = {
      objectId: object.uuid,
      name: object.name.length > 0 ? object.name : null,
      entries,
      layers: new Map(),
    }

    this.records.set(object.uuid, record)
    record.entries.forEach((entry) => {
      this.nodeOwners.set(entry.node.uuid, object.uuid)
    })

    return record
  }

  private collectMaterialEntries(object: Object3D): MaterialOverrideEntry[] {
    const entries: MaterialOverrideEntry[] = []

    object.traverse((node) => {
      const material = (node as ObjectWithMaterial).material

      if (!material) {
        return
      }

      entries.push({
        node: node as ObjectWithMaterial,
        originalMaterial: material,
        overrideMaterials: [],
      })
    })

    return entries
  }

  private releaseConflictingOverrides(
    targetObjectId: string,
    entries: MaterialOverrideEntry[]
  ): void {
    const conflictingOwnerIds = new Set<string>()

    entries.forEach((entry) => {
      const ownerId = this.nodeOwners.get(entry.node.uuid)

      if (ownerId && ownerId !== targetObjectId) {
        conflictingOwnerIds.add(ownerId)
      }
    })

    conflictingOwnerIds.forEach((ownerId) => {
      this.restoreOriginalMaterials(ownerId)
    })
  }

  private reapplyResolvedMaterials(record: MaterialOverrideRecord): void {
    const resolvedState = this.resolveMaterialState(record.layers)

    record.entries.forEach((entry) => {
      entry.overrideMaterials.forEach((material) => {
        material.dispose()
      })

      const { assignedMaterial, overrideMaterials } = this.cloneMaterials(
        entry.originalMaterial,
        resolvedState
      )

      entry.overrideMaterials = overrideMaterials
      entry.node.material = assignedMaterial
    })
  }

  private resolveMaterialState(
    layers: Map<MaterialOverrideScope, MaterialOverrideLayer>
  ): ResolvedMaterialOverrideState {
    return MATERIAL_OVERRIDE_PRIORITY.reduce<ResolvedMaterialOverrideState>(
      (resolvedState, scope) => {
        const layer = layers.get(scope)

        if (!layer) {
          return resolvedState
        }

        return {
          color: layer.color ?? resolvedState.color,
          texture: layer.texture ?? resolvedState.texture,
          wireframe: layer.wireframe ?? resolvedState.wireframe,
        }
      },
      {
        color: null,
        texture: null,
        wireframe: null,
      }
    )
  }

  private restoreOriginalMaterials(objectId: string): void {
    const record = this.records.get(objectId)

    if (!record) {
      return
    }

    record.entries.forEach((entry) => {
      entry.node.material = entry.originalMaterial
      entry.overrideMaterials.forEach((material) => {
        material.dispose()
      })
      entry.overrideMaterials = []
      this.nodeOwners.delete(entry.node.uuid)
    })

    this.records.delete(objectId)
  }

  private cloneMaterials(
    material: Material | Material[],
    state: ResolvedMaterialOverrideState
  ): {
    assignedMaterial: Material | Material[]
    overrideMaterials: Material[]
  } {
    const originals = Array.isArray(material) ? material : [material]
    const overrideMaterials = originals.map((item) => {
      const clonedMaterial = item.clone()
      this.applyMaterialState(clonedMaterial, state)
      return clonedMaterial
    })

    return {
      assignedMaterial: Array.isArray(material)
        ? overrideMaterials
        : (overrideMaterials[0] as Material),
      overrideMaterials,
    }
  }

  private applyMaterialState(
    material: Material,
    state: ResolvedMaterialOverrideState
  ): void {
    if (state.color !== null && this.supportsColor(material)) {
      material.color.set(state.color)
    }

    if (this.supportsMap(material)) {
      material.map = state.texture
      material.needsUpdate = true
    }

    if (state.wireframe !== null && this.supportsWireframe(material)) {
      material.wireframe = state.wireframe
    }
  }

  private supportsColor(
    material: Material
  ): material is Material & { color: Color } {
    return 'color' in material && material.color instanceof Color
  }

  private supportsWireframe(
    material: Material
  ): material is Material & { wireframe: boolean } {
    return 'wireframe' in material && typeof material.wireframe === 'boolean'
  }

  private supportsMap(
    material: Material
  ): material is Material & { map: Texture | null; needsUpdate: boolean } {
    return 'map' in material && 'needsUpdate' in material
  }

  private toManualSnapshot(record: MaterialOverrideRecord): MaterialOverrideSnapshot | null {
    const manualLayer = record.layers.get('manual')

    if (!manualLayer) {
      return null
    }

    return {
      objectId: record.objectId,
      name: record.name,
      color: manualLayer.color,
      wireframe: manualLayer.wireframe,
    }
  }

  private normalizeColor(color: ColorRepresentation): string {
    return `#${new Color(color).getHexString()}`
  }
}
