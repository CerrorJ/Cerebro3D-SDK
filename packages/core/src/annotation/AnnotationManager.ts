import { Vector3, type Object3D } from 'three'
import type { ObjectManager } from '../scene/ObjectManager'
import type {
  AnnotationCreateOptions,
  AnnotationPointInput,
  AnnotationSnapshot,
  AnnotationState,
  AnnotationUpdateOptions,
} from './types'

interface AnnotationRecord {
  id: string
  text: string
  label: string | null
  className: string | null
  visible: boolean
  anchorObject: Object3D | null
  position: Vector3
  createdAt: number
  updatedAt: number
}

export class AnnotationManager {
  private readonly records = new Map<string, AnnotationRecord>()
  private sequence = 0

  constructor(private readonly objectManager: ObjectManager) {}

  public get state(): AnnotationState {
    const annotations = [...this.records.values()].map((record) =>
      this.toAnnotationSnapshot(record)
    )

    return {
      count: annotations.length,
      visibleCount: annotations.filter((annotation) => annotation.visible).length,
      annotations,
    }
  }

  public addWorldLabel(
    text: string,
    position: AnnotationPointInput,
    options: AnnotationCreateOptions = {}
  ): AnnotationSnapshot {
    return this.storeAnnotation(text, null, position, options)
  }

  public addObjectLabel(
    objectName: string,
    text: string,
    options: AnnotationCreateOptions = {}
  ): AnnotationSnapshot | null {
    const object = this.objectManager.findByName(objectName)

    if (!object) {
      return null
    }

    const position = object.getWorldPosition(new Vector3())

    return this.storeAnnotation(
      text,
      object,
      [position.x, position.y, position.z],
      options
    )
  }

  public updateAnnotation(
    id: string,
    options: AnnotationUpdateOptions
  ): AnnotationSnapshot | null {
    const record = this.records.get(id)

    if (!record) {
      return null
    }

    if (options.text !== undefined) {
      record.text = options.text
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
      record.position = this.toVector3(options.position)
      record.anchorObject = null
    }

    record.updatedAt = options.updatedAt ?? Date.now()

    return this.toAnnotationSnapshot(record)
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

  public clearAnnotation(id: string): boolean {
    return this.records.delete(id)
  }

  public clearAll(): void {
    this.records.clear()
  }

  public dispose(): void {
    this.clearAll()
  }

  private storeAnnotation(
    text: string,
    anchorObject: Object3D | null,
    position: AnnotationPointInput,
    options: AnnotationCreateOptions
  ): AnnotationSnapshot {
    const now = options.createdAt ?? Date.now()
    const id = options.id?.trim() || this.createAnnotationId()
    const record: AnnotationRecord = {
      id,
      text,
      label: options.label ?? null,
      className: options.className ?? null,
      visible: options.visible ?? true,
      anchorObject,
      position: this.toVector3(position),
      createdAt: now,
      updatedAt: now,
    }

    this.records.set(id, record)
    return this.toAnnotationSnapshot(record)
  }

  private toAnnotationSnapshot(record: AnnotationRecord): AnnotationSnapshot {
    return {
      id: record.id,
      layer: 'css2d',
      text: record.text,
      label: record.label,
      className: record.className,
      visible: record.visible,
      anchor: {
        kind: record.anchorObject ? 'object' : 'world',
        objectId: record.anchorObject?.uuid ?? null,
        objectName: record.anchorObject?.name || null,
        position: [
          record.position.x,
          record.position.y,
          record.position.z,
        ],
      },
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
    }
  }

  private toVector3(point: AnnotationPointInput): Vector3 {
    return new Vector3(point[0], point[1], point[2])
  }

  private createAnnotationId(): string {
    this.sequence += 1
    return `annotation-${this.sequence}`
  }
}
