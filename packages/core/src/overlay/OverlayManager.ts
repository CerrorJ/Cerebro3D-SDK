import { Vector3, type Object3D } from 'three'
import type { ObjectManager } from '../scene/ObjectManager'
import type {
  OverlayAnchorKind,
  OverlayCreateOptions,
  OverlayLayerKind,
  OverlayPoint3DInput,
  OverlayScreenPointInput,
  OverlaySnapshot,
  OverlayState,
  OverlayUpdateOptions,
} from './types'

type OverlayPosition = OverlayPoint3DInput | OverlayScreenPointInput

interface OverlayRecord {
  id: string
  layer: OverlayLayerKind
  content: string
  label: string | null
  className: string | null
  visible: boolean
  anchorKind: OverlayAnchorKind
  anchorObject: Object3D | null
  position: OverlayPosition
  createdAt: number
  updatedAt: number
}

export class OverlayManager {
  private readonly records = new Map<string, OverlayRecord>()
  private sequence = 0

  constructor(private readonly objectManager: ObjectManager) {}

  public get state(): OverlayState {
    const overlays = [...this.records.values()].map((record) =>
      this.toOverlaySnapshot(record)
    )

    return {
      count: overlays.length,
      visibleCount: overlays.filter((overlay) => overlay.visible).length,
      css3dCount: overlays.filter((overlay) => overlay.layer === 'css3d').length,
      hudCount: overlays.filter((overlay) => overlay.layer === 'hud').length,
      overlays,
    }
  }

  public addCss3DWorld(
    content: string,
    position: OverlayPoint3DInput,
    options: OverlayCreateOptions = {}
  ): OverlaySnapshot {
    return this.storeOverlay('css3d', 'world', content, null, position, options)
  }

  public addCss3DObject(
    objectName: string,
    content: string,
    options: OverlayCreateOptions = {}
  ): OverlaySnapshot | null {
    const object = this.objectManager.findByName(objectName)

    if (!object) {
      return null
    }

    const position = object.getWorldPosition(new Vector3())

    return this.storeOverlay(
      'css3d',
      'object',
      content,
      object,
      [position.x, position.y, position.z],
      options
    )
  }

  public addHudItem(
    content: string,
    position: OverlayScreenPointInput,
    options: OverlayCreateOptions = {}
  ): OverlaySnapshot {
    return this.storeOverlay('hud', 'screen', content, null, position, options)
  }

  public updateOverlay(
    id: string,
    options: OverlayUpdateOptions
  ): OverlaySnapshot | null {
    const record = this.records.get(id)

    if (!record) {
      return null
    }

    if (options.content !== undefined) {
      record.content = options.content
    }

    if (options.label !== undefined) {
      record.label = options.label
    }

    if (options.className !== undefined) {
      record.className = options.className
    }

    if (options.visible !== undefined) {
      record.visible = options.visible
    }

    if (options.position) {
      record.position = this.normalizePosition(record.layer, options.position)
      record.anchorObject = null
      record.anchorKind = record.layer === 'hud' ? 'screen' : 'world'
    }

    record.updatedAt = options.updatedAt ?? Date.now()

    return this.toOverlaySnapshot(record)
  }

  public setVisible(id: string, visible: boolean): boolean {
    const record = this.records.get(id)

    if (!record) {
      return false
    }

    record.visible = visible
    record.updatedAt = Date.now()
    return true
  }

  public clearOverlay(id: string): boolean {
    return this.records.delete(id)
  }

  public clearAll(): void {
    this.records.clear()
  }

  public dispose(): void {
    this.clearAll()
  }

  private storeOverlay(
    layer: OverlayLayerKind,
    anchorKind: OverlayAnchorKind,
    content: string,
    anchorObject: Object3D | null,
    position: OverlayPosition,
    options: OverlayCreateOptions
  ): OverlaySnapshot {
    const now = options.createdAt ?? Date.now()
    const id = options.id?.trim() || this.createOverlayId()
    const record: OverlayRecord = {
      id,
      layer,
      content,
      label: options.label ?? null,
      className: options.className ?? null,
      visible: options.visible ?? true,
      anchorKind,
      anchorObject,
      position: this.normalizePosition(layer, position),
      createdAt: now,
      updatedAt: now,
    }

    this.records.set(id, record)
    return this.toOverlaySnapshot(record)
  }

  private toOverlaySnapshot(record: OverlayRecord): OverlaySnapshot {
    return {
      id: record.id,
      layer: record.layer,
      content: record.content,
      label: record.label,
      className: record.className,
      visible: record.visible,
      anchor: {
        kind: record.anchorObject ? 'object' : record.anchorKind,
        objectId: record.anchorObject?.uuid ?? null,
        objectName: record.anchorObject?.name || null,
        position: [...record.position] as OverlayPosition,
      },
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
    }
  }

  private normalizePosition(
    layer: OverlayLayerKind,
    position: OverlayPosition
  ): OverlayPosition {
    return layer === 'hud'
      ? [position[0], position[1]]
      : [position[0], position[1], position[2] ?? 0]
  }

  private createOverlayId(): string {
    this.sequence += 1
    return `overlay-${this.sequence}`
  }
}
