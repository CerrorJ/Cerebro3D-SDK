#!/usr/bin/env node

import { readFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const scriptDir = dirname(fileURLToPath(import.meta.url))
const playgroundRoot = resolve(scriptDir, '..')
const manifestPath = resolve(playgroundRoot, 'smoke/phase-f-provider-smoke.manifest.json')
const manifest = JSON.parse(await readFile(manifestPath, 'utf8'))

export const PHASE_F_PROVIDER_SMOKE_MANIFEST = manifest
export const SCENARIO_ID = String(manifest.scenarioId)
export const WORKFLOW_ID = String(manifest.workflowId)
export const ALLOWED_BLOCKED_STEP_LABELS = new Set(
  manifest.allowedBlockedStepLabels.map(String)
)
export const PROVIDER_KEYS = manifest.providerKeys.map(String)
export const PROVIDER_RESULT_SIGNALS = Object.fromEntries(
  Object.entries(manifest.providerResultSignals ?? {}).map(([key, value]) => [
    String(key),
    String(value),
  ])
)

async function main() {
  const inputPath = process.argv.slice(2).find((arg) => arg !== '--')
  const input = inputPath ? await readFile(inputPath, 'utf8') : await readStdin()
  const report = unwrapProviderSmokeReport(JSON.parse(input))
  const evaluation = evaluateProviderSmokeReport(report)

  console.log(JSON.stringify(evaluation, null, 2))

  if (!evaluation.automationReady) {
    process.exitCode = evaluation.scenarioMatched
      ? Number(manifest.exitCodes?.matchedButNotReady ?? 1)
      : Number(manifest.exitCodes?.notRunOrInvalid ?? 2)
  }
}

export function unwrapProviderSmokeReport(payload) {
  return payload?.report?.scenarioReport && payload?.report?.runtimeContext
    ? payload.report
    : payload
}

export function evaluateProviderSmokeReport(report) {
  const currentScenario = report?.scenarioReport?.currentScenario ?? null
  const providers = report?.runtimeContext?.providers ?? {}
  const providerModes = Object.fromEntries(
    PROVIDER_KEYS.map((key) => [key, providers[key] ?? '-'])
  )
  const missingProviderKeys = PROVIDER_KEYS.filter((key) => providerModes[key] === '-')
  const providerResultSignals = Object.fromEntries(
    PROVIDER_KEYS.map((key) => [
      key,
      resolveProviderResultSignal(providerModes[key], PROVIDER_RESULT_SIGNALS[key]),
    ])
  )
  const missingProviderResultSignals = PROVIDER_KEYS.filter(
    (key) => providerModes[key] !== '-' && !providerResultSignals[key]
  )

  if (currentScenario?.scenarioId !== SCENARIO_ID) {
    return {
      scenarioMatched: false,
      manifest: toEvaluationManifest(),
      status: 'not-run',
      passed: 0,
      blocked: 0,
      failed: 0,
      total: 0,
      unexpectedFailedSteps: [],
      unexpectedBlockedSteps: [],
      missingProviderKeys,
      providerModes,
      providerResultSignals,
      missingProviderResultSignals,
      automationReady: false,
      summary: 'Provider smoke has not been run in the current dogfood report.',
    }
  }

  const steps = Array.isArray(currentScenario.steps) ? currentScenario.steps : []
  const unexpectedFailedSteps = steps
    .filter((step) => step?.outcome === 'failed')
    .map((step) => String(step.label ?? 'unknown step'))
  const unexpectedBlockedSteps = steps
    .filter(
      (step) =>
        step?.outcome === 'blocked' &&
        !ALLOWED_BLOCKED_STEP_LABELS.has(String(step.label ?? ''))
    )
    .map((step) => String(step.label ?? 'unknown step'))
  const counts = currentScenario.counts ?? {}
  const automationReady =
    unexpectedFailedSteps.length === 0 &&
    unexpectedBlockedSteps.length === 0 &&
    missingProviderKeys.length === 0
  const status =
    unexpectedFailedSteps.length > 0 || unexpectedBlockedSteps.length > 0
      ? 'failed'
      : Number(counts.blocked ?? 0) > 0
        ? 'blocked'
        : 'passed'

  return {
    scenarioMatched: true,
    manifest: toEvaluationManifest(),
    status,
    passed: Number(counts.passed ?? 0),
    blocked: Number(counts.blocked ?? 0),
    failed: Number(counts.failed ?? 0),
    total: Number(counts.total ?? steps.length),
    unexpectedFailedSteps,
    unexpectedBlockedSteps,
    missingProviderKeys,
    providerModes,
    providerResultSignals,
    missingProviderResultSignals,
    automationReady,
    summary: automationReady
      ? `Provider smoke is automation-ready: ${Number(counts.passed ?? 0)} passed / ${Number(counts.blocked ?? 0)} blocked / ${Number(counts.failed ?? 0)} failed.`
      : [
          unexpectedFailedSteps.length > 0
            ? `unexpected failed: ${unexpectedFailedSteps.join(', ')}`
            : null,
          unexpectedBlockedSteps.length > 0
            ? `unexpected blocked: ${unexpectedBlockedSteps.join(', ')}`
            : null,
          missingProviderKeys.length > 0
            ? `missing provider keys: ${missingProviderKeys.join(', ')}`
            : null,
        ]
          .filter((item) => item !== null)
          .join(' / '),
  }
}

function resolveProviderResultSignal(providerMode, token) {
  if (!providerMode || providerMode === '-' || !token) {
    return null
  }

  const parts = String(providerMode)
    .split('/')
    .map((part) => part.trim())
    .filter((part) => part.length > 0)

  return parts.find((part) => part.startsWith(token) || part === token) ?? null
}

function toEvaluationManifest() {
  return {
    id: String(manifest.id),
    version: Number(manifest.version),
    scenarioId: SCENARIO_ID,
    workflowId: WORKFLOW_ID,
    artifactIds: Array.isArray(manifest.artifactIds)
      ? manifest.artifactIds.map(String)
      : [],
  }
}

function readStdin() {
  return new Promise((resolve, reject) => {
    let content = ''

    process.stdin.setEncoding('utf8')
    process.stdin.on('data', (chunk) => {
      content += chunk
    })
    process.stdin.on('end', () => {
      resolve(content)
    })
    process.stdin.on('error', reject)
  })
}

if (resolve(process.argv[1] ?? '') === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : String(error))
    process.exitCode = 2
  })
}
