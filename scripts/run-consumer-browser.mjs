import { resolve } from 'node:path'
import { mkdir, writeFile } from 'node:fs/promises'
import { spawn } from 'node:child_process'
import {
  CdpClient, createChildProcessState, launchBrowser, openCdpPage,
  terminateChildProcess, waitForHttpOk,
} from '../apps/playground/scripts/browser-smoke-utils.mjs'
import { acquireWindowsSnapshotCli } from '../apps/playground/scripts/windows-snapshot-cli.mjs'

export async function runConsumerBrowser(consumerRoot, artifactRoot, options = {}) {
  const port = options.port ?? 5184
  const debugPort = options.debugPort ?? 9240
  const url = `http://127.0.0.1:${port}/release.html`
  const viteBin = resolve(consumerRoot, 'node_modules/vite/bin/vite.js')
  let server
  let state
  let snapshotLease
  let browser
  let managedBrowser
  let primaryFailure = null
  const report = { ok: false, startedAt: new Date().toISOString(),
    sourceFingerprint: options.sourceFingerprint, tarballSha256: options.tarballSha256,
    options, runs: [], error: null, cleanupErrors: [] }
  try {
    if (process.platform === 'win32') snapshotLease = await acquireWindowsSnapshotCli()
    server = spawn(process.execPath, [viteBin, 'preview', '--host', '127.0.0.1', '--port', String(port), '--strictPort'], {
      cwd: consumerRoot, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true,
    })
    state = createChildProcessState(server)
    await waitForHttpOk(url, 30_000, state)
    if (options.engine) {
      const engines = await import('playwright')
      const launchOptions = { headless: true }
      if (options.engine === 'firefox') {
        // Mozilla StaticPrefList.yaml exposes software/driver-selection prefs.
        // Explicitly use Windows ANGLE/WARP for a GPU-less CI worker. This is
        // software compatibility evidence, never a second physical GPU result.
        // https://github.com/mozilla/gecko-dev/blob/master/modules/libpref/init/StaticPrefList.yaml
        launchOptions.firefoxUserPrefs = {
          'webgl.force-enabled': true,
          'webgl.forbid-software': false,
          ...(process.platform === 'win32' ? { 'webgl.angle.force-warp': true } : {}),
        }
        report.renderingProfile = process.platform === 'win32' ? 'firefox-angle-warp-software' : 'firefox-software-allowed'
        report.launchOptions = launchOptions
        // Preserve the unmodified environment's actual failure rather than
        // inferring its cause from the SDK's outer lifecycle error.
        const baselineBrowser = await engines.firefox.launch({ headless: true })
        let baselineFailed = false
        try {
          const baselinePage = await baselineBrowser.newPage()
          report.baselineConsole = []
          captureConsole(baselinePage, report.baselineConsole)
          report.baselineWebGL = await baselinePage.evaluate(probeWebGL)
        } catch (error) { baselineFailed = true; throw error }
        finally {
          try { await baselineBrowser.close() }
          catch (error) {
            recordCleanupError(report, 'firefox-baseline-browser', error)
            if (!baselineFailed) throw error
          }
        }
      }
      managedBrowser = await engines[options.engine].launch(launchOptions)
      report.browserVersion = managedBrowser.version()
      for (const entry of options.vue === false ? ['release.html'] : ['release.html', 'vue-release.html']) {
        const page = await managedBrowser.newPage()
        const runtimeErrors = []
        const consoleMessages = []
        const attempt = { entry, runtimeErrors, consoleMessages, ok: false }
        report.runs.push(attempt)
        page.on('pageerror', (error) => runtimeErrors.push(error.message))
        captureConsole(page, consoleMessages)
        let pageFailed = false
        try {
          page.setDefaultTimeout((options.soakMs ?? 0) + (options.cycles ?? 1) * 10_000 + 60_000)
          await page.goto(new URL(entry, url).toString())
          await page.waitForFunction(() => Boolean(window.__CEREBRO3D_RELEASE__))
          if ((options.backend ?? 'webgl') === 'webgl') {
            attempt.webgl = await page.evaluate(probeWebGL)
            if (!attempt.webgl.webgl2 || attempt.webgl.pixel.join(',') !== '255,0,0,255' || attempt.webgl.glError !== 0) {
              throw new Error(`WebGL2 environment preflight failed: ${JSON.stringify(attempt.webgl)}`)
            }
          }
          const result = await withDeadline(page.evaluate(async (args) => {
            try { return { run: await window.__CEREBRO3D_RELEASE__.run(args) } }
            catch (error) {
              // Playwright's thrown Error transport loses CerebroError.payload
              // and nested causes; serialize them inside the page on failure.
              function details(value, depth = 0) {
                if (value === null || typeof value !== 'object') return typeof value === 'string' ? value.slice(0, 8000) : value
                if (depth > 6) return '[depth limit]'
                if (Array.isArray(value)) return value.slice(0, 30).map((item) => details(item, depth + 1))
                const fields = value instanceof Error ? ['name', 'message', 'stack', 'payload', 'cause'] : Object.keys(value).slice(0, 30)
                return Object.fromEntries(fields.filter((key) => value[key] !== undefined)
                  .map((key) => [key, details(value[key], depth + 1)]))
              }
              return { fixtureError: details(error) }
            }
          }, options),
            (options.soakMs ?? 0) + (options.cycles ?? 1) * 10_000 + 60_000, 'Playwright consumer')
          if (result.fixtureError) {
            attempt.fixtureError = result.fixtureError
            throw new Error(`Consumer fixture failed: ${JSON.stringify(result.fixtureError)}`)
          }
          const run = result.run
          if (run?.ok !== true) throw new Error('Consumer fixture did not return a successful result')
          if (runtimeErrors.length) throw new Error(`Unhandled browser errors: ${runtimeErrors.join('; ')}`)
          Object.assign(attempt, run)
        } catch (error) {
          pageFailed = true
          attempt.error = error.message
          console.error(`Consumer ${options.engine} failure evidence: ${JSON.stringify(attempt)}`)
          throw error
        } finally {
          try { await page.close() }
          catch (error) {
            recordCleanupError(report, `playwright-page:${entry}`, error)
            if (!pageFailed) throw error
          }
        }
      }
      report.ok = true
      return report
    }
    browser = await launchBrowser({ backend: options.backend ?? 'webgl', debugPort, timeoutMs: 30_000,
      browser: options.browser }, { tempPrefix: 'cerebro3d-consumer-browser-' })
    for (const entry of options.vue === false ? ['release.html'] : ['release.html', 'vue-release.html']) {
      const pageUrl = new URL(entry, url).toString()
      const runtimeErrors = []
      const consoleMessages = []
      const attempt = { entry, runtimeErrors, consoleMessages, ok: false }
      report.runs.push(attempt)
      let client
      let pageFailed = false
      try {
        const page = await withDeadline(openCdpPage(browser.debuggingUrl, 'about:blank'), 10_000, 'Open CDP page')
        client = await withDeadline(CdpClient.connect(page.webSocketDebuggerUrl), 10_000, 'Connect CDP page')
        client.on('Runtime.exceptionThrown', ({ exceptionDetails }) => runtimeErrors.push(exceptionDetails.exception?.description ?? exceptionDetails.text))
        client.on('Runtime.consoleAPICalled', (event) => {
          if (consoleMessages.length < 500) consoleMessages.push({ type: event.type,
            text: event.args.map((arg) => String(arg.value ?? arg.description ?? arg.type)).join(' ').slice(0, 12_000) })
        })
        await client.send('Runtime.enable')
        await client.send('Page.enable')
        const loaded = client.waitForEvent('Page.loadEventFired', 30_000)
        await client.send('Page.navigate', { url: pageUrl })
        await loaded
        if ((options.backend ?? 'webgl') === 'webgl') {
          const probe = await withDeadline(client.send('Runtime.evaluate', {
            expression: `(${probeWebGL.toString()})()`, returnByValue: true, timeout: 10_000,
          }), 15_000, 'WebGL2 preflight')
          if (probe.exceptionDetails) throw new Error(probe.exceptionDetails.exception?.description ?? probe.exceptionDetails.text)
          attempt.webgl = probe.result?.value
          if (!attempt.webgl?.webgl2 || attempt.webgl.pixel.join(',') !== '255,0,0,255' || attempt.webgl.glError !== 0) {
            throw new Error(`WebGL2 environment preflight failed: ${JSON.stringify(attempt.webgl)}`)
          }
        }
        const timeout = (options.soakMs ?? 0) + (options.cycles ?? 1) * 10_000 + 60_000
        const work = client.send('Runtime.evaluate', {
          expression: `(async () => {
            const started = Date.now()
            while (!window.__CEREBRO3D_RELEASE__) {
              if (Date.now() - started > 30000) throw new Error('Release fixture did not load')
              await new Promise(resolve => setTimeout(resolve, 50))
            }
            return await window.__CEREBRO3D_RELEASE__.run(${JSON.stringify(options)})
          })()`,
          awaitPromise: true, returnByValue: true, timeout,
        })
        const response = await withProgressWatchdog(work, async () => {
          const result = await withDeadline(client.send('Runtime.evaluate', {
            expression: 'window.__CEREBRO3D_RELEASE_PROGRESS__ ?? null',
            returnByValue: true, timeout: 2_000,
          }), 4_000, 'Consumer progress poll')
          if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text)
          return result.result?.value ?? null
        }, attempt.progress = {})
        if (response.exceptionDetails) {
          attempt.fixtureError = response.exceptionDetails
          throw new Error(response.exceptionDetails.exception?.description ?? response.exceptionDetails.text)
        }
        const run = response.result?.value
        if (run?.ok !== true) throw new Error('Consumer fixture did not return a successful result')
        if (runtimeErrors.length) throw new Error(`Unhandled browser errors: ${runtimeErrors.join('; ')}`)
        Object.assign(attempt, run)
      } catch (error) {
        pageFailed = true
        attempt.error = error.message
        console.error(`Consumer CDP failure evidence: ${JSON.stringify(attempt)}`)
        throw error
      } finally {
        if (client) {
          // Closing a CDP target can disconnect its own command transport.
          // The later browser cleanup verifies actual owned-process exit.
          await withDeadline(client.send('Page.close'), 2_000, 'Close consumer page')
            .catch((error) => { attempt.pageCloseDiagnostic = error.message })
          try { await client.close() }
          catch (error) {
            recordCleanupError(report, `cdp-client:${entry}`, error)
            if (!pageFailed) throw error
          }
        }
      }
    }
    report.ok = true
    return report
  } catch (error) {
    primaryFailure = { error }
    report.error = error instanceof Error ? error.message : String(error)
    throw error
  } finally {
    await finalizeConsumerReport(report, artifactRoot, options.reportName ?? 'consumer-browser.json', [
      { stage: 'cdp-browser', run: () => browser?.cleanup() },
      { stage: 'playwright-browser', run: () => managedBrowser?.close() },
      { stage: 'preview-server', run: () => server && terminateChildProcess(server, state) },
      { stage: 'snapshot-cli', run: () => snapshotLease?.release() },
    ], primaryFailure)
  }
}

