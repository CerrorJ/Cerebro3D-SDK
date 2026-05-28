#!/usr/bin/env node

import {
  createSummaryOutput,
  resolvePostFXHardeningRunOutcome,
} from './run-phase-g-postfx-hardening-browser-smoke.mjs'
import { createBrowserLaunchArgs } from './browser-smoke-utils.mjs'

const webgpuArgs = createBrowserLaunchArgs(
  {
    debugPort: 9337,
    backend: 'webgpu',
    headed: false,
  },
  'C:/tmp/cerebro3d-postfx-webgpu'
)

assertIncludes(
  webgpuArgs,
  '--enable-unsafe-webgpu',
  'Expected explicit WebGPU smoke launches to enable WebGPU.'
)
assertNotIncludes(
  webgpuArgs,
  '--disable-gpu',
  'Expected explicit WebGPU smoke launches not to disable GPU.'
)
assertIncludes(
  webgpuArgs,
  '--headless=new',
  'Expected headless WebGPU smoke launches to remain headless by default.'
)

const webglArgs = createBrowserLaunchArgs(
  {
    debugPort: 9338,
    backend: null,
    headed: false,
  },
  'C:/tmp/cerebro3d-postfx-webgl'
)

assertIncludes(
  webglArgs,
  '--disable-gpu',
  'Expected default smoke launches to preserve disabled GPU behavior.'
)
assertNotIncludes(
  webglArgs,
  '--enable-unsafe-webgpu',
  'Expected default smoke launches not to opt into unsafe WebGPU.'
)

const summary = createSummaryOutput({
  url: 'http://127.0.0.1:5173/?backend=webgpu',
  requestedBackend: 'webgpu',
  outputSchemaVersion: 1,
  bridgeVersion: 1,
  statusMessage: 'Completed the Phase G WebGPU PostFX hardening path',
  evaluation: {
    scenarioMatched: true,
    hardeningReady: true,
    expectedBlocked: false,
    status: 'passed',
    passed: 5,
    blocked: 0,
    failed: 0,
    total: 5,
    missingRequiredSteps: [],
    failedSteps: [],
    blockedSteps: [],
    observabilitySummary: {
      pipelineCount: 2,
      computePipelineCount: 1,
      renderPipelineCount: 1,
      createdPipelineCount: 2,
      reusedPipelineCount: 0,
      submittedCommandBufferCount: 2,
      gpuErrorCount: 0,
    },
  },
  ok: true,
  suggestedExitCode: 0,
  reasons: [],
})
const runOutcome = resolvePostFXHardeningRunOutcome({
  scenarioMatched: true,
  hardeningReady: true,
  expectedBlocked: false,
  missingRequiredSteps: [],
  failedSteps: [],
  blockedSteps: [],
})

assertEqual(summary.requestedBackend, 'webgpu', 'Expected summary to preserve requested backend.')
assertEqual(summary.hardeningReady, true, 'Expected summary to preserve hardening readiness.')
assertEqual(summary.ok, true, 'Expected summary to preserve ok flag.')
assertEqual(runOutcome.ok, true, 'Expected hardening-ready outcome to pass.')
assertEqual(runOutcome.suggestedExitCode, 0, 'Expected hardening-ready outcome to exit cleanly.')

console.log('Phase G PostFX hardening browser smoke selftest passed.')

function assertIncludes(values, expected, message) {
  if (!values.includes(expected)) {
    console.error(message)
    console.error(`Expected ${JSON.stringify(values)} to include ${expected}.`)
    process.exit(1)
  }
}

function assertNotIncludes(values, expected, message) {
  if (values.includes(expected)) {
    console.error(message)
    console.error(`Expected ${JSON.stringify(values)} not to include ${expected}.`)
    process.exit(1)
  }
}

function assertEqual(actual, expected, message) {
  if (actual !== expected) {
    console.error(message)
    console.error(`Expected: ${JSON.stringify(expected)}`)
    console.error(`Actual: ${JSON.stringify(actual)}`)
    process.exit(1)
  }
}
