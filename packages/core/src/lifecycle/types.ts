export type LifecyclePhase =
  | 'register'
  | 'init'
  | 'start'
  | 'update'
  | 'dispose'

export interface LifecycleParticipant {
  register?(): void | Promise<void>
  init?(): void | Promise<void>
  start?(): void | Promise<void>
  update?(): void
  dispose?(): void | Promise<void>
}

export interface LifecycleRegistration {
  name: string
  instance: LifecycleParticipant
}
