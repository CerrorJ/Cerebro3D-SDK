import {
  formatPhaseEScenarioReportText,
  type PhaseEScenarioReportSnapshot,
} from './phase-e-scenarios'

export type PhaseEDogfoodReportFormat = 'json' | 'text' | 'markdown'
export type PhaseEDogfoodXRRuntimeKind =
  | 'provider-smoke'
  | 'webxr-api'
  | 'unknown'

interface PhaseEDogfoodReportExportPayload {
  content: string
  contentType: string
  extension: string
}

export interface PhaseEDogfoodReportRuntimeContext {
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
  xrEnvironment: {
    secureContext: boolean
    xrApiAvailable: boolean
    providerBacked: boolean
    runtimeKind: PhaseEDogfoodXRRuntimeKind
  }
  diagnostics: {
    recentIssueCount: number
    recentEventCount: number
    latestIssueTitle: string | null
    latestEventTitle: string | null
  }
}

export interface PhaseEDogfoodReportSnapshot {
  generatedAt: number
  scenarioReport: PhaseEScenarioReportSnapshot
  runtimeContext: PhaseEDogfoodReportRuntimeContext
}

const formatTimestamp = (timestamp: number): string =>
  new Date(timestamp).toLocaleString('zh-CN', {
    hour12: false,
  })

const formatMarkdownScenarioReport = (
  snapshot: PhaseEScenarioReportSnapshot
): string => {
  const lines: string[] = []

  lines.push('# Phase E Scenario Report')
  lines.push('')
  lines.push(`Generated At: ${formatTimestamp(snapshot.generatedAt)}`)
  lines.push('')

  if (snapshot.currentScenario) {
    const current = snapshot.currentScenario
    lines.push('## Current Scenario')
    lines.push('')
    lines.push(`- Scenario: ${current.scenarioTitle}`)
    lines.push(`- Status: ${current.label}`)
    lines.push(
      `- Counts: ${current.counts.passed} passed / ${current.counts.blocked} blocked / ${current.counts.failed} failed / ${current.counts.total} total`
    )
    lines.push(`- Summary: ${current.summary.detail}`)
    lines.push(`- Expectation: ${current.expectation}`)
    lines.push('')
  }

  lines.push('## Recent History')
  lines.push('')

  if (snapshot.recentHistory.length === 0) {
    lines.push('- none')
    return lines.join('\n')
  }

  snapshot.recentHistory.forEach((record) => {
    lines.push(`### ${record.scenarioTitle}`)
    lines.push('')
    lines.push(`- Timestamp: ${formatTimestamp(record.timestamp)}`)
    lines.push(`- Status: ${record.label}`)
    lines.push(
      `- Counts: ${record.counts.passed} passed / ${record.counts.blocked} blocked / ${record.counts.failed} failed / ${record.counts.total} total`
    )
    lines.push(`- Summary: ${record.summary.detail}`)
    lines.push('')
  })

  return lines.join('\n')
}

export function buildPhaseEDogfoodReportSnapshot(
  scenarioReport: PhaseEScenarioReportSnapshot,
  runtimeContext: PhaseEDogfoodReportRuntimeContext,
  generatedAt = Date.now()
): PhaseEDogfoodReportSnapshot {
  return {
    generatedAt,
    scenarioReport,
    runtimeContext,
  }
}

const formatMarkdownDogfoodReport = (
  snapshot: PhaseEDogfoodReportSnapshot
): string => {
  const lines: string[] = []

  lines.push('# Phase E Dogfood Report')
  lines.push('')
  lines.push(`Generated At: ${formatTimestamp(snapshot.generatedAt)}`)
  lines.push('')
  lines.push('## Runtime Context')
  lines.push('')
  lines.push(`- Backend: ${snapshot.runtimeContext.backend}`)
  lines.push(`- Features: ${snapshot.runtimeContext.features}`)
  lines.push(`- Scene: ${snapshot.runtimeContext.scene}`)
  lines.push(`- Viewport: ${snapshot.runtimeContext.viewport}`)
  lines.push(`- Selection: ${snapshot.runtimeContext.selection}`)
  lines.push(`- TSL: ${snapshot.runtimeContext.runtimes.tsl}`)
  lines.push(`- Compute: ${snapshot.runtimeContext.runtimes.compute}`)
  lines.push(`- WebGPU PostFX: ${snapshot.runtimeContext.runtimes.webgpuPostfx}`)
  lines.push(`- XR: ${snapshot.runtimeContext.runtimes.xr}`)
  lines.push(`- Physics: ${snapshot.runtimeContext.runtimes.physics}`)
  lines.push(`- TSL Provider: ${snapshot.runtimeContext.providers.tsl}`)
  lines.push(`- Compute Provider: ${snapshot.runtimeContext.providers.compute}`)
  lines.push(
    `- WebGPU PostFX Provider: ${snapshot.runtimeContext.providers.webgpuPostfx}`
  )
  lines.push(`- XR Provider: ${snapshot.runtimeContext.providers.xr}`)
  lines.push(`- Physics Provider: ${snapshot.runtimeContext.providers.physics}`)
  lines.push(
    `- XR Environment: secure=${snapshot.runtimeContext.xrEnvironment.secureContext} / api=${snapshot.runtimeContext.xrEnvironment.xrApiAvailable} / provider=${snapshot.runtimeContext.xrEnvironment.providerBacked} / runtime=${snapshot.runtimeContext.xrEnvironment.runtimeKind}`
  )
  lines.push(
    `- Diagnostics: ${snapshot.runtimeContext.diagnostics.recentIssueCount} issues / ${snapshot.runtimeContext.diagnostics.recentEventCount} events`
  )

  if (snapshot.runtimeContext.diagnostics.latestIssueTitle) {
    lines.push(
      `- Latest Issue: ${snapshot.runtimeContext.diagnostics.latestIssueTitle}`
    )
  }

  if (snapshot.runtimeContext.diagnostics.latestEventTitle) {
    lines.push(
      `- Latest Event: ${snapshot.runtimeContext.diagnostics.latestEventTitle}`
    )
  }

  lines.push('')
  lines.push(formatMarkdownScenarioReport(snapshot.scenarioReport))

  return lines.join('\n')
}

