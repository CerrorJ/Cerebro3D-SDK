import assert from 'node:assert/strict'
import { validateEvidence } from './stable-evidence-policy.mjs'

const fingerprint = 'current-sdk'
const passed = (report) => report.ok === true ? [] : ['check-not-passing']
for (const value of [null, false, 0, '', 'ok', [], [true]]) {
  assert.deepEqual(validateEvidence(value, fingerprint, passed), ['invalid-evidence-shape'])
}
assert.deepEqual(validateEvidence({ ok: true, sourceFingerprint: fingerprint }, fingerprint, passed), [])
assert.deepEqual(validateEvidence({ ok: true, sourceFingerprint: 'old-sdk' }, fingerprint, passed), ['evidence-source-mismatch'])
assert.deepEqual(validateEvidence({ ok: 'true', sourceFingerprint: fingerprint }, fingerprint, passed), ['check-not-passing'])
assert.deepEqual(validateEvidence({ adapters: {}, sourceFingerprint: fingerprint }, fingerprint, (report) => report.adapters.filter(Boolean)), ['invalid-evidence-content'])
assert.deepEqual(validateEvidence({ sourceFingerprint: fingerprint }, fingerprint, () => true), ['invalid-validation-result'])
console.log('Stable evidence policy selftest passed: invalid JSON shapes and malformed contents fail closed.')
