#!/usr/bin/env node

import { readFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const scriptDir = dirname(fileURLToPath(import.meta.url))
const playgroundRoot = resolve(scriptDir, '..')
const manifestPath = resolve(playgroundRoot, 'smoke/phase-f-provider-smoke.manifest.json')
const manifest = JSON.parse(await readFile(manifestPath, 'utf8'))

export const PHASE_F_PROVIDER_SMOKE_MANIFEST = manifest
export const PHASE_F_PROVIDER_SMOKE_CONTRACT = Object.freeze({
  outputSchemaVersion: Number(manifest.outputSchemaVersion ?? 1),
  runOutcomeReasons: Array.isArray(manifest.runOutcomeReasons)
    ? manifest.runOutcomeReasons.map(String)
    : ['scenario-not-matched', 'automation-not-ready', 'provider-result-coverage-gate'],
  coverageGate: {
    minimum: Number(manifest.coverageGate?.minimum ?? 0),
    maximum: Number(manifest.coverageGate?.maximum ?? PROVIDER_KEYS.length),
    allowAll: manifest.coverageGate?.allowAll !== false,
  },
})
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
export const RUN_OUTCOME_REASONS = Object.freeze({
  scenarioNotMatched: String(
    PHASE_F_PROVIDER_SMOKE_CONTRACT.runOutcomeReasons[0] ?? 'scenario-not-matched'
  ),
  automationNotReady: String(
    PHASE_F_PROVIDER_SMOKE_CONTRACT.runOutcomeReasons[1] ?? 'automation-not-ready'
  ),
  providerResultCoverageGate: String(
    PHASE_F_PROVIDER_SMOKE_CONTRACT.runOutcomeReasons[2] ??
      'provider-result-coverage-gate'
  ),
})
const COVERAGE_GATE_MINIMUM = PHASE_F_PROVIDER_SMOKE_CONTRACT.coverageGate.minimum
const COVERAGE_GATE_MAXIMUM = PHASE_F_PROVIDER_SMOKE_CONTRACT.coverageGate.maximum
const COVERAGE_GATE_ALLOW_ALL = PHASE_F_PROVIDER_SMOKE_CONTRACT.coverageGate.allowAll

async function main() {
  const options = parseArgs(process.argv.slice(2))
  const input = options.inputPath ? await readFile(options.inputPath, 'utf8') : await readStdin()
  const report = unwrapProviderSmokeReport(JSON.parse(input))
  const evaluation = evaluateProviderSmokeReport(report)
  const coverageGate = evaluateProviderResultCoverageGate(
    evaluation,
    options.minProviderResultCoverage
  )
  const runOutcome = resolveProviderSmokeRunOutcome(evaluation, coverageGate)
  const output = {
    outputSchemaVersion: PHASE_F_PROVIDER_SMOKE_CONTRACT.outputSchemaVersion,
    ...evaluation,
    providerResultCoverageGate: coverageGate,
    ...runOutcome,
  }

  console.log(JSON.stringify(output, null, 2))

  if (!runOutcome.ok) {
    process.exitCode = runOutcome.suggestedExitCode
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
  const currentScenarioSteps = Array.isArray(currentScenario?.steps)
    ? currentScenario.steps
    : []
  const providerResultSignals = resolveProviderResultSignals(
    providerModes,
    currentScenarioSteps
  )
  const missingProviderResultSignals = PROVIDER_KEYS.filter(
    (key) => providerModes[key] !== '-' && !providerResultSignals[key]
  )
  const providerResultCoverage = resolveProviderResultCoverage(
    providerResultSignals,
    missingProviderResultSignals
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
      providerResultCoverage,
      automationReady: false,
      summary: 'Provider smoke has not been run in the current dogfood report.',
    }
  }

  const steps = currentScenarioSteps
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
    providerResultCoverage,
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

function resolveProviderResultSignal(providerMode, token, steps) {
  if (!providerMode || providerMode === '-' || !token) {
    return null
  }

  const parts = String(providerMode)
    .split('/')
    .map((part) => part.trim())
    .filter((part) => part.length > 0)

  const providerModeSignal =
    parts.find((part) => part.startsWith(token) || part === token) ?? null

  if (providerModeSignal) {
    return providerModeSignal
  }

  return steps.some(
    (step) =>
      step?.outcome === 'passed' &&
      String(step?.label ?? '')
        .toLowerCase()
        .includes(String(token).toLowerCase())
  )
    ? token
    : null
}

function resolveProviderResultSignals(providerModes, steps) {
  return Object.fromEntries(
    PROVIDER_KEYS.map((key) => [
      key,
      resolveProviderResultSignal(providerModes[key], PROVIDER_RESULT_SIGNALS[key], steps),
    ])
  )
}

function resolveProviderResultCoverage(providerResultSignals, missingProviderResultSignals) {
  const total = PROVIDER_KEYS.length
  const covered = PROVIDER_KEYS.filter((key) => providerResultSignals[key] !== null).length
  const missing = missingProviderResultSignals.length

  return {
    covered,
    missing,
    total,
    summary: `${covered}/${total} provider result signals covered`,
  }
}

export function evaluateProviderResultCoverageGate(evaluation, minimum) {
  if (minimum === null || minimum === undefined) {
    return {
      enabled: false,
      minimum: null,
      passed: true,
      summary: 'Provider result coverage gate is disabled.',
    }
  }

  const covered = Number(evaluation?.providerResultCoverage?.covered ?? 0)
  const total = Number(evaluation?.providerResultCoverage?.total ?? PROVIDER_KEYS.length)
  const required = minimum === 'all' ? total : Number(minimum)
  const passed = covered >= required

  return {
    enabled: true,
    minimum: required,
    passed,
    summary: passed
      ? `Provider result coverage gate passed: ${covered}/${total} >= ${required}.`
      : `Provider result coverage gate failed: ${covered}/${total} < ${required}.`,
  }
}

export function resolveProviderSmokeRunOutcome(evaluation, coverageGate) {
  const ok = Boolean(evaluation?.automationReady) && Boolean(coverageGate?.passed)
  const suggestedExitCode = ok
    ? Number(manifest.exitCodes?.automationReady ?? 0)
    : evaluation?.scenarioMatched
      ? Number(manifest.exitCodes?.matchedButNotReady ?? 1)
      : Number(manifest.exitCodes?.notRunOrInvalid ?? 2)
  const reasons = []

  if (!evaluation?.scenarioMatched) {
    reasons.push(RUN_OUTCOME_REASONS.scenarioNotMatched)
  }

  if (evaluation?.scenarioMatched && !evaluation?.automationReady) {
    reasons.push(RUN_OUTCOME_REASONS.automationNotReady)
  }

  if (coverageGate && !coverageGate.passed) {
    reasons.push(RUN_OUTCOME_REASONS.providerResultCoverageGate)
  }

  return {
    ok,
    suggestedExitCode,
    reasons,
  }
}

function parseArgs(args) {
  const options = {
    inputPath: null,
    minProviderResultCoverage: null,
  }

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index]

    if (arg === '--') {
      continue
    } else if (arg === '--min-provider-result-coverage') {
      options.minProviderResultCoverage = parseCoverageMinimum(
        readArgValue(args, (index += 1), arg)
      )
    } else if (arg === '--help' || arg === '-h') {
      printHelp()
      process.exit(0)
    } else if (arg.startsWith('--')) {
      throw new Error(`Unknown argument: ${arg}`)
    } else if (!options.inputPath) {
      options.inputPath = arg
    } else {
      throw new Error(`Unexpected extra input path: ${arg}`)
    }
  }

  return options
}

