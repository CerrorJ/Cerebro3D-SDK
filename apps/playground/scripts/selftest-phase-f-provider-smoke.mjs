#!/usr/bin/env node

import { readFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  evaluateProviderResultCoverageGate,
  evaluateProviderSmokeReport,
} from './evaluate-phase-f-provider-smoke.mjs'

const scriptDir = dirname(fileURLToPath(import.meta.url))
const playgroundRoot = resolve(scriptDir, '..')
const readyReportPath = resolve(
  playgroundRoot,
  'smoke/phase-f-provider-smoke-ready.report.json'
)
const failedReportPath = resolve(
  playgroundRoot,
  'smoke/phase-f-provider-smoke-unexpected-failed.report.json'
)

const ready = evaluateProviderSmokeReport(await readReport(readyReportPath))
const failed = evaluateProviderSmokeReport(await readReport(failedReportPath))

if (!ready.automationReady || ready.status !== 'blocked') {
  console.error('Expected ready fixture to be automation-ready with blocked status.')
  console.error(JSON.stringify(ready, null, 2))
  process.exit(1)
}

if (ready.providerResultSignals?.xr !== 'start:started') {
  console.error('Expected ready fixture to expose the XR provider start result signal.')
  console.error(JSON.stringify(ready, null, 2))
  process.exit(1)
}

if (
  ready.providerResultCoverage?.covered !== 1 ||
  ready.providerResultCoverage?.total !== 5 ||
  ready.providerResultCoverage?.missing !== 4
) {
  console.error('Expected ready fixture to summarize provider result coverage.')
  console.error(JSON.stringify(ready, null, 2))
  process.exit(1)
}

const defaultCoverageGate = evaluateProviderResultCoverageGate(ready, null)

if (!defaultCoverageGate.passed || defaultCoverageGate.enabled) {
  console.error('Expected default provider result coverage gate to be disabled.')
  console.error(JSON.stringify(defaultCoverageGate, null, 2))
  process.exit(1)
}

const strictCoverageGate = evaluateProviderResultCoverageGate(ready, 2)

if (strictCoverageGate.passed || !strictCoverageGate.enabled) {
  console.error('Expected strict provider result coverage gate to fail on ready fixture.')
  console.error(JSON.stringify(strictCoverageGate, null, 2))
  process.exit(1)
}

if (failed.automationReady || failed.status !== 'failed') {
  console.error('Expected failed fixture to be automation-blocked with failed status.')
  console.error(JSON.stringify(failed, null, 2))
  process.exit(1)
}

console.log('Phase F provider smoke evaluator selftest passed.')

async function readReport(reportPath) {
  return JSON.parse(await readFile(reportPath, 'utf8'))
}
