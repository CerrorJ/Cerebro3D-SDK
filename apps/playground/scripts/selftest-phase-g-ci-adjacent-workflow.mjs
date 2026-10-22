#!/usr/bin/env node

import { readFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { EventEmitter } from 'node:events'
import { PassThrough } from 'node:stream'
import {
  resolveMissingSummaryFields,
  resolveWorkflowStepResult,
  evaluateStrictSummary,
  runWorkflowNode,
} from './run-phase-g-ci-adjacent-workflow.mjs'

const scriptDir = dirname(fileURLToPath(import.meta.url))
const playgroundRoot = resolve(scriptDir, '..')
const workflowManifestPath = resolve(
  playgroundRoot,
  'smoke/phase-g-ci-adjacent-workflow.manifest.json'
)
const packageJsonPath = resolve(playgroundRoot, 'package.json')

const workflowManifest = await readJson(workflowManifestPath)
const packageJson = await readJson(packageJsonPath)
const aggregateRunner = 'scripts/run-phase-g-ci-adjacent-workflow.mjs'

assertEqual(
  workflowManifest.outputSchemaVersion,
  1,
  'Expected CI-adjacent workflow output schema version to be 1.'
)
assertEqual(
  Array.isArray(workflowManifest.steps) && workflowManifest.steps.length >= 2,
  true,
  'Expected CI-adjacent workflow to declare at least two steps.'
)
assertEqual(
  existsSync(resolve(playgroundRoot, aggregateRunner)),
  true,
  'Expected CI-adjacent aggregate runner to exist.'
)
assertEqual(
  Boolean(packageJson.scripts?.['smoke:ci-adjacent']),
  true,
  'Expected package script smoke:ci-adjacent.'
)

for (const step of workflowManifest.steps) {
  assertEqual(
    typeof step.id === 'string' && step.id.length > 0,
    true,
    'Expected every CI-adjacent step to declare an id.'
  )
  assertEqual(
    step.kind,
    'browser-smoke',
    `Expected step ${step.id} to be a browser-smoke step.`
  )
  assertEqual(
    Boolean(packageJson.scripts?.[step.packageScript]),
    true,
    `Expected package script ${step.packageScript} for step ${step.id}.`
  )
  assertEqual(
    existsSync(resolve(playgroundRoot, step.runner)),
    true,
    `Expected runner ${step.runner} for step ${step.id}.`
  )
  assertEqual(
    Array.isArray(step.runnerArgs),
    true,
    `Expected step ${step.id} to declare runnerArgs.`
  )
  const childManifestPath = resolve(playgroundRoot, step.manifest)
  assertEqual(
    existsSync(childManifestPath),
    true,
    `Expected manifest ${step.manifest} for step ${step.id}.`
  )

  const childManifest = await readJson(childManifestPath)
  const summaryFields = childManifest[step.summaryFields]

  assertEqual(
    Array.isArray(summaryFields),
    true,
    `Expected ${step.manifest} to declare ${step.summaryFields}.`
  )

  for (const field of workflowManifest.artifactPolicy.requiredFields) {
    assertEqual(
      summaryFields.includes(field),
      true,
      `Expected ${step.manifest} ${step.summaryFields} to include ${field}.`
    )
  }
}

const missingRequiredFields = resolveMissingSummaryFields(
  {
    outputSchemaVersion: workflowManifest.outputSchemaVersion,
    ok: true,
    suggestedExitCode: 0,
  },
  ['outputSchemaVersion', 'ok', 'suggestedExitCode', 'reasons'],
  workflowManifest.artifactPolicy.requiredFields
)

assertEqual(
  missingRequiredFields.includes('reasons'),
  true,
  'Expected summary field validation to report missing required fields.'
)

const missingNestedFields = resolveMissingSummaryFields(
  {
    observabilitySummary: {
      runtimeKind: 'provider-smoke',
    },
  },
  [
    'observabilitySummary.runtimeKind',
    'observabilitySummary.providerBacked',
  ],
  []
)

assertEqual(
  missingNestedFields.includes('observabilitySummary.providerBacked'),
  true,
  'Expected summary field validation to report missing nested fields.'
)

assertEqual(
  missingNestedFields.includes('observabilitySummary.runtimeKind'),
  false,
  'Expected summary field validation to accept present nested fields.'
)

const completeRequiredFields = resolveMissingSummaryFields(
  {
    outputSchemaVersion: workflowManifest.outputSchemaVersion,
    ok: true,
    suggestedExitCode: 0,
    reasons: [],
  },
  ['outputSchemaVersion', 'ok', 'suggestedExitCode', 'reasons'],
  workflowManifest.artifactPolicy.requiredFields
)

assertEqual(
  completeRequiredFields.length,
  0,
  'Expected complete summary payload to satisfy required fields.'
)

const sampleWorkflowManifest = {
  artifactPolicy: {
    requiredFields: ['outputSchemaVersion', 'ok', 'suggestedExitCode', 'reasons'],
  },
}
const sampleStep = {
  id: 'sample-step',
  required: true,
  runner: 'scripts/sample-runner.mjs',
  manifest: 'smoke/sample-manifest.json',
  summaryFields: 'summaryFields',
  successField: 'ok',
}
const failedSummaryStep = resolveWorkflowStepResult({
  workflowManifest: sampleWorkflowManifest,
  step: sampleStep,
  childResult: {
    exitCode: 1,
  },
  summaryResult: {
    ok: false,
    value: null,
    error: 'ENOENT: summary missing',
  },
  childManifestResult: {
    ok: true,
    value: {
      summaryFields: ['outputSchemaVersion', 'ok', 'suggestedExitCode', 'reasons'],
    },
    error: null,
  },
  durationMs: 12,
  fullOutput: '/tmp/sample.full.json',
  summaryOutput: '/tmp/sample.summary.json',
})

assertEqual(
  failedSummaryStep.ok,
  false,
  'Expected missing summary output to produce a structured failed step.'
)
assertEqual(
  failedSummaryStep.reasons.includes('summary-read-failed'),
  true,
  'Expected missing summary output to expose summary-read-failed.'
)
assertEqual(
  failedSummaryStep.reasons.includes('runner-exit-code'),
  true,
  'Expected non-zero runner exit code to be preserved.'
)
assertEqual(
  failedSummaryStep.readErrors.summary,
  'ENOENT: summary missing',
  'Expected summary read errors to be preserved for diagnostics.'
)

const failedManifestStep = resolveWorkflowStepResult({
  workflowManifest: sampleWorkflowManifest,
  step: sampleStep,
  childResult: {
    exitCode: 0,
  },
  summaryResult: {
    ok: true,
    value: {
      outputSchemaVersion: 1,
      ok: true,
      suggestedExitCode: 0,
      reasons: [],
    },
    error: null,
  },
  childManifestResult: {
    ok: false,
    value: null,
    error: 'Unexpected token',
  },
  durationMs: 8,
  fullOutput: '/tmp/sample.full.json',
  summaryOutput: '/tmp/sample.summary.json',
})

assertEqual(
  failedManifestStep.ok,
  false,
  'Expected unreadable child manifests to produce a structured failed step.'
)
assertEqual(
  failedManifestStep.suggestedExitCode,
  1,
  'Expected structured manifest failures to suggest a non-zero exit code.'
)
assertEqual(
  failedManifestStep.reasons.includes('manifest-read-failed'),
  true,
  'Expected unreadable child manifests to expose manifest-read-failed.'
)
assertEqual(
  failedManifestStep.reasons.includes('summary-field-missing'),
  false,
  'Expected manifest read failures not to invent child summary field failures.'
)

assertEqual(evaluateStrictSummary({ counts: { passed: 3, failed: 0, blocked: 0, total: 3 } }).length, 0, 'Strict gate must accept positive complete coverage.')
assertEqual(evaluateStrictSummary({ ok: true, expectedBlocked: true, counts: { passed: 2, failed: 0, blocked: 1, total: 3 } }).includes('strict-capability-blocked'), true, 'Strict gate must reject expected blocks even when the alpha gate is green.')
assertEqual(evaluateStrictSummary({ ok: true }).includes('strict-counts-not-passing'), true, 'Strict gate must reject missing counts.')
assertEqual(evaluateStrictSummary({ counts: { passed: 0, failed: 0, blocked: 0, total: 0 } }).includes('strict-counts-not-passing'), true, 'Strict gate must reject empty runs.')
assertEqual(evaluateStrictSummary({ counts: { passed: 3, failed: 0, blocked: 0, total: 4 } }).includes('strict-counts-not-passing'), true, 'Strict gate must reject inconsistent totals.')

const normalEvents = []
const normalChild = await runWorkflowNode(['-e', "process.stdout.write('wrapper-normal-output\\n')"], {
  label: 'selftest-normal', timeoutMs: 5_000, drainMs: 100, onDiagnostic: (event) => normalEvents.push(event.event),
})
assertEqual(normalChild.exitCode, 0, 'Expected the real normal child exit code.')
assertEqual(normalChild.exitObserved && normalChild.closeObserved, true, 'Normal child must confirm both exit and close.')
assertEqual(normalChild.lifecycleError, null, 'Normal child must not require forced stdio teardown.')
assertEqual(normalEvents.join(','), 'spawn,exit,close', 'Expected real-time ordered child lifecycle diagnostics.')
assertEqual(normalChild.stdout.includes('wrapper-normal-output'), true, 'Expected bounded output evidence.')

// Model exit-before-close deterministically across Windows pipe implementations.
// This verifies the wrapper state machine, not the remote incident's root cause.
const retainedPipeChild = await runWorkflowNode([], { label: 'selftest-held-pipe', timeoutMs: 5_000, drainMs: 50,
  spawnChild: () => {
    const child = new EventEmitter()
    child.stdout = new PassThrough()
    child.stderr = new PassThrough()
    let closedStreams = 0
    for (const stream of [child.stdout, child.stderr]) stream.on('close', () => {
      if (++closedStreams === 2) child.emit('close', 0, null)
    })
    queueMicrotask(() => { child.emit('spawn'); child.emit('exit', 0, null) })
    return child
  },
})
assertEqual(retainedPipeChild.exitCode, 0, 'An exited runner retains its actual zero exit code for diagnostics.')
assertEqual(retainedPipeChild.exitObserved, true, 'Held stdio must not be mistaken for a live parent runner.')
assertEqual(retainedPipeChild.closeObserved, true, 'Owned pipe destruction must permit close to settle.')
assertEqual(retainedPipeChild.forcedStdioClose, true, 'Expected a grandchild-held pipe to trigger bounded drain.')
assertEqual(Boolean(retainedPipeChild.lifecycleError), true, 'Forced stdio destruction must remain a lifecycle failure.')
const greenSummary = { outputSchemaVersion: 1, ok: true, suggestedExitCode: 0, reasons: [] }
const lifecycleFailure = resolveWorkflowStepResult({
  workflowManifest: sampleWorkflowManifest, step: sampleStep, childResult: retainedPipeChild,
  summaryResult: { ok: true, value: greenSummary },
  childManifestResult: { ok: true, value: { summaryFields: Object.keys(greenSummary) } },
  durationMs: retainedPipeChild.elapsedMs, fullOutput: 'test.full.json', summaryOutput: 'test.summary.json',
})
assertEqual(lifecycleFailure.ok, false, 'A green summary cannot override a child lifecycle failure.')
assertEqual(lifecycleFailure.reasons.includes('runner-lifecycle-failed'), true, 'Expected explicit lifecycle failure reason.')

const timedOutChild = await runWorkflowNode(['-e', 'setInterval(() => {}, 1000)'], {
  label: 'selftest-timeout', timeoutMs: 100, drainMs: 100,
})
assertEqual(timedOutChild.timedOut, true, 'A permanently active runner must reach the stage deadline.')
assertEqual(timedOutChild.exitCode !== 0, true, 'A stage timeout must never become successful.')
assertEqual(timedOutChild.exitObserved && timedOutChild.closeObserved, true, 'Shared owned-process cleanup must confirm exit and close.')
assertEqual(timedOutChild.cleanupError, null, 'Expected successful shared cleanup of the timed-out test child.')

console.log('Phase G CI-adjacent workflow selftest passed.')

async function readJson(path) {
  return JSON.parse(await readFile(path, 'utf8'))
}

function assertEqual(actual, expected, message) {
  if (actual !== expected) {
    console.error(message)
    console.error(`Expected: ${JSON.stringify(expected)}`)
    console.error(`Actual: ${JSON.stringify(actual)}`)
    process.exit(1)
  }
}
