#!/usr/bin/env node

import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const scriptDir = dirname(fileURLToPath(import.meta.url))
const playgroundRoot = resolve(scriptDir, '..')
const DEFAULT_PLAYGROUND_URL = 'http://127.0.0.1:5173'
const DEFAULT_DEBUG_PORT = 9228
const DEFAULT_TIMEOUT_MS = 120_000
const OUTPUT_SCHEMA_VERSION = 1
const SCENARIO_ID = 'phase-g-xr-hardening'
const WORKFLOW_ID = 'xr-session-result-hardening'
const REQUIRED_STEP_LABELS = [
  'XR hardening provider attachment',
  'XR hardening binding contract',
  'XR hardening start result',
  'XR hardening metrics summary',
  'XR hardening cleanup',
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
      const server = await launchPlaygroundServer(options)
      serverCleanup = server.cleanup
      await waitForHttpOk(smokeUrl, options.timeoutMs, server.state)
    }

    session = options.debuggingUrl
      ? { debuggingUrl: options.debuggingUrl, cleanup: async () => {}, state: null }
      : await launchBrowser(options)

    cleanup = session.cleanup

    const page = await openCdpPage(session.debuggingUrl, smokeUrl)
    const client = await CdpClient.connect(page.webSocketDebuggerUrl)

    try {
      const result = await runXRHardeningInPage(client, options, smokeUrl)
      const evaluation = evaluateXRHardeningReport(result.report)
      const runOutcome = resolveXRHardeningRunOutcome(evaluation, options)
      const output = {
        url: smokeUrl,
        requestedBackend: options.backend ?? null,
        requestedXRRuntime: options.xrRuntime,
        requestedUserActivation: options.userActivation,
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
    if (!options.keepBrowser) {
      await cleanup()
    }

    if (options.serve) {
      await serverCleanup()
    }
  }
}

async function launchPlaygroundServer(options) {
  const viteBin = resolve(playgroundRoot, 'node_modules/vite/bin/vite.js')

  if (!existsSync(viteBin)) {
    throw new Error(`Unable to locate Vite CLI at ${viteBin}.`)
  }

  const serverUrl = new URL(options.url)
  const host = serverUrl.hostname || '127.0.0.1'
  const port = serverUrl.port || (serverUrl.protocol === 'https:' ? '443' : '80')
  const child = spawn(process.execPath, [viteBin, '--host', host, '--port', port, '--strictPort'], {
    cwd: playgroundRoot,
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
  })
  const state = createChildProcessState(child)

  return {
    state,
    cleanup: async () => {
      await terminateChildProcess(child, state)
    },
  }
}

async function launchBrowser(options) {
  const browserPath = options.browser ?? findBrowserExecutable()

  if (!browserPath) {
    throw new Error('Unable to locate Chrome or Edge. Pass --browser <path> or --debugging-url <url>.')
  }

  const userDataDir = await mkdtemp(join(tmpdir(), 'cerebro3d-xr-smoke-'))
  const debuggingUrl = `http://127.0.0.1:${options.debugPort}`
  const args = createBrowserLaunchArgs(options, userDataDir)

  const child = spawn(browserPath, args, {
    stdio: ['ignore', 'ignore', 'pipe'],
    windowsHide: true,
  })
  const state = createChildProcessState(child)

  await waitForCdp(debuggingUrl, options.timeoutMs, state)

  return {
    debuggingUrl,
    state,
    cleanup: async () => {
      await terminateChildProcess(child, state)
      await rm(userDataDir, { recursive: true, force: true })
    },
  }
}

async function openCdpPage(debuggingUrl, url) {
  const encodedUrl = encodeURIComponent(url)
  let response = await fetch(`${debuggingUrl}/json/new?${encodedUrl}`, { method: 'PUT' })

  if (!response.ok && response.status === 405) {
    response = await fetch(`${debuggingUrl}/json/new?${encodedUrl}`)
  }

  if (!response.ok) {
    throw new Error(`Unable to open CDP page: ${response.status} ${response.statusText}`)
  }

  const page = await response.json()

  if (!page.webSocketDebuggerUrl) {
    throw new Error('CDP did not return a page websocket URL.')
  }

  return page
}

