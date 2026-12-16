#!/usr/bin/env node

import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { sdkFingerprint } from '../../../scripts/release-evidence.mjs'
import { createChildProcessState, terminateChildProcess } from './browser-smoke-utils.mjs'

const scriptDir = dirname(fileURLToPath(import.meta.url))
const playgroundRoot = resolve(scriptDir, '..')
const DEFAULT_ARTIFACT_DIR = 'smoke/artifacts'
const WORKFLOW_MANIFEST_PATH = resolve(
  playgroundRoot,
  'smoke/phase-g-ci-adjacent-workflow.manifest.json'
)

async function main() {
  const sourceFingerprint = await sdkFingerprint()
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
      { ...step, requireUnblocked: options.strict, backend: options.backend, browser: options.browser, url: options.url },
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
    strict: options.strict,
    requestedBackend: options.backend,
    coverageKind: 'provider-contract',
    sourceFingerprint,
    artifactDir,
    passed: stepResults.length - failedSteps.length,
    failed: failedSteps.length,
    total: stepResults.length,
    ok: failedSteps.length === 0 && stepResults.length === workflowManifest.steps.length,
    suggestedExitCode: failedSteps.length === 0 && stepResults.length === workflowManifest.steps.length ? 0 : 1,
    reasons: failedSteps.length === 0 ? [] : ['workflow-step-failed'],
    steps: stepResults,
  }

  if (await sdkFingerprint() !== sourceFingerprint) {
    output.ok = false
    output.suggestedExitCode = 1
    output.reasons.push('sdk-changed-during-browser-workflow')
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
    ...((step.requireUnblocked && step.strictRunnerArgs) || step.runnerArgs || []),
    ...(step.backend ? ['--backend', step.backend] : []),
    ...(step.browser ? ['--browser', step.browser] : []),
    ...(step.url ? ['--url', step.url] : []),
    '--output',
    fullOutput,
    '--summary-output',
    summaryOutput,
  ]
  const startedAt = Date.now()
  console.log(`[workflow] ${step.id} start ${new Date(startedAt).toISOString()}`)
  // A runner that crashes must not inherit a previous successful summary.
  await rm(summaryOutput, { force: true })
  await rm(fullOutput, { force: true })
  const childResult = await runWorkflowNode(args, { label: step.id })
  const summaryResult = await readJsonResult(summaryOutput)
  const childManifestResult = await readJsonResult(resolve(playgroundRoot, step.manifest))
  const durationMs = Date.now() - startedAt

  const result = resolveWorkflowStepResult({
    workflowManifest,
    step,
    childResult,
    summaryResult,
    childManifestResult,
    durationMs,
    fullOutput,
    summaryOutput,
  })
  console.log(`[workflow] ${step.id} complete ok=${result.ok} exit=${childResult.exitCode} closed=${childResult.closeObserved} durationMs=${durationMs}`)
  return result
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
    summary[step.successField] === true
  const strictReasons = step.requireUnblocked ? evaluateStrictSummary(summary) : []
  const stepOk =
    summarySucceeded &&
    childResult.exitCode === 0 &&
    !childResult.lifecycleError &&
    !childResult.timedOut &&
    childManifestResult.ok &&
    missingSummaryFields.length === 0 &&
    strictReasons.length === 0
  const suggestedExitCode = stepOk
    ? 0
    : Math.max(1, Number(summary?.suggestedExitCode ?? childResult.exitCode ?? 1))

  return {
    id: step.id,
    required: Boolean(step.required),
    requireUnblocked: Boolean(step.requireUnblocked),
    runner: step.runner,
    manifest: step.manifest,
    ok: stepOk,
    suggestedExitCode,
    reasons: [
      ...(Array.isArray(summary?.reasons) ? summary.reasons : []),
      ...(childResult.exitCode === 0 ? [] : ['runner-exit-code']),
      ...(childResult.lifecycleError ? ['runner-lifecycle-failed'] : []),
      ...(childResult.timedOut ? ['runner-stage-timeout'] : []),
      ...(summaryResult.ok ? [] : ['summary-read-failed']),
      ...(childManifestResult.ok ? [] : ['manifest-read-failed']),
      ...(missingSummaryFields.length > 0 ? ['summary-field-missing'] : []),
      ...strictReasons,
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
    process: childResult,
  }
}

