import type { PhaseEDogfoodReportSnapshot } from './phase-e-report'
import type { PhaseEScenarioStepResult } from './phase-e-scenarios'

export const PHASE_F_PROVIDER_SMOKE_SCENARIO_ID = 'provider-smoke-suite'

export const PHASE_F_PROVIDER_SMOKE_WORKFLOW_ID = 'provider-alpha-smoke'

export const PHASE_F_PROVIDER_SMOKE_ALLOWED_BLOCKED_STEP_LABELS = [
  'Compute provider dispatch',
  'Compute provider dispatch result',
  'TSL provider selection precondition',
  'TSL provider activation',
  'TSL provider activation result',
  'TSL provider cleanup',
  'WebGPU PostFX provider enable',
  'WebGPU PostFX provider apply result',
  'XR provider start',
  'XR provider start result',
  'Physics provider body preparation',
  'Physics provider contacts',
  'Physics provider body state',
  'Physics provider step metrics',
  'Physics provider debug lines',
  'Physics provider lifecycle',
] as const

export const PHASE_F_PROVIDER_SMOKE_PROVIDER_KEYS = [
  'tsl',
  'compute',
  'webgpuPostfx',
  'xr',
  'physics',
] as const

export const PHASE_F_PROVIDER_SMOKE_PROVIDER_RESULT_SIGNALS = {
  tsl: 'activation:',
  compute: 'dispatch:',
  webgpuPostfx: 'apply:',
  xr: 'start:',
  physics: 'step metrics',
} as const

export const PHASE_F_PROVIDER_SMOKE_ARTIFACT_IDS = [
  'provider-alpha-smoke-markdown',
  'provider-alpha-smoke-json',
] as const

export const PHASE_F_PROVIDER_SMOKE_MANIFEST = {
  id: 'phase-f-provider-smoke',
  version: 1,
  outputSchemaVersion: 1,
  scenarioId: PHASE_F_PROVIDER_SMOKE_SCENARIO_ID,
  workflowId: PHASE_F_PROVIDER_SMOKE_WORKFLOW_ID,
  artifactIds: PHASE_F_PROVIDER_SMOKE_ARTIFACT_IDS,
  providerKeys: PHASE_F_PROVIDER_SMOKE_PROVIDER_KEYS,
  providerResultSignals: PHASE_F_PROVIDER_SMOKE_PROVIDER_RESULT_SIGNALS,
  allowedBlockedStepLabels: PHASE_F_PROVIDER_SMOKE_ALLOWED_BLOCKED_STEP_LABELS,
  exitCodes: {
    automationReady: 0,
    matchedButNotReady: 1,
    notRunOrInvalid: 2,
  },
  runOutcomeReasons: [
    'scenario-not-matched',
    'automation-not-ready',
    'provider-result-coverage-gate',
  ],
  coverageGate: {
    minimum: 0,
    maximum: 5,
    allowAll: true,
  },
} as const

export const PHASE_F_PROVIDER_SMOKE_CONTRACT = {
  outputSchemaVersion: PHASE_F_PROVIDER_SMOKE_MANIFEST.outputSchemaVersion,
  runOutcomeReasons: PHASE_F_PROVIDER_SMOKE_MANIFEST.runOutcomeReasons,
  coverageGate: PHASE_F_PROVIDER_SMOKE_MANIFEST.coverageGate,
} as const

export type PhaseFProviderSmokeProviderKey =
  (typeof PHASE_F_PROVIDER_SMOKE_PROVIDER_KEYS)[number]

export type PhaseFProviderSmokeStatus =
  | 'not-run'
  | 'passed'
  | 'blocked'
  | 'failed'

