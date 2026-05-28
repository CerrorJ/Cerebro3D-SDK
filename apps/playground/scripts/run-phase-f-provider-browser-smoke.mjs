#!/usr/bin/env node

import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, dirname, join, resolve } from 'node:path'
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import {
  evaluateProviderResultCoverageGate,
  evaluateProviderSmokeReport,
  PHASE_F_PROVIDER_SMOKE_CONTRACT,
  parseCoverageMinimum,
  resolveProviderSmokeRunOutcome,
} from './evaluate-phase-f-provider-smoke.mjs'

const scriptDir = dirname(fileURLToPath(import.meta.url))
const playgroundRoot = resolve(scriptDir, '..')
const DEFAULT_PLAYGROUND_URL = 'http://127.0.0.1:5173'
const DEFAULT_DEBUG_PORT = 9222
const DEFAULT_TIMEOUT_MS = 120_000
const DEFAULT_FIXTURE_MODEL_URL = '/fixtures/phase-f-provider-smoke.obj'
const DEFAULT_FIXTURE_SELECTION_NAME = 'PhaseFProviderSmokeFixture'
const SUPPORTED_MODEL_EXTENSIONS = ['gltf', 'glb', 'fbx', 'obj', 'stl', 'ply', 'dae', '3mf', 'vtk']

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
      const result = await runProviderSmokeInPage(client, options, smokeUrl)
      const evaluation = evaluateProviderSmokeReport(result.report)
      const coverageGate = evaluateProviderResultCoverageGate(
        evaluation,
        options.minProviderResultCoverage
      )
      const output = {
        url: smokeUrl,
        requestedBackend: options.backend ?? null,
        outputSchemaVersion: PHASE_F_PROVIDER_SMOKE_CONTRACT.outputSchemaVersion,
        bridgeVersion: result.bridgeVersion,
        statusMessage: result.statusMessage,
        sceneSerialization: result.sceneSerialization ?? null,
        sceneSerializationSummary: createSceneSerializationSummary(
          result.sceneSerialization
        ),
        sceneExport: result.sceneExport ?? null,
        sceneExportSummary: createSceneExportSummary(result.sceneExport),
        measurementState: result.measurementState ?? null,
        measurementSummary: createMeasurementSummary(result.measurementState),
        annotationState: result.annotationState ?? null,
        annotationSummary: createAnnotationSummary(result.annotationState),
        overlayState: result.overlayState ?? null,
        overlaySummary: createOverlaySummary(result.overlayState),
        textureState: result.textureState ?? null,
        textureSummary: createTextureSummary(result.textureState),
        inspectorState: result.inspectorState ?? null,
        inspectorSummary: createInspectorSummary(result.inspectorState),
        performanceState: result.performanceState ?? null,
        performanceSummary: createPerformanceSummary(result.performanceState),
        debugState: result.debugState ?? null,
        debugSummary: createDebugSummary(result.debugState),
        providerResultCoverage: evaluation.providerResultCoverage,
        providerResultCoverageGate: coverageGate,
        evaluation,
        report: result.report,
      }
      const runOutcome = resolveProviderSmokeRunOutcome(evaluation, coverageGate)
      const fullOutput = {
        ...output,
        ...runOutcome,
      }
      const summaryOutput = createSummaryOutput(fullOutput)
      const consoleOutput = options.summaryOnly ? summaryOutput : fullOutput

      if (options.output) {
        await writeJsonArtifact(options.output, fullOutput)
      }

      if (options.summaryOutput) {
        await writeJsonArtifact(options.summaryOutput, summaryOutput)
      }

      console.log(JSON.stringify(consoleOutput, null, 2))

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

  if (!fileExists(viteBin)) {
    throw new Error(`Unable to locate Vite CLI at ${viteBin}.`)
  }

  const serverUrl = new URL(options.url)
  const host = serverUrl.hostname || '127.0.0.1'
  const port = serverUrl.port || (serverUrl.protocol === 'https:' ? '443' : '80')
  const child = spawn(
    process.execPath,
    [viteBin, '--host', host, '--port', port, '--strictPort'],
    {
      cwd: playgroundRoot,
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    }
  )
  const state = createChildProcessState(child)

  await waitForHttp(options.url, options.timeoutMs, () => state)

  return {
    cleanup: async () => {
      child.kill()
      await wait(500)
    },
  }
}

