import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { runPnpm } from './release-utils.mjs'
import { sdkFingerprint } from './release-evidence.mjs'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const flags = process.argv.slice(2)
if (flags.some((flag) => !['--browser', '--full'].includes(flag))) throw new Error('Usage: pnpm check:release [--browser|--full]')
const full = flags.includes('--full')
const includeBrowser = flags.includes('--browser') || full
const manifest = JSON.parse(await readFile(join(root, 'packages/core/package.json'), 'utf8'))
const constants = await readFile(join(root, 'packages/core/src/core/constants.ts'), 'utf8')
if (!constants.includes(`SDK_VERSION = '${manifest.version}'`)) throw new Error('SDK_VERSION does not match package version')

const steps = [
  ['dependency-audit', ['audit', '--audit-level', 'moderate']],
  ['core-typecheck', ['--filter', '@cerebro3d/core', 'run', 'typecheck']],
  ['api-contract', ['run', 'check:api']],
  ['stable-evidence-policy', ['run', 'check:stable:selftest']],
  ['browser-process-cleanup', ['exec', 'node', 'apps/playground/scripts/selftest-browser-smoke-cleanup.mjs']],
  ['consumer-cleanup-evidence', ['exec', 'node', 'scripts/selftest-consumer-browser-cleanup.mjs']],
  ['core-tests', ['--filter', '@cerebro3d/core', 'run', 'test']],
  ...[
    'provider-report', 'provider-browser', 'model-loader-extension',
    'postfx-hardening-browser', 'xr-hardening-browser', 'ci-adjacent',
  ].map((name) => [`${name}-selftest`, ['-C', 'apps/playground', 'run', `smoke:${name}:selftest`]]),
  ['package-consumer', ['run', 'check:package', ...(includeBrowser ? ['--browser', '--advanced', '--cycles', '100'] : [])]],
  ['playground-build', ['run', 'build:app']],
  ...(includeBrowser ? [['browser-smokes', ['-C', 'apps/playground', 'run', 'smoke:ci-adjacent', '--url', 'http://127.0.0.1:5183', '--summary-output', join(root, 'artifacts/release/browser-workflow.json')]]] : []),
  ...(includeBrowser ? [
    ['real-models-and-decoders', ['run', 'check:models']],
    ['native-context-loss', ['run', 'check:lifecycle']],
  ] : []),
  ...(full ? [
    ['complex-models-and-recovery', ['exec', 'node', 'packages/core/tests/run-complex-assets-browser.mjs']],
    ['native-webgpu-large-scene', ['exec', 'node', 'packages/core/tests/run-large-scene-browser.mjs']],
    ['native-webgpu-consumer', ['run', 'check:package', '--webgpu', '--cycles', '3']],
    ...(process.platform === 'win32' ? [['edge-consumer', ['run', 'check:package', '--browser', '--advanced', '--cycles', '20', '--browser-path', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe']]] : []),
    ['firefox-consumer', ['run', 'check:package', '--engine', 'firefox', '--advanced', '--cycles', '20']],
    ['webkit-consumer', ['run', 'check:package', '--engine', 'webkit', '--advanced', '--cycles', '20']],
    ['strict-webgpu-contract', ['-C', 'apps/playground', 'run', 'smoke:ci-adjacent', '--strict', '--backend', 'webgpu', '--url', 'http://127.0.0.1:5183', '--continue-on-failure', '--artifact-dir', 'smoke/artifacts/strict-webgpu', '--summary-output', join(root, 'artifacts/release/strict-webgpu.json')]],
  ] : []),
]
const report = {
  version: manifest.version,
  startedAt: new Date().toISOString(),
  includeBrowser,
  full,
  sourceFingerprint: await sdkFingerprint(),
  nodeVersion: process.version,
  platform: process.platform,
  // Passing this engineering gate does not freeze the API or certify real devices.
  stableReleaseApproved: false,
  softwareChecksPassed: false,
  ok: false,
  steps: [],
}
const artifacts = join(root, 'artifacts/release')
async function persistReport() {
  await mkdir(artifacts, { recursive: true })
  await writeFile(join(artifacts, 'release-check.json'), JSON.stringify(report, null, 2))
}
try {
  await persistReport()
  for (const [name, args] of steps) {
    const started = Date.now()
    report.currentStep = { name, startedAt: new Date(started).toISOString() }
    await persistReport()
    try {
      runPnpm(args, root)
      report.steps.push({ name, ok: true, durationMs: Date.now() - started })
    } catch (error) {
      report.steps.push({ name, ok: false, durationMs: Date.now() - started, error: error.message })
      throw error
    }
    report.currentStep = null
    await persistReport()
  }
  if (await sdkFingerprint() !== report.sourceFingerprint) throw new Error('SDK source changed during release checks; rerun against a settled revision')
  report.softwareChecksPassed = true
  report.ok = true
  if (full) {
    // Persist software results before the final evaluator reads the evidence.
    await persistReport()
    runPnpm(['run', 'check:stable'], root)
    report.stableReleaseApproved = true
  }
  console.log('\nRelease engineering checks passed. See docs/zh/stable-release-plan.md for stable-release readiness.')
} catch (error) {
  report.ok = false
  console.error(error.message)
  process.exitCode = 1
} finally {
  report.finishedAt = new Date().toISOString()
  await persistReport()
}
