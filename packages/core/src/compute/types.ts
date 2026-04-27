import type { RenderBackendState } from '../render/types'

export type ComputeTaskBackend = 'webgpu'

export type ComputeTaskStatus = 'idle' | 'running' | 'completed' | 'failed'

export interface ComputeTaskRunContext {
  backend: ComputeTaskBackend
  attempt: number
}

export interface ComputeTaskDefinition {
  id: string
  label?: string | null
  backend?: ComputeTaskBackend
  run(context: ComputeTaskRunContext): void | Promise<void>
}

export interface ComputeTaskSnapshot {
  id: string
  label: string | null
  backend: ComputeTaskBackend
  status: ComputeTaskStatus
  runCount: number
  lastStartedAt: number | null
  lastCompletedAt: number | null
  lastDurationMs: number | null
  lastErrorMessage: string | null
}

export interface ComputeState {
  activeBackend: RenderBackendState
  computeSupported: boolean
  registeredTaskCount: number
  runningTaskCount: number
  tasks: ComputeTaskSnapshot[]
}
