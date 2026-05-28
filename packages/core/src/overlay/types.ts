export type OverlayLayerKind = 'css3d' | 'hud'

export type OverlayAnchorKind = 'world' | 'object' | 'screen'

export type OverlayPoint3DInput = [number, number, number]

export type OverlayScreenPointInput = [number, number]

export interface OverlayAnchorSnapshot {
  kind: OverlayAnchorKind
  objectId: string | null
  objectName: string | null
  position: OverlayPoint3DInput | OverlayScreenPointInput
}

export interface OverlaySnapshot {
  id: string
  layer: OverlayLayerKind
  content: string
  label: string | null
  className: string | null
  visible: boolean
  anchor: OverlayAnchorSnapshot
  createdAt: number
  updatedAt: number
}

export interface OverlayState {
  count: number
  visibleCount: number
  css3dCount: number
  hudCount: number
  overlays: OverlaySnapshot[]
}

export interface OverlayCreateOptions {
  id?: string
  label?: string | null
  className?: string | null
  visible?: boolean
  createdAt?: number
}

export interface OverlayUpdateOptions {
  content?: string
  label?: string | null
  className?: string | null
  visible?: boolean
  position?: OverlayPoint3DInput | OverlayScreenPointInput
  updatedAt?: number
}
