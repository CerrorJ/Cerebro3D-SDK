/**
 * 当前高亮状态快照。
 */
export interface HighlightState {
  hoverEnabled: boolean
  selectionEnabled: boolean
  hoverColor: string
  selectionColor: string
  hoveredObjectId: string | null
  selectedObjectId: string | null
}
