#!/usr/bin/env node

import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  CdpClient,
  formatRuntimeException,
  launchBrowser,
  launchPlaygroundServer,
  openCdpPage,
  parseBrowserJsonResult,
  readArgValue,
  readBackend,
  resolveSmokeUrl,
  waitForHttpOk,
  writeJsonArtifact,
} from './browser-smoke-utils.mjs'

const scriptDir = dirname(fileURLToPath(import.meta.url))
const playgroundRoot = resolve(scriptDir, '..')
const DEFAULT_PLAYGROUND_URL = 'http://127.0.0.1:5173'
const DEFAULT_DEBUG_PORT = 9224
const DEFAULT_TIMEOUT_MS = 120_000
const OUTPUT_SCHEMA_VERSION = 1
const SCENARIO_ID = 'phase-g-compute-hardening'
const WORKFLOW_ID = 'compute-multi-dispatch-hardening'
const REQUIRED_STEP_LABELS = [
  'Compute hardening task registration',
  'Compute hardening dispatch contract',
  'Compute hardening multi-dispatch result',
  'Compute hardening diagnostics summary',
]

async function main() {
  const options = parseArgs(process.argv.slice(2))
  const smokeUrl = resolveSmokeUrl(options)

  if (typeof WebSocket !== 'function') {
    throw new Error('This browser smoke runner requires global WebSocket support.')
  }

  let session = null
  let cleanup = async () => {}
  let serverCleanup = async () => {}

  try {
    if (options.serve) {
      const server = await launchPlaygroundServer(options, playgroundRoot)
      serverCleanup = server.cleanup
      await waitForHttpOk(smokeUrl, options.timeoutMs, server.state)
    }

    session = options.debuggingUrl
      ? { debuggingUrl: options.debuggingUrl, cleanup: async () => {}, state: null }
      : await launchBrowser(options, { tempPrefix: 'cerebro3d-compute-smoke-' })

    cleanup = session.cleanup

    const page = await openCdpPage(session.debuggingUrl, smokeUrl)
    const client = await CdpClient.connect(page.webSocketDebuggerUrl)

    try {
      const result = await runComputeHardeningInPage(client, options, smokeUrl)
      const evaluation = evaluateComputeHardeningReport(result.report)
      const runOutcome = resolveComputeHardeningRunOutcome(evaluation)
      const output = {
        url: smokeUrl,
        requestedBackend: options.backend ?? null,
        outputSchemaVersion: OUTPUT_SCHEMA_VERSION,
        bridgeVersion: result.bridgeVersion,
        statusMessage: result.statusMessage,
        evaluation,
        report: result.report,
        ...runOutcome,
      }
      const summaryOutput = createSummaryOutput(output)

      if (options.output) {
        await writeJsonArtifact(options.output, output)
      }

      if (options.summaryOutput) {
        await writeJsonArtifact(options.summaryOutput, summaryOutput)
      }

      console.log(JSON.stringify(options.summaryOnly ? summaryOutput : output, null, 2))

      if (!runOutcome.ok) {
        process.exitCode = runOutcome.suggestedExitCode
      }
    } finally {
      client.close()
    }
  } finally {
    try {
      if (!options.keepBrowser) await cleanup()
    } finally {
      if (options.serve) await serverCleanup()
    }
  }
}

async function runComputeHardeningInPage(client, options, url) {
  await client.send('Page.enable')
  await client.send('Runtime.enable')
  const loadEvent = client.waitForEvent('Page.loadEventFired', options.timeoutMs)
  await client.send('Page.navigate', { url })
  await loadEvent

  const expression = `
    (async () => {
      const startedAt = Date.now()
      const timeoutMs = ${Number(options.timeoutMs)}

      while (Date.now() - startedAt < timeoutMs) {
        const bridge = window.__CEREBRO3D_PLAYGROUND_AUTOMATION__
        if (bridge?.getSnapshot && bridge?.runComputeHardening) {
          const snapshot = bridge.getSnapshot()
          if (snapshot.engineReady) {
            return JSON.stringify(await bridge.runComputeHardening())
          }
        }
        await new Promise((resolve) => setTimeout(resolve, 50))
      }

      throw new Error('Timed out waiting for Cerebro3D playground compute hardening automation bridge.')
    })()
  `
  const response = await client.send('Runtime.evaluate', {
    expression,
    awaitPromise: true,
    returnByValue: true,
    timeout: options.timeoutMs,
  })

  if (response.exceptionDetails) {
    throw new Error(formatRuntimeException(response.exceptionDetails))
  }

  const value = parseBrowserJsonResult(response.result?.value, 'Compute hardening')

  if (!value?.report) {
    throw new Error('Compute hardening bridge returned no report.')
  }

  return value
}

