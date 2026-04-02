export type EngineContainer = string | HTMLElement

export type EngineRuntimeState =
  | 'idle'
  | 'initializing'
  | 'running'
  | 'disposed'
