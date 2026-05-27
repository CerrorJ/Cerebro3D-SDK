import { Vector3, type Object3D } from 'three'
import type { ObjectManager } from '../scene/ObjectManager'
import type {
  DistanceMeasurementSnapshot,
  MeasurementPointInput,
  MeasurementPointSnapshot,
  MeasurementState,
} from './types'

interface MeasurementPointResolution {
  object: Object3D | null
  position: Vector3
}

interface DistanceMeasurementRecord {
  id: string
  label: string | null
  from: MeasurementPointSnapshot
  to: MeasurementPointSnapshot
  distance: number
  createdAt: number
}

export class MeasurementManager {
  private readonly records = new Map<string, DistanceMeasurementRecord>()
  private sequence = 0

  constructor(private readonly objectManager: ObjectManager) {}

  public get state(): MeasurementState {
    return {
      count: this.records.size,
      measurements: [...this.records.values()].map((record) =>
        this.toDistanceMeasurementSnapshot(record)
      ),
    }
  }

  public measureDistanceBetweenPoints(
    from: MeasurementPointInput,
    to: MeasurementPointInput,
    options: { id?: string; label?: string | null; createdAt?: number } = {}
  ): DistanceMeasurementSnapshot {
    return this.storeDistanceMeasurement(
      this.resolveWorldPoint(from),
      this.resolveWorldPoint(to),
      options
    )
  }

  public measureDistanceBetweenObjects(
    fromName: string,
    toName: string,
    options: { id?: string; label?: string | null; createdAt?: number } = {}
  ): DistanceMeasurementSnapshot | null {
    const from = this.objectManager.findByName(fromName)
    const to = this.objectManager.findByName(toName)

    if (!from || !to) {
      return null
    }

    return this.storeDistanceMeasurement(
      this.resolveObjectPoint(from),
      this.resolveObjectPoint(to),
      options
    )
  }

  public clearMeasurement(id: string): boolean {
    return this.records.delete(id)
  }

  public clearAll(): void {
    this.records.clear()
  }

  public dispose(): void {
    this.clearAll()
  }

  private storeDistanceMeasurement(
    from: MeasurementPointResolution,
    to: MeasurementPointResolution,
    options: { id?: string; label?: string | null; createdAt?: number }
  ): DistanceMeasurementSnapshot {
    const id = options.id?.trim() || this.createMeasurementId()
    const record: DistanceMeasurementRecord = {
      id,
      label: options.label ?? null,
      from: this.toPointSnapshot(from),
      to: this.toPointSnapshot(to),
      distance: from.position.distanceTo(to.position),
      createdAt: options.createdAt ?? Date.now(),
    }

    this.records.set(id, record)
    return this.toDistanceMeasurementSnapshot(record)
  }

  private resolveWorldPoint(point: MeasurementPointInput): MeasurementPointResolution {
    return {
      object: null,
      position: new Vector3(point[0], point[1], point[2]),
    }
  }

  private resolveObjectPoint(object: Object3D): MeasurementPointResolution {
    return {
      object,
      position: object.getWorldPosition(new Vector3()),
    }
  }

  private toPointSnapshot(
    resolution: MeasurementPointResolution
  ): MeasurementPointSnapshot {
    return {
      objectId: resolution.object?.uuid ?? null,
      objectName: resolution.object?.name || null,
      position: [
        resolution.position.x,
        resolution.position.y,
        resolution.position.z,
      ],
    }
  }

  private toDistanceMeasurementSnapshot(
    record: DistanceMeasurementRecord
  ): DistanceMeasurementSnapshot {
    return {
      id: record.id,
      kind: 'distance',
      label: record.label,
      from: {
        objectId: record.from.objectId,
        objectName: record.from.objectName,
        position: [...record.from.position],
      },
      to: {
        objectId: record.to.objectId,
        objectName: record.to.objectName,
        position: [...record.to.position],
      },
      distance: record.distance,
      unit: 'world',
      createdAt: record.createdAt,
    }
  }

  private createMeasurementId(): string {
    this.sequence += 1
    return `measurement-${this.sequence}`
  }
}
