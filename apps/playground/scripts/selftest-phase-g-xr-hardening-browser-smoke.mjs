#!/usr/bin/env node

import {
  createSummaryOutput,
  resolveXRRealDeviceCoverageGate,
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
assertEqual(
  readyPreflight.sessionStartSignal,
  'provider-smoke-not-started',
  'Expected provider-smoke preflight without start detail to report provider-smoke-not-started.'
)
assertEqual(
  readyPreflight.deviceAvailability,
  'not-covered',
  'Expected provider-smoke preflight to keep device availability marked not-covered.'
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
assertEqual(
  blockedPreflight.blockingSignal,
  'preflight',
  'Expected blocked preflight to expose the preflight blocking signal.'
)

const userActivationPreflight = resolveXRRealDevicePreflight({
  secureContext: true,
  xrApiAvailable: true,
  providerBacked: true,
  runtimeKind: 'webxr-api',
  startDetail:
    'Failed to execute requestSession on XRSystem: The requested session requires user activation.',
  resolvedRuntimeBindingCount: 0,
})

assertEqual(
  userActivationPreflight.sessionStartSignal,
  'user-activation-blocked',
  'Expected WebXR requestSession user activation failures to be classified.'
)
assertEqual(
  userActivationPreflight.permissionGrant,
  'not-attempted',
  'Expected user activation failures to block before permission handling.'
)

const hitTestPreflight = resolveXRRealDevicePreflight({
  secureContext: true,
  xrApiAvailable: true,
  providerBacked: true,
  runtimeKind: 'webxr-api',
  startDetail:
    "Failed to execute requestHitTestSource on XRSession: Session does not support feature hit-test",
  resolvedRuntimeBindingCount: 0,
})

assertEqual(
  hitTestPreflight.sessionStartSignal,
  'session-created-before-feature-block',
  'Expected hit-test feature failures to show that session creation progressed.'
)
assertEqual(
  hitTestPreflight.permissionGrant,
  'granted',
  'Expected hit-test feature failures to happen after permission/session creation.'
)
assertIncludes(
  hitTestPreflight.uncoveredCoverage,
  'headset-device-availability',
  'Expected hit-test feature failures to keep headset availability not fully covered.'
)

const providerSmokeCoverageGate = resolveXRRealDeviceCoverageGate(readyPreflight, {
  xrRuntime: 'provider-smoke',
  userActivation: 'evaluate',
})

assertEqual(
  providerSmokeCoverageGate.passed,
  false,
  'Expected provider-smoke preflight to fail the real-device coverage gate.'
)
assertIncludes(
  providerSmokeCoverageGate.reasons,
  'real-webxr-runtime-required',
  'Expected provider-smoke coverage gate to require a real WebXR runtime.'
)
assertIncludes(
  providerSmokeCoverageGate.reasons,
  'click-user-activation-required',
  'Expected provider-smoke coverage gate to require click user activation.'
)

const hitTestCoverageGate = resolveXRRealDeviceCoverageGate(hitTestPreflight, {
  xrRuntime: 'webxr',
  userActivation: 'click',
})

assertEqual(
  hitTestCoverageGate.passed,
  false,
  'Expected hit-test feature failures to fail the real-device coverage gate.'
)
assertIncludes(
  hitTestCoverageGate.reasons,
  'blocking-signal:hit-test-feature',
  'Expected hit-test coverage gate to preserve the blocking signal.'
)
assertIncludes(
  hitTestCoverageGate.reasons,
  'device-render-loop',
  'Expected hit-test coverage gate to require device render-loop coverage.'
)

const coveredPreflight = resolveXRRealDevicePreflight({
  secureContext: true,
  xrApiAvailable: true,
  providerBacked: true,
  runtimeKind: 'webxr-api',
  startDetail: 'Provider reported started start result for start 1.',
  resolvedRuntimeBindingCount: 2,
  renderFrameCount: 1,
  renderedViewCount: 2,
})

for (const renderedViewCount of [undefined, 0, 1]) {
  const probeOnly = resolveXRRealDevicePreflight({
    secureContext: true, xrApiAvailable: true, providerBacked: true,
    runtimeKind: 'webxr-api', startDetail: 'Provider reported started start result for start 1.',
    resolvedRuntimeBindingCount: 2, renderLoopProbeCount: 1, renderFrameCount: 1, renderedViewCount,
  })
  assertEqual(probeOnly.coverageStatus, 'not-covered', 'A probe or mono frame must not certify stereo SDK scene coverage.')
}

assertEqual(
  coveredPreflight.coverageStatus,
  'covered',
  'Expected a started WebXR session with a render frame to cover real-device smoke.'
)
assertEqual(
  coveredPreflight.renderLoop,
  'covered',
  'Expected render frame metrics to mark device render-loop coverage.'
)

const coveredCoverageGate = resolveXRRealDeviceCoverageGate(coveredPreflight, {
  xrRuntime: 'webxr',
  userActivation: 'click',
})

assertEqual(
  coveredCoverageGate.passed,
  true,
  'Expected WebXR click activation with device render-loop coverage to pass the real-device coverage gate.'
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