/** Persist acceptance only after all owned resource cleanup has been attempted. */
export async function finalizeConsumerReport(report, artifactRoot, reportName, cleanupSteps, primaryFailure = null) {
  report.cleanupErrors ??= []
  const failures = []
  for (const { stage, run } of cleanupSteps) {
    try { await run() }
    catch (error) { failures.push(error); recordCleanupError(report, stage, error) }
  }
  if (primaryFailure || report.cleanupErrors.length) report.ok = false
  if (primaryFailure) report.error = primaryFailure.error instanceof Error ? primaryFailure.error.message : String(primaryFailure.error)
  else if (report.cleanupErrors.length) report.error = `Consumer cleanup failed: ${report.cleanupErrors.map((error) => `${error.stage}: ${error.message}`).join('; ')}`
  report.finishedAt = new Date().toISOString()
  try {
    await mkdir(artifactRoot, { recursive: true })
    await writeFile(resolve(artifactRoot, reportName), JSON.stringify(report, null, 2))
  } catch (error) {
    report.ok = false
    failures.push(error)
    recordCleanupError(report, 'report-write', error)
    report.error ??= `Consumer evidence persistence failed: ${error instanceof Error ? error.message : String(error)}`
  }
  if (primaryFailure) {
    const error = primaryFailure.error
    // Preserve the exact fixture error/cause, including frozen or primitive
    // errors. Structured cleanup evidence remains available in the report.
    if (report.cleanupErrors.length && error && (typeof error === 'object' || typeof error === 'function')) {
      try {
        if (!Object.hasOwn(error, 'cleanupErrors')) Object.defineProperty(error, 'cleanupErrors', {
          value: report.cleanupErrors, configurable: true, enumerable: true,
        })
      } catch { /* Frozen errors retain their exact identity; the report owns the evidence. */ }
    }
    throw error
  }
  if (report.cleanupErrors.length) throw new AggregateError(failures,
    report.error ?? 'Consumer browser cleanup or evidence persistence failed.', { cause: failures[0] })
  return report
}

