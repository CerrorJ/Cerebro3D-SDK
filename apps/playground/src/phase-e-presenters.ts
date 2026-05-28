import type { CerebroEngine } from '@cerebro3d/core'
import { PHASE_E_DOGFOOD_IDS } from './phase-e-dogfood'

export interface PhaseEDogfoodCard {
  id: string
  title: string
  tone: 'ready' | 'running' | 'blocked'
  status: string
  summary: string
  detail: string
}

export interface PhaseEDiagnosticEntry {
  id: string
  tone: 'info' | 'warn' | 'error'
  title: string
  detail: string
  timestampLabel: string
}

export function buildPhaseEDogfoodCards(engine: CerebroEngine): PhaseEDogfoodCard[] {
  const tslState = engine.tsl.state
  const computeState = engine.compute.state
  const webgpuPostfxState = engine.webgpuPostfx.state
  const xrState = engine.xr.state
  const physicsState = engine.physics.state
  const sampleGraph =
    tslState.graphs.find((graph) => graph.id === PHASE_E_DOGFOOD_IDS.tslGraph) ?? null
  const sampleTask =
    computeState.tasks.find((task) => task.id === PHASE_E_DOGFOOD_IDS.computeTask) ?? null
  const sampleEffect =
    webgpuPostfxState.effects.find(
      (effect) => effect.id === PHASE_E_DOGFOOD_IDS.webgpuEffect
    ) ?? null
  const sampleSession =
    xrState.sessions.find((session) => session.id === PHASE_E_DOGFOOD_IDS.xrSession) ?? null
  const sampleWorld =
    physicsState.worlds.find(
      (world) => world.id === PHASE_E_DOGFOOD_IDS.physicsWorld
    ) ?? null
  const sampleBody =
    physicsState.bodies.find((body) => body.id === PHASE_E_DOGFOOD_IDS.physicsBody) ?? null

  return [
    {
      id: 'tsl',
      title: 'TSL',
      tone: toPhaseEDogfoodCardTone(
        sampleGraph?.status ?? 'idle',
        tslState.tslSupported ? null : `requires webgpu backend, current ${tslState.activeBackend}`
      ),
      status: sampleGraph?.status ?? 'idle',
      summary: sampleGraph
        ? `${sampleGraph.boundRuntimeBindingCount} runtime bindings / ${sampleGraph.boundObjectCount} material bindings`
        : 'sample graph registered on demand from current selection',
      detail: sampleGraph
        ? sampleGraph.lastErrorMessage ??
          `support ${tslState.tslSupported ? 'native' : `blocked by ${tslState.activeBackend}`}`
        : `support ${tslState.tslSupported ? 'native' : `blocked by ${tslState.activeBackend}`}`,
    },
    {
      id: 'compute',
      title: 'Compute',
      tone: toPhaseEDogfoodCardTone(
        sampleTask?.status ?? 'idle',
        computeState.computeSupported
          ? null
          : `requires webgpu backend, current ${computeState.activeBackend}`
      ),
      status: sampleTask?.status ?? 'idle',
      summary: sampleTask
        ? `${sampleTask.boundResourceCount} resources / ${sampleTask.boundRuntimeBindingCount} runtime bindings`
        : `${computeState.registeredResourceCount} resources / ${computeState.registeredTaskCount} tasks`,
      detail: sampleTask?.lastErrorMessage ??
        `support ${computeState.computeSupported ? 'native' : `blocked by ${computeState.activeBackend}`}`,
    },
    {
      id: 'webgpu-postfx',
      title: 'WebGPU PostFX',
      tone: toPhaseEDogfoodCardTone(
        sampleEffect?.status ?? 'idle',
        webgpuPostfxState.support.reason
      ),
      status: sampleEffect?.status ?? 'idle',
      summary: sampleEffect
        ? `${sampleEffect.boundPipelineCount} pipelines / ${sampleEffect.boundPostProcessingCount} post bindings`
        : `${webgpuPostfxState.registeredPipelineCount} pipelines / ${webgpuPostfxState.registeredEffectCount} effects`,
      detail:
        sampleEffect?.lastErrorMessage ??
        formatPhaseESupportLabel(
          webgpuPostfxState.support.mode,
          webgpuPostfxState.support.reason
        ),
    },
    {
      id: 'xr',
      title: 'XR',
      tone: toPhaseEDogfoodCardTone(sampleSession?.status ?? 'idle', xrState.support.reason),
      status: sampleSession?.status ?? 'idle',
      summary: sampleSession
        ? `${sampleSession.boundCapabilityCount} capabilities / ${sampleSession.boundRuntimeBindingCount} runtime bindings`
        : `${xrState.registeredCapabilityCount} capabilities / ${xrState.registeredSessionCount} sessions`,
      detail:
        sampleSession?.lastErrorMessage ??
        `${formatPhaseESupportLabel(xrState.support.mode, xrState.support.reason)} / webxr api ${xrState.xrApiAvailable ? 'available' : 'missing'}`,
    },
    {
      id: 'physics',
      title: 'Physics',
      tone: toPhaseEDogfoodCardTone(sampleWorld?.status ?? 'idle', physicsState.support.reason),
      status: sampleWorld?.status ?? 'idle',
      summary: sampleWorld
        ? `${sampleWorld.boundBackendCount} backends / ${sampleWorld.boundRuntimeBindingCount} runtime bindings / ${sampleWorld.stepCount} steps`
        : `${physicsState.registeredBackendCount} backends / ${physicsState.registeredWorldCount} worlds`,
      detail:
        sampleWorld?.lastErrorMessage ??
        sampleBody?.resolvedObjectName ??
        sampleBody?.objectName ??
        formatPhaseESupportLabel(
          physicsState.support.mode,
          physicsState.support.reason
        ),
    },
  ]
}

