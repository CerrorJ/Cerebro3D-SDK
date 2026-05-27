#!/usr/bin/env node

import {
  createSummaryOutput,
} from './run-phase-f-provider-browser-smoke.mjs'
import {
  PHASE_F_PROVIDER_SMOKE_MANIFEST,
  parseCoverageMinimum,
  resolveProviderSmokeRunOutcome,
} from './evaluate-phase-f-provider-smoke.mjs'

assertEqual(parseCoverageMinimum('0'), 0, 'Expected minimum coverage 0 to parse.')
assertEqual(parseCoverageMinimum('5'), 5, 'Expected maximum coverage 5 to parse.')
assertEqual(parseCoverageMinimum('all'), 'all', 'Expected coverage "all" to parse.')
assertThrows(
  () => parseCoverageMinimum('6'),
  'Expected --min-provider-result-coverage to be an integer from 0 to 5, or "all".',
  'Expected coverage values above provider count to fail.'
)
assertThrows(
  () => parseCoverageMinimum('-1'),
  'Expected --min-provider-result-coverage to be an integer from 0 to 5, or "all".',
  'Expected negative coverage values to fail.'
)

const smokeOutput = {
  url: 'http://127.0.0.1:5173/?backend=webgpu',
  requestedBackend: 'webgpu',
  outputSchemaVersion: 1,
  bridgeVersion: 1,
  statusMessage: 'Completed the Phase F provider smoke path with expected blocked paths',
  sceneSerialization: {
    schemaVersion: 1,
    sdkVersion: '1.0.0-test',
    generatedAt: 123,
    summary: {
      rootChildren: 1,
      totalObjects: 2,
      loadedModelCount: 1,
      loadedModelNames: ['PhaseFProviderSmokeFixture'],
    },
    objects: [
      {
        id: 'fixture-root',
        name: 'PhaseFProviderSmokeFixture',
      },
    ],
  },
  measurementState: {
    count: 1,
    measurements: [
      {
        id: 'playground-measurement-probe',
        kind: 'distance',
        label: 'Playground measurement probe',
        from: {
          objectId: null,
          objectName: null,
          position: [0, 0, 0],
        },
        to: {
          objectId: null,
          objectName: null,
          position: [1, 1, 1],
        },
        distance: Math.sqrt(3),
        unit: 'world',
        createdAt: 123,
      },
    ],
  },
  providerResultCoverage: {
    covered: 5,
    missing: 0,
    total: 5,
    summary: '5/5 provider result signals covered',
  },
  providerResultCoverageGate: {
    enabled: true,
    minimum: 3,
    passed: true,
    summary: 'Provider result coverage gate passed: 5/5 >= 3.',
  },
  evaluation: {
    scenarioMatched: true,
    automationReady: true,
    status: 'blocked',
    passed: 22,
    blocked: 1,
    failed: 0,
    total: 23,
    providerResultSignals: {
      tsl: 'activation:applied',
      compute: 'dispatch:completed',
      webgpuPostfx: 'apply:applied',
      xr: 'start:started',
      physics: 'step metrics',
    },
    missingProviderResultSignals: [],
    unexpectedFailedSteps: [],
    unexpectedBlockedSteps: [],
  },
  report: {
    shouldNotLeakIntoSummary: true,
  },
}
const summary = createSummaryOutput(smokeOutput)
const runOutcome = resolveProviderSmokeRunOutcome(summary, summary.providerResultCoverageGate)

assertEqual(summary.automationReady, true, 'Expected summary to preserve automationReady.')
assertEqual(
  summary.outputSchemaVersion,
  1,
  'Expected summary to preserve output schema version.'
)
assertEqual(summary.counts.passed, 22, 'Expected summary to preserve passed count.')
assertEqual(summary.providerResultCoverage.covered, 5, 'Expected summary to preserve coverage.')
assertEqual(
  summary.sceneSerializationSummary.available,
  true,
  'Expected summary to report scene serialization availability.'
)
assertEqual(
  summary.sceneSerializationSummary.schemaVersion,
  1,
  'Expected summary to preserve scene serialization schema version.'
)
assertEqual(
  summary.sceneSerializationSummary.loadedModelCount,
  1,
  'Expected summary to preserve serialized loaded model count.'
)
assertEqual(
  summary.measurementSummary.available,
  true,
  'Expected summary to report measurement availability.'
)
assertEqual(
  summary.measurementSummary.count,
  1,
  'Expected summary to preserve measurement count.'
)
assertEqual(
  summary.measurementSummary.latestId,
  'playground-measurement-probe',
  'Expected summary to preserve latest measurement id.'
)
assertEqual(
  summary.measurementSummary.latestDistance,
  Math.sqrt(3),
  'Expected summary to preserve latest measurement distance.'
)
assertEqual(
  summary.providerResultCoverageGate.passed,
  true,
  'Expected summary to preserve coverage gate.'
)
assertEqual(summary.ok, true, 'Expected summary to preserve ok flag.')
assertEqual(
  summary.suggestedExitCode,
  0,
  'Expected summary to preserve suggested exit code.'
)
assertEqual(
  Array.isArray(summary.reasons) && summary.reasons.length === 0,
  true,
  'Expected summary to preserve empty reasons for success.'
)
assertEqual(
  Array.isArray(PHASE_F_PROVIDER_SMOKE_MANIFEST.browserSummaryFields) &&
    PHASE_F_PROVIDER_SMOKE_MANIFEST.browserSummaryFields.includes('ok') &&
    PHASE_F_PROVIDER_SMOKE_MANIFEST.browserSummaryFields.includes('reasons') &&
    PHASE_F_PROVIDER_SMOKE_MANIFEST.browserSummaryFields.includes(
      'sceneSerializationSummary'
    ) &&
    PHASE_F_PROVIDER_SMOKE_MANIFEST.browserSummaryFields.includes(
      'measurementSummary'
    ),
  true,
  'Expected manifest to declare browser summary fields.'
)
assertEqual(runOutcome.ok, true, 'Expected shared run outcome to report success.')
assertEqual(
  runOutcome.suggestedExitCode,
  0,
  'Expected shared run outcome to report zero exit code.'
)

if ('report' in summary || 'evaluation' in summary) {
  console.error('Expected compact summary to omit full report and nested evaluation.')
  console.error(JSON.stringify(summary, null, 2))
  process.exit(1)
}

console.log('Phase F provider browser smoke selftest passed.')

function assertEqual(actual, expected, message) {
  if (actual !== expected) {
    console.error(message)
    console.error(`Expected: ${JSON.stringify(expected)}`)
    console.error(`Actual: ${JSON.stringify(actual)}`)
    process.exit(1)
  }
}

function assertThrows(callback, expectedMessage, message) {
  try {
    callback()
  } catch (error) {
    const actualMessage = error instanceof Error ? error.message : String(error)

    if (actualMessage === expectedMessage) {
      return
    }

    console.error(message)
    console.error(`Expected error: ${expectedMessage}`)
    console.error(`Actual error: ${actualMessage}`)
    process.exit(1)
  }

  console.error(message)
  console.error('Expected callback to throw.')
  process.exit(1)
}
