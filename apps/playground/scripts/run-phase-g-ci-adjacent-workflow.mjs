#!/usr/bin/env node

import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const scriptDir = dirname(fileURLToPath(import.meta.url))
const playgroundRoot = resolve(scriptDir, '..')
const DEFAULT_ARTIFACT_DIR = 'smoke/artifacts'
const WORKFLOW_MANIFEST_PATH = resolve(
  playgroundRoot,
  'smoke/phase-g-ci-adjacent-workflow.manifest.json'
)

async function main() {
  const options = parseArgs(process.argv.slice(2))
  const workflowManifest = await readJson(WORKFLOW_MANIFEST_PATH)
  const artifactDir = resolve(playgroundRoot, options.artifactDir)

  await mkdir(artifactDir, { recursive: true })

  const stepResults = []

  for (const step of workflowManifest.steps) {
    const fullOutput = resolve(artifactDir, `${step.id}.full.json`)
    const summaryOutput = resolve(artifactDir, `${step.id}.summary.json`)
    const result = await runWorkflowStep(
      workflowManifest,
      step,
      fullOutput,
      summaryOutput
    )

    stepResults.push(result)

    if (!result.ok && !options.continueOnFailure) {
      break
    }
  }

  const failedSteps = stepResults.filter((step) => !step.ok)
  const output = {
    workflowId: workflowManifest.workflowId,
    outputSchemaVersion: workflowManifest.outputSchemaVersion,
    artifactDir,
    passed: stepResults.length - failedSteps.length,
    failed: failedSteps.length,
    total: stepResults.length,
    ok: failedSteps.length === 0 && stepResults.length === workflowManifest.steps.length,
    suggestedExitCode: failedSteps.length === 0 ? 0 : 1,
    reasons: failedSteps.length === 0 ? [] : ['workflow-step-failed'],
    steps: stepResults,
  }

  if (options.summaryOutput) {
    await writeJsonArtifact(resolve(options.summaryOutput), output)
  }

  console.log(JSON.stringify(output, null, 2))

  if (!output.ok) {
    process.exitCode = output.suggestedExitCode
  }
}

async function runWorkflowStep(workflowManifest, step, fullOutput, summaryOutput) {
  const runnerPath = resolve(playgroundRoot, step.runner)
  const args = [
    runnerPath,
    ...(step.runnerArgs ?? []),
    '--output',
    fullOutput,
    '--summary-output',
    summaryOutput,
  ]
  const startedAt = Date.now()
  const childResult = await runNode(args)
  const summaryResult = await readJsonResult(summaryOutput)
  const childManifestResult = await readJsonResult(resolve(playgroundRoot, step.manifest))
  const durationMs = Date.now() - startedAt

  return resolveWorkflowStepResult({
    workflowManifest,
    step,
    childResult,
    summaryResult,
    childManifestResult,
    durationMs,
    fullOutput,
    summaryOutput,
  })
}

export function resolveWorkflowStepResult({
  workflowManifest,
  step,
  childResult,
  summaryResult,
  childManifestResult,
  durationMs,
  fullOutput,
  summaryOutput,
}) {
  const summary = summaryResult.ok ? summaryResult.value : null
  const childManifest = childManifestResult.ok ? childManifestResult.value : null
  const summaryFields = childManifest?.[step.summaryFields] ?? []
  const missingSummaryFields = resolveMissingSummaryFields(
    summary,
    summaryFields,
    workflowManifest.artifactPolicy.requiredFields
  )
  const summarySucceeded =
    summary !== null &&
    typeof summary === 'object' &&
    Boolean(summary[step.successField])
  const stepOk =
    summarySucceeded &&
    childResult.exitCode === 0 &&
    childManifestResult.ok &&
    missingSummaryFields.length === 0
  const suggestedExitCode = stepOk
    ? 0
    : Math.max(1, Number(summary?.suggestedExitCode ?? childResult.exitCode ?? 1))

  return {
    id: step.id,
    required: Boolean(step.required),
    runner: step.runner,
    manifest: step.manifest,
    ok: stepOk,
    suggestedExitCode,
    reasons: [
      ...(Array.isArray(summary?.reasons) ? summary.reasons : []),
      ...(childResult.exitCode === 0 ? [] : ['runner-exit-code']),
      ...(summaryResult.ok ? [] : ['summary-read-failed']),
      ...(childManifestResult.ok ? [] : ['manifest-read-failed']),
      ...(missingSummaryFields.length > 0 ? ['summary-field-missing'] : []),
    ],
    missingSummaryFields,
    readErrors: {
      summary: summaryResult.ok ? null : summaryResult.error,
      manifest: childManifestResult.ok ? null : childManifestResult.error,
    },
    durationMs,
    fullOutput,
    summaryOutput,
    summary,
    exitCode: childResult.exitCode,
  }
}

