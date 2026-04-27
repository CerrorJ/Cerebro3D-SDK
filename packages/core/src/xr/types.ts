import type { RenderBackendState, RenderFeatureSupportState } from '../render/types'

export type XRSessionMode = 'inline' | 'immersive-vr' | 'immersive-ar'

export type XRSessionStatus = 'idle' | 'starting' | 'active' | 'failed'

export interface XRSessionStartContext {
  activeBackend: RenderBackendState
  mode: XRSessionMode
  startCount: number
}

export interface XRSessionDefinition {
  id: string
  label?: string | null
  mode: XRSessionMode
  start(context: XRSessionStartContext): void | Promise<void>
  stop?(): void | Promise<void>
}

export interface XRSessionSnapshot {
  id: string
  label: string | null
  mode: XRSessionMode
  status: XRSessionStatus
  startCount: number
  lastStartedAt: number | null
  lastStoppedAt: number | null
  lastDurationMs: number | null
  lastErrorMessage: string | null
}

export interface XRState {
  activeBackend: RenderBackendState
  support: RenderFeatureSupportState
  xrApiAvailable: boolean
  xrSupported: boolean
  registeredSessionCount: number
  activeSessionId: string | null
  activeSessionMode: XRSessionMode | null
  sessions: XRSessionSnapshot[]
}
