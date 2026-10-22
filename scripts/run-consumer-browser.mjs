import { resolve } from 'node:path'
import { mkdir, writeFile } from 'node:fs/promises'
import { spawn } from 'node:child_process'
import {
  CdpClient, createChildProcessState, launchBrowser, openCdpPage,
  terminateChildProcess, waitForHttpOk,
} from '../apps/playground/scripts/browser-smoke-utils.mjs'

export async function runConsumerBrowser(consumerRoot, artifactRoot, options = {}) {
  const port = options.port ?? 5184
  const debugPort = options.debugPort ?? 9240
  const url = `http://127.0.0.1:${port}/release.html`
  const viteBin = resolve(consumerRoot, 'node_modules/vite/bin/vite.js')
  const server = spawn(process.execPath, [viteBin, 'preview', '--host', '127.0.0.1', '--port', String(port), '--strictPort'], {
    cwd: consumerRoot, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true,
  })
  const state = createChildProcessState(server)
  let browser
  let managedBrowser
  const report = { ok: false, startedAt: new Date().toISOString(),
    sourceFingerprint: options.sourceFingerprint, tarballSha256: options.tarballSha256,
    options, runs: [], error: null }
  try {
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
        try {
          const baselinePage = await baselineBrowser.newPage()
          report.baselineConsole = []
          captureConsole(baselinePage, report.baselineConsole)
          report.baselineWebGL = await baselinePage.evaluate(probeWebGL)
        } finally { await baselineBrowser.close() }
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
          attempt.error = error.message
          console.error(`Consumer ${options.engine} failure evidence: ${JSON.stringify(attempt)}`)
          throw error
        } finally { await page.close() }
      }
      report.ok = true
      return report
    }
    browser = await launchBrowser({ backend: options.backend ?? 'webgl', debugPort, timeoutMs: 30_000,
      browser: options.browser }, { tempPrefix: 'cerebro3d-consumer-browser-' })
    for (const entry of options.vue === false ? ['release.html'] : ['release.html', 'vue-release.html']) {
      const pageUrl = new URL(entry, url).toString()
      const page = await openCdpPage(browser.debuggingUrl, 'about:blank')
      const client = await CdpClient.connect(page.webSocketDebuggerUrl)
      const runtimeErrors = []
      client.on('Runtime.exceptionThrown', ({ exceptionDetails }) => runtimeErrors.push(exceptionDetails.exception?.description ?? exceptionDetails.text))
      try {
        await client.send('Runtime.enable')
        await client.send('Page.enable')
        const loaded = client.waitForEvent('Page.loadEventFired', 30_000)
        await client.send('Page.navigate', { url: pageUrl })
        await loaded
        const timeout = (options.soakMs ?? 0) + (options.cycles ?? 1) * 10_000 + 60_000
        const response = await client.send('Runtime.evaluate', {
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
        if (response.exceptionDetails) throw new Error(response.exceptionDetails.exception?.description ?? response.exceptionDetails.text)
        const run = response.result?.value
        if (run?.ok !== true) throw new Error('Consumer fixture did not return a successful result')
        if (runtimeErrors.length) throw new Error(`Unhandled browser errors: ${runtimeErrors.join('; ')}`)
        report.runs.push({ entry, runtimeErrors, ...run })
      } finally {
        await client.send('Page.close').catch(() => {})
        client.close()
      }
    }
    report.ok = true
    return report
  } catch (error) {
    report.error = error.message
    throw error
  } finally {
    report.finishedAt = new Date().toISOString()
    try {
      await mkdir(artifactRoot, { recursive: true })
      await writeFile(resolve(artifactRoot, options.reportName ?? 'consumer-browser.json'), JSON.stringify(report, null, 2))
    } finally {
      try { await browser?.cleanup() }
      finally {
        try { await managedBrowser?.close() }
        finally { await terminateChildProcess(server, state) }
      }
    }
  }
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