function evaluateComputeHardeningReport(report) {
  const currentScenario = report?.scenarioReport?.currentScenario ?? null
  const steps = currentScenario?.steps ?? []
  const stepOutcomes = Object.fromEntries(steps.map((step) => [step.label, step.outcome]))
  const missingRequiredSteps = REQUIRED_STEP_LABELS.filter(
    (label) => !Object.hasOwn(stepOutcomes, label)
  )
  const failedSteps = steps.filter((step) => step.outcome === 'failed').map((step) => step.label)
  const blockedSteps = steps.filter((step) => step.outcome === 'blocked').map((step) => step.label)
  const observabilitySummary = resolveComputeHardeningObservabilitySummary(report, steps)
  const scenarioMatched = currentScenario?.scenarioId === SCENARIO_ID
  const hardeningReady =
    scenarioMatched &&
    missingRequiredSteps.length === 0 &&
    failedSteps.length === 0 &&
    blockedSteps.length === 0 &&
    observabilitySummary.dispatchCount >= 2
  const expectedBlocked =
    scenarioMatched &&
    missingRequiredSteps.length === 0 &&
    failedSteps.length === 0 &&
    blockedSteps.length > 0

  return {
    scenarioMatched,
    manifest: {
      id: 'phase-g-compute-hardening-smoke',
      version: 1,
      outputSchemaVersion: OUTPUT_SCHEMA_VERSION,
      scenarioId: SCENARIO_ID,
      workflowId: WORKFLOW_ID,
      requiredStepLabels: REQUIRED_STEP_LABELS,
    },
    status: !scenarioMatched
      ? 'not-run'
      : failedSteps.length > 0
        ? 'failed'
        : blockedSteps.length > 0
          ? 'blocked'
          : 'passed',
    passed: Number(currentScenario?.counts?.passed ?? 0),
    blocked: Number(currentScenario?.counts?.blocked ?? 0),
    failed: Number(currentScenario?.counts?.failed ?? 0),
    total: Number(currentScenario?.counts?.total ?? 0),
    missingRequiredSteps,
    failedSteps,
    blockedSteps,
    observabilitySummary,
    hardeningReady,
    expectedBlocked,
    summary: hardeningReady
      ? `Compute hardening is automation-ready: dispatchCount=${observabilitySummary.dispatchCount}.`
      : expectedBlocked
        ? `Compute hardening is expected-blocked on this runtime: ${blockedSteps.join(', ')}.`
        : [
            !scenarioMatched ? 'scenario not matched' : null,
            missingRequiredSteps.length > 0 ? `missing required steps: ${missingRequiredSteps.join(', ')}` : null,
            failedSteps.length > 0 ? `failed steps: ${failedSteps.join(', ')}` : null,
            blockedSteps.length > 0 ? `blocked steps: ${blockedSteps.join(', ')}` : null,
          ]
            .filter((reason) => reason !== null)
            .join(' / '),
  }
}

function resolveComputeHardeningRunOutcome(evaluation) {
  if (evaluation.hardeningReady || evaluation.expectedBlocked) {
    return {
      ok: true,
      suggestedExitCode: 0,
      reasons: evaluation.expectedBlocked ? ['expected-blocked'] : [],
    }
  }

  if (!evaluation.scenarioMatched) {
    return { ok: false, suggestedExitCode: 2, reasons: ['scenario-not-matched'] }
  }

  return {
    ok: false,
    suggestedExitCode: 1,
    reasons: [
      evaluation.missingRequiredSteps.length > 0 ? 'missing-required-steps' : null,
      evaluation.failedSteps.length > 0 ? 'failed-steps' : null,
      evaluation.blockedSteps.length > 0 ? 'blocked-steps' : null,
    ].filter((reason) => reason !== null),
  }
}

function resolveComputeHardeningObservabilitySummary(report, steps) {
  const detailsByLabel = Object.fromEntries(steps.map((step) => [step.label, step.detail ?? '']))
  const dispatchDetail = detailsByLabel['Compute hardening multi-dispatch result'] ?? ''
  const diagnosticsDetail = detailsByLabel['Compute hardening diagnostics summary'] ?? ''

  return {
    providerMode: report?.runtimeContext?.providers?.compute ?? '-',
    runtimeLabel: report?.runtimeContext?.runtimes?.compute ?? '-',
    dispatchCount: readFirstCount(dispatchDetail),
    diagnostics: readComputeDiagnosticsSummary(diagnosticsDetail),
    dispatchDetail,
    diagnosticsDetail,
  }
}

function readComputeDiagnosticsSummary(detail) {
  return {
    createdPipelineCount: readNamedCount(detail, 'createdPipelines'),
    reusedPipelineCount: readNamedCount(detail, 'reusedPipelines'),
    createdBindGroupLayoutCount: readNamedCount(detail, 'createdBindGroupLayouts'),
    reusedBindGroupLayoutCount: readNamedCount(detail, 'reusedBindGroupLayouts'),
    createdBindGroupCount: readNamedCount(detail, 'createdBindGroups'),
    reusedBindGroupCount: readNamedCount(detail, 'reusedBindGroups'),
    gpuErrorCount: readNamedCount(detail, 'gpuErrors'),
  }
}