export function evaluateStrictSummary(summary) {
  if (!summary || typeof summary !== 'object') return ['strict-summary-missing']
  const counts = summary.counts
  const reasons = []
  if (summary.expectedBlocked === true || summary.status === 'blocked' ||
    summary.reasons?.includes('expected-blocked') || Number(counts?.blocked) > 0) reasons.push('strict-capability-blocked')
  if (!counts || !Number.isSafeInteger(counts.passed) || counts.passed <= 0 ||
    !Number.isSafeInteger(counts.failed) || counts.failed !== 0 ||
    !Number.isSafeInteger(counts.blocked) || counts.blocked !== 0 ||
    !Number.isSafeInteger(counts.total) || counts.total !== counts.passed + counts.failed + counts.blocked) {
    reasons.push('strict-counts-not-passing')
  }
  return reasons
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

export function runWorkflowNode(args, { label = 'workflow-runner', timeoutMs = 240_000, drainMs = 1_500,
  cwd = playgroundRoot, onDiagnostic = () => {}, spawnChild = spawn } = {}) {
  return new Promise((resolvePromise) => {
    const child = spawnChild(process.execPath, args, {
      cwd,
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    })
    const state = createChildProcessState(child)
    let stdout = ''
    let stderr = ''
    let exitObserved = false
    let closeObserved = false
    let exitCode = null
    let signal = null
    let timedOut = false
    let forcedStdioClose = false
    let lifecycleError = null
    let cleanupError = null
    let settled = false
    let cleaning = false
    let drainTimer
    let closeTimer
    const startedAt = Date.now()
    const events = []
    const outputDrains = new Set()
    const forwardOutput = (source, destination, chunk) => {
      if (!destination.write(chunk)) {
        source.pause()
        const resume = () => { outputDrains.delete(cleanup); if (!source.destroyed) source.resume() }
        const cleanup = () => destination.removeListener('drain', resume)
        outputDrains.add(cleanup)
        destination.once('drain', resume)
      }
    }
    const diagnose = (event, detail = {}) => {
      const record = { event, at: new Date().toISOString(), elapsedMs: Date.now() - startedAt, pid: child.pid ?? null, ...detail }
      if (events.length < 100) events.push(record)
      console.log(`[workflow] ${label} ${event} ${JSON.stringify(record)}`)
      try { onDiagnostic(record) } catch { /* Logging callbacks do not own the child. */ }
    }
    const finish = () => {
      if (settled || cleaning) return
      settled = true
      clearTimeout(stageTimer)
      clearTimeout(drainTimer)
      clearTimeout(closeTimer)
      for (const cleanup of outputDrains) cleanup()
      outputDrains.clear()
      resolvePromise({ exitCode: timedOut ? 1 : exitCode ?? 1, signal, exitObserved, closeObserved,
        timedOut, forcedStdioClose, lifecycleError, cleanupError, pid: child.pid ?? null,
        stdout, stderr, events, elapsedMs: Date.now() - startedAt })
    }
    const terminate = async () => {
      if (cleaning) return
      cleaning = true
      try { await terminateChildProcess(child, state) }
      catch (error) {
        cleanupError = error instanceof Error ? error.message : String(error)
        lifecycleError ??= 'Owned runner cleanup failed.'
        diagnose('cleanup-failed', { error: cleanupError })
      } finally { cleaning = false; finish() }
    }
    const stageTimer = setTimeout(() => {
      timedOut = true
      lifecycleError = `Runner stage exceeded ${timeoutMs}ms without a confirmed exit.`
      diagnose('stage-timeout', { timeoutMs })
      void terminate()
    }, timeoutMs)

    child.stdout?.setEncoding('utf8')
    child.stderr?.setEncoding('utf8')
    child.stdout?.on('data', (chunk) => {
      stdout = (stdout + chunk).slice(-65_536)
      forwardOutput(child.stdout, process.stdout, chunk)
    })
    child.stderr?.on('data', (chunk) => {
      stderr = (stderr + chunk).slice(-65_536)
      forwardOutput(child.stderr, process.stderr, chunk)
    })
    child.on('spawn', () => diagnose('spawn'))
    child.on('error', (error) => {
      lifecycleError = `Runner process error: ${error.message}`
      diagnose('process-error', { error: error.message })
      // Spawn errors have no exit event; close still confirms owned pipe teardown.
      if (closeObserved) finish()
    })
    child.on('exit', (code, exitSignal) => {
      exitObserved = true
      exitCode = code
      signal = exitSignal
      clearTimeout(stageTimer)
      diagnose('exit', { exitCode, signal })
      drainTimer = setTimeout(() => {
        if (closeObserved) return
        forcedStdioClose = true
        lifecycleError ??= `Runner exited but owned stdio did not close within ${drainMs}ms.`
        diagnose('stdio-drain-timeout', { drainMs, exitCode, signal })
        child.stdout?.destroy()
        child.stderr?.destroy()
        closeTimer = setTimeout(() => { void terminate() }, 2_000)
      }, drainMs)
    })
    child.on('close', (code, closeSignal) => {
      closeObserved = true
      if (!exitObserved) { exitCode = code; signal = closeSignal; lifecycleError ??= 'Runner closed without an exit event.' }
      diagnose('close', { exitCode: code, signal: closeSignal })
      finish()
    })
  })
}

function parseArgs(args) {
  const options = {
    artifactDir: DEFAULT_ARTIFACT_DIR,
    summaryOutput: null,
    continueOnFailure: false,
    strict: false,
    backend: null,
    browser: null,
    url: null,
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
    } else if (arg === '--strict') {
      options.strict = true
    } else if (arg === '--backend') {
      options.backend = readArgValue(args, (index += 1), arg)
      if (!['auto', 'webgl', 'webgpu'].includes(options.backend)) throw new Error('Invalid --backend')
    } else if (arg === '--browser') {
      options.browser = readArgValue(args, (index += 1), arg)
    } else if (arg === '--url') {
      options.url = readArgValue(args, (index += 1), arg)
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
  --strict                  Fail on every blocked, failed, or missing scenario count.
  --backend <backend>       Request auto, webgl, or webgpu for all workflow steps.
  --browser <path>          Use a specific Chrome or Edge executable.
`)
}

if (resolve(process.argv[1] ?? '') === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : String(error))
    process.exitCode = 2
  })
}
