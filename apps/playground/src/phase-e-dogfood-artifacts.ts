import type {
  PhaseEDogfoodActionDefinition,
  PhaseEDogfoodActionId,
} from './phase-e-dogfood-actions'
import type {
  PhaseEDogfoodWorkflowDisplayDefinition,
  PhaseEDogfoodWorkflowId,
} from './phase-e-dogfood-workflows'

export type PhaseEDogfoodArtifactId =
  | 'recommended-handoff-markdown'
  | 'provider-alpha-smoke-markdown'
  | 'provider-alpha-smoke-json'
  | 'recommended-archive-markdown'
  | 'automation-json-snapshot'
  | 'quick-status-summary'

export interface PhaseEDogfoodArtifactDefinition {
  id: PhaseEDogfoodArtifactId
  title: string
  audience: string
  description: string
  whenToUse: string
  workflowId: PhaseEDogfoodWorkflowId
  actionId: PhaseEDogfoodActionId
  contents: string[]
  recommended?: boolean
}

export interface PhaseEDogfoodArtifactDisplayDefinition
  extends PhaseEDogfoodArtifactDefinition {
  workflowTitle: string
  actionButtonLabel: string
}

const PHASE_E_DOGFOOD_ARTIFACT_DEFINITIONS: PhaseEDogfoodArtifactDefinition[] = [
  {
    id: 'recommended-handoff-markdown',
    title: 'Recommended Handoff Markdown',
    audience: 'Handoff',
    description:
      'Run the recommended suite and immediately copy the resulting markdown as the standard Phase E handoff artifact.',
    whenToUse:
      'Use this when you want the fastest reusable artifact for issue notes, handoff docs, or review comments.',
    workflowId: 'recommended-regression',
    actionId: 'run-suite-copy-markdown',
    contents: [
      'recommended suite outcome',
      'runtime context summary',
      'recent diagnostics summary',
      'scenario history snapshot',
    ],
    recommended: true,
  },
  {
    id: 'provider-alpha-smoke-markdown',
    title: 'Provider Alpha Smoke Markdown',
    audience: 'Examples',
    description:
      'Run the Phase F provider smoke path and copy a markdown report that records provider mode and lifecycle outcomes.',
    whenToUse:
      'Use this as the default example or handoff artifact for F1-F5 provider alpha validation.',
    workflowId: 'provider-alpha-smoke',
    actionId: 'run-provider-smoke-copy-markdown',
    contents: [
      'provider attachment signals',
      'provider lifecycle outcomes',
      'runtime context summary',
      'recent diagnostics summary',
    ],
    recommended: true,
  },
  {
    id: 'provider-alpha-smoke-json',
    title: 'Provider Alpha Smoke JSON',
    audience: 'Automation',
    description:
      'Run the Phase F provider smoke path and download a structured JSON payload for scripted checks or CI-adjacent inspection.',
    whenToUse:
      'Use this when an automation needs provider mode, scenario counts, and diagnostics in a machine-readable shape.',
    workflowId: 'provider-alpha-smoke',
    actionId: 'run-provider-smoke-download-json',
    contents: [
      'provider mode fields',
      'provider smoke scenario steps',
      'scenario outcome counts',
      'diagnostics counts',
    ],
    recommended: true,
  },
  {
    id: 'recommended-archive-markdown',
    title: 'Recommended Archive Markdown',
    audience: 'Archive',
    description:
      'Run the recommended suite and download the markdown report as a file for durable Phase E traceability.',
    whenToUse:
      'Use this when you want a file-based artifact for demo bundles, archive folders, or external review packages.',
    workflowId: 'recommended-regression',
    actionId: 'run-suite-download-markdown',
    contents: [
      'recommended suite outcome',
      'runtime context summary',
      'recent diagnostics summary',
      'portable markdown artifact file',
    ],
    recommended: true,
  },
  {
    id: 'automation-json-snapshot',
    title: 'Automation JSON Snapshot',
    audience: 'Automation',
    description:
      'Export the current dogfood report as structured JSON for tooling, scripted analysis, or later machine consumption.',
    whenToUse:
      'Use this when you need a stable structured payload rather than a human-first markdown summary.',
    workflowId: 'recommended-regression',
    actionId: 'download-report-json',
    contents: [
      'current dogfood report snapshot',
      'scenario report structure',
      'runtime labels',
      'diagnostics counts',
    ],
  },
  {
    id: 'quick-status-summary',
    title: 'Quick Status Summary',
    audience: 'Chat',
    description:
      'Copy a lightweight text summary of the current dogfood report for quick status updates or lightweight discussion.',
    whenToUse:
      'Use this when you want a fast summary without carrying the full markdown or JSON artifact out of the playground.',
    workflowId: 'runtime-probe',
    actionId: 'copy-report-text',
    contents: [
      'current scenario headline',
      'outcome counts',
      'runtime context summary',
      'recent history summary',
    ],
  },
]

export function buildPhaseEDogfoodArtifactDisplayDefinitions(
  workflows: PhaseEDogfoodWorkflowDisplayDefinition[],
  actions: PhaseEDogfoodActionDefinition[]
): PhaseEDogfoodArtifactDisplayDefinition[] {
  return PHASE_E_DOGFOOD_ARTIFACT_DEFINITIONS.map((artifact) => {
    const workflow = workflows.find((entry) => entry.id === artifact.workflowId)
    const action = actions.find((entry) => entry.id === artifact.actionId)

    return {
      ...artifact,
      workflowTitle: workflow?.title ?? 'Unknown Workflow',
      actionButtonLabel: action?.buttonLabel ?? 'Run Artifact',
    }
  })
}
