import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'
import { mkdir, writeFile } from 'node:fs/promises'
import { arch, cpus, platform, release, totalmem } from 'node:os'
import { sdkFingerprint } from '../../../scripts/release-evidence.mjs'
import {
  CdpClient, cleanupOwnedProcessSteps, launchBrowser, launchPlaygroundServer, openCdpPage, waitForHttpOk,
} from '../../../apps/playground/scripts/browser-smoke-utils.mjs'

const args = process.argv.slice(2)
const value = (name, fallback) => {
  const index = args.indexOf(name)
  return index < 0 ? fallback : args[index + 1]
}
const coreRoot = fileURLToPath(new URL('../', import.meta.url))
const port = Number(value('--port', '5186'))
const debugPort = Number(value('--debug-port', '9242'))
const url = `http://127.0.0.1:${port}/tests/fixtures/model-loader-browser.html`
const output = resolve(value('--output', 'artifacts/release/model-loader-browser.json'))
const options = { url, debugPort, timeoutMs: 30_000, backend: 'webgl', browser: value('--browser', undefined) }
const report = { passed: false, startedAt: new Date().toISOString(), sourceFingerprint: await sdkFingerprint(),
  host: { platform: platform(), release: release(), arch: arch(), cpu: cpus()[0]?.model, logicalCpus: cpus().length, totalMemoryGiB: totalmem() / 1024 ** 3, node: process.version },
}
let server
let browser
let client
try {
  server = await launchPlaygroundServer(options, coreRoot)
  await waitForHttpOk(url, options.timeoutMs, server.state)
  browser = await launchBrowser(options, { tempPrefix: 'cerebro-model-matrix-' })
  const page = await openCdpPage(browser.debuggingUrl, 'about:blank')
  client = await CdpClient.connect(page.webSocketDebuggerUrl)
  await client.send('Page.enable')
  await client.send('Runtime.enable')
  const loaded = client.waitForEvent('Page.loadEventFired', 30_000)
  await client.send('Page.navigate', { url })
  await loaded
  const result = await client.send('Runtime.evaluate', {
    expression: `(async () => {
      const started = Date.now();
      while (!window.modelLoaderReport) {
        if (Date.now() - started > 30000) throw new Error('Model matrix timed out');
        await new Promise(resolve => setTimeout(resolve, 50));
      }
      return window.modelLoaderReport;
    })()`, awaitPromise: true, returnByValue: true, timeout: 35_000,
  })
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text)
  Object.assign(report, result.result.value)
  if (report.passed !== true || report.results?.length !== 12 || report.resources?.succeeded !== 36) {
    throw new Error('Offline resource matrix failed; inspect report')
  }
  console.log('Offline model matrix: 12/12 assets, 36/36 URL/cache/File loads, render readback passed.')
} catch (error) {
  report.passed = false
  report.error = error.message
  process.exitCode = 1
  console.error(error)
} finally {
  try {
    await cleanupOwnedProcessSteps([
      () => client?.close(),
      () => browser?.cleanup(),
      () => server?.cleanup(),
    ])
  } catch (error) {
    report.passed = false
    report.cleanupError = error.message
    process.exitCode = 1
    console.error(error)
  }
  report.finishedAt = new Date().toISOString()
  await mkdir(resolve(output, '..'), { recursive: true })
  await writeFile(output, JSON.stringify(report, null, 2) + '\n')
}
