export type MeasurementKind = 'distance' | 'angle' | 'area'

export type MeasurementPointInput = [number, number, number]

export interface MeasurementPointSnapshot {
  objectId: string | null
  objectName: string | null
  position: [number, number, number]
}

export interface DistanceMeasurementSnapshot {
  id: string
  kind: 'distance'
  label: string | null
  from: MeasurementPointSnapshot
  to: MeasurementPointSnapshot
  distance: number
  unit: 'world'
  createdAt: number
}

export interface AngleMeasurementSnapshot {
  id: string
  kind: 'angle'
  label: string | null
  from: MeasurementPointSnapshot
  vertex: MeasurementPointSnapshot
  to: MeasurementPointSnapshot
  angleRadians: number
  angleDegrees: number
  unit: 'degree'
  createdAt: number
}

export interface AreaMeasurementSnapshot {
  id: string
  kind: 'area'
  label: string | null
  points: [
    MeasurementPointSnapshot,
    MeasurementPointSnapshot,
    MeasurementPointSnapshot,
  ]
  area: number
  unit: 'world-square'
  createdAt: number
}

export type MeasurementSnapshot =
  | DistanceMeasurementSnapshot
  | AngleMeasurementSnapshot
  | AreaMeasurementSnapshot

export interface MeasurementState {
  count: number
  measurements: MeasurementSnapshot[]
}