function readNamedCount(detail, name) {
  if (typeof detail !== 'string') {
    return 0
  }

  const match = detail.match(new RegExp(`${name}=(\\d+)`))
  return match ? Number(match[1]) : 0
}

function readFirstCount(detail) {
  if (typeof detail !== 'string') {
    return 0
  }

  const match = detail.match(/(\d+)/)
  return match ? Number(match[1]) : 0
}

function createSummaryOutput(output) {
  const evaluation = output.evaluation

  return {
    url: output.url,
    requestedBackend: output.requestedBackend,
    outputSchemaVersion: output.outputSchemaVersion,
    bridgeVersion: output.bridgeVersion,
    statusMessage: output.statusMessage,
    scenarioMatched: evaluation.scenarioMatched,
    hardeningReady: evaluation.hardeningReady,
    expectedBlocked: evaluation.expectedBlocked,
    status: evaluation.status,
    counts: {
      passed: evaluation.passed,
      blocked: evaluation.blocked,
      failed: evaluation.failed,
      total: evaluation.total,
    },
    missingRequiredSteps: evaluation.missingRequiredSteps,
    failedSteps: evaluation.failedSteps,
    blockedSteps: evaluation.blockedSteps,
    observabilitySummary: evaluation.observabilitySummary,
    ok: output.ok,
    suggestedExitCode: output.suggestedExitCode,
    reasons: output.reasons,
  }
}

function parseArgs(args) {
  const options = {
    url: DEFAULT_PLAYGROUND_URL,
    backend: null,
    debuggingUrl: null,
    browser: null,
    debugPort: DEFAULT_DEBUG_PORT,
    timeoutMs: DEFAULT_TIMEOUT_MS,
    keepBrowser: false,
    headed: false,
    serve: false,
    output: null,
    summaryOutput: null,
    summaryOnly: false,
  }

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index]

    if (arg === '--') continue
    else if (arg === '--url') options.url = readArgValue(args, (index += 1), arg)
    else if (arg === '--debugging-url') options.debuggingUrl = readArgValue(args, (index += 1), arg)
    else if (arg === '--browser') options.browser = resolve(readArgValue(args, (index += 1), arg))
    else if (arg === '--debug-port') options.debugPort = Number(readArgValue(args, (index += 1), arg))
    else if (arg === '--timeout-ms') options.timeoutMs = Number(readArgValue(args, (index += 1), arg))
    else if (arg === '--keep-browser') options.keepBrowser = true
    else if (arg === '--headed') options.headed = true
    else if (arg === '--serve') options.serve = true
    else if (arg === '--backend') options.backend = readBackend(readArgValue(args, (index += 1), arg))
    else if (arg === '--output') options.output = resolve(readArgValue(args, (index += 1), arg))
    else if (arg === '--summary-output') options.summaryOutput = resolve(readArgValue(args, (index += 1), arg))
    else if (arg === '--summary-only') options.summaryOnly = true
    else if (arg === '--help' || arg === '-h') {
      printHelp()
      process.exit(0)
    } else {
      throw new Error(`Unknown argument: ${arg}`)
    }
  }

  return options
}

function printHelp() {
  console.log(`Run Phase G compute hardening smoke in a real browser through Chrome DevTools Protocol.

Usage:
  node scripts/run-phase-g-compute-hardening-browser-smoke.mjs [options]

Options:
  --url <url>              Playground URL. Default: ${DEFAULT_PLAYGROUND_URL}
  --backend <backend>      Request auto, webgl, or webgpu through ?backend=. Default: page default.
  --debugging-url <url>    Existing Chrome/Edge remote debugging URL.
  --browser <path>         Chrome/Edge executable path.
  --debug-port <port>      Remote debugging port when launching. Default: ${DEFAULT_DEBUG_PORT}
  --timeout-ms <ms>        Browser and scenario timeout. Default: ${DEFAULT_TIMEOUT_MS}
  --keep-browser           Leave launched browser running after smoke.
  --headed                 Launch a visible browser instead of headless.
  --serve                  Start a temporary Vite playground server before smoke.
  --output <path>          Write full report/evaluation JSON.
  --summary-output <path>  Write compact summary JSON.
  --summary-only           Print compact evaluation JSON to stdout; --output still writes full JSON.
`)
}

export {
  evaluateComputeHardeningReport,
  resolveComputeHardeningRunOutcome,
  createSummaryOutput,
}

if (resolve(process.argv[1] ?? '') === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : String(error))
    process.exitCode = 2
  })
}
