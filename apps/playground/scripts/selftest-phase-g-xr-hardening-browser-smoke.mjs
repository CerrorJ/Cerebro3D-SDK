#!/usr/bin/env node

import {
  createSummaryOutput,
  resolveXRHardeningRunOutcome,
  resolveXRRealDevicePreflight,
} from './run-phase-g-xr-hardening-browser-smoke.mjs'

const readyPreflight = resolveXRRealDevicePreflight({
  secureContext: true,
  xrApiAvailable: true,
  providerBacked: true,
  runtimeKind: 'provider-smoke',
})

assertEqual(
  readyPreflight.readyToAttempt,
  true,
  'Expected secure WebXR API runtimes to be ready to attempt real-device smoke.'
)
assertEqual(
  readyPreflight.coverageStatus,
  'not-covered',
  'Expected provider-smoke runtime to keep real device coverage marked not-covered.'
)
assertIncludes(
  readyPreflight.uncoveredCoverage,
  'real-webxr-runtime-provider',
  'Expected provider-smoke preflight to flag missing real WebXR runtime provider coverage.'
)

const blockedPreflight = resolveXRRealDevicePreflight({
  secureContext: false,
  xrApiAvailable: false,
  providerBacked: false,
  runtimeKind: 'unknown',
})

assertEqual(
  blockedPreflight.readyToAttempt,
  false,
  'Expected insecure runtimes without WebXR API to block real-device preflight.'
)
assertIncludes(
  blockedPreflight.missingPreconditions,
  'secure-context',
  'Expected blocked preflight to report missing secure context.'
)
assertIncludes(
  blockedPreflight.missingPreconditions,
  'webxr-api',
  'Expected blocked preflight to report missing WebXR API.'
)

const strictOutcome = resolveXRHardeningRunOutcome(
  {
    scenarioMatched: true,
    hardeningReady: true,
    expectedBlocked: false,
    missingRequiredSteps: [],
    failedSteps: [],
    blockedSteps: [],
    realDevicePreflight: blockedPreflight,
  },
  { requireRealDevicePreflight: true }
)

assertEqual(
  strictOutcome.ok,
  false,
  'Expected strict real-device preflight gate to fail when preconditions are missing.'
)
assertIncludes(
  strictOutcome.reasons,
  'real-device-preflight-blocked',
  'Expected strict real-device preflight gate to report the gate reason.'
)

const summary = createSummaryOutput({
  url: 'http://127.0.0.1:5173',
  requestedBackend: null,
  requestedXRRuntime: 'provider-smoke',
  requestedUserActivation: 'evaluate',
  outputSchemaVersion: 1,
  bridgeVersion: 1,
  statusMessage: 'Completed the Phase G XR hardening path',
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
      secureContext: true,
      xrApiAvailable: true,
      providerBacked: true,
      runtimeKind: 'provider-smoke',
    },
    realDevicePreflight: readyPreflight,
  },
  ok: true,
  suggestedExitCode: 0,
  reasons: [],
})

assertEqual(
  summary.realDevicePreflight.readyToAttempt,
  true,
  'Expected compact summary to include real-device preflight readiness.'
)
assertEqual(
  summary.requestedXRRuntime,
  'provider-smoke',
  'Expected compact summary to preserve requested XR runtime mode.'
)
assertEqual(
  summary.requestedUserActivation,
  'evaluate',
  'Expected compact summary to preserve requested user activation mode.'
)
assertEqual(summary.ok, true, 'Expected compact summary to preserve ok flag.')

console.log('Phase G XR hardening browser smoke selftest passed.')

function assertIncludes(values, expected, message) {
  if (!values.includes(expected)) {
    console.error(message)
    console.error(`Expected ${JSON.stringify(values)} to include ${expected}.`)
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
