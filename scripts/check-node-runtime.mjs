import { spawnSync } from 'node:child_process'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { sdkFingerprint } from './release-evidence.mjs'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const core = join(root, 'packages/core')
const major = Number(process.versions.node.split('.')[0])
if (major < 22) throw new Error('Use a supported Node.js runtime')
const output = join(root, `artifacts/release/node${major}-check.json`)
const testOutput = join(root, `artifacts/release/node${major}-tests.json`)
const report = { ok: false, nodeVersion: process.version, startedAt: new Date().toISOString(),
  sourceFingerprint: await sdkFingerprint(), steps: [] }
await mkdir(dirname(output), { recursive: true })
await writeFile(output, JSON.stringify(report, null, 2))
try {
  for (const [name, script, args, cwd] of [
    ['typecheck', join(core, 'node_modules/typescript/bin/tsc'), ['-p', 'tsconfig.json', '--noEmit'], core],
    ['tests', join(core, 'node_modules/vitest/vitest.mjs'), ['run', '--reporter=json', `--outputFile=${testOutput}`], core],
    ['api', join(root, 'scripts/check-api-contract.mjs'), [], root],
  ]) {
    const result = spawnSync(process.execPath, [script, ...args], { cwd, stdio: 'inherit', windowsHide: true })
    report.steps.push({ name, ok: !result.error && result.status === 0, exitCode: result.status, signal: result.signal })
    if (result.error || result.status !== 0) throw result.error ?? new Error(`${name} failed with ${result.status ?? result.signal}`)
  }
  const tests = JSON.parse(await readFile(testOutput, 'utf8'))
  if (tests.success !== true || tests.numFailedTests !== 0 || tests.numPassedTests < 1) throw new Error('Incomplete test result')
  report.passedTests = tests.numPassedTests
  if (await sdkFingerprint() !== report.sourceFingerprint) throw new Error('SDK changed during Node runtime checks')
  report.ok = true
} catch (error) {
  report.error = error.message
  process.exitCode = 1
} finally {
  report.finishedAt = new Date().toISOString()
  await writeFile(output, JSON.stringify(report, null, 2))
  console.log(JSON.stringify(report, null, 2))
}
