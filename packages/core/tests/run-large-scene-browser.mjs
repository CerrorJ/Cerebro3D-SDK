import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'
import { mkdir, writeFile } from 'node:fs/promises'
import { CdpClient, launchBrowser, launchPlaygroundServer, openCdpPage, waitForHttpOk } from '../../../apps/playground/scripts/browser-smoke-utils.mjs'
import { sdkFingerprint } from '../../../scripts/release-evidence.mjs'

const options = { url: 'http://127.0.0.1:5193/tests/fixtures/large-scene-browser.html', debugPort: 9248, backend: 'webgpu', timeoutMs: 30000 }
const root = fileURLToPath(new URL('../../../', import.meta.url))
const output = resolve(root, 'artifacts/release/large-scene.json')
const report = { ok: false, startedAt: new Date().toISOString(), sourceFingerprint: await sdkFingerprint(), error: null }
await mkdir(resolve(output, '..'), { recursive: true })
await writeFile(output, JSON.stringify(report, null, 2) + '\n')
let server
let browser
let client
const runtimeExceptions = []
try {
  server = await launchPlaygroundServer(options, fileURLToPath(new URL('../', import.meta.url)))
  await waitForHttpOk(options.url, options.timeoutMs, server.state)
  browser = await launchBrowser(options, { tempPrefix: 'cerebro-large-scene-' })
  const page = await openCdpPage(browser.debuggingUrl, 'about:blank')
  client = await CdpClient.connect(page.webSocketDebuggerUrl)
  client.on('Runtime.exceptionThrown', ({ exceptionDetails }) => runtimeExceptions.push(exceptionDetails.exception?.description ?? exceptionDetails.text))
  await client.send('Runtime.enable'); await client.send('Page.enable')
  const loaded = client.waitForEvent('Page.loadEventFired', 30000)
  await client.send('Page.navigate', { url: options.url }); await loaded
  const response = await client.send('Runtime.evaluate', { expression: `(async () => {
    const started = Date.now();
    while (!window.__CEREBRO3D_LARGE_SCENE__) {
      if (Date.now() - started > 30000) throw new Error('Large-scene fixture did not load');
      await new Promise(resolve => setTimeout(resolve, 50));
    }
    return await window.__CEREBRO3D_LARGE_SCENE__.run();
  })()`, awaitPromise: true, returnByValue: true, timeout: 90000 })
  if (response.exceptionDetails) throw new Error(response.exceptionDetails.exception?.description ?? response.exceptionDetails.text)
  const result = response.result?.value
  if (result?.ok !== true || !Number.isSafeInteger(result.model?.vertices) || result.model.vertices < 100000 ||
    !Number.isSafeInteger(result.model?.triangles) || result.model.triangles < 100000 ||
    !Number.isFinite(result.measurement?.durationMs) || result.measurement.durationMs < 10000 ||
    !Number.isSafeInteger(result.measurement?.renderedFrames) || result.measurement.renderedFrames <= 0 ||
    !Array.isArray(result.measurement.samples) || result.measurement.samples.length < 9 ||
    !result.measurement.samples.every((sample, index, samples) => Number.isSafeInteger(sample.renderedFrameCount) &&
      (index === 0 || sample.renderedFrameCount > samples[index - 1].renderedFrameCount)) ||
    result.adapterProbe?.isFallbackAdapter !== false || result.resources?.restored !== true || result.runtimeErrors?.length !== 0) {
    throw new Error('Large-scene evidence incomplete')
  }
  if (runtimeExceptions.length) throw new Error(`Unhandled browser errors: ${runtimeExceptions.join('; ')}`)
  if (await sdkFingerprint() !== report.sourceFingerprint) throw new Error('SDK source changed during large-scene verification; rerun against a settled source tree')
  Object.assign(report, result)
  console.log(`Native WebGPU large-scene baseline passed: ${result.model.vertices} vertices, ${result.model.triangles} triangles, ${Math.round(result.measurement.durationMs)}ms, ${result.measurement.renderedFrames} rendered frames.`)
} catch (error) {
  report.error = error.message
  report.runtimeExceptions = runtimeExceptions
  process.exitCode = 1
  console.error(error)
} finally {
  report.finishedAt = new Date().toISOString()
  try { await mkdir(resolve(output, '..'), { recursive: true }); await writeFile(output, JSON.stringify(report, null, 2) + '\n') }
  finally { try { client?.close() } finally { try { await browser?.cleanup() } finally { await server?.cleanup() } } }
}
