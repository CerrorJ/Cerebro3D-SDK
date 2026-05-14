import type {
  PhaseEDogfoodActionDefinition,
  PhaseEDogfoodActionId,
} from './phase-e-dogfood-actions'
import type {
  PhaseEScenarioDefinition,
  PhaseEScenarioId,
} from './phase-e-scenarios'

export type PhaseEDogfoodWorkflowId =
  | 'recommended-regression'
  | 'provider-alpha-smoke'
  | 'runtime-probe'
  | 'selection-lifecycle-validation'
  | 'repeatability-validation'

export interface PhaseEDogfoodWorkflowStep {
  label: string
  detail: string
}

export interface PhaseEDogfoodWorkflowDefinition {
  id: PhaseEDogfoodWorkflowId
  title: string
  badge: string
  description: string
  expectation: string
  recommended?: boolean
  primaryScenarioId?: PhaseEScenarioId
  primaryActionId?: PhaseEDogfoodActionId
  steps: PhaseEDogfoodWorkflowStep[]
}

export interface PhaseEDogfoodWorkflowDisplayDefinition
  extends PhaseEDogfoodWorkflowDefinition {
  primaryButtonLabel: string
}

const PHASE_E_DOGFOOD_WORKFLOW_DEFINITIONS: PhaseEDogfoodWorkflowDefinition[] = [
  {
    id: 'recommended-regression',
    title: 'Recommended Regression Flow',
    badge: 'Suite + Export',
    description:
      'Run the standard Phase E regression path, then carry the resulting dogfood report out as markdown.',
    expectation:
      'Use this when you want the default "run -> interpret -> export" path with the least manual coordination.',
    recommended: true,
    primaryActionId: 'run-suite-copy-markdown',
    steps: [
      {
        label: 'Run Recommended Suite',
        detail:
          'Covers unsupported probing, selection lifecycle validation, and repeatability verification in the intended order.',
      },
      {
        label: 'Review Structured Outcome Counts',
        detail:
          'Check whether the run stayed within passed / blocked expectations or surfaced an unexpected failure.',
      },
      {
        label: 'Carry Out Markdown Report',
        detail:
          'Use the exported markdown as the standard Phase E handoff, example, or issue note artifact.',
      },
    ],
  },
  {
    id: 'provider-alpha-smoke',
    title: 'Provider Alpha Smoke Flow',
    badge: 'Phase F',
    description:
      'Run the provider-backed sample path across Compute, TSL, WebGPU PostFX, XR, and Physics, then export the result.',
    expectation:
      'Use this as the first Phase F examples/automation smoke path. Blocked is acceptable when selection, WebXR, or backend prerequisites are missing; failed indicates provider regression.',
    recommended: true,
    primaryActionId: 'run-provider-smoke-copy-markdown',
    steps: [
      {
        label: 'Check Provider Attachment',
        detail:
          'Verifies the sample tasks, effects, sessions, and backends expose providerAttached before driving runtime lifecycle.',
      },
      {
        label: 'Run Provider Lifecycle',
        detail:
          'Exercises dispatch, activate, enable, start, step, stop, and cleanup paths where current runtime preconditions allow.',
      },
      {
        label: 'Export Provider Report',
        detail:
          'Carries out a report with provider mode and scenario outcome details for examples, handoff, or automation.',
      },
    ],
  },
  {
    id: 'runtime-probe',
    title: 'Runtime Probe Flow',
    badge: 'Support Probe',
    description:
      'Probe Compute, WebGPU PostFX, and XR on the current runtime to classify support vs. expected blocked paths.',
    expectation:
      'Use this when you need to distinguish unsupported/degraded conditions from actual regressions on the current backend.',
    primaryScenarioId: 'unsupported-sweep',
    steps: [
      {
        label: 'Run Unsupported Sweep',
        detail:
          'Exercises Compute, WebGPU PostFX, and XR against the current backend and API surface.',
      },
      {
        label: 'Interpret Blocked vs Failed',
        detail:
          'Blocked is acceptable when support or feature gates are missing; failed deserves follow-up.',
      },
    ],
  },
  {
    id: 'selection-lifecycle-validation',
    title: 'Selection Lifecycle Flow',
    badge: 'Selection Bound',
    description:
      'Validate whether the current selection can drive the TSL and Physics lifecycle path from activation through cleanup.',
    expectation:
      'Use this when you want to verify object-bound runtime coordination rather than backend-level support probing.',
    primaryScenarioId: 'selection-lifecycle-sweep',
    steps: [
      {
        label: 'Prepare a Selection',
        detail:
          'Choose a scene object so the flow can bind TSL and Physics work to a real runtime owner.',
      },
      {
        label: 'Run Lifecycle Sweep',
        detail:
          'Exercises activate / start / step / stop / deactivate as one continuous path.',
      },
      {
        label: 'Inspect Symmetry',
        detail:
          'Look for blocked preconditions or failed teardown signals that would indicate lifecycle asymmetry.',
      },
    ],
  },
  {
    id: 'repeatability-validation',
    title: 'Repeatability Flow',
    badge: 'Re-entry Check',
    description:
      'Validate whether cleanup really releases enough coordination to re-enter the same TSL/Physics path safely.',
    expectation:
      'Use this when the first pass succeeds and you need to know whether repeated entry is still stable.',
    primaryScenarioId: 'repeatability-sweep',
    steps: [
      {
        label: 'Run Repeatability Sweep',
        detail:
          'Performs first entry, cleanup, second entry, and final cleanup as one structured regression check.',
      },
      {
        label: 'Compare First vs Second Pass',
        detail:
          'A second-pass failure after a first-pass success is stronger evidence of cleanup or re-entry regression.',
      },
    ],
  },
]

export function buildPhaseEDogfoodWorkflowDisplayDefinitions(
  scenarios: PhaseEScenarioDefinition[],
  actions: PhaseEDogfoodActionDefinition[]
): PhaseEDogfoodWorkflowDisplayDefinition[] {
  return PHASE_E_DOGFOOD_WORKFLOW_DEFINITIONS.map((workflow) => {
    const action = workflow.primaryActionId
      ? actions.find((entry) => entry.id === workflow.primaryActionId)
      : null
    const scenario = workflow.primaryScenarioId
      ? scenarios.find((entry) => entry.id === workflow.primaryScenarioId)
      : null

    return {
      ...workflow,
      primaryButtonLabel:
        action?.buttonLabel ?? scenario?.buttonLabel ?? 'Run Workflow',
    }
  })
}
