import type { RenderBackendState, RenderFeatureSupportState } from '../render/types'
import type { NativeWebXRSession } from './WebXRRuntimeProvider'

export type XRSessionMode = 'inline' | 'immersive-vr' | 'immersive-ar'

export type XRSessionStatus = 'idle' | 'starting' | 'active' | 'failed'

export type XRCapabilityKind =
  | 'reference-space'
  | 'input-source'
  | 'hit-test'
  | 'anchor'
  | 'layer'

export type XRReferenceSpaceType =
  | 'viewer'
  | 'local'
  | 'local-floor'
  | 'bounded-floor'
  | 'unbounded'

export type XRInputSourceHandedness = 'left' | 'right' | 'none' | 'any'

export type XRInputSourceTargetRayMode =
  | 'tracked-pointer'
  | 'gaze'
  | 'screen'
  | 'transient-pointer'
  | 'any'

export type XRHitTestEntityType = 'point' | 'plane' | 'mesh'

export interface XRCapabilityLifecycleContext {
  activeBackend: RenderBackendState
  sessionId: string
  sessionMode: XRSessionMode
  startCount: number
  capabilityId: string
  alias: string | null
  required: boolean
}

export interface XRCapabilityRuntimeBindingContext {
  activeBackend: RenderBackendState
  sessionId: string
  sessionMode: XRSessionMode
  startCount: number
  capabilityId: string
  capabilityAlias: string | null
  bindingId: string
  bindingKind: XRCapabilityKind
  bindingAlias: string | null
  required: boolean
  referenceSpaceType: XRReferenceSpaceType | null
  handedness: XRInputSourceHandedness | null
  targetRayMode: XRInputSourceTargetRayMode | null
  profile: string | null
  entityTypes: XRHitTestEntityType[]
  referenceSpaceBindingId: string | null
}

export interface XRCapabilityDefinition {
  id: string
  label?: string | null
  kind: XRCapabilityKind
  acquire?(context: XRCapabilityLifecycleContext): void | Promise<void>
  release?(context: XRCapabilityLifecycleContext): void | Promise<void>
  coordinate?(context: XRCapabilityRuntimeBindingContext): void | Promise<void>
  decoordinate?(context: XRCapabilityRuntimeBindingContext): void | Promise<void>
}

export interface XRSessionCapabilityBindingDefinition {
  capabilityId: string
  alias?: string | null
  required?: boolean
}

export interface XRSessionCapabilityBindingSnapshot {
  capabilityId: string
  capabilityLabel: string | null
  capabilityKind: XRCapabilityKind | null
  alias: string | null
  required: boolean
}

export interface XRSessionRuntimeBindingDefinition {
  id: string
  kind: XRCapabilityKind
  capabilityId?: string
  capabilityAlias?: string | null
  alias?: string | null
  required?: boolean
  referenceSpaceType?: XRReferenceSpaceType | null
  handedness?: XRInputSourceHandedness | null
  targetRayMode?: XRInputSourceTargetRayMode | null
  profile?: string | null
  entityTypes?: XRHitTestEntityType[]
  referenceSpaceBindingId?: string | null
}

export interface XRSessionRuntimeBindingSnapshot {
  id: string
  kind: XRCapabilityKind
  capabilityId: string
  capabilityLabel: string | null
  capabilityKind: XRCapabilityKind | null
  capabilityAlias: string | null
  alias: string | null
  required: boolean
  referenceSpaceType: XRReferenceSpaceType | null
  handedness: XRInputSourceHandedness | null
  targetRayMode: XRInputSourceTargetRayMode | null
  profile: string | null
  entityTypes: XRHitTestEntityType[]
  referenceSpaceBindingId: string | null
}

export interface XRProviderSessionContext {
  activeBackend: RenderBackendState
  sessionId: string
  sessionLabel: string | null
  mode: XRSessionMode
  startCount: number
  capabilityBindings: XRSessionCapabilityBindingSnapshot[]
  runtimeBindings: XRSessionRuntimeBindingSnapshot[]
}

export interface XRProviderRuntimeBindingContext extends XRProviderSessionContext {
  runtimeBinding: XRSessionRuntimeBindingSnapshot
}

