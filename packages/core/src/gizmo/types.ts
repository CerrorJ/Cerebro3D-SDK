export type GizmoMode = 'translate' | 'rotate' | 'scale'

export type GizmoSpace = 'world' | 'local'

export interface GizmoState {
  enabled: boolean
  mode: GizmoMode
  space: GizmoSpace
  attachedObjectId: string | null
  attachedObjectName: string | null
  dragging: boolean
}
