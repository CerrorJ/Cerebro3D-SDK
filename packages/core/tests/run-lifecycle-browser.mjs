import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'
import { mkdir, writeFile } from 'node:fs/promises'
import {
  CdpClient, launchBrowser, launchPlaygroundServer, openCdpPage, waitForHttpOk,
} from '../../../apps/playground/scripts/browser-smoke-utils.mjs'
import { sdkFingerprint } from '../../../scripts/release-evidence.mjs'

const options = { port: 5187, debugPort: 9243, cycles: 5, browser: undefined,
  output: 'artifacts/release/lifecycle-browser.json', backend: 'webgl', timeoutMs: 30_000 }
const args = process.argv.slice(2)
for (let i = 0; i < args.length; i += 1) {
  const flag = args[i]
  if (flag === '--browser' || flag === '--output') {
    const value = args[++i]
    if (!value) throw new Error(`Missing ${flag}`)
    options[flag.slice(2)] = value
  } else if (flag === '--cycles' || flag === '--port' || flag === '--debug-port') {
    const value = Number(args[++i])
    if (!Number.isSafeInteger(value) || value < 1) throw new Error(`Invalid ${flag}`)
    options[flag === '--debug-port' ? 'debugPort' : flag.slice(2)] = value
  } else throw new Error(`Unknown lifecycle check argument: ${flag}`)
}
const coreRoot = fileURLToPath(new URL('../', import.meta.url))
options.url = `http://127.0.0.1:${options.port}/tests/fixtures/lifecycle-browser.html`
const report = { ok: false, startedAt: new Date().toISOString(), error: null,
  sourceFingerprint: await sdkFingerprint() }
let server
let browser
let client
let pageException = null
try {
  server = await launchPlaygroundServer(options, coreRoot)
  await waitForHttpOk(options.url, options.timeoutMs, server.state)
  browser = await launchBrowser(options, { tempPrefix: 'cerebro-lifecycle-browser-' })
  const page = await openCdpPage(browser.debuggingUrl, 'about:blank')
  client = await CdpClient.connect(page.webSocketDebuggerUrl)
  await client.send('Runtime.enable')
  await client.send('Page.enable')
  void client.waitForEvent('Runtime.exceptionThrown', 40_000 + options.cycles * 12_000)
    .then((value) => { pageException = value }).catch(() => undefined)
  const loaded = client.waitForEvent('Page.loadEventFired', 30_000)
  await client.send('Page.navigate', { url: options.url })
  await loaded
  const response = await client.send('Runtime.evaluate', {
    expression: `(async () => {
      const started = Date.now();
      while (!window.__CEREBRO3D_LIFECYCLE__) {
        if (Date.now() - started > 30000) throw new Error('Lifecycle fixture did not load');
        await new Promise(resolve => setTimeout(resolve, 50));
      }
      return await window.__CEREBRO3D_LIFECYCLE__.run({cycles:${options.cycles}});
    })()`, awaitPromise: true, returnByValue: true, timeout: 40_000 + options.cycles * 12_000,
  })
  if (response.exceptionDetails) throw new Error(response.exceptionDetails.exception?.description ?? response.exceptionDetails.text)
  const result = response.result?.value
  if (result?.ok !== true || result.cycles !== options.cycles || result.results?.length !== options.cycles) {
    throw new Error('Lifecycle fixture returned incomplete results')
  }
  if (await sdkFingerprint() !== report.sourceFingerprint) {
    throw new Error('SDK source changed during lifecycle verification; rerun against a consistent source tree')
  }
  Object.assign(report, result)
  console.log(`Native WebGL lifecycle passed: ${options.cycles} loss/remount cycles and one actual frame-error cleanup.`)
} catch (error) {
  report.error = pageException ? `${error.message}\nBrowser exception: ${JSON.stringify(pageException)}` : error.message
  process.exitCode = 1
  console.error(error)
} finally {
  report.finishedAt = new Date().toISOString()
  const output = resolve(options.output)
  try {
    await mkdir(resolve(output, '..'), { recursive: true })
    await writeFile(output, JSON.stringify(report, null, 2) + '\n')
  } finally {
    try {
      client?.close()
    } finally {
      try {
        await browser?.cleanup()
      } finally {
        await server?.cleanup()
      }
    }
  }
}