export function parseCoverageMinimum(value) {
  if (value === 'all' && COVERAGE_GATE_ALLOW_ALL) {
    return 'all'
  }

  const parsed = Number(value)

  if (
    !Number.isInteger(parsed) ||
    parsed < COVERAGE_GATE_MINIMUM ||
    parsed > COVERAGE_GATE_MAXIMUM
  ) {
    throw new Error(
      `Expected --min-provider-result-coverage to be an integer from ${COVERAGE_GATE_MINIMUM} to ${COVERAGE_GATE_MAXIMUM}, or "all".`
    )
  }

  return parsed
}

function readArgValue(args, index, flag) {
  const value = args[index]

  if (!value) {
    throw new Error(`Missing value for ${flag}.`)
  }

  return value
}

function printHelp() {
  console.log(`Evaluate a Phase F provider smoke dogfood report.

Usage:
  node scripts/evaluate-phase-f-provider-smoke.mjs [report.json] [options]

Options:
  --min-provider-result-coverage <n|all>
      Require at least n provider result signals, or all of them. Disabled by default.
`)
}

function toEvaluationManifest() {
  return {
    id: String(manifest.id),
    version: Number(manifest.version),
    outputSchemaVersion: PHASE_F_PROVIDER_SMOKE_CONTRACT.outputSchemaVersion,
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