async function launchBrowser(options) {
  const browserPath = options.browser ?? findBrowserExecutable()

  if (!browserPath) {
    throw new Error(
      'Unable to locate Chrome or Edge. Pass --browser <path> or --debugging-url <url>.'
    )
  }

  const userDataDir = await mkdtemp(join(tmpdir(), 'cerebro3d-provider-smoke-'))
  const debuggingUrl = `http://127.0.0.1:${options.debugPort}`
  const args = [
    `--remote-debugging-port=${options.debugPort}`,
    '--remote-debugging-address=127.0.0.1',
    `--user-data-dir=${userDataDir}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-background-networking',
    '--disable-extensions',
    '--disable-gpu',
  ]

  if (!options.headed) {
    args.push('--headless=new')
  }

  args.push('about:blank')

  const child = spawn(browserPath, args, {
    stdio: ['ignore', 'ignore', 'pipe'],
    windowsHide: true,
  })
  const state = createChildProcessState(child)

  await waitForCdp(debuggingUrl, options.timeoutMs, () => state)

  return {
    debuggingUrl,
    cleanup: async () => {
      child.kill()
      await wait(500)
      await rm(userDataDir, { recursive: true, force: true })
    },
  }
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

async function runProviderSmokeInPage(client, options, url) {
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

      while (Date.now() - startedAt < timeoutMs) {
        const bridge = window.__CEREBRO3D_PLAYGROUND_AUTOMATION__
        if (bridge?.getSnapshot) {
          const snapshot = bridge.getSnapshot()
          if (snapshot.engineReady) {
            const providerResult = await bridge.runProviderSmoke({
              loadModelUrl: ${JSON.stringify(options.loadModelUrl)},
              loadModelExtension: ${JSON.stringify(options.loadModelExtension)},
              prepareSelectionName: ${JSON.stringify(options.prepareSelectionName)}
            })
            const measurementResult = bridge.runMeasurementProbe
              ? await bridge.runMeasurementProbe()
              : null
            const annotationOverlayResult = bridge.runAnnotationOverlayProbe
              ? await bridge.runAnnotationOverlayProbe()
              : null

            return JSON.stringify({
              ...providerResult,
              measurement: measurementResult?.measurement ?? null,
              measurementState: measurementResult?.measurementState ??
                providerResult.measurementState ?? null,
              annotationState: annotationOverlayResult?.annotationState ??
                providerResult.annotationState ?? null,
              overlayState: annotationOverlayResult?.overlayState ??
                providerResult.overlayState ?? null,
              textureState: annotationOverlayResult?.textureState ??
                measurementResult?.textureState ??
                providerResult.textureState ?? null,
              inspectorState: annotationOverlayResult?.inspectorState ??
                measurementResult?.inspectorState ??
                providerResult.inspectorState ?? null,
              performanceState: annotationOverlayResult?.performanceState ??
                measurementResult?.performanceState ??
                providerResult.performanceState ?? null,
              debugState: measurementResult?.debugState ??
                annotationOverlayResult?.debugState ??
                providerResult.debugState ?? null
            })
          }
        }

        await wait(100)
      }

      throw new Error('Timed out waiting for Cerebro3D playground automation bridge.')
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
    throw new Error('Provider smoke bridge returned no report.')
  }

  return value
}

function parseBrowserJsonResult(value) {
  if (typeof value !== 'string') {
    throw new Error('Provider smoke bridge returned a non-string payload.')
  }

  return JSON.parse(value)
}

async function waitForCdp(debuggingUrl, timeoutMs, getBrowserState) {
  const startedAt = Date.now()

  while (Date.now() - startedAt < timeoutMs) {
    const browserState = getBrowserState?.()

    if (browserState?.exited) {
      throw new Error(formatExitedProcessError('Browser', browserState))
    }

    try {
      const response = await fetch(`${debuggingUrl}/json/version`)

      if (response.ok) {
        return
      }
    } catch {
      // Chrome 进程已启动不代表 CDP 端口已就绪，按超时窗口继续等待。
    }

    await wait(100)
  }

  throw new Error(`Timed out waiting for CDP endpoint at ${debuggingUrl}.`)
}

async function waitForHttp(url, timeoutMs, getServerState) {
  const startedAt = Date.now()

  while (Date.now() - startedAt < timeoutMs) {
    const serverState = getServerState?.()

    if (serverState?.exited) {
      throw new Error(formatExitedProcessError('Playground server', serverState))
    }

    try {
      const response = await fetch(url)

      if (response.ok) {
        return
      }
    } catch {
      // Vite dev server 可能仍在初始化，HTTP ready 后再继续。
    }

    await wait(100)
  }

  throw new Error(`Timed out waiting for playground server at ${url}.`)
}

class CdpClient {
  static connect(webSocketUrl) {
    return new Promise((resolve, reject) => {
      const socket = new WebSocket(webSocketUrl)
      const client = new CdpClient(socket)

      socket.addEventListener('open', () => resolve(client), { once: true })
      socket.addEventListener(
        'error',
        () => reject(new Error('Unable to connect to CDP websocket.')),
        { once: true }
      )
    })
  }

  constructor(socket) {
    this.socket = socket
    this.nextId = 1
    this.pending = new Map()
    this.eventWaiters = new Map()

    socket.addEventListener('message', (event) => {
      this.handleMessage(event.data)
    })
  }

  send(method, params = {}) {
    const id = this.nextId++
    const payload = JSON.stringify({ id, method, params })

    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject })
      this.socket.send(payload)
    })
  }

  waitForEvent(method, timeoutMs) {
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        this.removeEventWaiter(method, waiter)
        reject(new Error(`Timed out waiting for CDP event ${method}.`))
      }, timeoutMs)
      const waiter = {
        resolve: (params) => {
          clearTimeout(timeout)
          resolve(params)
        },
      }
      const waiters = this.eventWaiters.get(method) ?? []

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

      if (!pending) {
        return
      }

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

      if (waiters?.length === 0) {
        this.eventWaiters.delete(message.method)
      }

      waiter?.resolve(message.params ?? {})
    }
  }

  removeEventWaiter(method, waiter) {
    const waiters = this.eventWaiters.get(method)

    if (!waiters) {
      return
    }

    this.eventWaiters.set(
      method,
      waiters.filter((item) => item !== waiter)
    )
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
    minProviderResultCoverage: null,
    loadModelUrl: null,
    loadModelExtension: null,
    prepareSelectionName: null,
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
    } else if (arg === '--min-provider-result-coverage') {
      options.minProviderResultCoverage = parseCoverageMinimum(
        readArgValue(args, (index += 1), arg)
      )
    } else if (arg === '--load-model-url') {
      options.loadModelUrl = readArgValue(args, (index += 1), arg)
    } else if (arg === '--load-model-extension') {
      options.loadModelExtension = readModelExtension(readArgValue(args, (index += 1), arg))
    } else if (arg === '--prepare-selection') {
      options.prepareSelectionName = readArgValue(args, (index += 1), arg)
    } else if (arg === '--use-provider-smoke-fixture') {
      options.loadModelUrl = DEFAULT_FIXTURE_MODEL_URL
      options.loadModelExtension = 'obj'
      options.prepareSelectionName = DEFAULT_FIXTURE_SELECTION_NAME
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

export function createSummaryOutput(output) {
  const evaluation = output.evaluation ?? {}
  const fallbackOutcome = resolveProviderSmokeRunOutcome(
    evaluation,
    output.providerResultCoverageGate
  )
  const ok = output.ok ?? fallbackOutcome.ok
  const suggestedExitCode = output.suggestedExitCode ?? fallbackOutcome.suggestedExitCode

  return {
    url: output.url,
    requestedBackend: output.requestedBackend,
    outputSchemaVersion: Number(
      output.outputSchemaVersion ?? PHASE_F_PROVIDER_SMOKE_CONTRACT.outputSchemaVersion
    ),
    bridgeVersion: output.bridgeVersion,
    statusMessage: output.statusMessage,
    sceneSerializationSummary: output.sceneSerializationSummary ??
      createSceneSerializationSummary(output.sceneSerialization),
    sceneExportSummary: output.sceneExportSummary ??
      createSceneExportSummary(output.sceneExport),
    measurementSummary: output.measurementSummary ??
      createMeasurementSummary(output.measurementState),
    annotationSummary: output.annotationSummary ??
      createAnnotationSummary(output.annotationState),
    overlaySummary: output.overlaySummary ?? createOverlaySummary(output.overlayState),
    textureSummary: output.textureSummary ?? createTextureSummary(output.textureState),
    inspectorSummary: output.inspectorSummary ??
      createInspectorSummary(output.inspectorState),
    performanceSummary: output.performanceSummary ??
      createPerformanceSummary(output.performanceState),
    debugSummary: output.debugSummary ?? createDebugSummary(output.debugState),
    scenarioMatched: Boolean(evaluation.scenarioMatched),
    automationReady: Boolean(evaluation.automationReady),
    status: evaluation.status ?? 'not-run',
    counts: {
      passed: Number(evaluation.passed ?? 0),
      blocked: Number(evaluation.blocked ?? 0),
      failed: Number(evaluation.failed ?? 0),
      total: Number(evaluation.total ?? 0),
    },
    providerResultCoverage: output.providerResultCoverage,
    providerResultCoverageGate: output.providerResultCoverageGate,
    providerResultSignals: evaluation.providerResultSignals ?? {},
    missingProviderResultSignals: evaluation.missingProviderResultSignals ?? [],
    unexpectedFailedSteps: evaluation.unexpectedFailedSteps ?? [],
    unexpectedBlockedSteps: evaluation.unexpectedBlockedSteps ?? [],
    ok: Boolean(ok),
    suggestedExitCode: Number(suggestedExitCode),
    reasons: Array.isArray(output.reasons) ? output.reasons : fallbackOutcome.reasons,
  }
}

function createSceneSerializationSummary(snapshot) {
  if (!snapshot || typeof snapshot !== 'object') {
    return {
      available: false,
      schemaVersion: null,
      sdkVersion: null,
      rootChildren: 0,
      totalObjects: 0,
      loadedModelCount: 0,
      objectCount: 0,
      ...createScenePlatformSummary(null),
    }
  }

  const summary = snapshot.summary && typeof snapshot.summary === 'object'
    ? snapshot.summary
    : {}

  return {
    available: true,
    schemaVersion: Number(snapshot.schemaVersion ?? 0),
    sdkVersion: typeof snapshot.sdkVersion === 'string' ? snapshot.sdkVersion : null,
    rootChildren: Number(summary.rootChildren ?? 0),
    totalObjects: Number(summary.totalObjects ?? 0),
    loadedModelCount: Number(summary.loadedModelCount ?? 0),
    objectCount: Array.isArray(snapshot.objects) ? snapshot.objects.length : 0,
    ...createScenePlatformSummary(snapshot.platformState),
  }
}

function createSceneExportSummary(artifact) {
  if (!artifact || typeof artifact !== 'object') {
    return {
      available: false,
      kind: null,
      filename: null,
      mimeType: null,
      byteLength: 0,
      objectCount: 0,
      loadedModelCount: 0,
      ...createScenePlatformSummary(null),
    }
  }

  let parsed = null

  if (typeof artifact.text === 'string') {
    try {
      parsed = JSON.parse(artifact.text)
    } catch {
      parsed = null
    }
  }

  const summary = parsed?.summary && typeof parsed.summary === 'object'
    ? parsed.summary
    : {}
  const byteLength = Number(
    artifact.bytes?.byteLength ?? artifact.bytes?.length ?? artifact.text?.length ?? 0
  )

  return {
    available: true,
    kind: typeof artifact.kind === 'string' ? artifact.kind : null,
    filename: typeof artifact.filename === 'string' ? artifact.filename : null,
    mimeType: typeof artifact.mimeType === 'string' ? artifact.mimeType : null,
    byteLength: Number.isFinite(byteLength) ? byteLength : 0,
    objectCount: Array.isArray(parsed?.objects) ? parsed.objects.length : 0,
    loadedModelCount: Number(summary.loadedModelCount ?? 0),
    ...createScenePlatformSummary(parsed?.platformState),
  }
}

function createScenePlatformSummary(platformState) {
  if (!platformState || typeof platformState !== 'object') {
    return {
      hasPlatformState: false,
      measurementCount: 0,
      annotationCount: 0,
      overlayCount: 0,
      textureOverrideCount: 0,
      registeredTextureCount: 0,
      assetCacheEntries: 0,
      pendingAssetCacheEntries: 0,
      failedAssetCacheEntries: 0,
      supportedModelExtensions: [],
      ktx2Configured: false,
      meshoptDecoderConfigured: false,
    }
  }

  return {
    hasPlatformState: true,
    measurementCount: Number(platformState.measurements?.count ?? 0),
    annotationCount: Number(platformState.annotations?.count ?? 0),
    overlayCount: Number(platformState.overlays?.count ?? 0),
    textureOverrideCount: Number(platformState.textures?.activeOverrideCount ?? 0),
    registeredTextureCount: Number(platformState.textures?.registeredTextureCount ?? 0),
    assetCacheEntries: Number(platformState.assetCache?.totalEntryCount ?? 0),
    pendingAssetCacheEntries: Number(platformState.assetCache?.pendingEntryCount ?? 0),
    failedAssetCacheEntries: Number(platformState.assetCache?.failedEntryCount ?? 0),
    supportedModelExtensions: Array.isArray(
      platformState.assetPipeline?.supportedModelExtensions
    )
      ? platformState.assetPipeline.supportedModelExtensions.map(String)
      : [],
    ktx2Configured: platformState.assetPipeline?.ktx2Configured === true,
    meshoptDecoderConfigured:
      platformState.assetPipeline?.meshoptDecoderConfigured === true,
  }
}

function createMeasurementSummary(state) {
  if (!state || typeof state !== 'object') {
    return {
      available: false,
      count: 0,
      latestId: null,
      latestDistance: null,
      latestUnit: null,
    }
  }

  const measurements = Array.isArray(state.measurements) ? state.measurements : []
  const latest = measurements[measurements.length - 1]
  const count = Number(state.count ?? measurements.length)

  return {
    available: true,
    count: Number.isFinite(count) ? count : measurements.length,
    latestId: typeof latest?.id === 'string' ? latest.id : null,
    latestKind: typeof latest?.kind === 'string' ? latest.kind : null,
    latestDistance: Number.isFinite(latest?.distance) ? latest.distance : null,
    latestValue: resolveMeasurementLatestValue(latest),
    latestUnit: typeof latest?.unit === 'string' ? latest.unit : null,
  }
}

function resolveMeasurementLatestValue(latest) {
  if (!latest || typeof latest !== 'object') {
    return null
  }

  if (latest.kind === 'distance' && Number.isFinite(latest.distance)) {
    return latest.distance
  }

  if (latest.kind === 'angle' && Number.isFinite(latest.angleDegrees)) {
    return latest.angleDegrees
  }

  if (latest.kind === 'area' && Number.isFinite(latest.area)) {
    return latest.area
  }

  return null
}

function createAnnotationSummary(state) {
  if (!state || typeof state !== 'object') {
    return {
      available: false,
      count: 0,
      visibleCount: 0,
      latestId: null,
      latestLayer: null,
      latestAnchorKind: null,
    }
  }

  const annotations = Array.isArray(state.annotations) ? state.annotations : []
  const latest = annotations[annotations.length - 1]
  const count = Number(state.count ?? annotations.length)
  const visibleCount = Number(state.visibleCount ?? 0)

  return {
    available: true,
    count: Number.isFinite(count) ? count : annotations.length,
    visibleCount: Number.isFinite(visibleCount) ? visibleCount : 0,
    latestId: typeof latest?.id === 'string' ? latest.id : null,
    latestLayer: typeof latest?.layer === 'string' ? latest.layer : null,
    latestAnchorKind: typeof latest?.anchor?.kind === 'string'
      ? latest.anchor.kind
      : null,
  }
}

function createOverlaySummary(state) {
  if (!state || typeof state !== 'object') {
    return {
      available: false,
      count: 0,
      visibleCount: 0,
      css3dCount: 0,
      hudCount: 0,
      latestId: null,
      latestLayer: null,
      latestAnchorKind: null,
    }
  }

  const overlays = Array.isArray(state.overlays) ? state.overlays : []
  const latest = overlays[overlays.length - 1]
  const count = Number(state.count ?? overlays.length)
  const visibleCount = Number(state.visibleCount ?? 0)
  const css3dCount = Number(state.css3dCount ?? 0)
  const hudCount = Number(state.hudCount ?? 0)

  return {
    available: true,
    count: Number.isFinite(count) ? count : overlays.length,
    visibleCount: Number.isFinite(visibleCount) ? visibleCount : 0,
    css3dCount: Number.isFinite(css3dCount) ? css3dCount : 0,
    hudCount: Number.isFinite(hudCount) ? hudCount : 0,
    latestId: typeof latest?.id === 'string' ? latest.id : null,
    latestLayer: typeof latest?.layer === 'string' ? latest.layer : null,
    latestAnchorKind: typeof latest?.anchor?.kind === 'string'
      ? latest.anchor.kind
      : null,
  }
}

function createTextureSummary(state) {
  if (!state || typeof state !== 'object') {
    return {
      available: false,
      activeOverrideCount: 0,
      cachedTextureCount: 0,
      registeredTextureCount: 0,
      firstOverrideChannels: [],
      firstRegisteredKind: null,
    }
  }

  const overrides = Array.isArray(state.overrides) ? state.overrides : []
  const registeredTextures = Array.isArray(state.registeredTextures)
    ? state.registeredTextures
    : []
  const firstOverride = overrides[0]
  const firstRegisteredTexture = registeredTextures[0]

  return {
    available: true,
    activeOverrideCount: Number(state.activeOverrideCount ?? overrides.length),
    cachedTextureCount: Number(state.cachedTextureCount ?? 0),
    registeredTextureCount: Number(
      state.registeredTextureCount ?? registeredTextures.length
    ),
    firstOverrideChannels: firstOverride && typeof firstOverride === 'object'
      ? [
          firstOverride.colorMapUrl ? 'color-map' : null,
          firstOverride.normalMapUrl ? 'normal-map' : null,
          firstOverride.roughnessMapUrl ? 'roughness-map' : null,
          firstOverride.metalnessMapUrl ? 'metalness-map' : null,
        ].filter(Boolean)
      : [],
    firstRegisteredKind: typeof firstRegisteredTexture?.kind === 'string'
      ? firstRegisteredTexture.kind
      : null,
  }
}

function createInspectorSummary(state) {
  if (!state || typeof state !== 'object') {
    return {
      available: false,
      objectCount: 0,
      materialCount: 0,
      textureCount: 0,
      firstObjectName: null,
      firstObjectType: null,
    }
  }

  const objects = Array.isArray(state.objects) ? state.objects : []
  const firstObject = objects[0]

  return {
    available: true,
    objectCount: Number(state.objectCount ?? objects.length),
    materialCount: Number(state.materialCount ?? 0),
    textureCount: Number(state.textureCount ?? 0),
    firstObjectName: typeof firstObject?.name === 'string'
      ? firstObject.name
      : null,
    firstObjectType: typeof firstObject?.type === 'string'
      ? firstObject.type
      : null,
  }
}

function createPerformanceSummary(state) {
  if (!state || typeof state !== 'object') {
    return {
      available: false,
      frameCount: 0,
      renderedFrameCount: 0,
      estimatedFps: null,
      renderCalls: null,
      triangles: null,
    }
  }

  const renderInfo = state.renderInfo && typeof state.renderInfo === 'object'
    ? state.renderInfo
    : {}

  return {
    available: true,
    frameCount: Number(state.frameCount ?? 0),
    renderedFrameCount: Number(state.renderedFrameCount ?? 0),
    estimatedFps: Number.isFinite(state.estimatedFps)
      ? state.estimatedFps
      : null,
    renderCalls: Number.isFinite(renderInfo.calls) ? renderInfo.calls : null,
    triangles: Number.isFinite(renderInfo.triangles) ? renderInfo.triangles : null,
  }
}

function createDebugSummary(state) {
  if (!state || typeof state !== 'object') {
    return {
      available: false,
      backend: null,
      engineState: null,
      rendererInitialized: false,
      objectCount: 0,
      materialCount: 0,
      textureCount: 0,
      assetCacheEntries: 0,
      pendingAssetCacheEntries: 0,
      failedAssetCacheEntries: 0,
      supportedModelExtensions: [],
      ktx2Configured: false,
      meshoptDecoderConfigured: false,
      frameCount: 0,
      renderedFrameCount: 0,
      estimatedFps: null,
      recentEvents: 0,
      recentErrors: 0,
      recentDegradations: 0,
    }
  }

  const counters = state.counters && typeof state.counters === 'object'
    ? state.counters
    : {}
  const runtimeState = state.runtimeState && typeof state.runtimeState === 'object'
    ? state.runtimeState
    : {}
  const performance = state.performance && typeof state.performance === 'object'
    ? state.performance
    : {}
  const assetPipeline = state.assetPipeline && typeof state.assetPipeline === 'object'
    ? state.assetPipeline
    : {}

  return {
    available: true,
    backend: typeof state.backend === 'string' ? state.backend : null,
    engineState: typeof runtimeState.engineState === 'string'
      ? runtimeState.engineState
      : null,
    rendererInitialized: runtimeState.rendererInitialized === true,
    objectCount: Number(counters.objects ?? 0),
    materialCount: Number(counters.materials ?? 0),
    textureCount: Number(counters.textures ?? 0),
    assetCacheEntries: Number(counters.assetCacheEntries ?? 0),
    pendingAssetCacheEntries: Number(counters.pendingAssetCacheEntries ?? 0),
    failedAssetCacheEntries: Number(counters.failedAssetCacheEntries ?? 0),
    supportedModelExtensions: Array.isArray(assetPipeline.supportedModelExtensions)
      ? assetPipeline.supportedModelExtensions.map(String)
      : [],
    ktx2Configured: assetPipeline.ktx2Configured === true,
    meshoptDecoderConfigured: assetPipeline.meshoptDecoderConfigured === true,
    frameCount: Number(performance.frameCount ?? 0),
    renderedFrameCount: Number(performance.renderedFrameCount ?? 0),
    estimatedFps: Number.isFinite(performance.estimatedFps)
      ? performance.estimatedFps
      : null,
    recentEvents: Number(counters.recentEvents ?? 0),
    recentErrors: Number(counters.recentErrors ?? 0),
    recentDegradations: Number(counters.recentDegradations ?? 0),
  }
}

function createChildProcessState(child) {
  const state = {
    exited: false,
    exitCode: null,
    stderr: '',
  }

  child.stderr?.setEncoding('utf8')
  child.stderr?.on('data', (chunk) => {
    state.stderr += chunk
  })
  child.on('exit', (code) => {
    state.exited = true
    state.exitCode = code
  })

  return state
}

function formatExitedProcessError(label, state) {
  const detail = state.stderr?.trim()
  const suffix = detail ? `\n${detail}` : ''

  return `${label} exited before it became ready with code ${state.exitCode}.${suffix}`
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
  console.log(`Run Phase F provider smoke in a real browser through Chrome DevTools Protocol.

Usage:
  node scripts/run-phase-f-provider-browser-smoke.mjs [options]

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
  --min-provider-result-coverage <n|all>
                           Require at least n provider result signals, or all of them.
  --load-model-url <url>   Load a model through the public assets facade before smoke.
  --load-model-extension <extension>
                           Optional model extension: gltf, glb, fbx, obj, stl, ply, dae, 3mf, or vtk.
  --prepare-selection <name>
                           Select a scene object by name before running provider smoke.
  --use-provider-smoke-fixture
                           Load the built-in OBJ fixture and select it before smoke.
`)
}

export {
  SUPPORTED_MODEL_EXTENSIONS,
  readModelExtension,
}

if (resolve(process.argv[1] ?? '') === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : String(error))
    process.exitCode = 2
  })
}
