export type MeasurementKind = 'distance'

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

export type MeasurementSnapshot = DistanceMeasurementSnapshot

export interface MeasurementState {
  count: number
  measurements: MeasurementSnapshot[]
}