export function serializePhaseEDogfoodReport(
  snapshot: PhaseEDogfoodReportSnapshot,
  format: PhaseEDogfoodReportFormat
): PhaseEDogfoodReportExportPayload {
  if (format === 'json') {
    return {
      content: JSON.stringify(snapshot, null, 2),
      contentType: 'application/json;charset=utf-8',
      extension: 'json',
    }
  }

  if (format === 'markdown') {
    return {
      content: formatMarkdownDogfoodReport(snapshot),
      contentType: 'text/markdown;charset=utf-8',
      extension: 'md',
    }
  }

  const runtimeLines = [
    `Backend: ${snapshot.runtimeContext.backend}`,
    `Features: ${snapshot.runtimeContext.features}`,
    `Scene: ${snapshot.runtimeContext.scene}`,
    `Viewport: ${snapshot.runtimeContext.viewport}`,
    `Selection: ${snapshot.runtimeContext.selection}`,
    `TSL: ${snapshot.runtimeContext.runtimes.tsl}`,
    `Compute: ${snapshot.runtimeContext.runtimes.compute}`,
    `WebGPU PostFX: ${snapshot.runtimeContext.runtimes.webgpuPostfx}`,
    `XR: ${snapshot.runtimeContext.runtimes.xr}`,
    `Physics: ${snapshot.runtimeContext.runtimes.physics}`,
    `TSL Provider: ${snapshot.runtimeContext.providers.tsl}`,
    `Compute Provider: ${snapshot.runtimeContext.providers.compute}`,
    `WebGPU PostFX Provider: ${snapshot.runtimeContext.providers.webgpuPostfx}`,
    `XR Provider: ${snapshot.runtimeContext.providers.xr}`,
    `Physics Provider: ${snapshot.runtimeContext.providers.physics}`,
    `XR Environment: secure=${snapshot.runtimeContext.xrEnvironment.secureContext} / api=${snapshot.runtimeContext.xrEnvironment.xrApiAvailable} / provider=${snapshot.runtimeContext.xrEnvironment.providerBacked} / runtime=${snapshot.runtimeContext.xrEnvironment.runtimeKind}`,
    `Diagnostics: ${snapshot.runtimeContext.diagnostics.recentIssueCount} issues / ${snapshot.runtimeContext.diagnostics.recentEventCount} events`,
    snapshot.runtimeContext.diagnostics.latestIssueTitle
      ? `Latest Issue: ${snapshot.runtimeContext.diagnostics.latestIssueTitle}`
      : null,
    snapshot.runtimeContext.diagnostics.latestEventTitle
      ? `Latest Event: ${snapshot.runtimeContext.diagnostics.latestEventTitle}`
      : null,
  ].filter((line): line is string => line !== null)

  return {
    content: [
      'Phase E Dogfood Report',
      `Generated At: ${formatTimestamp(snapshot.generatedAt)}`,
      '',
      ...runtimeLines,
      '',
      formatPhaseEScenarioReportText(snapshot.scenarioReport),
    ].join('\n'),
    contentType: 'text/plain;charset=utf-8',
    extension: 'txt',
  }
}

export function createPhaseEDogfoodReportFileName(
  generatedAt: number,
  format: PhaseEDogfoodReportFormat
): string {
  const { extension } = serializePhaseEDogfoodReport(
    {
      generatedAt,
      scenarioReport: {
        generatedAt,
        currentScenario: null,
        recentHistory: [],
      },
      runtimeContext: {
        backend: '-',
        features: '-',
        scene: '-',
        viewport: '-',
        selection: '-',
        runtimes: {
          tsl: '-',
          compute: '-',
          webgpuPostfx: '-',
          xr: '-',
          physics: '-',
        },
        providers: {
          tsl: '-',
          compute: '-',
          webgpuPostfx: '-',
          xr: '-',
          physics: '-',
        },
        xrEnvironment: {
          secureContext: false,
          xrApiAvailable: false,
          providerBacked: false,
          runtimeKind: 'unknown',
        },
        diagnostics: {
          recentIssueCount: 0,
          recentEventCount: 0,
          latestIssueTitle: null,
          latestEventTitle: null,
        },
      },
    },
    format
  )
  const timestamp = new Date(generatedAt).toISOString().replace(/[:.]/g, '-')

  return `phase-e-dogfood-report-${timestamp}.${extension}`
}
