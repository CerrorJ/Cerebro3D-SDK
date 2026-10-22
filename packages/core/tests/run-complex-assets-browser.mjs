import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { sha256, sdkFingerprint } from '../../../scripts/release-evidence.mjs'
import { ensureComplexAssets } from './fixtures/download-complex-assets.mjs'
import { CdpClient, launchBrowser, launchPlaygroundServer, openCdpPage, waitForHttpOk } from '../../../apps/playground/scripts/browser-smoke-utils.mjs'

const root = fileURLToPath(new URL('../../../', import.meta.url))
const coreRoot = resolve(root, 'packages/core')
const artifactRoot = resolve(root, 'artifacts/release')
const fixtureDirectory = resolve(artifactRoot, 'complex-assets-cache')
const url = new URL('http://127.0.0.1:5191/tests/fixtures/complex-assets-browser.html')
url.searchParams.set('fixtures', `/@fs/${fixtureDirectory.replaceAll('\\', '/')}`)
const options = { url: url.href, debugPort: 9246, timeoutMs: 30000, backend: 'webgl' }
const report = { passed: false, startedAt: new Date().toISOString(), sourceFingerprint: await sdkFingerprint(),
  runtimeBundleSha256: sha256(await readFile(resolve(coreRoot, 'dist/index.js'))), screenshots: [] }
let server, browser, client
try {
  report.fixtureManifest = await ensureComplexAssets()
  await mkdir(resolve(artifactRoot, 'complex-assets-screenshots'), { recursive: true })
  server = await launchPlaygroundServer(options, coreRoot)
  await waitForHttpOk(url.href, 30000, server.state)
  browser = await launchBrowser(options, { tempPrefix: 'cerebro-complex-assets-' })
  const page = await openCdpPage(browser.debuggingUrl, 'about:blank')
  client = await CdpClient.connect(page.webSocketDebuggerUrl)
  await client.send('Page.enable')
  await client.send('Runtime.enable')
  await client.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 640, deviceScaleFactor: 1, mobile: false })
  const loaded = client.waitForEvent('Page.loadEventFired', 30000)
  await client.send('Page.navigate', { url: url.href })
  await loaded
  let lastCheckpoint = 0
  while (true) {
    const response = await client.send('Runtime.evaluate', {
      expression: `(async()=>{const started=Date.now();while(!window.complexAssetsReport&&!(window.complexCheckpoint?.id>${lastCheckpoint})){if(Date.now()-started>30000)throw new Error('Complex model checkpoint timed out');await new Promise(r=>setTimeout(r,50))}return {report:window.complexAssetsReport,checkpoint:window.complexCheckpoint}})()`,
      awaitPromise: true, returnByValue: true, timeout: 35000,
    })
    if (response.exceptionDetails) throw new Error(response.exceptionDetails.exception?.description ?? response.exceptionDetails.text)
    const state = response.result.value
    if (state.report) { Object.assign(report, state.report); break }
    const checkpoint = state.checkpoint
    const png = await client.send('Page.captureScreenshot', { format: 'png' })
    const path = `complex-assets-screenshots/${checkpoint.name}-${checkpoint.stage}.png`
    await writeFile(resolve(artifactRoot, path), Buffer.from(png.data, 'base64'))
    report.screenshots.push(path)
    lastCheckpoint = checkpoint.id
    await client.send('Runtime.evaluate', { expression: 'window.advanceComplexCheckpoint()', returnByValue: true })
  }
  if (!report.passed || report.canvasCountAfterDispose !== 0) throw new Error('Complex sample matrix failed; inspect complex-assets.json')
  console.log('Complex GLB matrix: 3/3 official samples passed geometry/textures, animation frames, clear/dispose recovery.')
} catch (error) {
  report.passed = false
  report.error = error.message
  report.environmentBlocked = error.phase === 'fixture-download'
  process.exitCode = 1
  console.error(error)
} finally {
  report.finishedAt = new Date().toISOString()
  report.sourceFingerprintAtFinish = await sdkFingerprint()
  if (report.sourceFingerprintAtFinish !== report.sourceFingerprint) {
    report.passed = false
    report.error = 'SDK source changed during complex asset verification'
    process.exitCode = 1
  }
  await writeFile(resolve(artifactRoot, 'complex-assets.json'), JSON.stringify(report, null, 2) + '\n')
  client?.close()
  await browser?.cleanup()
  await server?.cleanup()
}
