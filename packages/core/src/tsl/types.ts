import type { RenderBackendState } from '../render/types'

export type TSLGraphBackend = 'webgpu'

export type TSLGraphStatus = 'idle' | 'activating' | 'active' | 'failed'

export interface TSLGraphActivationContext {
  backend: TSLGraphBackend
  activation: number
}

export interface TSLGraphDefinition {
  id: string
  label?: string | null
  backend?: TSLGraphBackend
  activate(context: TSLGraphActivationContext): void | Promise<void>
  deactivate?(): void | Promise<void>
}

export interface TSLGraphSnapshot {
  id: string
  label: string | null
  backend: TSLGraphBackend
  status: TSLGraphStatus
  activationCount: number
  lastActivatedAt: number | null
  lastDeactivatedAt: number | null
  lastDurationMs: number | null
  lastErrorMessage: string | null
}

export interface TSLState {
  activeBackend: RenderBackendState
  tslSupported: boolean
  registeredGraphCount: number
  activeGraphCount: number
  graphs: TSLGraphSnapshot[]
}
