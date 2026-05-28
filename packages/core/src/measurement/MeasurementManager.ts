import { Vector3, type Object3D } from 'three'
import type { ObjectManager } from '../scene/ObjectManager'
import type {
  AngleMeasurementSnapshot,
  AreaMeasurementSnapshot,
  DistanceMeasurementSnapshot,
  MeasurementPointInput,
  MeasurementPointSnapshot,
  MeasurementSnapshot,
  MeasurementState,
} from './types'

interface MeasurementPointResolution {
  object: Object3D | null
  position: Vector3
}

interface DistanceMeasurementRecord {
  id: string
  kind: 'distance'
  label: string | null
  from: MeasurementPointSnapshot
  to: MeasurementPointSnapshot
  distance: number
  createdAt: number
}

interface AngleMeasurementRecord {
  id: string
  kind: 'angle'
  label: string | null
  from: MeasurementPointSnapshot
  vertex: MeasurementPointSnapshot
  to: MeasurementPointSnapshot
  angleRadians: number
  angleDegrees: number
  createdAt: number
}

interface AreaMeasurementRecord {
  id: string
  kind: 'area'
  label: string | null
  points: [
    MeasurementPointSnapshot,
    MeasurementPointSnapshot,
    MeasurementPointSnapshot,
  ]
  area: number
  createdAt: number
}

type MeasurementRecord =
  | DistanceMeasurementRecord
  | AngleMeasurementRecord
  | AreaMeasurementRecord

export class MeasurementManager {
  private readonly records = new Map<string, MeasurementRecord>()
  private sequence = 0

  constructor(private readonly objectManager: ObjectManager) {}

  public get state(): MeasurementState {
    return {
      count: this.records.size,
      measurements: [...this.records.values()].map((record) =>
        this.toMeasurementSnapshot(record)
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

  public measureAngleBetweenPoints(
    from: MeasurementPointInput,
    vertex: MeasurementPointInput,
    to: MeasurementPointInput,
    options: { id?: string; label?: string | null; createdAt?: number } = {}
  ): AngleMeasurementSnapshot {
    return this.storeAngleMeasurement(
      this.resolveWorldPoint(from),
      this.resolveWorldPoint(vertex),
      this.resolveWorldPoint(to),
      options
    )
  }

  public measureTriangleAreaBetweenPoints(
    a: MeasurementPointInput,
    b: MeasurementPointInput,
    c: MeasurementPointInput,
    options: { id?: string; label?: string | null; createdAt?: number } = {}
  ): AreaMeasurementSnapshot {
    return this.storeAreaMeasurement(
      this.resolveWorldPoint(a),
      this.resolveWorldPoint(b),
      this.resolveWorldPoint(c),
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
      kind: 'distance',
      label: options.label ?? null,
      from: this.toPointSnapshot(from),
      to: this.toPointSnapshot(to),
      distance: from.position.distanceTo(to.position),
      createdAt: options.createdAt ?? Date.now(),
    }

    this.records.set(id, record)
    return this.toDistanceMeasurementSnapshot(record)
  }

  private storeAngleMeasurement(
    from: MeasurementPointResolution,
    vertex: MeasurementPointResolution,
    to: MeasurementPointResolution,
    options: { id?: string; label?: string | null; createdAt?: number }
  ): AngleMeasurementSnapshot {
    const id = options.id?.trim() || this.createMeasurementId()
    const angleRadians = this.calculateAngleRadians(
      from.position,
      vertex.position,
      to.position
    )
    const record: AngleMeasurementRecord = {
      id,
      kind: 'angle',
      label: options.label ?? null,
      from: this.toPointSnapshot(from),
      vertex: this.toPointSnapshot(vertex),
      to: this.toPointSnapshot(to),
      angleRadians,
      angleDegrees: angleRadians * (180 / Math.PI),
      createdAt: options.createdAt ?? Date.now(),
    }

    this.records.set(id, record)
    return this.toAngleMeasurementSnapshot(record)
  }

  private storeAreaMeasurement(
    a: MeasurementPointResolution,
    b: MeasurementPointResolution,
    c: MeasurementPointResolution,
    options: { id?: string; label?: string | null; createdAt?: number }
  ): AreaMeasurementSnapshot {
    const id = options.id?.trim() || this.createMeasurementId()
    const record: AreaMeasurementRecord = {
      id,
      kind: 'area',
      label: options.label ?? null,
      points: [
        this.toPointSnapshot(a),
        this.toPointSnapshot(b),
        this.toPointSnapshot(c),
      ],
      area: this.calculateTriangleArea(a.position, b.position, c.position),
      createdAt: options.createdAt ?? Date.now(),
    }

    this.records.set(id, record)
    return this.toAreaMeasurementSnapshot(record)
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

  private toAngleMeasurementSnapshot(
    record: AngleMeasurementRecord
  ): AngleMeasurementSnapshot {
    return {
      id: record.id,
      kind: 'angle',
      label: record.label,
      from: this.clonePointSnapshot(record.from),
      vertex: this.clonePointSnapshot(record.vertex),
      to: this.clonePointSnapshot(record.to),
      angleRadians: record.angleRadians,
      angleDegrees: record.angleDegrees,
      unit: 'degree',
      createdAt: record.createdAt,
    }
  }

  private toAreaMeasurementSnapshot(record: AreaMeasurementRecord): AreaMeasurementSnapshot {
    return {
      id: record.id,
      kind: 'area',
      label: record.label,
      points: [
        this.clonePointSnapshot(record.points[0]),
        this.clonePointSnapshot(record.points[1]),
        this.clonePointSnapshot(record.points[2]),
      ],
      area: record.area,
      unit: 'world-square',
      createdAt: record.createdAt,
    }
  }

  private toMeasurementSnapshot(record: MeasurementRecord): MeasurementSnapshot {
    switch (record.kind) {
      case 'distance':
        return this.toDistanceMeasurementSnapshot(record)
      case 'angle':
        return this.toAngleMeasurementSnapshot(record)
      case 'area':
        return this.toAreaMeasurementSnapshot(record)
    }
  }

  private clonePointSnapshot(
    point: MeasurementPointSnapshot
  ): MeasurementPointSnapshot {
    return {
      objectId: point.objectId,
      objectName: point.objectName,
      position: [...point.position],
    }
  }

  private calculateAngleRadians(
    from: Vector3,
    vertex: Vector3,
    to: Vector3
  ): number {
    const a = from.clone().sub(vertex)
    const b = to.clone().sub(vertex)

    if (a.lengthSq() === 0 || b.lengthSq() === 0) {
      return 0
    }

    return a.angleTo(b)
  }

  private calculateTriangleArea(a: Vector3, b: Vector3, c: Vector3): number {
    return b.clone().sub(a).cross(c.clone().sub(a)).length() / 2
  }

  private createMeasurementId(): string {
    this.sequence += 1
    return `measurement-${this.sequence}`
  }
}