function recordCleanupError(report, stage, error) {
  report.cleanupErrors.push({ stage, name: error instanceof Error ? error.name : typeof error,
    message: error instanceof Error ? error.message : String(error),
    ...(error instanceof Error && error.stack ? { stack: error.stack } : {}) })
}

/** Node-side deadline independent of a stalled renderer's pending evaluate. */
export function withProgressWatchdog(work, readProgress, evidence, { pollIntervalMs = 2_000, stallTimeoutMs = 60_000 } = {}) {
  const started = Date.now()
  let lastProgressAt = started
  let previous = null
  let polling = false
  let stopped = false
  let timer
  Object.assign(evidence, { pollIntervalMs, stallTimeoutMs, firstProgressMs: null, lastProgressMs: null,
    lastProgress: null, samples: [], lastPollError: null, stalled: false })
  const watchdog = new Promise((_, reject) => {
    timer = setInterval(() => {
      if (Date.now() - lastProgressAt >= stallTimeoutMs) {
        evidence.stalled = true
        evidence.stalledAfterMs = Date.now() - lastProgressAt
        reject(new Error(`Consumer made no ${previous === null ? 'first ' : ''}progress for ${stallTimeoutMs}ms.`))
        return
      }
      if (polling) return
      polling = true
      Promise.resolve().then(readProgress).then((progress) => {
        if (stopped || progress === null || progress === undefined) return
        const token = JSON.stringify(progress)
        if (token !== previous) {
          previous = token
          lastProgressAt = Date.now()
          const elapsedMs = lastProgressAt - started
          evidence.firstProgressMs ??= elapsedMs
          evidence.lastProgressMs = elapsedMs
          evidence.lastProgress = progress
          evidence.samples.push({ elapsedMs, progress })
          if (evidence.samples.length > 120) evidence.samples.shift()
        }
      }).catch((error) => { if (!stopped) evidence.lastPollError = error.message })
        .finally(() => { polling = false })
    }, pollIntervalMs)
  })
  return Promise.race([work, watchdog]).finally(() => {
    stopped = true
    clearInterval(timer)
    evidence.finishedAfterMs = Date.now() - started
  })
}

