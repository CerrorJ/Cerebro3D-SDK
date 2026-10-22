import { readFile, mkdir, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { sdkFingerprint, sha256 } from './release-evidence.mjs'
import { validateEvidence } from './stable-evidence-policy.mjs'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const evidenceRoot = join(root, 'artifacts/release')
const fingerprint = await sdkFingerprint()
const bundleSha256 = await readFile(join(root, 'packages/core/dist/index.js')).then(sha256).catch(() => null)
const gates = []
async function requireEvidence(id, file, validate, bindSource = true) {
  let evidence
  const reasons = []
  try { evidence = JSON.parse(await readFile(join(evidenceRoot, file), 'utf8')) }
  catch { reasons.push('evidence-missing-or-unreadable') }
  if (!reasons.length) reasons.push(...validateEvidence(evidence, fingerprint, validate, bindSource))
  gates.push({ id, file, ok: reasons.length === 0, reasons })
}
const pass = (report) => report.ok === true ? [] : ['check-not-passing']
await requireEvidence('engineering', 'release-check.json', (report) =>
  report.softwareChecksPassed === true && report.full === true ? [] : ['full-software-matrix-not-passing'])
await requireEvidence('models-and-decoders', 'model-loader-browser.json', (report) =>
  report.passed === true && report.results?.length === 12 && report.resources?.succeeded === 36 ? [] : ['asset-matrix-incomplete'])
await requireEvidence('complex-models-and-recovery', 'complex-assets.json', (report) =>
  report.passed === true && report.sourceFingerprintAtFinish === report.sourceFingerprint &&
  bundleSha256 !== null && report.runtimeBundleSha256 === bundleSha256 &&
  report.results?.length === 3 && report.results.every((result) => result.passed === true) &&
  report.results.some((result) => result.name === 'CesiumMan' && result.animation?.changedBoneCount >= 19) &&
  report.results.some((result) => result.name === 'BoxAnimated' && result.animation?.changedNodeCount >= 2) &&
  report.results.some((result) => result.name === 'Avocado' && result.inspectorTextureCount >= 3) &&
  report.expectedFailures?.length === 3 && report.expectedFailures.every((result) => result.passed === true && result.recoveryLoadedAndCleared === true) &&
  report.canvasCountAfterDispose === 0 ? [] : ['complex-animation-texture-or-recovery-incomplete'])
await requireEvidence('native-webgpu-large-scene', 'large-scene.json', (report) =>
  report.ok === true && report.adapterProbe?.isFallbackAdapter === false &&
  report.model?.triangles >= 100_000 && report.firstFrame?.colorfulPixels > 100 &&
  report.measurement?.durationMs >= 10_000 && report.measurement.renderedFrames > 100 &&
  report.resources?.restored === true && report.resources.afterDispose?.state === 'disposed' &&
  report.resources.afterDispose.canvases === 0 && report.resources.afterDispose.hostDOMPreserved === true &&
  report.runtimeErrors?.length === 0 ? [] : ['large-scene-rendering-or-recovery-incomplete'])
await requireEvidence('browser-lifecycle', 'lifecycle-browser.json', (report) =>
  report.ok === true && report.cycles >= 5 && report.results?.length === report.cycles &&
    report.renderFailure?.message && report.runtimeErrors?.length === 0 ? [] : ['lifecycle-runtime-incomplete'])
for (const browser of ['browser', 'edge', 'firefox', 'webkit']) {
  const ua = { browser: /(?:Headless)?Chrome\/\d/, edge: /Edg\/\d/, firefox: /Firefox\/\d/, webkit: /AppleWebKit\/.*Version\/.*Safari\// }[browser]
  await requireEvidence(`consumer-${browser}`, `consumer-${browser}.json`, (report) => [
    ...pass(report),
    ...(report.runs?.length === 2 && report.runs.some((run) => run.entry === 'release.html') &&
      report.runs.some((run) => run.entry === 'vue-release.html' && run.framework === 'vue' &&
        run.componentMounts >= run.cycles && run.componentUnmounts === run.componentMounts && run.pendingCreateUnmount === 'disposed') &&
      report.runs.every((run) => run.ok === true && run.cycles >= 20 && run.runtimeErrors?.length === 0 && ua.test(run.userAgent)) &&
      (browser !== 'browser' || report.runs.every((run) => !/Edg\//.test(run.userAgent))) &&
      (browser !== 'webkit' || report.options.engine === 'webkit')
      ? [] : ['framework-browser-coverage-incomplete']),
  ])
}
await requireEvidence('native-webgpu', 'consumer-webgpu.json', (report) => [
  ...pass(report),
  ...(report.runs?.length === 2 && new Set(report.runs.map((run) => run.entry)).size === 2 &&
    report.runs.some((run) => run.entry === 'release.html') && report.runs.some((run) => run.entry === 'vue-release.html' && run.framework === 'vue') &&
    report.runs.every((run) => run.ok === true && run.backend === 'webgpu' && run.runtimeErrors?.length === 0 && run.advanced?.gpu?.ok === true &&
    run.advanced.gpu.adapter?.isFallbackAdapter === false && run.advanced.postfx?.ok === true && run.advanced.tsl?.ok === true)
    ? [] : ['native-gpu-compute-postfx-tsl-incomplete']),
])
await requireEvidence('continuous-rendering', 'consumer-soak.json', (report) => [
  ...pass(report),
  ...(report.runs?.some((run) => run.ok === true && run.runtimeErrors?.length === 0 &&
    run.soakMs >= 1_800_000 && run.elapsedMs >= 1_800_000 && run.memorySamples?.length >= 300 &&
    run.providerSamples?.length >= 25 && run.providerSamples.every((sample) => sample.physics?.ok === true &&
      sample.gpu?.ok === true && sample.postfx?.ok === true && sample.tsl?.ok === true) &&
    run.memorySamples.every((sample, index, samples) => index === 0 || sample.renderedFrameCount > samples[index - 1].renderedFrameCount))
    ? [] : ['thirty-minute-frame-progress-not-proven']),
])
await requireEvidence('webgpu-provider-contract', 'strict-webgpu.json', (report) =>
  report.ok === true && report.strict === true && report.failed === 0 && report.passed === 6 ? [] : ['strict-provider-workflow-not-passing'])
await requireEvidence('physical-xr', 'xr-device.summary.json', (report) => {
  const device = report.realDevicePreflight
  return report.ok === true && device?.coverageStatus === 'covered' &&
    device.runtimeKind === 'webxr-api' && device.deviceAvailability === 'available' &&
    device.permissionGrant === 'granted' && device.renderLoop === 'covered'
    ? [] : ['headset-permission-device-render-loop-not-proven']
})
await requireEvidence('second-gpu-driver', 'second-gpu.json', (report) => {
  const distinct = new Set((report.adapters ?? []).filter((adapter) => adapter.isFallbackAdapter === false && adapter.driverVersion)
    .map((adapter) => `${adapter.vendor}/${adapter.architecture}/${adapter.device}/${adapter.driverVersion}`))
  return report.ok === true && distinct.size >= 2 && report.runs?.length >= 2 && report.runs.every((run) => run.compute === true && run.postfx === true && run.tsl === true)
    ? [] : ['two-distinct-physical-gpu-driver-combinations-not-proven']
})
await requireEvidence('remote-ci', 'remote-ci.json', (report) =>
  report.ok === true && /^https:\/\/github\.com\/CerrorJ\/Cerebro3D-SDK\/actions\/runs\/\d+$/.test(report.runUrl ?? '')
    ? [] : ['remote-ci-not-proven'])
await requireEvidence('rc-observation', 'rc-observation.json', (report) =>
  report.ok === true && report.workDays >= 3 && report.openBlockers === 0 &&
    Date.parse(report.startedAt) <= Date.parse(report.finishedAt) && Date.parse(report.finishedAt) <= Date.now() &&
    Date.parse(report.finishedAt) - Date.parse(report.startedAt) >= 3 * 86_400_000 &&
    report.reviewedBy && report.dailyRecords?.length >= 3 &&
    report.dailyRecords.every((day) => day.ok === true && Date.parse(day.date) >= Date.parse(report.startedAt) &&
      Date.parse(day.date) <= Date.parse(report.finishedAt) && [1, 2, 3, 4, 5].includes(new Date(day.date).getUTCDay())) &&
    new Set(report.dailyRecords.map((day) => day.date.slice(0, 10))).size >= 3
    ? [] : ['three-workday-rc-observation-not-complete'])

const output = { ok: gates.every((gate) => gate.ok), sourceFingerprint: fingerprint,
  checkedAt: new Date().toISOString(), passed: gates.filter((gate) => gate.ok).length,
  total: gates.length, gates }
await mkdir(evidenceRoot, { recursive: true })
await writeFile(join(evidenceRoot, 'stable-readiness.json'), JSON.stringify(output, null, 2))
console.log(JSON.stringify(output, null, 2))
if (!output.ok) process.exitCode = 1
