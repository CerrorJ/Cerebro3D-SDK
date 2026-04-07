/**
 * 单个材质覆盖快照。
 * 只暴露稳定的业务语义，不直接暴露 Three.js 材质实例。
 */
export interface MaterialOverrideSnapshot {
  objectId: string
  name: string | null
  color: string | null
  wireframe: boolean | null
}

/**
 * 当前材质层状态快照。
 */
export interface MaterialState {
  activeOverrideCount: number
  overrides: MaterialOverrideSnapshot[]
}
