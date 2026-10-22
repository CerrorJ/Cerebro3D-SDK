#!/usr/bin/env node

import { existsSync } from 'node:fs'
import { mkdir, writeFile } from 'node:fs/promises'
import { basename, dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { CdpClient, launchBrowser as launchManagedBrowser, launchPlaygroundServer as launchManagedServer, waitForHttpOk } from './browser-smoke-utils.mjs'

const scriptDir = dirname(fileURLToPath(import.meta.url))
const playgroundRoot = resolve(scriptDir, '..')
const DEFAULT_PLAYGROUND_URL = 'http://127.0.0.1:5173'
const DEFAULT_DEBUG_PORT = 9223
const DEFAULT_TIMEOUT_MS = 120_000
const DEFAULT_FIXTURE_MODEL_URL = '/fixtures/phase-g-physics-contact-pair.obj'
const OUTPUT_SCHEMA_VERSION = 1
const SUPPORTED_MODEL_EXTENSIONS = ['gltf', 'glb', 'fbx', 'obj', 'stl', 'ply', 'dae', '3mf', 'vtk']
const SCENARIO_ID = 'phase-g-physics-hardening'
const WORKFLOW_ID = 'physics-contact-pair-hardening'
const REQUIRED_STEP_LABELS = [
  'Physics hardening provider attachment',
  'Physics hardening contact pair preparation',
  'Physics hardening world start',
  'Physics hardening contact report',
  'Physics hardening body state',
  'Physics hardening material snapshot',
  'Physics hardening filter snapshot',
  'Physics hardening step metrics',
  'Physics hardening debug lines',
  'Physics hardening cleanup',
]

async function main() {
  const options = parseArgs(process.argv.slice(2))
  const smokeUrl = resolveSmokeUrl(options)

  if (typeof WebSocket !== 'function') {
    throw new Error(
      'This browser smoke runner requires a Node.js runtime with global WebSocket support.'
    )
  }

  let cleanup = async () => {}
  let serverCleanup = async () => {}

  try {
    if (options.serve) {
      const server = await launchPlaygroundServer(options)

      serverCleanup = server.cleanup
    }

    const session = options.debuggingUrl
      ? { debuggingUrl: options.debuggingUrl, cleanup }
      : await launchBrowser(options)

    cleanup = session.cleanup

    const page = await openCdpPage(session.debuggingUrl, smokeUrl)
    const client = await CdpClient.connect(page.webSocketDebuggerUrl)

    try {
      const result = await runPhysicsHardeningInPage(client, options, smokeUrl)
      const evaluation = evaluatePhysicsHardeningReport(result.report)
      const runOutcome = resolvePhysicsHardeningRunOutcome(evaluation)
      const output = {
        url: smokeUrl,
        requestedBackend: options.backend ?? null,
        renderingProfile: options.debuggingUrl ? 'external-browser' : process.platform === 'win32' ? 'angle-d3d11-warp-software-experiment' : 'existing-disable-gpu',
        rendererDiagnostic: result.rendererDiagnostic,
        outputSchemaVersion: OUTPUT_SCHEMA_VERSION,
        bridgeVersion: result.bridgeVersion,
        statusMessage: result.statusMessage,
        evaluation,
        report: result.report,
        ...runOutcome,
      }
      const summaryOutput = createSummaryOutput(output)
      const consoleOutput = options.summaryOnly ? summaryOutput : output

      if (options.output) {
        await writeJsonArtifact(options.output, output)
      }

      if (options.summaryOutput) {
        await writeJsonArtifact(options.summaryOutput, summaryOutput)
      }

      console.log(JSON.stringify(consoleOutput, null, 2))

      if (!runOutcome.ok) {
        process.exitCode = runOutcome.suggestedExitCode
      }
    } finally {
      await client.close()
    }
  } finally {
    try {
      if (!options.keepBrowser) await cleanup()
    } finally {
      if (options.serve) await serverCleanup()
    }
  }
}

async function launchPlaygroundServer(options) {
  const server = await launchManagedServer(options, playgroundRoot)
  try {
    await waitForHttpOk(options.url, options.timeoutMs, server.state)
    return server
  } catch (error) {
    await server.cleanup()
    throw error
  }
}

async function launchBrowser(options) {
  return launchManagedBrowser({ ...options, browser: options.browser ?? findBrowserExecutable() }, {
    tempPrefix: 'cerebro3d-physics-hardening-',
    createArgs: createPhysicsBrowserLaunchArgs,
  })
}

function createPhysicsBrowserLaunchArgs(options, userDataDir, platform = process.platform) {
  return [
    `--remote-debugging-port=${options.debugPort}`,
    '--remote-debugging-address=127.0.0.1', `--user-data-dir=${userDataDir}`,
    '--no-first-run', '--no-default-browser-check', '--disable-background-networking',
    '--disable-extensions',
    ...(platform === 'win32' ? ['--use-gl=angle', '--use-angle=d3d11-warp'] : ['--disable-gpu']),
    ...(!options.headed ? ['--headless=new'] : []), 'about:blank',
  ]
}

async function openCdpPage(debuggingUrl, url) {
  const encodedUrl = encodeURIComponent(url)
  let response = await fetch(`${debuggingUrl}/json/new?${encodedUrl}`, {
    method: 'PUT',
  })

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

async function runPhysicsHardeningInPage(client, options, url) {
  await client.send('Page.enable')
  await client.send('Runtime.enable')
  const loadEvent = client.waitForEvent('Page.loadEventFired', options.timeoutMs)
  await client.send('Page.navigate', { url })
  await loadEvent

  const expression = `
    (async () => {
      const startedAt = Date.now()
      const timeoutMs = ${JSON.stringify(options.timeoutMs)}
      const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
      const readRenderer = () => {
        const canvas = document.querySelector('canvas[data-engine="Cerebro3D Engine v2-alpha"]')
        const gl = canvas?.getAttribute('data-render-backend') !== 'webgpu' ? canvas?.getContext('webgl2') : null
        if (!gl) return { available: false, scope: 'existing-scene-context', renderer: null, isWarp: false }
        const debug = gl.getExtension('WEBGL_debug_renderer_info')
        const renderer = debug ? gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)
        return { available: true, scope: 'existing-scene-webgl2-context', renderer, version: gl.getParameter(gl.VERSION),
          isWarp: /Microsoft Basic Render Driver|WARP/i.test(renderer) }
      }

      while (Date.now() - startedAt < timeoutMs) {
        const bridge = window.__CEREBRO3D_PLAYGROUND_AUTOMATION__
        if (bridge?.getSnapshot && bridge?.runPhysicsHardening) {
          const snapshot = bridge.getSnapshot()
          if (snapshot.engineReady) {
            const result = await bridge.runPhysicsHardening({
              loadModelUrl: ${JSON.stringify(options.loadModelUrl)},
              loadModelExtension: ${JSON.stringify(options.loadModelExtension)}
            })
            return JSON.stringify({ ...result, rendererDiagnostic: readRenderer() })
          }
        }

        await wait(100)
      }

      throw new Error('Timed out waiting for Cerebro3D playground physics hardening automation bridge.')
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
    throw new Error('Physics hardening bridge returned no report.')
  }

  return value
}

function evaluatePhysicsHardeningReport(report) {
  const currentScenario = report?.scenarioReport?.currentScenario ?? null
  const steps = currentScenario?.steps ?? []
  const stepOutcomes = Object.fromEntries(
    steps.map((step) => [step.label, step.outcome])
  )
  const missingRequiredSteps = REQUIRED_STEP_LABELS.filter(
    (label) => !Object.hasOwn(stepOutcomes, label)
  )
  const failedSteps = steps
    .filter((step) => step.outcome === 'failed')
    .map((step) => step.label)
  const blockedSteps = steps
    .filter((step) => step.outcome === 'blocked')
    .map((step) => step.label)
  const observabilitySummary = resolvePhysicsHardeningObservabilitySummary(
    report,
    steps
  )
  const scenarioMatched = currentScenario?.scenarioId === SCENARIO_ID
  const hardeningReady =
    scenarioMatched &&
    missingRequiredSteps.length === 0 &&
    failedSteps.length === 0 &&
    blockedSteps.length === 0

  return {
    scenarioMatched,
    manifest: {
      id: 'phase-g-physics-hardening-smoke',
      version: 1,
      outputSchemaVersion: OUTPUT_SCHEMA_VERSION,
      scenarioId: SCENARIO_ID,
      workflowId: WORKFLOW_ID,
      fixtureModelUrl: DEFAULT_FIXTURE_MODEL_URL,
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
    summary: hardeningReady
      ? `Physics hardening is automation-ready: ${currentScenario.counts.passed} passed / 0 blocked / 0 failed.`
      : [
          !scenarioMatched ? 'scenario not matched' : null,
          missingRequiredSteps.length > 0
            ? `missing required steps: ${missingRequiredSteps.join(', ')}`
            : null,
          failedSteps.length > 0 ? `failed: ${failedSteps.join(', ')}` : null,
          blockedSteps.length > 0 ? `blocked: ${blockedSteps.join(', ')}` : null,
        ]
          .filter((item) => item !== null)
          .join(' / '),
    stepOutcomes,
  }
}

function resolvePhysicsHardeningRunOutcome(evaluation) {
  if (evaluation.hardeningReady) {
    return {
      ok: true,
      suggestedExitCode: 0,
      reasons: [],
    }
  }

  if (!evaluation.scenarioMatched) {
    return {
      ok: false,
      suggestedExitCode: 2,
      reasons: ['scenario-not-matched'],
    }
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

function resolvePhysicsHardeningObservabilitySummary(report, steps) {
  const detailsByLabel = Object.fromEntries(
    steps.map((step) => [step.label, step.detail ?? ''])
  )

  return {
    providerMode: report?.runtimeContext?.providers?.physics ?? '-',
    runtimeLabel: report?.runtimeContext?.runtimes?.physics ?? '-',
    contactEvents: readFirstCount(
      detailsByLabel['Physics hardening contact report']
    ),
    bodyStates: readFirstCount(
      detailsByLabel['Physics hardening body state']
    ),
    materialSnapshots: readFirstCount(
      detailsByLabel['Physics hardening material snapshot']
    ),
    filterSnapshots: readFirstCount(
      detailsByLabel['Physics hardening filter snapshot']
    ),
    debugLines: readFirstCount(
      detailsByLabel['Physics hardening debug lines']
    ),
    stepMetrics: Boolean(detailsByLabel['Physics hardening step metrics']),
    cleanup: detailsByLabel['Physics hardening cleanup'] ?? null,
  }
}

function readFirstCount(detail) {
  if (typeof detail !== 'string') {
    return 0
  }

  const match = detail.match(/\b(\d+)\b/)

  return match ? Number(match[1]) : 0
}

function createSummaryOutput(output) {
  const evaluation = output.evaluation

  return {
    url: output.url,
    requestedBackend: output.requestedBackend,
    renderingProfile: output.renderingProfile,
    rendererDiagnostic: output.rendererDiagnostic,
    outputSchemaVersion: output.outputSchemaVersion,
    bridgeVersion: output.bridgeVersion,
    statusMessage: output.statusMessage,
    scenarioMatched: evaluation.scenarioMatched,
    hardeningReady: evaluation.hardeningReady,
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
    throw new Error('Physics hardening bridge returned a non-string payload.')
  }

  return JSON.parse(value)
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
  }

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index]

    if (arg === '--') {
      continue
    } else if (arg === '--url') {
      options.url = readArgValue(args, (index += 1), arg)
    } else if (arg === '--debugging-url') {
      options.debuggingUrl = readArgValue(args, (index += 1), arg)
    } else if (arg === '--browser') {
      options.browser = resolve(readArgValue(args, (index += 1), arg))
    } else if (arg === '--debug-port') {
      options.debugPort = Number(readArgValue(args, (index += 1), arg))
    } else if (arg === '--timeout-ms') {
      options.timeoutMs = Number(readArgValue(args, (index += 1), arg))
    } else if (arg === '--keep-browser') {
      options.keepBrowser = true
    } else if (arg === '--headed') {
      options.headed = true
    } else if (arg === '--serve') {
      options.serve = true
    } else if (arg === '--backend') {
      options.backend = readBackend(readArgValue(args, (index += 1), arg))
    } else if (arg === '--output') {
      options.output = resolve(readArgValue(args, (index += 1), arg))
    } else if (arg === '--summary-output') {
      options.summaryOutput = resolve(readArgValue(args, (index += 1), arg))
    } else if (arg === '--summary-only') {
      options.summaryOnly = true
    } else if (arg === '--load-model-url') {
      options.loadModelUrl = readArgValue(args, (index += 1), arg)
    } else if (arg === '--load-model-extension') {
      options.loadModelExtension = readModelExtension(readArgValue(args, (index += 1), arg))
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
  if (!options.backend) {
    return options.url
  }

  const url = new URL(options.url)

  url.searchParams.set('backend', options.backend)

  return url.toString()
}

function readModelExtension(value) {
  const normalized = value.toLowerCase()
  const allowed = new Set(SUPPORTED_MODEL_EXTENSIONS)

  if (!allowed.has(normalized)) {
    throw new Error(
      'Expected --load-model-extension to be one of: gltf, glb, fbx, obj, stl, ply, dae, 3mf, vtk.'
    )
  }

  return normalized
}

function readArgValue(args, index, flag) {
  const value = args[index]

  if (!value) {
    throw new Error(`Missing value for ${flag}.`)
  }

  return value
}

function readBackend(value) {
  if (value !== 'auto' && value !== 'webgl' && value !== 'webgpu') {
    throw new Error('Expected --backend to be one of: auto, webgl, webgpu.')
  }

  return value
}

function findBrowserExecutable() {
  const candidates =
    process.platform === 'win32'
      ? [
          join(process.env.PROGRAMFILES ?? '', 'Google/Chrome/Application/chrome.exe'),
          join(
            process.env['PROGRAMFILES(X86)'] ?? '',
            'Google/Chrome/Application/chrome.exe'
          ),
          join(process.env.LOCALAPPDATA ?? '', 'Google/Chrome/Application/chrome.exe'),
          join(process.env.PROGRAMFILES ?? '', 'Microsoft/Edge/Application/msedge.exe'),
          join(
            process.env['PROGRAMFILES(X86)'] ?? '',
            'Microsoft/Edge/Application/msedge.exe'
          ),
        ]
      : process.platform === 'darwin'
        ? [
            '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
            '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
          ]
        : [
            '/usr/bin/google-chrome',
            '/usr/bin/google-chrome-stable',
            '/usr/bin/chromium',
            '/usr/bin/chromium-browser',
            '/usr/bin/microsoft-edge',
          ]

  return candidates.find((candidate) => candidate && basename(candidate) && fileExists(candidate))
}

function fileExists(path) {
  return existsSync(path)
}

async function writeJsonArtifact(outputPath, payload) {
  await mkdir(dirname(outputPath), { recursive: true })
  await writeFile(outputPath, `${JSON.stringify(payload, null, 2)}\n`, 'utf8')
}

function formatRuntimeException(exceptionDetails) {
  const description = exceptionDetails.exception?.description
  const text = exceptionDetails.text

  return description || text || 'Runtime.evaluate failed in the browser.'
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function printHelp() {
  console.log(`Run Phase G physics hardening smoke in a real browser through Chrome DevTools Protocol.

Usage:
  node scripts/run-phase-g-physics-hardening-browser-smoke.mjs [options]

Options:
  --url <url>              Playground URL. Default: ${DEFAULT_PLAYGROUND_URL}
  --backend <backend>      Request auto, webgl, or webgpu through ?backend=. Default: page default.
  --debugging-url <url>    Existing Chrome/Edge remote debugging URL.
  --browser <path>         Chrome/Edge executable path.
  --debug-port <port>      Remote debugging port when launching. Default: ${DEFAULT_DEBUG_PORT}
  --timeout-ms <ms>        Browser and scenario timeout. Default: ${DEFAULT_TIMEOUT_MS}
  --keep-browser           Leave launched browser open after the run.
  --headed                 Launch a visible browser window instead of headless mode.
  --serve                  Start the playground dev server for this run.
  --output <path>          Write the full smoke output JSON to a file.
  --summary-output <path>  Write compact evaluation JSON to a file.
  --summary-only           Print compact evaluation JSON to stdout; --output still writes full JSON.
  --load-model-url <url>   Load a model through the public assets facade before smoke.
  --load-model-extension <extension>
                           Optional model extension: gltf, glb, fbx, obj, stl, ply, dae, 3mf, or vtk.
`)
}

export {
  SUPPORTED_MODEL_EXTENSIONS,
  evaluatePhysicsHardeningReport,
  readModelExtension,
  resolvePhysicsHardeningRunOutcome,
  createSummaryOutput,
  createPhysicsBrowserLaunchArgs,
}

if (resolve(process.argv[1] ?? '') === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : String(error))
    process.exitCode = 2
  })
}
