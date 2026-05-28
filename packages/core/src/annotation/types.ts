export type AnnotationLayerKind = 'css2d'

export type AnnotationAnchorKind = 'world' | 'object'

export type AnnotationPointInput = [number, number, number]

export interface AnnotationAnchorSnapshot {
  kind: AnnotationAnchorKind
  objectId: string | null
  objectName: string | null
  position: AnnotationPointInput
}

export interface AnnotationSnapshot {
  id: string
  layer: AnnotationLayerKind
  text: string
  label: string | null
  className: string | null
  visible: boolean
  anchor: AnnotationAnchorSnapshot
  createdAt: number
  updatedAt: number
}

export interface AnnotationState {
  count: number
  visibleCount: number
  annotations: AnnotationSnapshot[]
}

export interface AnnotationCreateOptions {
  id?: string
  label?: string | null
  className?: string | null
  visible?: boolean
  createdAt?: number
}

export interface AnnotationUpdateOptions {
  text?: string
  label?: string | null
  className?: string | null
  visible?: boolean
  position?: AnnotationPointInput
  updatedAt?: number
}