export function buildPhaseERecentIssueEntries(
  diagnosticsSnapshot: ReturnType<CerebroEngine['diagnostics']['getSnapshot']>
): PhaseEDiagnosticEntry[] {
  const degradationEntries = diagnosticsSnapshot.recentDegradations
    .filter((entry) => PHASE_E_DIAGNOSTIC_MODULES.has(entry.module))
    .map((entry) => ({
      id: `degradation-${entry.timestamp}-${entry.module}-${entry.target}`,
      tone:
        entry.kind === 'fallback' || entry.kind === 'degraded'
          ? ('warn' as const)
          : ('error' as const),
      title: `${entry.module} / ${entry.kind}`,
      detail: [entry.reason, formatDiagnosticContext(entry.context)]
        .filter((item) => item.length > 0)
        .join(' / '),
      timestampLabel: formatDiagnosticTime(entry.timestamp),
      timestamp: entry.timestamp,
    }))

  const errorEntries = diagnosticsSnapshot.recentErrors
    .filter((entry) => PHASE_E_DIAGNOSTIC_MODULES.has(entry.module))
    .map((entry) => ({
      id: `error-${entry.timestamp}-${entry.code}`,
      tone: 'error' as const,
      title: `${entry.module} / ${entry.code}`,
      detail: [entry.message, formatDiagnosticContext(entry.context)]
        .filter((item) => item.length > 0)
        .join(' / '),
      timestampLabel: formatDiagnosticTime(entry.timestamp),
      timestamp: entry.timestamp,
    }))

  return [...degradationEntries, ...errorEntries]
    .sort((left, right) => right.timestamp - left.timestamp)
    .slice(0, 6)
    .map(({ timestamp, ...entry }) => entry)
}

export function buildPhaseERecentEventEntries(
  diagnosticsSnapshot: ReturnType<CerebroEngine['diagnostics']['getSnapshot']>
): PhaseEDiagnosticEntry[] {
  return diagnosticsSnapshot.recentEvents
    .filter((entry) => PHASE_E_DIAGNOSTIC_MODULES.has(entry.module))
    .slice()
    .reverse()
    .slice(0, 6)
    .map((entry) => ({
      id: `event-${entry.timestamp}-${entry.event}`,
      tone:
        entry.level === 'error' || entry.level === 'fatal'
          ? 'error'
          : entry.level === 'warn'
            ? 'warn'
            : 'info',
      title: `${entry.module} / ${entry.event}`,
      detail: [entry.message, formatDiagnosticContext(entry.context)]
        .filter((item) => item.length > 0)
        .join(' / '),
      timestampLabel: formatDiagnosticTime(entry.timestamp),
    }))
}

function toPhaseEDogfoodCardTone(
  status: string,
  reason?: string | null
): PhaseEDogfoodCard['tone'] {
  if (reason) {
    return 'blocked'
  }

  if (
    status.includes('active') ||
    status.includes('enabled') ||
    status.includes('running') ||
    status.includes('completed')
  ) {
    return 'running'
  }

  return 'ready'
}

function formatPhaseESupportLabel(
  mode: 'native' | 'degraded' | 'unsupported',
  reason: string | null
): string {
  if (mode === 'native') {
    return 'native'
  }

  return reason ? `${mode}: ${reason}` : mode
}

const PHASE_E_DIAGNOSTIC_MODULES = new Set([
  'TSLManager',
  'ComputeManager',
  'WebGPUPostFXManager',
  'XRManager',
  'PhysicsManager',
])

export const formatDiagnosticTime = (timestamp: number): string =>
  new Date(timestamp).toLocaleTimeString('zh-CN', {
    hour12: false,
  })

function formatDiagnosticContext(context: Record<string, unknown> | undefined): string {
  if (!context) {
    return ''
  }

  const entries = Object.entries(context).slice(0, 3)

  if (entries.length === 0) {
    return ''
  }

  return entries
    .map(([key, value]) => {
      if (Array.isArray(value)) {
        return `${key}=${value.join(',')}`
      }

      if (value === null || value === undefined) {
        return `${key}=null`
      }

      if (typeof value === 'object') {
        return `${key}=[object]`
      }

      return `${key}=${String(value)}`
    })
    .join(' / ')
}