export interface PhaseFProviderSmokeEvaluation {
  scenarioMatched: boolean
  manifest: {
    id: string
    version: number
    outputSchemaVersion: number
    scenarioId: string
    workflowId: string
    artifactIds: string[]
  }
  status: PhaseFProviderSmokeStatus
  passed: number
  blocked: number
  failed: number
  total: number
  unexpectedFailedSteps: string[]
  unexpectedBlockedSteps: string[]
  missingProviderKeys: PhaseFProviderSmokeProviderKey[]
  providerModes: Record<PhaseFProviderSmokeProviderKey, string>
  providerResultSignals: Record<PhaseFProviderSmokeProviderKey, string | null>
  missingProviderResultSignals: PhaseFProviderSmokeProviderKey[]
  providerResultCoverage: {
    covered: number
    missing: number
    total: number
    summary: string
  }
  automationReady: boolean
  summary: string
}

const EMPTY_PROVIDER_MODES = {
  tsl: '-',
  compute: '-',
  webgpuPostfx: '-',
  xr: '-',
  physics: '-',
} satisfies Record<PhaseFProviderSmokeProviderKey, string>

const EMPTY_PROVIDER_RESULT_SIGNALS = {
  tsl: null,
  compute: null,
  webgpuPostfx: null,
  xr: null,
  physics: null,
} satisfies Record<PhaseFProviderSmokeProviderKey, string | null>

export function evaluatePhaseFProviderSmokeReport(
  snapshot: PhaseEDogfoodReportSnapshot
): PhaseFProviderSmokeEvaluation {
  const currentScenario = snapshot.scenarioReport.currentScenario
  const providerModes = {
    ...EMPTY_PROVIDER_MODES,
    ...snapshot.runtimeContext.providers,
  }
  const missingProviderKeys = PHASE_F_PROVIDER_SMOKE_PROVIDER_KEYS.filter(
    (key) => providerModes[key] === '-'
  )
  const currentScenarioSteps = currentScenario?.steps ?? []
  const providerResultSignals = resolvePhaseFProviderResultSignals(
    providerModes,
    currentScenarioSteps
  )
  const missingProviderResultSignals = PHASE_F_PROVIDER_SMOKE_PROVIDER_KEYS.filter(
    (key) => providerModes[key] !== '-' && !providerResultSignals[key]
  )
  const providerResultCoverage = resolvePhaseFProviderResultCoverage(
    providerResultSignals,
    missingProviderResultSignals
  )

  if (currentScenario?.scenarioId !== PHASE_F_PROVIDER_SMOKE_SCENARIO_ID) {
    return {
      scenarioMatched: false,
      manifest: toPhaseFProviderSmokeEvaluationManifest(),
      status: 'not-run',
      passed: 0,
      blocked: 0,
      failed: 0,
      total: 0,
      unexpectedFailedSteps: [],
      unexpectedBlockedSteps: [],
      missingProviderKeys,
      providerModes,
      providerResultSignals,
      missingProviderResultSignals,
      providerResultCoverage,
      automationReady: false,
      summary: 'Provider smoke has not been run in the current dogfood report.',
    }
  }

  const unexpectedFailedSteps = currentScenario.steps
    .filter((step) => step.outcome === 'failed')
    .map((step) => step.label)
  const unexpectedBlockedSteps = currentScenario.steps
    .filter(
      (step) =>
        step.outcome === 'blocked' &&
        !isAllowedPhaseFProviderSmokeBlockedStep(step)
    )
    .map((step) => step.label)
  const automationReady =
    unexpectedFailedSteps.length === 0 &&
    unexpectedBlockedSteps.length === 0 &&
    missingProviderKeys.length === 0
  const status: PhaseFProviderSmokeStatus =
    unexpectedFailedSteps.length > 0 || unexpectedBlockedSteps.length > 0
      ? 'failed'
      : currentScenario.counts.blocked > 0
        ? 'blocked'
        : 'passed'

  return {
    scenarioMatched: true,
    manifest: toPhaseFProviderSmokeEvaluationManifest(),
    status,
    passed: currentScenario.counts.passed,
    blocked: currentScenario.counts.blocked,
    failed: currentScenario.counts.failed,
    total: currentScenario.counts.total,
    unexpectedFailedSteps,
    unexpectedBlockedSteps,
    missingProviderKeys,
    providerModes,
    providerResultSignals,
    missingProviderResultSignals,
    providerResultCoverage,
    automationReady,
    summary: automationReady
      ? `Provider smoke is automation-ready: ${currentScenario.counts.passed} passed / ${currentScenario.counts.blocked} blocked / ${currentScenario.counts.failed} failed.`
      : [
          unexpectedFailedSteps.length > 0
            ? `unexpected failed: ${unexpectedFailedSteps.join(', ')}`
            : null,
          unexpectedBlockedSteps.length > 0
            ? `unexpected blocked: ${unexpectedBlockedSteps.join(', ')}`
            : null,
          missingProviderKeys.length > 0
            ? `missing provider keys: ${missingProviderKeys.join(', ')}`
            : null,
        ]
          .filter((item): item is string => item !== null)
          .join(' / '),
  }
}

