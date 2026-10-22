import assert from 'node:assert/strict'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { finalizeConsumerReport } from './run-consumer-browser.mjs'

const artifacts = resolve('artifacts/release/qa/consumer-cleanup-evidence')
await mkdir(artifacts, { recursive: true })
const results = []
const report = () => ({ ok: true, error: null, runs: [{ entry: 'release.html', ok: true }], cleanupErrors: [] })
const read = async (name) => JSON.parse(await readFile(resolve(artifacts, name), 'utf8'))

{
  const value = report(), calls = []
  await finalizeConsumerReport(value, artifacts, 'success.json', [
    { stage: 'browser', run: async () => { calls.push('browser') } },
    { stage: 'server', run: () => { calls.push('server') } },
  ])
  assert.deepEqual(calls, ['browser', 'server'])
  assert.equal((await read('success.json')).ok, true)
  assert.equal(value.cleanupErrors.length, 0)
  results.push('successful-fixture-and-cleanup-remain-green')
}

{
  const value = report(), calls = []
  const first = new Error('browser tree still alive'), second = new Error('server cleanup failed')
  await writeFile(resolve(artifacts, 'cleanup-failure.json'), JSON.stringify({ ok: true, previousRun: true }))
  await assert.rejects(finalizeConsumerReport(value, artifacts, 'cleanup-failure.json', [
    { stage: 'browser', run: () => { calls.push('browser'); throw first } },
    { stage: 'managed-browser', run: () => { calls.push('managed-browser') } },
    { stage: 'server', run: async () => { calls.push('server'); throw second } },
  ]), (error) => error instanceof AggregateError && error.errors[0] === first && error.errors[1] === second)
  assert.deepEqual(calls, ['browser', 'managed-browser', 'server'])
  const saved = await read('cleanup-failure.json')
  assert.equal(saved.ok, false)
  assert.equal(saved.runs[0].ok, true)
  assert.deepEqual(saved.cleanupErrors.map((error) => error.stage), ['browser', 'server'])
  assert.equal(saved.previousRun, undefined)
  results.push('cleanup-failure-overwrites-stale-green-after-all-stages')
}

{
  const value = report(), originalCause = new Error('native fixture cause')
  const primary = new Error('fixture failed', { cause: originalCause })
  const payload = { code: 'fixture', cause: originalCause }
  primary.payload = payload
  await assert.rejects(finalizeConsumerReport(value, artifacts, 'primary-and-cleanup.json', [
    { stage: 'browser', run: () => { throw new Error('secondary cleanup') } },
    { stage: 'server', run: async () => {} },
  ], { error: primary }), (error) => error === primary)
  const saved = await read('primary-and-cleanup.json')
  assert.equal(saved.ok, false)
  assert.equal(saved.error, primary.message)
  assert.equal(saved.cleanupErrors[0].stage, 'browser')
  assert.equal(primary.cause, originalCause)
  assert.equal(primary.payload, payload)
  assert.equal(primary.cleanupErrors.length, 1)
  results.push('fixture-primary-identity-cause-and-payload-preserved')
}

{
  const frozen = Object.freeze(new Error('frozen primary'))
  await assert.rejects(finalizeConsumerReport(report(), artifacts, 'frozen-primary.json', [
    { stage: 'server', run: () => { throw new Error('cleanup still recorded') } },
  ], { error: frozen }), (error) => error === frozen)
  assert.equal((await read('frozen-primary.json')).cleanupErrors.length, 1)
  results.push('frozen-primary-does-not-hide-cleanup-evidence')
}

{
  const value = report(), primary = new Error('primary before evidence IO failure')
  const calls = []
  await mkdir(resolve(artifacts, 'unwritable-target'), { recursive: true })
  await assert.rejects(finalizeConsumerReport(value, artifacts, 'unwritable-target', [
    { stage: 'browser', run: () => { calls.push('browser') } },
    { stage: 'server', run: () => { calls.push('server') } },
  ], { error: primary }), (error) => error === primary)
  assert.deepEqual(calls, ['browser', 'server'])
  assert.equal(value.ok, false)
  assert.equal(value.cleanupErrors[0].stage, 'report-write')
  results.push('evidence-write-error-does-not-replace-primary-or-skip-cleanup')
}

{
  const value = report()
  await mkdir(resolve(artifacts, 'unwritable-success'), { recursive: true })
  await assert.rejects(finalizeConsumerReport(value, artifacts, 'unwritable-success', []), AggregateError)
  assert.equal(value.ok, false)
  assert.equal(value.cleanupErrors[0].stage, 'report-write')
  results.push('evidence-write-error-fails-successful-run')
}

await writeFile(resolve(artifacts, 'selftest.json'), JSON.stringify({ ok: true, checks: results.length, results }, null, 2))
console.log(JSON.stringify({ ok: true, checks: results.length, artifactRoot: artifacts }))