async function runXRHardeningInPage(client, options, url) {
  await client.send('Page.enable')
  await client.send('Runtime.enable')
  const loadEvent = client.waitForEvent('Page.loadEventFired', options.timeoutMs)
  await client.send('Page.navigate', { url })
  await loadEvent

  await waitForXRHardeningBridge(client, options)

  const value =
    options.userActivation === 'click'
      ? await runXRHardeningFromClick(client, options)
      : await runXRHardeningFromEvaluate(client, options)

  if (!value?.report) {
    throw new Error('XR hardening bridge returned no report.')
  }

  return value
}

async function waitForXRHardeningBridge(client, options) {
  const expression = `
    (async () => {
      const startedAt = Date.now()
      const timeoutMs = ${Number(options.timeoutMs)}

      while (Date.now() - startedAt < timeoutMs) {
        const bridge = window.__CEREBRO3D_PLAYGROUND_AUTOMATION__
        if (bridge?.getSnapshot && bridge?.runXRHardening) {
          const snapshot = bridge.getSnapshot()
          if (snapshot.engineReady) {
            return true
          }
        }
        await new Promise((resolve) => setTimeout(resolve, 50))
      }

      throw new Error('Timed out waiting for Cerebro3D playground XR hardening automation bridge.')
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
}

async function runXRHardeningFromEvaluate(client, options) {
  const response = await client.send('Runtime.evaluate', {
    expression: `
      (async () => {
        const bridge = window.__CEREBRO3D_PLAYGROUND_AUTOMATION__
        if (!bridge?.runXRHardening) {
          throw new Error('XR hardening bridge unavailable.')
        }
        return JSON.stringify(await bridge.runXRHardening())
      })()
    `,
    awaitPromise: true,
    returnByValue: true,
    timeout: options.timeoutMs,
  })

  if (response.exceptionDetails) {
    throw new Error(formatRuntimeException(response.exceptionDetails))
  }

  const value = parseBrowserJsonResult(response.result?.value)
  return value
}

async function runXRHardeningFromClick(client, options) {
  const activationTarget = await client.send('Runtime.evaluate', {
    expression: `
      (() => {
        window.__CEREBRO3D_XR_HARDENING_CLICK_RESULT__ = null
        const previousButton = document.getElementById('__cerebro3d_xr_activation_button__')
        previousButton?.remove()

        const button = document.createElement('button')
        button.id = '__cerebro3d_xr_activation_button__'
        button.type = 'button'
        button.textContent = 'Run XR hardening'
        button.style.position = 'fixed'
        button.style.left = '16px'
        button.style.top = '16px'
        button.style.zIndex = '2147483647'
        button.style.padding = '10px 14px'
        button.style.border = '1px solid #111827'
        button.style.background = '#ffffff'
        button.style.color = '#111827'
        button.style.font = '14px system-ui, sans-serif'
        document.body.appendChild(button)

        button.addEventListener('click', () => {
          window.__CEREBRO3D_XR_HARDENING_CLICK_RESULT__ = (async () => {
            const bridge = window.__CEREBRO3D_PLAYGROUND_AUTOMATION__
            if (!bridge?.runXRHardening) {
              throw new Error('XR hardening bridge unavailable.')
            }
            return JSON.stringify(await bridge.runXRHardening())
          })()
        }, { once: true })

        const rect = button.getBoundingClientRect()
        return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }
      })()
    `,
    returnByValue: true,
    timeout: options.timeoutMs,
  })

  if (activationTarget.exceptionDetails) {
    throw new Error(formatRuntimeException(activationTarget.exceptionDetails))
  }

  const point = activationTarget.result?.value

  if (!Number.isFinite(point?.x) || !Number.isFinite(point?.y)) {
    throw new Error('Unable to resolve XR hardening activation button position.')
  }

  await client.send('Input.dispatchMouseEvent', {
    type: 'mouseMoved',
    x: point.x,
    y: point.y,
    button: 'none',
  })
  await client.send('Input.dispatchMouseEvent', {
    type: 'mousePressed',
    x: point.x,
    y: point.y,
    button: 'left',
    clickCount: 1,
  })
  await client.send('Input.dispatchMouseEvent', {
    type: 'mouseReleased',
    x: point.x,
    y: point.y,
    button: 'left',
    clickCount: 1,
  })

  const response = await client.send('Runtime.evaluate', {
    expression: `
      (async () => {
        const startedAt = Date.now()
        const timeoutMs = ${Number(options.timeoutMs)}

        while (Date.now() - startedAt < timeoutMs) {
          const result = window.__CEREBRO3D_XR_HARDENING_CLICK_RESULT__
          if (result) {
            return await result
          }
          await new Promise((resolve) => setTimeout(resolve, 50))
        }

        throw new Error('Timed out waiting for XR hardening click activation result.')
      })()
    `,
    awaitPromise: true,
    returnByValue: true,
    timeout: options.timeoutMs,
  })

  if (response.exceptionDetails) {
    throw new Error(formatRuntimeException(response.exceptionDetails))
  }

  await client.send('Runtime.evaluate', {
    expression: `
      (() => {
        document.getElementById('__cerebro3d_xr_activation_button__')?.remove()
      })()
    `,
    returnByValue: true,
  })

  const value = parseBrowserJsonResult(response.result?.value)
  return value
}

function evaluateXRHardeningReport(report) {
  const currentScenario = report?.scenarioReport?.currentScenario ?? null
  const steps = currentScenario?.steps ?? []
  const stepOutcomes = Object.fromEntries(steps.map((step) => [step.label, step.outcome]))
  const missingRequiredSteps = REQUIRED_STEP_LABELS.filter(
    (label) => !Object.hasOwn(stepOutcomes, label)
  )
  const failedSteps = steps.filter((step) => step.outcome === 'failed').map((step) => step.label)
  const blockedSteps = steps.filter((step) => step.outcome === 'blocked').map((step) => step.label)
  const observabilitySummary = resolveXRHardeningObservabilitySummary(report, steps)
  const realDevicePreflight = resolveXRRealDevicePreflight(observabilitySummary)
  const scenarioMatched = currentScenario?.scenarioId === SCENARIO_ID
  const hardeningReady =
    scenarioMatched &&
    missingRequiredSteps.length === 0 &&
    failedSteps.length === 0 &&
    blockedSteps.length === 0 &&
    observabilitySummary.capabilityBindingCount >= 2 &&
    observabilitySummary.runtimeBindingCount >= 2 &&
    observabilitySummary.requiredCapabilityCount >= 1
  const expectedBlocked =
    scenarioMatched &&
    missingRequiredSteps.length === 0 &&
    failedSteps.length === 0 &&
    blockedSteps.length > 0

  return {
    scenarioMatched,
    manifest: {
      id: 'phase-g-xr-hardening-smoke',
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
    realDevicePreflight,
    hardeningReady,
    expectedBlocked,
    summary: hardeningReady
      ? `XR hardening is automation-ready: capabilityBindings=${observabilitySummary.capabilityBindingCount}, runtimeBindings=${observabilitySummary.runtimeBindingCount}.`
      : expectedBlocked
        ? `XR hardening is expected-blocked on this runtime: ${blockedSteps.join(', ')}.`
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

function resolveXRHardeningRunOutcome(evaluation, options = {}) {
  if (!evaluation.scenarioMatched) {
    return { ok: false, suggestedExitCode: 2, reasons: ['scenario-not-matched'] }
  }

  const smokePassed = evaluation.hardeningReady || evaluation.expectedBlocked

  if (!smokePassed) {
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

  if (
    options.requireRealDevicePreflight &&
    !evaluation.realDevicePreflight.readyToAttempt
  ) {
    return {
      ok: false,
      suggestedExitCode: 1,
      reasons: [
        'real-device-preflight-blocked',
        ...evaluation.realDevicePreflight.missingPreconditions,
      ],
    }
  }

  if (options.requireRealDeviceCoverage) {
    const realDeviceCoverageGate = resolveXRRealDeviceCoverageGate(
      evaluation.realDevicePreflight,
      options
    )

    if (!realDeviceCoverageGate.passed) {
      return {
        ok: false,
        suggestedExitCode: 1,
        reasons: realDeviceCoverageGate.reasons,
      }
    }
  }

  return {
    ok: true,
    suggestedExitCode: 0,
    reasons: evaluation.expectedBlocked ? ['expected-blocked'] : [],
  }
}

function resolveXRRealDeviceCoverageGate(realDevicePreflight, options = {}) {
  const reasons = [
    realDevicePreflight.readyToAttempt ? null : 'real-device-preflight-blocked',
    options.xrRuntime === 'webxr' ? null : 'real-webxr-runtime-required',
    options.userActivation === 'click' ? null : 'click-user-activation-required',
    realDevicePreflight.coverageStatus === 'covered'
      ? null
      : 'real-device-coverage-incomplete',
    ...realDevicePreflight.missingPreconditions,
    ...realDevicePreflight.uncoveredCoverage,
    realDevicePreflight.blockingSignal
      ? `blocking-signal:${realDevicePreflight.blockingSignal}`
      : null,
    realDevicePreflight.coverageStatus !== 'covered' &&
    realDevicePreflight.sessionStartSignal
      ? `session-start:${realDevicePreflight.sessionStartSignal}`
      : null,
  ].filter((reason) => reason !== null)

  return {
    passed: reasons.length === 0,
    reasons,
  }
}

function resolveXRHardeningObservabilitySummary(report, steps) {
  const detailsByLabel = Object.fromEntries(steps.map((step) => [step.label, step.detail ?? '']))
  const contractDetail = detailsByLabel['XR hardening binding contract'] ?? ''
  const startDetail = detailsByLabel['XR hardening start result'] ?? ''
  const metricsDetail = detailsByLabel['XR hardening metrics summary'] ?? ''
  const metrics = readXRMetricsSummary(metricsDetail)
  const xrEnvironment = report?.runtimeContext?.xrEnvironment ?? null

  return {
    providerMode: report?.runtimeContext?.providers?.xr ?? '-',
    runtimeLabel: report?.runtimeContext?.runtimes?.xr ?? '-',
    secureContext: xrEnvironment?.secureContext ?? null,
    xrApiAvailable: xrEnvironment?.xrApiAvailable ?? null,
    providerBacked: xrEnvironment?.providerBacked ?? null,
    runtimeKind: xrEnvironment?.runtimeKind ?? 'unknown',
    capabilityBindingCount: Math.max(readNamedCount(contractDetail, 'capability binding'), metrics.capabilityBindingCount),
    runtimeBindingCount: Math.max(readNamedCount(contractDetail, 'runtime binding'), metrics.runtimeBindingCount),
    resolvedRuntimeBindingCount: metrics.resolvedRuntimeBindingCount,
    requiredCapabilityCount: metrics.requiredCapabilityCount,
    optionalCapabilityCount: metrics.optionalCapabilityCount,
    renderLoopProbeCount: metrics.renderLoopProbeCount,
    renderFrameCount: metrics.renderFrameCount,
    renderLoopDurationMs: metrics.renderLoopDurationMs,
    contractDetail,
    startDetail,
    metricsDetail,
  }
}

function resolveXRRealDevicePreflight(observabilitySummary) {
  const missingPreconditions = [
    observabilitySummary.secureContext === true ? null : 'secure-context',
    observabilitySummary.xrApiAvailable === true ? null : 'webxr-api',
  ].filter((reason) => reason !== null)
  const readyToAttempt = missingPreconditions.length === 0
  const realDeviceSignals = resolveXRRealDeviceSignals(
    observabilitySummary,
    readyToAttempt
  )
  const uncoveredCoverage = [
    observabilitySummary.runtimeKind === 'provider-smoke'
      ? 'real-webxr-runtime-provider'
      : null,
    realDeviceSignals.deviceAvailability === 'available'
      ? null
      : 'headset-device-availability',
    realDeviceSignals.permissionGrant === 'granted' ? null : 'permission-grant',
    realDeviceSignals.renderLoop === 'covered' ? null : 'device-render-loop',
  ].filter((item) => item !== null)

  return {
    status: readyToAttempt ? 'ready-to-attempt' : 'blocked',
    readyToAttempt,
    missingPreconditions,
    coverageStatus: uncoveredCoverage.length === 0 ? 'covered' : 'not-covered',
    uncoveredCoverage,
    secureContext: observabilitySummary.secureContext,
    xrApiAvailable: observabilitySummary.xrApiAvailable,
    providerBacked: observabilitySummary.providerBacked,
    runtimeKind: observabilitySummary.runtimeKind,
    deviceAvailability: realDeviceSignals.deviceAvailability,
    permissionGrant: realDeviceSignals.permissionGrant,
    renderLoop: realDeviceSignals.renderLoop,
    sessionStartSignal: realDeviceSignals.sessionStartSignal,
    blockingSignal: realDeviceSignals.blockingSignal,
    summary: readyToAttempt
      ? realDeviceSignals.summary
      : `Real-device XR smoke preflight is blocked: ${missingPreconditions.join(', ')}.`,
  }
}

function resolveXRRealDeviceSignals(observabilitySummary, readyToAttempt) {
  const startDetail = String(observabilitySummary.startDetail ?? '')
  const normalizedStartDetail = startDetail.toLowerCase()
  const runtimeKind = observabilitySummary.runtimeKind ?? 'unknown'
  const isProviderSmoke = runtimeKind === 'provider-smoke'
  const renderLoopCovered = observabilitySummary.renderFrameCount > 0
  const sessionStarted =
    observabilitySummary.resolvedRuntimeBindingCount > 0 ||
    normalizedStartDetail.includes('provider reported started')
  const userActivationBlocked = normalizedStartDetail.includes('user activation')
  const hitTestFeatureBlocked =
    normalizedStartDetail.includes('hit-test') &&
    normalizedStartDetail.includes('does not support feature')
  const permissionBlocked =
    normalizedStartDetail.includes('permission') ||
    normalizedStartDetail.includes('denied')
  const deviceBlocked =
    normalizedStartDetail.includes('device') ||
    normalizedStartDetail.includes('not found') ||
    normalizedStartDetail.includes('unavailable')
  const webxrSessionReached =
    runtimeKind === 'webxr-api' &&
    (
      normalizedStartDetail.includes('requestsession') ||
      normalizedStartDetail.includes('requesthittestsource') ||
      normalizedStartDetail.includes('xr session')
    )

  if (!readyToAttempt) {
    return {
      deviceAvailability: 'blocked',
      permissionGrant: 'blocked',
      renderLoop: 'blocked',
      sessionStartSignal: 'preflight-blocked',
      blockingSignal: 'preflight',
      summary: 'Real-device XR smoke cannot be attempted until preflight passes.',
    }
  }

  if (isProviderSmoke) {
    return {
      deviceAvailability: 'not-covered',
      permissionGrant: 'not-covered',
      renderLoop: 'not-covered',
      sessionStartSignal: sessionStarted ? 'provider-smoke-started' : 'provider-smoke-not-started',
      blockingSignal: 'provider-smoke-runtime',
      summary:
        'Real-device XR smoke can be attempted, but provider-smoke does not prove headset permission, device availability, or device render-loop coverage.',
    }
  }

  if (sessionStarted && renderLoopCovered) {
    return {
      deviceAvailability: 'available',
      permissionGrant: 'granted',
      renderLoop: 'covered',
      sessionStartSignal: 'started',
      blockingSignal: null,
      summary:
        'WebXR real-device smoke observed session start and at least one device render-loop frame.',
    }
  }

  if (sessionStarted) {
    return {
      deviceAvailability: 'available',
      permissionGrant: 'granted',
      renderLoop: 'not-covered',
      sessionStartSignal: 'started',
      blockingSignal: 'render-loop-not-covered',
      summary:
        'WebXR session start reached provider success, but device render-loop coverage still requires a real-device smoke.',
    }
  }

  if (hitTestFeatureBlocked) {
    return {
      deviceAvailability: 'feature-blocked',
      permissionGrant: 'granted',
      renderLoop: 'not-covered',
      sessionStartSignal: 'session-created-before-feature-block',
      blockingSignal: 'hit-test-feature',
      summary:
        'WebXR session creation progressed past user activation, but hit-test feature support is blocked in this runtime.',
    }
  }

  if (userActivationBlocked) {
    return {
      deviceAvailability: 'not-attempted',
      permissionGrant: 'not-attempted',
      renderLoop: 'not-attempted',
      sessionStartSignal: 'user-activation-blocked',
      blockingSignal: 'user-activation',
      summary:
        'WebXR real-device smoke is ready to attempt, but requestSession was blocked before permission or device availability could be checked.',
    }
  }

  if (permissionBlocked) {
    return {
      deviceAvailability: 'not-attempted',
      permissionGrant: 'denied',
      renderLoop: 'not-attempted',
      sessionStartSignal: 'permission-blocked',
      blockingSignal: 'permission',
      summary:
        'WebXR requestSession reached permission handling, but permission was denied or unavailable in this runtime.',
    }
  }

  if (deviceBlocked) {
    return {
      deviceAvailability: 'unavailable',
      permissionGrant: 'not-attempted',
      renderLoop: 'not-attempted',
      sessionStartSignal: 'device-blocked',
      blockingSignal: 'device-availability',
      summary:
        'WebXR requestSession was attempted, but headset/device availability is blocked in this runtime.',
    }
  }

  return {
    deviceAvailability: webxrSessionReached ? 'attempted-blocked' : 'unknown',
    permissionGrant: webxrSessionReached ? 'unknown' : 'not-attempted',
    renderLoop: webxrSessionReached ? 'not-covered' : 'not-attempted',
    sessionStartSignal: webxrSessionReached ? 'attempted-blocked' : 'not-attempted',
    blockingSignal: webxrSessionReached ? 'unknown-runtime-block' : 'not-attempted',
    summary:
      'WebXR real-device smoke preflight passed, but the current run did not produce enough detail to classify permission, device, or render-loop coverage.',
  }
}

function readXRMetricsSummary(detail) {
  return {
    capabilityBindingCount: readNamedCount(detail, 'capabilityBindings'),
    runtimeBindingCount: readNamedCount(detail, 'runtimeBindings'),
    resolvedRuntimeBindingCount: readNamedCount(detail, 'resolvedRuntimeBindings'),
    requiredCapabilityCount: readNamedCount(detail, 'requiredCapabilities'),
    optionalCapabilityCount: readNamedCount(detail, 'optionalCapabilities'),
    renderLoopProbeCount: readNamedCount(detail, 'renderLoopProbes'),
    renderFrameCount: readNamedCount(detail, 'renderFrames'),
    renderLoopDurationMs: readNamedNullableNumber(detail, 'renderLoopDurationMs'),
  }
}

function readNamedCount(detail, name) {
  if (typeof detail !== 'string') {
    return 0
  }

  const match = detail.match(new RegExp(`${name}=(\\d+)`))
  return match ? Number(match[1]) : 0
}

function readNamedNullableNumber(detail, name) {
  if (typeof detail !== 'string') {
    return null
  }

  const match = detail.match(new RegExp(`${name}=([\\d.]+|null)`))
  if (!match) {
    return null
  }

  return match[1] === 'null' ? null : Number(match[1])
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
    requestedXRRuntime: output.requestedXRRuntime,
    requestedUserActivation: output.requestedUserActivation,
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
    realDevicePreflight: evaluation.realDevicePreflight,
    ok: output.ok,
    suggestedExitCode: output.suggestedExitCode,
    reasons: output.reasons,
  }
}

function parseBrowserJsonResult(value) {
  if (typeof value !== 'string') {
    throw new Error('XR hardening bridge returned a non-string payload.')
  }

  return JSON.parse(value)
}

function createBrowserLaunchArgs(options, userDataDir) {
  const args = [
    `--remote-debugging-port=${options.debugPort}`,
    `--user-data-dir=${userDataDir}`,
    '--no-first-run',
    '--no-default-browser-check',
  ]

  if (options.backend === 'webgpu') {
    args.push('--enable-unsafe-webgpu')
  } else {
    args.push('--disable-gpu')
  }

  if (!options.headed) {
    args.push('--headless=new')
  }

  args.push('about:blank')
  return args
}

async function waitForCdp(debuggingUrl, timeoutMs, browserState) {
  const startedAt = Date.now()

  while (Date.now() - startedAt < timeoutMs) {
    if (browserState?.exited) {
      throw new Error(formatExitedProcessError('Browser', browserState))
    }

    try {
      const response = await fetch(`${debuggingUrl}/json/version`)
      if (response.ok) return
    } catch {
      // Retry until timeout.
    }

    await wait(100)
  }

  throw new Error(`Timed out waiting for CDP at ${debuggingUrl}.`)
}

async function waitForHttpOk(url, timeoutMs, serverState) {
  const startedAt = Date.now()

  while (Date.now() - startedAt < timeoutMs) {
    if (serverState?.exited) {
      throw new Error(formatExitedProcessError('Playground server', serverState))
    }

    try {
      const response = await fetch(url)
      if (response.ok) return
    } catch {
      // Retry until timeout.
    }

    await wait(100)
  }

  throw new Error(`Timed out waiting for playground server at ${url}.`)
}

class CdpClient {
  static async connect(webSocketUrl) {
    const socket = new WebSocket(webSocketUrl)
    const client = new CdpClient(socket)
    await new Promise((resolvePromise, rejectPromise) => {
      socket.addEventListener('open', resolvePromise, { once: true })
      socket.addEventListener('error', rejectPromise, { once: true })
    })
    socket.addEventListener('message', (event) => client.handleMessage(event.data))
    return client
  }

  constructor(socket) {
    this.socket = socket
    this.nextId = 1
    this.pending = new Map()
    this.eventWaiters = new Map()
  }

  send(method, params = {}) {
    const id = this.nextId++
    const payload = JSON.stringify({ id, method, params })

    return new Promise((resolvePromise, rejectPromise) => {
      this.pending.set(id, { resolve: resolvePromise, reject: rejectPromise })
      this.socket.send(payload)
    })
  }

  waitForEvent(method, timeoutMs) {
    return new Promise((resolvePromise, rejectPromise) => {
      const waiter = { resolve: resolvePromise, reject: rejectPromise }
      const waiters = this.eventWaiters.get(method) ?? []
      const timeout = setTimeout(() => {
        this.removeEventWaiter(method, waiter)
        rejectPromise(new Error(`Timed out waiting for CDP event ${method}.`))
      }, timeoutMs)

      waiter.resolve = (value) => {
        clearTimeout(timeout)
        resolvePromise(value)
      }

      waiters.push(waiter)
      this.eventWaiters.set(method, waiters)
    })
  }

  close() {
    this.socket.close()
  }

  handleMessage(raw) {
    const message = JSON.parse(raw)

    if (message.id) {
      const pending = this.pending.get(message.id)
      if (!pending) return
      this.pending.delete(message.id)
      if (message.error) {
        pending.reject(new Error(message.error.message))
        return
      }
      pending.resolve(message.result)
      return
    }

    if (message.method) {
      const waiters = this.eventWaiters.get(message.method)
      const waiter = waiters?.shift()
      if (waiters?.length === 0) this.eventWaiters.delete(message.method)
      waiter?.resolve(message.params)
    }
  }

  removeEventWaiter(method, waiter) {
    const waiters = this.eventWaiters.get(method)
    if (!waiters) return
    const nextWaiters = waiters.filter((item) => item !== waiter)
    if (nextWaiters.length === 0) this.eventWaiters.delete(method)
    else this.eventWaiters.set(method, nextWaiters)
  }
}

function parseArgs(args) {
  const options = {
    url: DEFAULT_PLAYGROUND_URL,
    backend: null,
    xrRuntime: 'provider-smoke',
    userActivation: 'evaluate',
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
    requireRealDevicePreflight: false,
    requireRealDeviceCoverage: false,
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
    else if (arg === '--xr-runtime') options.xrRuntime = readXRRuntime(readArgValue(args, (index += 1), arg))
    else if (arg === '--user-activation') options.userActivation = readUserActivation(readArgValue(args, (index += 1), arg))
    else if (arg === '--output') options.output = resolve(readArgValue(args, (index += 1), arg))
    else if (arg === '--summary-output') options.summaryOutput = resolve(readArgValue(args, (index += 1), arg))
    else if (arg === '--summary-only') options.summaryOnly = true
    else if (arg === '--require-real-device-preflight') options.requireRealDevicePreflight = true
    else if (arg === '--require-real-device-coverage') options.requireRealDeviceCoverage = true
    else if (arg === '--help' || arg === '-h') {
      printHelp()
      process.exit(0)
    } else {
      throw new Error(`Unknown argument: ${arg}`)
    }
  }

  return options
}

function resolveSmokeUrl(options) {
  const url = new URL(options.url)
  if (options.backend) {
    url.searchParams.set('backend', options.backend)
  }
  if (options.xrRuntime) {
    url.searchParams.set('xr-runtime', options.xrRuntime)
  }
  return url.toString()
}

function readArgValue(args, index, flag) {
  const value = args[index]
  if (!value) throw new Error(`Missing value for ${flag}.`)
  return value
}

function readBackend(value) {
  if (value !== 'auto' && value !== 'webgl' && value !== 'webgpu') {
    throw new Error('Expected --backend to be one of: auto, webgl, webgpu.')
  }
  return value
}

function readXRRuntime(value) {
  if (value !== 'provider-smoke' && value !== 'webxr') {
    throw new Error('Expected --xr-runtime to be one of: provider-smoke, webxr.')
  }
  return value
}

function readUserActivation(value) {
  if (value !== 'evaluate' && value !== 'click') {
    throw new Error('Expected --user-activation to be one of: evaluate, click.')
  }
  return value
}

function findBrowserExecutable() {
  const candidates = [
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  ]

  return candidates.find((candidate) => existsSync(candidate)) ?? null
}

function createChildProcessState(child) {
  const state = { exited: false, exitCode: null, signal: null, stderr: '' }
  child.stderr?.setEncoding('utf8')
  child.stderr?.on('data', (chunk) => {
    state.stderr += chunk
  })
  child.on('exit', (exitCode, signal) => {
    state.exited = true
    state.exitCode = exitCode
    state.signal = signal
  })
  return state
}

async function terminateChildProcess(child, state) {
  if (!child.killed && !state.exited) {
    child.kill()
  }

  await Promise.race([
    waitForChildExit(child, state),
    wait(2_000),
  ])
  child.unref?.()
}

function waitForChildExit(child, state) {
  if (state.exited) {
    return Promise.resolve()
  }

  return new Promise((resolvePromise) => {
    child.once('exit', resolvePromise)
  })
}

function formatExitedProcessError(label, state) {
  return `${label} exited early with code ${state.exitCode ?? 'null'} signal ${state.signal ?? 'null'}${state.stderr ? `: ${state.stderr}` : ''}`
}

async function writeJsonArtifact(outputPath, payload) {
  await mkdir(dirname(outputPath), { recursive: true })
  await writeFile(outputPath, `${JSON.stringify(payload, null, 2)}\n`, 'utf8')
}

function formatRuntimeException(exceptionDetails) {
  return (
    exceptionDetails.exception?.description ||
    exceptionDetails.text ||
    'Runtime.evaluate failed in the browser.'
  )
}

function wait(ms) {
  return new Promise((resolvePromise) => setTimeout(resolvePromise, ms))
}

function printHelp() {
  console.log(`Run Phase G XR hardening smoke in a real browser through Chrome DevTools Protocol.

Usage:
  node scripts/run-phase-g-xr-hardening-browser-smoke.mjs [options]

Options:
  --url <url>              Playground URL. Default: ${DEFAULT_PLAYGROUND_URL}
  --backend <backend>      Request auto, webgl, or webgpu through ?backend=. Default: page default.
  --xr-runtime <runtime>   Request provider-smoke or webxr through ?xr-runtime=. Default: provider-smoke.
  --user-activation <mode> Run the bridge through evaluate or a CDP click. Default: evaluate.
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
  --require-real-device-preflight
                          Fail when secure context or WebXR API preflight is missing.
  --require-real-device-coverage
                          Fail unless real WebXR, click activation, device permission,
                          headset availability, and render-loop coverage are all proven.
`)
}

export {
  evaluateXRHardeningReport,
  resolveXRHardeningRunOutcome,
  resolveXRRealDevicePreflight,
  resolveXRRealDeviceCoverageGate,
  createSummaryOutput,
  createBrowserLaunchArgs,
}

if (resolve(process.argv[1] ?? '') === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : String(error))
    process.exitCode = 2
  })
}
