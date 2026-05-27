#!/usr/bin/env node

import { readFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { resolveMissingSummaryFields } from './run-phase-g-ci-adjacent-workflow.mjs'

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
