import type { CerebroEngine } from '@cerebro3d/core'
import {
  buildPhaseEDogfoodReportSnapshot,
  type PhaseEDogfoodReportRuntimeContext,
  type PhaseEDogfoodReportSnapshot,
} from './phase-e-report'
import {
  buildPhaseEScenarioReportSnapshot,
  createPhaseEScenarioRunRecord,
  getPhaseEScenarioRunningState,
  runPhaseEScenarioById,
  type PhaseEScenarioId,
  type PhaseEScenarioReportSnapshot,
  type PhaseEScenarioRunRecord,
  type PhaseEScenarioRunResult,
} from './phase-e-scenarios'

export const PHASE_E_DOGFOOD_HISTORY_LIMIT = 6

export interface PhaseEDogfoodRuntimeContextSource {
  backend: string
  features: string
  scene: string
  viewport: string
  selection: string
  runtimes: {
    tsl: string
    compute: string
    webgpuPostfx: string
    xr: string
    physics: string
  }
  providers: {
    tsl: string
    compute: string
    webgpuPostfx: string
    xr: string
    physics: string
  }
  xrEnvironment: PhaseEDogfoodReportRuntimeContext['xrEnvironment']
  diagnostics: {
    recentIssueCount: number
    recentEventCount: number
    latestIssueTitle: string | null
    latestEventTitle: string | null
  }
}

export interface PhaseEDogfoodScenarioSession {
  result: PhaseEScenarioRunResult
  record: PhaseEScenarioRunRecord
  history: PhaseEScenarioRunRecord[]
  scenarioReport: PhaseEScenarioReportSnapshot
  dogfoodReport: PhaseEDogfoodReportSnapshot
}

export interface PhaseEDogfoodScenarioSessionOptions {
  existingHistory: PhaseEScenarioRunRecord[]
  runtimeContext: PhaseEDogfoodReportRuntimeContext
  timestamp?: number
}

export interface RunPhaseEDogfoodScenarioSessionOptions {
  existingHistory: PhaseEScenarioRunRecord[]
  getRuntimeContext: () => PhaseEDogfoodReportRuntimeContext
  onAfterRun?: () => void | Promise<void>
  timestamp?: number
}

export function createPhaseEDogfoodRuntimeContext(
  source: PhaseEDogfoodRuntimeContextSource
): PhaseEDogfoodReportRuntimeContext {
  return {
    backend: source.backend,
    features: source.features,
    scene: source.scene,
    viewport: source.viewport,
    selection: source.selection,
    runtimes: {
      tsl: source.runtimes.tsl,
      compute: source.runtimes.compute,
      webgpuPostfx: source.runtimes.webgpuPostfx,
      xr: source.runtimes.xr,
      physics: source.runtimes.physics,
    },
    providers: {
      tsl: source.providers.tsl,
      compute: source.providers.compute,
      webgpuPostfx: source.providers.webgpuPostfx,
      xr: source.providers.xr,
      physics: source.providers.physics,
    },
    xrEnvironment: {
      secureContext: source.xrEnvironment.secureContext,
      xrApiAvailable: source.xrEnvironment.xrApiAvailable,
      providerBacked: source.xrEnvironment.providerBacked,
      runtimeKind: source.xrEnvironment.runtimeKind,
    },
    diagnostics: {
      recentIssueCount: source.diagnostics.recentIssueCount,
      recentEventCount: source.diagnostics.recentEventCount,
      latestIssueTitle: source.diagnostics.latestIssueTitle,
      latestEventTitle: source.diagnostics.latestEventTitle,
    },
  }
}

export function appendPhaseEDogfoodScenarioHistory(
  record: PhaseEScenarioRunRecord,
  existingHistory: PhaseEScenarioRunRecord[],
  limit = PHASE_E_DOGFOOD_HISTORY_LIMIT
): PhaseEScenarioRunRecord[] {
  return [record, ...existingHistory].slice(0, limit)
}

export function buildCurrentPhaseEDogfoodReport(
  currentScenario: PhaseEScenarioRunRecord | null,
  history: PhaseEScenarioRunRecord[],
  runtimeContext: PhaseEDogfoodReportRuntimeContext,
  generatedAt = currentScenario?.timestamp ?? Date.now()
): PhaseEDogfoodReportSnapshot {
  const scenarioReport = buildPhaseEScenarioReportSnapshot(
    currentScenario,
    history,
    generatedAt
  )

  return buildPhaseEDogfoodReportSnapshot(
    scenarioReport,
    runtimeContext,
    generatedAt
  )
}

export function createPhaseEDogfoodScenarioSession(
  scenarioId: PhaseEScenarioId,
  result: PhaseEScenarioRunResult,
  options: PhaseEDogfoodScenarioSessionOptions
): PhaseEDogfoodScenarioSession {
  const timestamp = options.timestamp ?? Date.now()
  const record = createPhaseEScenarioRunRecord(scenarioId, result, timestamp)
  const history = appendPhaseEDogfoodScenarioHistory(
    record,
    options.existingHistory
  )
  const scenarioReport = buildPhaseEScenarioReportSnapshot(
    record,
    history,
    timestamp
  )
  const dogfoodReport = buildPhaseEDogfoodReportSnapshot(
    scenarioReport,
    options.runtimeContext,
    timestamp
  )

  return {
    result,
    record,
    history,
    scenarioReport,
    dogfoodReport,
  }
}

export async function runPhaseEDogfoodScenarioSession(
  engine: CerebroEngine,
  scenarioId: PhaseEScenarioId,
  options: RunPhaseEDogfoodScenarioSessionOptions
): Promise<PhaseEDogfoodScenarioSession> {
  const result = await runPhaseEScenarioById(engine, scenarioId)

  if (options.onAfterRun) {
    await options.onAfterRun()
  }

  return createPhaseEDogfoodScenarioSession(scenarioId, result, {
    existingHistory: options.existingHistory,
    runtimeContext: options.getRuntimeContext(),
    timestamp: options.timestamp,
  })
}

export const getPhaseEDogfoodScenarioRunningState = getPhaseEScenarioRunningState
