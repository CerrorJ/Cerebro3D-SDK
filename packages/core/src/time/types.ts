/**
 * 单帧时间推进快照。
 */
export interface FrameTickPayload {
  frame: number
  rawDeltaSeconds: number
  deltaSeconds: number
  elapsedSeconds: number
  timeScale: number
  paused: boolean
}

/**
 * 对外暴露的时间状态。
 */
export type TimeState = FrameTickPayload
