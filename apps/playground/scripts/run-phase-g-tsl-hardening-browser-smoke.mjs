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
const DEFAULT_DEBUG_PORT = 9225
const DEFAULT_TIMEOUT_MS = 120_000
const DEFAULT_FIXTURE_MODEL_URL = '/fixtures/phase-f-provider-smoke.obj'
const DEFAULT_FIXTURE_SELECTION_NAME = 'PhaseFProviderSmokeFixture'
const OUTPUT_SCHEMA_VERSION = 1
const SUPPORTED_MODEL_EXTENSIONS = ['gltf', 'glb', 'fbx', 'obj', 'stl', 'ply', 'dae', '3mf', 'vtk']
const SCENARIO_ID = 'phase-g-tsl-hardening'
const WORKFLOW_ID = 'tsl-graph-detail-hardening'
const REQUIRED_STEP_LABELS = [
  'TSL hardening fixture selection',
  'TSL hardening provider attachment',
  'TSL hardening graph node contract',
  'TSL hardening activation result',
  'TSL hardening cleanup',
]

async function main() {
  const options = parseArgs(process.argv.slice(2))
  const smokeUrl = resolveSmokeUrl(options)

  if (typeof WebSocket !== 'function') {
    throw new Error('This browser smoke runner requires global WebSocket support.')
  }

  let cleanup = async () => {}
  let serverCleanup = async () => {}

  try {
    if (options.serve) {
      const server = await launchPlaygroundServer(options)
      serverCleanup = server.cleanup
      await waitForHttpOk(smokeUrl, options.timeoutMs, server.state)
    }

    const session = options.debuggingUrl
      ? { debuggingUrl: options.debuggingUrl, cleanup: async () => {}, state: null }
      : await launchBrowser(options)

    cleanup = session.cleanup

    const page = await openCdpPage(session.debuggingUrl, smokeUrl)
    const client = await CdpClient.connect(page.webSocketDebuggerUrl)

    try {
      const result = await runTSLHardeningInPage(client, options, smokeUrl)
      const evaluation = evaluateTSLHardeningReport(result.report)
      const runOutcome = resolveTSLHardeningRunOutcome(evaluation)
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

  const userDataDir = await mkdtemp(join(tmpdir(), 'cerebro3d-tsl-smoke-'))
  const debuggingUrl = `http://127.0.0.1:${options.debugPort}`
  const args = [
    `--remote-debugging-port=${options.debugPort}`,
    `--user-data-dir=${userDataDir}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-gpu',
    'about:blank',
  ]

  if (!options.headed) {
    args.splice(args.length - 1, 0, '--headless=new')
  }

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

async function runTSLHardeningInPage(client, options, url) {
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
        if (bridge?.getSnapshot && bridge?.runTSLHardening) {
          const snapshot = bridge.getSnapshot()
          if (snapshot.engineReady) {
            return JSON.stringify(await bridge.runTSLHardening({
              loadModelUrl: ${JSON.stringify(options.loadModelUrl)},
              loadModelExtension: ${JSON.stringify(options.loadModelExtension)},
              prepareSelectionName: ${JSON.stringify(options.prepareSelectionName)}
            }))
          }
        }
        await new Promise((resolve) => setTimeout(resolve, 50))
      }

      throw new Error('Timed out waiting for Cerebro3D playground TSL hardening automation bridge.')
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

  const value = parseBrowserJsonResult(response.result?.value)

  if (!value?.report) {
    throw new Error('TSL hardening bridge returned no report.')
  }

  return value
}

function evaluateTSLHardeningReport(report) {
  const currentScenario = report?.scenarioReport?.currentScenario ?? null
  const steps = currentScenario?.steps ?? []
  const stepOutcomes = Object.fromEntries(steps.map((step) => [step.label, step.outcome]))
  const missingRequiredSteps = REQUIRED_STEP_LABELS.filter(
    (label) => !Object.hasOwn(stepOutcomes, label)
  )
  const failedSteps = steps.filter((step) => step.outcome === 'failed').map((step) => step.label)
  const blockedSteps = steps.filter((step) => step.outcome === 'blocked').map((step) => step.label)
  const observabilitySummary = resolveTSLHardeningObservabilitySummary(report, steps)
  const scenarioMatched = currentScenario?.scenarioId === SCENARIO_ID
  const hardeningReady =
    scenarioMatched &&
    missingRequiredSteps.length === 0 &&
    failedSteps.length === 0 &&
    blockedSteps.length === 0 &&
    observabilitySummary.graphNodeCount >= 3 &&
    observabilitySummary.activationGraphNodeCount >= 3
  const expectedBlocked =
    scenarioMatched &&
    missingRequiredSteps.length === 0 &&
    failedSteps.length === 0 &&
    blockedSteps.length > 0

  return {
    scenarioMatched,
    manifest: {
      id: 'phase-g-tsl-hardening-smoke',
      version: 1,
      outputSchemaVersion: OUTPUT_SCHEMA_VERSION,
      scenarioId: SCENARIO_ID,
      workflowId: WORKFLOW_ID,
      fixtureModelUrl: DEFAULT_FIXTURE_MODEL_URL,
      fixtureSelectionName: DEFAULT_FIXTURE_SELECTION_NAME,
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
      ? `TSL hardening is automation-ready: graphNodeCount=${observabilitySummary.graphNodeCount}.`
      : expectedBlocked
        ? `TSL hardening is expected-blocked on this runtime: ${blockedSteps.join(', ')}.`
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

function resolveTSLHardeningRunOutcome(evaluation) {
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

function resolveTSLHardeningObservabilitySummary(report, steps) {
  const detailsByLabel = Object.fromEntries(steps.map((step) => [step.label, step.detail ?? '']))
  const nodeDetail = detailsByLabel['TSL hardening graph node contract'] ?? ''
  const activationDetail = detailsByLabel['TSL hardening activation result'] ?? ''

  return {
    providerMode: report?.runtimeContext?.providers?.tsl ?? '-',
    runtimeLabel: report?.runtimeContext?.runtimes?.tsl ?? '-',
    graphNodeCount: readFirstCount(nodeDetail),
    activationGraphNodeCount: readNamedCount(activationDetail, 'graphNodeCount'),
    nodeDetail,
    activationDetail,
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

function parseBrowserJsonResult(value) {
  if (typeof value !== 'string') {
    throw new Error('TSL hardening bridge returned a non-string payload.')
  }

  return JSON.parse(value)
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
    loadModelUrl: DEFAULT_FIXTURE_MODEL_URL,
    loadModelExtension: 'obj',
    prepareSelectionName: DEFAULT_FIXTURE_SELECTION_NAME,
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
    else if (arg === '--load-model-url') options.loadModelUrl = readArgValue(args, (index += 1), arg)
    else if (arg === '--load-model-extension') options.loadModelExtension = readModelExtension(readArgValue(args, (index += 1), arg))
    else if (arg === '--prepare-selection') options.prepareSelectionName = readArgValue(args, (index += 1), arg)
    else if (arg === '--no-fixture') {
      options.loadModelUrl = null
      options.loadModelExtension = null
      options.prepareSelectionName = null
    } else if (arg === '--help' || arg === '-h') {
      printHelp()
      process.exit(0)
    } else {
      throw new Error(`Unknown argument: ${arg}`)
    }
  }

  return options
}

function resolveSmokeUrl(options) {
  if (!options.backend) return options.url
  const url = new URL(options.url)
  url.searchParams.set('backend', options.backend)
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

function readModelExtension(value) {
  const normalized = value.toLowerCase()
  if (!SUPPORTED_MODEL_EXTENSIONS.includes(normalized)) {
    throw new Error('Expected --load-model-extension to be one of: gltf, glb, fbx, obj, stl, ply, dae, 3mf, vtk.')
  }
  return normalized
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
  console.log(`Run Phase G TSL hardening smoke in a real browser through Chrome DevTools Protocol.

Usage:
  node scripts/run-phase-g-tsl-hardening-browser-smoke.mjs [options]

Options:
  --url <url>                     Playground URL. Default: ${DEFAULT_PLAYGROUND_URL}
  --backend <backend>             Request auto, webgl, or webgpu through ?backend=. Default: page default.
  --debugging-url <url>           Existing Chrome/Edge remote debugging URL.
  --browser <path>                Chrome/Edge executable path.
  --debug-port <port>             Remote debugging port when launching. Default: ${DEFAULT_DEBUG_PORT}
  --timeout-ms <ms>               Browser and scenario timeout. Default: ${DEFAULT_TIMEOUT_MS}
  --keep-browser                  Leave launched browser running after smoke.
  --headed                        Launch a visible browser instead of headless.
  --serve                         Start a temporary Vite playground server before smoke.
  --load-model-url <url>          Fixture model URL. Default: ${DEFAULT_FIXTURE_MODEL_URL}
  --load-model-extension <ext>    Fixture extension. Supports gltf, glb, fbx, obj, stl, ply, dae, 3mf, vtk. Default: obj.
  --prepare-selection <name>      Select fixture object before running. Default: ${DEFAULT_FIXTURE_SELECTION_NAME}
  --no-fixture                    Do not load or select the default fixture.
  --output <path>                 Write full report/evaluation JSON.
  --summary-output <path>         Write compact summary JSON.
  --summary-only                  Print compact evaluation JSON to stdout.
`)
}

export {
  SUPPORTED_MODEL_EXTENSIONS,
  evaluateTSLHardeningReport,
  readModelExtension,
  resolveTSLHardeningRunOutcome,
  createSummaryOutput,
}

if (resolve(process.argv[1] ?? '') === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : String(error))
    process.exitCode = 2
  })
}
