import type { PhaseEDogfoodReportFormat } from './phase-e-report'
import type { PhaseEScenarioId } from './phase-e-scenarios'

export type PhaseEDogfoodActionId =
  | 'run-suite-copy-markdown'
  | 'run-suite-download-markdown'
  | 'run-provider-smoke-copy-markdown'
  | 'run-provider-smoke-download-json'
  | 'copy-report-json'
  | 'copy-report-text'
  | 'copy-report-markdown'
  | 'download-report-json'
  | 'download-report-text'
  | 'download-report-markdown'

export interface PhaseEDogfoodActionDefinition {
  id: PhaseEDogfoodActionId
  title: string
  buttonLabel: string
  description: string
  tone: 'primary' | 'secondary'
  recommended?: boolean
}

export interface PhaseEDogfoodActionPlan {
  operation: 'copy-report' | 'download-report'
  format: PhaseEDogfoodReportFormat
  runScenarioId?: PhaseEScenarioId
}

const PHASE_E_DOGFOOD_ACTION_PLANS: Record<
  PhaseEDogfoodActionId,
  PhaseEDogfoodActionPlan
> = {
  'run-suite-copy-markdown': {
    operation: 'copy-report',
    format: 'markdown',
    runScenarioId: 'phase-e-suite',
  },
  'run-suite-download-markdown': {
    operation: 'download-report',
    format: 'markdown',
    runScenarioId: 'phase-e-suite',
  },
  'run-provider-smoke-copy-markdown': {
    operation: 'copy-report',
    format: 'markdown',
    runScenarioId: 'provider-smoke-suite',
  },
  'run-provider-smoke-download-json': {
    operation: 'download-report',
    format: 'json',
    runScenarioId: 'provider-smoke-suite',
  },
  'copy-report-json': {
    operation: 'copy-report',
    format: 'json',
  },
  'copy-report-text': {
    operation: 'copy-report',
    format: 'text',
  },
  'copy-report-markdown': {
    operation: 'copy-report',
    format: 'markdown',
  },
  'download-report-json': {
    operation: 'download-report',
    format: 'json',
  },
  'download-report-text': {
    operation: 'download-report',
    format: 'text',
  },
  'download-report-markdown': {
    operation: 'download-report',
    format: 'markdown',
  },
}

export const PHASE_E_DOGFOOD_ACTION_DEFINITIONS: PhaseEDogfoodActionDefinition[] =
  [
    {
      id: 'run-suite-copy-markdown',
      title: 'Recommended Run + Copy',
      buttonLabel: 'Run Suite + Copy Markdown',
      description:
        'Run the recommended suite first, then copy the latest dogfood report markdown in one step.',
      tone: 'primary',
      recommended: true,
    },
    {
      id: 'run-suite-download-markdown',
      title: 'Recommended Run + Download',
      buttonLabel: 'Run Suite + Download Markdown',
      description:
        'Run the recommended suite first, then download the latest dogfood report markdown in one step.',
      tone: 'secondary',
      recommended: true,
    },
    {
      id: 'run-provider-smoke-copy-markdown',
      title: 'Provider Smoke + Copy',
      buttonLabel: 'Run Provider Smoke + Copy',
      description:
        'Run the Phase F provider smoke path, then copy the resulting markdown report for examples or handoff.',
      tone: 'primary',
      recommended: true,
    },
    {
      id: 'run-provider-smoke-download-json',
      title: 'Provider Smoke JSON',
      buttonLabel: 'Run Provider Smoke + Download JSON',
      description:
        'Run the Phase F provider smoke path and download the structured report payload for automation.',
      tone: 'secondary',
    },
    {
      id: 'copy-report-json',
      title: 'Copy JSON',
      buttonLabel: 'Copy Report JSON',
      description:
        'Copy the current dogfood report as structured JSON for tooling, issue logs, or automation.',
      tone: 'secondary',
    },
    {
      id: 'copy-report-text',
      title: 'Copy Summary',
      buttonLabel: 'Copy Report Summary',
      description:
        'Copy the current dogfood report as a plain-text summary for quick handoff or chat sharing.',
      tone: 'secondary',
    },
    {
      id: 'copy-report-markdown',
      title: 'Copy Markdown',
      buttonLabel: 'Copy Report Markdown',
      description:
        'Copy the current dogfood report as markdown for docs, issues, or handoff notes.',
      tone: 'secondary',
    },
    {
      id: 'download-report-json',
      title: 'Download JSON',
      buttonLabel: 'Download Report JSON',
      description:
        'Download the current dogfood report as JSON for later inspection or external processing.',
      tone: 'secondary',
    },
    {
      id: 'download-report-text',
      title: 'Download Summary',
      buttonLabel: 'Download Report Summary',
      description:
        'Download the current dogfood report as a plain-text summary for lightweight record keeping.',
      tone: 'secondary',
    },
    {
      id: 'download-report-markdown',
      title: 'Download Markdown',
      buttonLabel: 'Download Report Markdown',
      description:
        'Download the current dogfood report as markdown for formal example, demo, or handoff output.',
      tone: 'secondary',
    },
  ]

export function getPhaseEDogfoodActionPlan(
  actionId: PhaseEDogfoodActionId
): PhaseEDogfoodActionPlan {
  const plan = PHASE_E_DOGFOOD_ACTION_PLANS[actionId]

  if (!plan) {
    throw new Error(`Unknown Phase E dogfood action: ${actionId}`)
  }

  return plan
}
