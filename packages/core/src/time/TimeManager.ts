import type { LifecycleParticipant } from '../lifecycle/types'
import type { FrameTickPayload, TimeState } from './types'

/**
 * 统一维护引擎帧时间推进状态。
 */
export class TimeManager implements LifecycleParticipant {
  private stateValue: TimeState = {
    frame: 0,
    rawDeltaSeconds: 0,
    deltaSeconds: 0,
    elapsedSeconds: 0,
    timeScale: 1,
    paused: false,
  }

  private lastTimestampMs: number | null = null

  /**
   * 当前时间状态快照。
   */
  public get state(): Readonly<TimeState> {
    return { ...this.stateValue }
  }

  /**
   * 初始化时重置内部时间状态，避免复用脏帧。
   */
  public init(): void {
    this.reset()
  }

  /**
   * 推进一帧时间状态，并返回本帧快照。
   */
  public tick(nowMs = performance.now()): FrameTickPayload {
    const rawDeltaSeconds =
      this.lastTimestampMs === null ? 0 : Math.max(0, (nowMs - this.lastTimestampMs) / 1000)

    this.lastTimestampMs = nowMs

    const deltaSeconds = this.stateValue.paused
      ? 0
      : rawDeltaSeconds * this.stateValue.timeScale

    this.stateValue = {
      frame: this.stateValue.frame + 1,
      rawDeltaSeconds,
      deltaSeconds,
      elapsedSeconds: this.stateValue.elapsedSeconds + deltaSeconds,
      timeScale: this.stateValue.timeScale,
      paused: this.stateValue.paused,
    }

    return this.state
  }

  /**
   * 设置时间缩放倍率。
   */
  public setTimeScale(scale: number): void {
    if (!Number.isFinite(scale) || scale < 0) {
      return
    }

    this.stateValue = {
      ...this.stateValue,
      timeScale: scale,
    }
  }

  /**
   * 暂停时间推进。
   */
  public pause(): void {
    this.lastTimestampMs = null
    this.stateValue = {
      ...this.stateValue,
      paused: true,
      rawDeltaSeconds: 0,
      deltaSeconds: 0,
    }
  }

  /**
   * 恢复时间推进。
   */
  public resume(): void {
    this.lastTimestampMs = null
    this.stateValue = {
      ...this.stateValue,
      paused: false,
      rawDeltaSeconds: 0,
      deltaSeconds: 0,
    }
  }

  /**
   * 重置时间状态。
   */
  public reset(): void {
    this.lastTimestampMs = null
    this.stateValue = {
      frame: 0,
      rawDeltaSeconds: 0,
      deltaSeconds: 0,
      elapsedSeconds: 0,
      timeScale: this.stateValue.timeScale,
      paused: false,
    }
  }

  /**
   * 销毁时重置状态，避免残留帧时间。
   */
  public dispose(): void {
    this.reset()
  }
}
