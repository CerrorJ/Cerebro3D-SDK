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
      managedBrowser = await engines[options.engine].launch({ headless: true })
      for (const entry of options.vue === false ? ['release.html'] : ['release.html', 'vue-release.html']) {
        const page = await managedBrowser.newPage()
        const runtimeErrors = []
        page.on('pageerror', (error) => runtimeErrors.push(error.message))
        try {
          page.setDefaultTimeout((options.soakMs ?? 0) + (options.cycles ?? 1) * 10_000 + 60_000)
          await page.goto(new URL(entry, url).toString())
          await page.waitForFunction(() => Boolean(window.__CEREBRO3D_RELEASE__))
          const run = await withDeadline(page.evaluate((args) => window.__CEREBRO3D_RELEASE__.run(args), options),
            (options.soakMs ?? 0) + (options.cycles ?? 1) * 10_000 + 60_000, 'Playwright consumer')
          if (run?.ok !== true) throw new Error('Consumer fixture did not return a successful result')
          if (runtimeErrors.length) throw new Error(`Unhandled browser errors: ${runtimeErrors.join('; ')}`)
          report.runs.push({ entry, runtimeErrors, ...run })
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

function withDeadline(promise, timeoutMs, label) {
  let timer
  const deadline = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(`${label} exceeded ${timeoutMs}ms`)), timeoutMs)
  })
  return Promise.race([promise, deadline]).finally(() => clearTimeout(timer))
}