export interface XRProviderStartMetrics {
  capabilityBindingCount?: number | null
  runtimeBindingCount?: number | null
  resolvedRuntimeBindingCount?: number | null
  requiredCapabilityCount?: number | null
  optionalCapabilityCount?: number | null
  durationMs?: number | null
  renderLoopProbeCount?: number | null
  renderFrameCount?: number | null
  renderedViewCount?: number | null
  renderLoopDurationMs?: number | null
}

export interface XRProviderStartResult {
  status?: 'started' | 'deferred' | 'skipped' | null
  label?: string | null
  metrics?: XRProviderStartMetrics | null
  messages?: string[] | null
}

export interface XRRuntimeProvider {
  /** Native-session providers enable SDK projection-layer scene rendering. */
  getNativeSession?(context: XRProviderSessionContext): NativeWebXRSession | null
  requestSession?(
    context: XRProviderSessionContext
  ): void | XRProviderStartResult | Promise<void | XRProviderStartResult>
  resolveReferenceSpace?(context: XRProviderRuntimeBindingContext): void | Promise<void>
  resolveInputSource?(context: XRProviderRuntimeBindingContext): void | Promise<void>
  createHitTestSource?(context: XRProviderRuntimeBindingContext): void | Promise<void>
  disposeRuntimeBinding?(context: XRProviderRuntimeBindingContext): void | Promise<void>
  endSession?(context: XRProviderSessionContext): void | Promise<void>
}

export interface XRCapabilitySnapshot {
  id: string
  label: string | null
  kind: XRCapabilityKind
  activeBindingCount: number
  ownerSessionIds: string[]
  lastAcquiredAt: number | null
  lastReleasedAt: number | null
  lastErrorMessage: string | null
}

export interface XRSessionStartContext {
  activeBackend: RenderBackendState
  mode: XRSessionMode
  startCount: number
  capabilityBindings: XRSessionCapabilityBindingSnapshot[]
  runtimeBindings: XRSessionRuntimeBindingSnapshot[]
}

export interface XRSessionStopContext {
  activeBackend: RenderBackendState
  mode: XRSessionMode
  startCount: number
  capabilityBindings: XRSessionCapabilityBindingSnapshot[]
  runtimeBindings: XRSessionRuntimeBindingSnapshot[]
}

export interface XRSessionDefinition {
  id: string
  label?: string | null
  mode: XRSessionMode
  capabilityBindings?: XRSessionCapabilityBindingDefinition[]
  runtimeBindings?: XRSessionRuntimeBindingDefinition[]
  provider?: XRRuntimeProvider | null
  start(context: XRSessionStartContext): void | Promise<void>
  stop?(context: XRSessionStopContext): void | Promise<void>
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
  providerAttached: boolean
  boundCapabilityCount: number
  boundCapabilities: XRSessionCapabilityBindingSnapshot[]
  boundRuntimeBindingCount: number
  boundRuntimeBindings: XRSessionRuntimeBindingSnapshot[]
  lastStartResult: XRProviderStartResultSnapshot | null
}

export interface XRProviderStartMetricsSnapshot {
  capabilityBindingCount: number | null
  runtimeBindingCount: number | null
  resolvedRuntimeBindingCount: number | null
  requiredCapabilityCount: number | null
  optionalCapabilityCount: number | null
  durationMs: number | null
  renderLoopProbeCount: number | null
  renderFrameCount: number | null
  renderedViewCount: number | null
  renderLoopDurationMs: number | null
}

export interface XRProviderStartResultSnapshot {
  status: 'started' | 'deferred' | 'skipped'
  label: string | null
  metrics: XRProviderStartMetricsSnapshot
  messages: string[]
  startCount: number
  activeBackend: RenderBackendState
}

export interface XRState {
  activeBackend: RenderBackendState
  support: RenderFeatureSupportState
  xrApiAvailable: boolean
  xrSupported: boolean
  registeredCapabilityCount: number
  registeredSessionCount: number
  activeSessionId: string | null
  activeSessionMode: XRSessionMode | null
  activeBindingCount: number
  activeRuntimeBindingCount: number
  capabilities: XRCapabilitySnapshot[]
  sessions: XRSessionSnapshot[]
}
