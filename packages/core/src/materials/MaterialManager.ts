import {
  Color,
  type ColorRepresentation,
  type Material,
  type Object3D,
  type Texture,
} from 'three'
import { ObjectManager } from '../scene/ObjectManager'
import type { MaterialOverrideSnapshot, MaterialState } from './types'
import type { TextureChannel } from '../textures/types'

export type MaterialOverrideScope =
  | `tsl:graph:${string}`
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
  baseMaterial: Material | null
  color: string | null
  colorMap: Texture | null
  normalMap: Texture | null
  roughnessMap: Texture | null
  metalnessMap: Texture | null
  wireframe: boolean | null
}

interface MaterialOverrideRecord {
  objectId: string
  name: string | null
  entries: MaterialOverrideEntry[]
  layers: Map<MaterialOverrideScope, MaterialOverrideLayer>
}

interface ResolvedMaterialOverrideState {
  baseMaterial: Material | null
  color: string | null
  colorMap: Texture | null
  normalMap: Texture | null
  roughnessMap: Texture | null
  metalnessMap: Texture | null
  wireframe: boolean | null
}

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
    const failures: unknown[] = []
    for (const objectId of [...this.records.keys()]) {
      try { this.restoreOriginalMaterials(objectId) } catch (error) { failures.push(error) }
    }
    if (failures.length) throw failures[0]
  }

  public dispose(): void {
    this.clearAllScopes()
  }

  public applyScopedTextureByName(
    scope: MaterialOverrideScope,
    name: string,
    channel: TextureChannel,
    texture: Texture
  ): boolean {
    const object = this.objectManager.findByName(name)

    if (!object) {
      return false
    }

    return this.applyScopedTextureState(scope, object, channel, texture)
  }

  public applyScopedTextureById(
    scope: MaterialOverrideScope,
    objectId: string,
    channel: TextureChannel,
    texture: Texture
  ): boolean {
    const object = this.objectManager.findById(objectId)

    if (!object) {
      return false
    }

    return this.applyScopedTextureState(scope, object, channel, texture)
  }

  public clearScopedTextureByName(
    scope: MaterialOverrideScope,
    name: string,
    channel: TextureChannel
  ): boolean {
    const object = this.objectManager.findByName(name)

    if (!object) {
      return false
    }

    return this.clearScopedTextureById(scope, object.uuid, channel)
  }

  public clearScopedTextureById(
    scope: MaterialOverrideScope,
    objectId: string,
    channel: TextureChannel
  ): boolean {
    const record = this.records.get(objectId)
    const layer = record?.layers.get(scope)

    if (!record || !layer || this.getTextureChannelValue(layer, channel) === null) {
      return false
    }

    const nextLayer = this.setTextureChannelValue(layer, channel, null)

    if (this.isLayerEmpty(nextLayer)) {
      record.layers.delete(scope)
    } else {
      record.layers.set(scope, nextLayer)
    }

    if (record.layers.size === 0) {
      this.restoreOriginalMaterials(objectId)
      return true
    }

    this.reapplyResolvedMaterials(record)
    return true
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

  /** Apply a provider-owned template; this manager owns and disposes its clones. */
  public applyScopedMaterialById(scope: MaterialOverrideScope, objectId: string, material: Material): boolean {
    const object = this.objectManager.findById(objectId)
    return object ? this.applyScopedState(scope, object, { baseMaterial: material }) : false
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

    const existingLayer = record.layers.get(scope) ?? this.createEmptyLayer()

    record.name = object.name.length > 0 ? object.name : null
    record.layers.set(scope, {
      baseMaterial: nextState.baseMaterial ?? existingLayer.baseMaterial,
      color: nextState.color ?? existingLayer.color,
      colorMap: nextState.colorMap ?? existingLayer.colorMap,
      normalMap: nextState.normalMap ?? existingLayer.normalMap,
      roughnessMap: nextState.roughnessMap ?? existingLayer.roughnessMap,
      metalnessMap: nextState.metalnessMap ?? existingLayer.metalnessMap,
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
    const orderedLayers = [...layers.entries()].sort((left, right) => {
      const leftPriority = this.getScopePriority(left[0])
      const rightPriority = this.getScopePriority(right[0])

      if (leftPriority !== rightPriority) {
        return leftPriority - rightPriority
      }

      return left[0].localeCompare(right[0])
    })

    return orderedLayers.reduce<ResolvedMaterialOverrideState>(
      (resolvedState, [, layer]) => ({
        baseMaterial: layer.baseMaterial ?? resolvedState.baseMaterial,
        color: layer.color ?? resolvedState.color,
        colorMap: layer.colorMap ?? resolvedState.colorMap,
        normalMap: layer.normalMap ?? resolvedState.normalMap,
        roughnessMap: layer.roughnessMap ?? resolvedState.roughnessMap,
        metalnessMap: layer.metalnessMap ?? resolvedState.metalnessMap,
        wireframe: layer.wireframe ?? resolvedState.wireframe,
      }),
      {
        baseMaterial: null,
        color: null,
        colorMap: null,
        normalMap: null,
        roughnessMap: null,
        metalnessMap: null,
        wireframe: null,
      }
    )
  }

  private getScopePriority(scope: MaterialOverrideScope): number {
    if (scope.startsWith('tsl:graph:')) {
      return 10
    }

    switch (scope) {
      case 'manual':
        return 20
      case 'texture:manual':
        return 30
      case 'highlight:hover':
        return 40
      case 'highlight:selection':
        return 50
      default:
        return 100
    }
  }

  private restoreOriginalMaterials(objectId: string): void {
    const record = this.records.get(objectId)

    if (!record) {
      return
    }

    const failures: unknown[] = []
    record.entries.forEach((entry) => {
      entry.node.material = entry.originalMaterial
      entry.overrideMaterials.forEach((material) => {
        try { material.dispose() } catch (error) { failures.push(error) }
      })
      entry.overrideMaterials = []
      this.nodeOwners.delete(entry.node.uuid)
    })

    this.records.delete(objectId)
    if (failures.length) throw failures[0]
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
      const source = state.baseMaterial ?? item
      const clonedMaterial = source.clone()
      if ('isNodeMaterial' in source) this.copyNodeMaterialInputs(source, clonedMaterial)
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

  private copyNodeMaterialInputs(source: Material, clone: Material): void {
    // Three's NodeMaterial.copy copies node expressions but omits the classic
    // material inputs installed by setDefaultValues (including maps and color).
    const destination = clone as unknown as Record<string, unknown>
    for (const [key, value] of Object.entries(source)) {
      if (['uuid', 'id', 'version', '_listeners', 'userData'].includes(key)) continue
      if (value === null || typeof value !== 'object') {
        if (typeof value !== 'function') destination[key] = value
        continue
      }
      const input = value as Record<string, unknown>
      if (input.isTexture || input.isNode) destination[key] = value
      else if ((input.isColor || input.isVector2 || input.isVector3 || input.isVector4 || input.isMatrix3 || input.isMatrix4) && typeof input.clone === 'function') {
        destination[key] = (input.clone as () => unknown).call(value)
      }
    }
  }

  private applyMaterialState(
    material: Material,
    state: ResolvedMaterialOverrideState
  ): void {
    if (state.color !== null && this.supportsColor(material)) {
      material.color.set(state.color)
      // A higher-priority explicit color replaces the node expression on the
      // clone. The provider's template retains its original color graph.
      if ('isNodeMaterial' in material && 'colorNode' in material) {
        material.colorNode = null
        material.needsUpdate = true
      }
    }

    if (state.colorMap !== null && this.supportsMap(material)) {
      material.map = state.colorMap
      material.needsUpdate = true
    }

    if (state.normalMap !== null && this.supportsNormalMap(material)) {
      material.normalMap = state.normalMap
      material.needsUpdate = true
    }

    if (state.roughnessMap !== null && this.supportsRoughnessMap(material)) {
      material.roughnessMap = state.roughnessMap
      material.needsUpdate = true
    }

    if (state.metalnessMap !== null && this.supportsMetalnessMap(material)) {
      material.metalnessMap = state.metalnessMap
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

  private supportsNormalMap(
    material: Material
  ): material is Material & { normalMap: Texture | null; needsUpdate: boolean } {
    return 'normalMap' in material && 'needsUpdate' in material
  }

  private supportsRoughnessMap(
    material: Material
  ): material is Material & { roughnessMap: Texture | null; needsUpdate: boolean } {
    return 'roughnessMap' in material && 'needsUpdate' in material
  }

  private supportsMetalnessMap(
    material: Material
  ): material is Material & { metalnessMap: Texture | null; needsUpdate: boolean } {
    return 'metalnessMap' in material && 'needsUpdate' in material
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

  private applyScopedTextureState(
    scope: MaterialOverrideScope,
    object: Object3D,
    channel: TextureChannel,
    texture: Texture
  ): boolean {
    const record = this.getOrCreateRecord(object)

    if (!record) {
      return false
    }

    const existingLayer = record.layers.get(scope) ?? this.createEmptyLayer()
    const nextLayer = this.setTextureChannelValue(existingLayer, channel, texture)
    record.name = object.name.length > 0 ? object.name : null
    record.layers.set(scope, nextLayer)
    this.reapplyResolvedMaterials(record)
    return true
  }

  private createEmptyLayer(): MaterialOverrideLayer {
    return {
      baseMaterial: null,
      color: null,
      colorMap: null,
      normalMap: null,
      roughnessMap: null,
      metalnessMap: null,
      wireframe: null,
    }
  }

  private setTextureChannelValue(
    layer: MaterialOverrideLayer,
    channel: TextureChannel,
    texture: Texture | null
  ): MaterialOverrideLayer {
    switch (channel) {
      case 'normal-map':
        return {
          ...layer,
          normalMap: texture,
        }
      case 'roughness-map':
        return {
          ...layer,
          roughnessMap: texture,
        }
      case 'metalness-map':
        return {
          ...layer,
          metalnessMap: texture,
        }
      case 'color-map':
      default:
        return {
          ...layer,
          colorMap: texture,
        }
    }
  }

  private getTextureChannelValue(
    layer: MaterialOverrideLayer,
    channel: TextureChannel
  ): Texture | null {
    switch (channel) {
      case 'normal-map':
        return layer.normalMap
      case 'roughness-map':
        return layer.roughnessMap
      case 'metalness-map':
        return layer.metalnessMap
      case 'color-map':
      default:
        return layer.colorMap
    }
  }

  private isLayerEmpty(layer: MaterialOverrideLayer): boolean {
    return (
      layer.baseMaterial === null &&
      layer.color === null &&
      layer.colorMap === null &&
      layer.normalMap === null &&
      layer.roughnessMap === null &&
      layer.metalnessMap === null &&
      layer.wireframe === null
    )
  }
}