function captureConsole(page, messages) {
  page.on('console', (message) => {
    // Bounded evidence retains actual warnings/errors, including native WebGL
    // creation failures, without allowing a noisy page to exhaust the runner.
    if (messages.length < 500) messages.push({ type: message.type(), text: message.text().slice(0, 12_000), location: message.location() })
  })
}

function probeWebGL() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 4
  const creationErrors = []
  canvas.addEventListener('webglcontextcreationerror', (event) => creationErrors.push(event.statusMessage))
  let gl
  try {
    gl = canvas.getContext('webgl2', { antialias: true })
    if (!gl) return { webgl2: false, creationErrors, pixel: [], userAgent: navigator.userAgent }
    const debug = gl.getExtension('WEBGL_debug_renderer_info')
    const renderer = gl.getParameter(debug?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER)
    const vendor = gl.getParameter(debug?.UNMASKED_VENDOR_WEBGL ?? gl.VENDOR)
    gl.clearColor(1, 0, 0, 1)
    gl.clear(gl.COLOR_BUFFER_BIT)
    const pixel = new Uint8Array(4)
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel)
    return { webgl2: true, creationErrors, renderer, vendor, version: gl.getParameter(gl.VERSION),
      glError: gl.getError(), pixel: [...pixel], userAgent: navigator.userAgent }
  } catch (error) {
    return { webgl2: false, creationErrors, pixel: [], error: error.message, userAgent: navigator.userAgent }
  } finally {
    gl?.getExtension('WEBGL_lose_context')?.loseContext()
    canvas.remove()
  }
}

function withDeadline(promise, timeoutMs, label) {
  let timer
  const deadline = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(`${label} exceeded ${timeoutMs}ms`)), timeoutMs)
  })
  return Promise.race([promise, deadline]).finally(() => clearTimeout(timer))
}