export function resolveMissingSummaryFields(summary, summaryFields, requiredFields) {
  const declaredFields = new Set([
    ...(Array.isArray(summaryFields) ? summaryFields : []),
    ...(Array.isArray(requiredFields) ? requiredFields : []),
  ])

  return [...declaredFields].filter((field) => !hasSummaryField(summary, field))
}

function hasSummaryField(summary, field) {
  if (!summary || typeof summary !== 'object' || typeof field !== 'string') {
    return false
  }

  let value = summary

  for (const segment of field.split('.')) {
    if (!value || typeof value !== 'object' || !Object.hasOwn(value, segment)) {
      return false
    }

    value = value[segment]
  }

  return true
}

function runNode(args) {
  return new Promise((resolvePromise) => {
    const child = spawn(process.execPath, args, {
      cwd: playgroundRoot,
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    })
    let stdout = ''
    let stderr = ''

    child.stdout?.setEncoding('utf8')
    child.stderr?.setEncoding('utf8')
    child.stdout?.on('data', (chunk) => {
      stdout += chunk
    })
    child.stderr?.on('data', (chunk) => {
      stderr += chunk
    })
    child.on('exit', (exitCode) => {
      resolvePromise({
        exitCode: Number(exitCode ?? 0),
        stdout,
        stderr,
      })
    })
  })
}

function parseArgs(args) {
  const options = {
    artifactDir: DEFAULT_ARTIFACT_DIR,
    summaryOutput: null,
    continueOnFailure: false,
  }

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index]

    if (arg === '--') {
      continue
    } else if (arg === '--artifact-dir') {
      options.artifactDir = readArgValue(args, (index += 1), arg)
    } else if (arg === '--summary-output') {
      options.summaryOutput = readArgValue(args, (index += 1), arg)
    } else if (arg === '--continue-on-failure') {
      options.continueOnFailure = true
    } else if (arg === '--help' || arg === '-h') {
      printHelp()
      process.exit(0)
    } else {
      throw new Error(`Unknown argument: ${arg}`)
    }
  }

  return options
}

function readArgValue(args, index, flag) {
  const value = args[index]

  if (!value) {
    throw new Error(`Missing value for ${flag}.`)
  }

  return value
}

async function readJson(path) {
  return JSON.parse(await readFile(path, 'utf8'))
}

async function readJsonResult(path) {
  try {
    return {
      ok: true,
      value: await readJson(path),
      error: null,
    }
  } catch (error) {
    return {
      ok: false,
      value: null,
      error: error instanceof Error ? error.message : String(error),
    }
  }
}

async function writeJsonArtifact(outputPath, payload) {
  await mkdir(dirname(outputPath), { recursive: true })
  await writeFile(outputPath, `${JSON.stringify(payload, null, 2)}\n`, 'utf8')
}

function printHelp() {
  console.log(`Run the Phase G CI-adjacent workflow.

Usage:
  node scripts/run-phase-g-ci-adjacent-workflow.mjs [options]

Options:
  --artifact-dir <dir>       Artifact directory relative to playground root. Default: ${DEFAULT_ARTIFACT_DIR}
  --summary-output <path>    Write aggregate workflow summary JSON.
  --continue-on-failure      Continue remaining workflow steps after a failure.
`)
}

if (resolve(process.argv[1] ?? '') === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : String(error))
    process.exitCode = 2
  })
}
