/**
 * 引擎模块生命周期阶段。
 */
export type LifecyclePhase =
  | 'register'
  | 'init'
  | 'start'
  | 'update'
  | 'dispose'

/**
 * 参与引擎生命周期调度的模块接口。
 */
export interface LifecycleParticipant {
  register?(): void | Promise<void>
  init?(): void | Promise<void>
  start?(): void | Promise<void>
  update?(): void
  dispose?(): void | Promise<void>
}

/**
 * 当前生命周期管理器会主动执行的阶段。
 */
export type ExecutableLifecyclePhase = Exclude<LifecyclePhase, 'update'>

/**
 * 生命周期注册表条目。
 * 同时记录阶段尝试情况和完成情况，用于安全释放与故障恢复。
 */
export interface LifecycleRegistration {
  name: string
  instance: LifecycleParticipant
  attemptedPhases: Set<ExecutableLifecyclePhase>
  completedPhases: Set<ExecutableLifecyclePhase>
}