function resolvePhaseFProviderResultSignal(
  providerMode: string,
  token: string,
  steps: ReadonlyArray<Pick<PhaseEScenarioStepResult, 'label' | 'outcome'>>
): string | null {
  const parts = providerMode
    .split('/')
    .map((part) => part.trim())
    .filter((part) => part.length > 0)

  const providerModeSignal =
    parts.find((part) => part.startsWith(token) || part === token) ?? null

  if (providerModeSignal) {
    return providerModeSignal
  }

  return steps.some(
    (step) =>
      step.outcome === 'passed' &&
      step.label.toLowerCase().includes(token.toLowerCase())
  )
    ? token
    : null
}

function resolvePhaseFProviderResultSignals(
  providerModes: Record<PhaseFProviderSmokeProviderKey, string>,
  steps: ReadonlyArray<Pick<PhaseEScenarioStepResult, 'label' | 'outcome'>>
): Record<PhaseFProviderSmokeProviderKey, string | null> {
  return {
    ...EMPTY_PROVIDER_RESULT_SIGNALS,
    ...Object.fromEntries(
      PHASE_F_PROVIDER_SMOKE_PROVIDER_KEYS.map((key) => [
        key,
        resolvePhaseFProviderResultSignal(
          providerModes[key],
          PHASE_F_PROVIDER_SMOKE_PROVIDER_RESULT_SIGNALS[key],
          steps
        ),
      ])
    ),
  } as Record<PhaseFProviderSmokeProviderKey, string | null>
}

function resolvePhaseFProviderResultCoverage(
  providerResultSignals: Record<PhaseFProviderSmokeProviderKey, string | null>,
  missingProviderResultSignals: PhaseFProviderSmokeProviderKey[]
): PhaseFProviderSmokeEvaluation['providerResultCoverage'] {
  const total = PHASE_F_PROVIDER_SMOKE_PROVIDER_KEYS.length
  const covered = PHASE_F_PROVIDER_SMOKE_PROVIDER_KEYS.filter(
    (key) => providerResultSignals[key] !== null
  ).length
  const missing = missingProviderResultSignals.length

  return {
    covered,
    missing,
    total,
    summary: `${covered}/${total} provider result signals covered`,
  }
}

function toPhaseFProviderSmokeEvaluationManifest(): PhaseFProviderSmokeEvaluation['manifest'] {
  return {
    id: PHASE_F_PROVIDER_SMOKE_MANIFEST.id,
    version: PHASE_F_PROVIDER_SMOKE_MANIFEST.version,
    outputSchemaVersion: PHASE_F_PROVIDER_SMOKE_CONTRACT.outputSchemaVersion,
    scenarioId: PHASE_F_PROVIDER_SMOKE_MANIFEST.scenarioId,
    workflowId: PHASE_F_PROVIDER_SMOKE_MANIFEST.workflowId,
    artifactIds: [...PHASE_F_PROVIDER_SMOKE_MANIFEST.artifactIds],
  }
}

export function isAllowedPhaseFProviderSmokeBlockedStep(
  step: Pick<PhaseEScenarioStepResult, 'label'>
): boolean {
  return PHASE_F_PROVIDER_SMOKE_ALLOWED_BLOCKED_STEP_LABELS.includes(
    step.label as (typeof PHASE_F_PROVIDER_SMOKE_ALLOWED_BLOCKED_STEP_LABELS)[number]
  )
}
