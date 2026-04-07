/**
 * 交互命中结果快照。
 * 用稳定的序列化结构承接拾取结果，避免直接向业务侧暴露 Three.js 对象实例。
 */
export interface InteractionHitSnapshot {
  objectId: string
  name: string | null
  type: string
  point: [number, number, number]
  distance: number
  clientX: number
  clientY: number
}

/**
 * 当前选择状态快照。
 * 第一阶段直接复用点击命中的稳定结构，后续可再扩展选择来源与状态元数据。
 */
export type SelectionSnapshot = InteractionHitSnapshot
