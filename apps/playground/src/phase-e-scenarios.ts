import {
  CerebroError,
  type CerebroEngine,
  type ComputeProviderDispatchMetricsSnapshot,
  type WebGPUPostFXProviderApplyMetricsSnapshot,
} from '@cerebro3d/core'
import {
  PHASE_E_DOGFOOD_IDS,
  preparePhaseEDogfoodPhysicsBody,
  preparePhaseGPhysicsContactPair,
  preparePhaseEDogfoodTSLGraph,
} from './phase-e-dogfood'

export interface PhaseEScenarioStepResult {
  id: string
  label: string
  outcome: 'passed' | 'blocked' | 'failed'
  detail: string
  expectation: string
}

export interface PhaseEScenarioSummary {
  tone: 'passed' | 'blocked' | 'failed'
  title: string
  detail: string
}

export interface PhaseEScenarioOutcomeCounts {
  passed: number
  blocked: number
  failed: number
  total: number
}

export interface PhaseEScenarioRunResult {
  label: string
  expectation: string
  summary: PhaseEScenarioSummary
  statusMessage: string
  steps: PhaseEScenarioStepResult[]
  counts: PhaseEScenarioOutcomeCounts
}

export interface PhaseEScenarioRunRecord {
  scenarioId: PhaseEScenarioId
  scenarioTitle: string
  label: string
  expectation: string
  summary: PhaseEScenarioSummary
  statusMessage: string
  counts: PhaseEScenarioOutcomeCounts
  timestamp: number
  steps: Array<{
    label: string
    outcome: PhaseEScenarioStepResult['outcome']
    detail: string
    expectation: string
  }>
}

export interface PhaseEScenarioReportSnapshot {
  generatedAt: number
  currentScenario: PhaseEScenarioRunRecord | null
  recentHistory: PhaseEScenarioRunRecord[]
}

export interface PhaseEScenarioDefinition {
  id: PhaseEScenarioId
  title: string
  buttonLabel: string
  description: string
  recommended?: boolean
}

export type PhaseEScenarioId =
  | 'phase-e-suite'
  | 'provider-smoke-suite'
  | 'phase-g-xr-hardening'
  | 'phase-g-postfx-hardening'
  | 'phase-g-tsl-hardening'
  | 'phase-g-compute-hardening'
  | 'phase-g-physics-hardening'
  | 'unsupported-sweep'
  | 'selection-lifecycle-sweep'
  | 'repeatability-sweep'

interface PhaseEScenarioAccumulator {
  label: string
  expectation: string
  steps: PhaseEScenarioStepResult[]
}

interface PhaseEScenarioRegistration extends PhaseEScenarioDefinition {
  runningLabel: string
  runningExpectation: string
  run: (engine: CerebroEngine) => Promise<PhaseEScenarioRunResult>
}

const PHASE_E_EXPECTED_BLOCKED_TOKENS = [
  'requires an active',
  'disabled by',
  'requires webgpu backend',
  'requires an available xr runtime',
  'webxrruntimeprovider requires',
  'cannot start webxr sessions',
  'webxr api',
  'user activation',
  'does not support feature',
  'hit-test',
  'unsupported',
  'not supported',
  'not available',
  'missing',
]

const resolveScenarioErrorMessage = (error: unknown): string => {
  if (error instanceof CerebroError) {
    const causeMessage = resolveScenarioErrorCauseMessage(error.payload.cause)

    return causeMessage ? `${error.message}: ${causeMessage}` : error.message
  }

  return error instanceof Error ? error.message : 'Unexpected Error'
}

const resolveScenarioErrorCauseMessage = (cause: unknown): string | null => {
  if (cause instanceof Error) {
    return cause.message
  }

  if (typeof cause === 'string') {
    return cause
  }

  return null
}

const isExpectedPhaseEBlockedMessage = (message: string): boolean => {
  const normalized = message.toLowerCase()

  return PHASE_E_EXPECTED_BLOCKED_TOKENS.some((token) =>
    normalized.includes(token)
  )
}

const resolvePhaseEScenarioOutcome = (
  message: string
): PhaseEScenarioStepResult['outcome'] =>
  isExpectedPhaseEBlockedMessage(message) ? 'blocked' : 'failed'

const createScenarioAccumulator = (
  label: string,
  expectation: string
): PhaseEScenarioAccumulator => ({
  label,
  expectation,
  steps: [],
})

const pushScenarioStep = (
  scenario: PhaseEScenarioAccumulator,
  label: string,
  outcome: PhaseEScenarioStepResult['outcome'],
  detail: string,
  expectation: string
) => {
  scenario.steps.push({
    id: `${Date.now()}-${scenario.steps.length}-${label}`,
    label,
    outcome,
    detail,
    expectation,
  })
}

const buildScenarioResult = (
  scenario: PhaseEScenarioAccumulator,
  completedLabel: string,
  completedStatusMessage: string
): PhaseEScenarioRunResult => {
  const passedCount = scenario.steps.filter(
    (step) => step.outcome === 'passed'
  ).length
  const blockedCount = scenario.steps.filter(
    (step) => step.outcome === 'blocked'
  ).length
  const failedCount = scenario.steps.filter(
    (step) => step.outcome === 'failed'
  ).length
  const counts: PhaseEScenarioOutcomeCounts = {
    passed: passedCount,
    blocked: blockedCount,
    failed: failedCount,
    total: scenario.steps.length,
  }

  if (failedCount > 0) {
    return {
      label: `${completedLabel} failed`,
      expectation: scenario.expectation,
      summary: {
        tone: 'failed',
        title: 'Unexpected failures need follow-up',
        detail: `${failedCount} failed / ${blockedCount} blocked / ${passedCount} passed. This runtime did not stay within the expected supported-or-blocked contract.`,
      },
      statusMessage: `${completedStatusMessage} with unexpected failures`,
      steps: scenario.steps,
      counts,
    }
  }

  if (blockedCount > 0) {
    return {
      label: `${completedLabel} with expected blocked paths`,
      expectation: scenario.expectation,
      summary: {
        tone: 'blocked',
        title: 'Blocked paths match the current runtime limits',
        detail: `${blockedCount} blocked / ${passedCount} passed. This is acceptable when backend support, API availability, or feature gates do not satisfy the scenario preconditions.`,
      },
      statusMessage: `${completedStatusMessage} with expected blocked paths`,
      steps: scenario.steps,
      counts,
    }
  }

  return {
    label: `${completedLabel} completed`,
    expectation: scenario.expectation,
    summary: {
      tone: 'passed',
      title: 'All scenario steps completed on this runtime',
      detail: `${passedCount} passed / ${blockedCount} blocked / ${failedCount} failed. The current runtime satisfied all scenario preconditions.`,
    },
    statusMessage: completedStatusMessage,
    steps: scenario.steps,
    counts,
  }
}

const buildSelectionRequiredScenarioResult = (
  scenario: PhaseEScenarioAccumulator
): PhaseEScenarioRunResult => ({
  label: 'selection sweep blocked',
  expectation: scenario.expectation,
  summary: {
    tone: 'blocked',
    title: 'Selection is required before this sweep can run',
    detail:
      'No object is currently selected, so the lifecycle path cannot be exercised yet. This is an expected precondition block.',
  },
  statusMessage: 'Select an object before running the Phase E selection sweep',
  steps: scenario.steps,
  counts: {
    passed: 0,
    blocked: scenario.steps.length,
    failed: 0,
    total: scenario.steps.length,
  },
})

const prefixScenarioSteps = (
  prefix: string,
  steps: PhaseEScenarioStepResult[]
): PhaseEScenarioStepResult[] =>
  steps.map((step, index) => ({
    ...step,
    id: `${prefix}-${index}-${step.id}`,
    label: `${prefix} / ${step.label}`,
  }))

export async function runPhaseEUnsupportedSweepScenario(
  engine: CerebroEngine
): Promise<PhaseEScenarioRunResult> {
  const scenario = createScenarioAccumulator(
    'unsupported sweep running',
    'Blocked results are expected on WebGL, on missing WebXR APIs, or when feature gates disable a capability. Only unexpected failures require investigation.'
  )

  try {
    await engine.compute.runTask(PHASE_E_DOGFOOD_IDS.computeTask)
    pushScenarioStep(
      scenario,
      'Compute runtime task',
      'passed',
      'Compute sample task ran successfully.',
      'Expected when the active backend and feature configuration both allow compute runtime execution.'
    )
  } catch (error) {
    const message = resolveScenarioErrorMessage(error)
    pushScenarioStep(
      scenario,
      'Compute runtime task',
      resolvePhaseEScenarioOutcome(message),
      message,
      'A blocked result is acceptable on non-WebGPU runtimes or when compute is disabled by configuration.'
    )
  }

  try {
    await engine.webgpuPostfx.enableEffect(PHASE_E_DOGFOOD_IDS.webgpuEffect)
    pushScenarioStep(
      scenario,
      'WebGPU PostFX effect',
      'passed',
      'Sample post-FX effect enabled successfully.',
      'Expected when WebGPU PostFX support is native and the post-processing bridge remains available.'
    )
    await engine.webgpuPostfx.disableEffect(PHASE_E_DOGFOOD_IDS.webgpuEffect)
  } catch (error) {
    const message = resolveScenarioErrorMessage(error)
    pushScenarioStep(
      scenario,
      'WebGPU PostFX effect',
      resolvePhaseEScenarioOutcome(message),
      message,
      'A blocked result is acceptable when WebGPU PostFX support is unavailable or disabled by feature configuration.'
    )
  }

  try {
    await engine.xr.startSession(PHASE_E_DOGFOOD_IDS.xrSession)
    pushScenarioStep(
      scenario,
      'XR session',
      'passed',
      'Sample XR session started successfully.',
      'Expected when the runtime exposes WebXR and the XR feature gate keeps the capability enabled.'
    )
    await engine.xr.stopSession(PHASE_E_DOGFOOD_IDS.xrSession)
  } catch (error) {
    const message = resolveScenarioErrorMessage(error)
    pushScenarioStep(
      scenario,
      'XR session',
      resolvePhaseEScenarioOutcome(message),
      message,
      'A blocked result is acceptable on runtimes without WebXR support, without the required API surface, or with XR disabled by configuration.'
    )
  }

  return buildScenarioResult(
    scenario,
    'unsupported sweep',
    'Completed Phase E unsupported sweep'
  )
}

export async function runPhaseESelectionSweepScenario(
  engine: CerebroEngine
): Promise<PhaseEScenarioRunResult> {
  const scenario = createScenarioAccumulator(
    'selection sweep running',
    'This flow requires a current selection. TSL and Physics may still report blocked when support or lifecycle preconditions are not satisfied; that is an expected result, not a regression by itself.'
  )
  const selection = engine.selection.current

  if (!selection) {
    pushScenarioStep(
      scenario,
      'Selection precondition',
      'blocked',
      'Select an object before running the selection lifecycle sweep.',
      'This scenario is selection-driven, so a missing selection is an expected blocked precondition.'
    )

    return {
      ...buildSelectionRequiredScenarioResult(scenario),
    }
  }

  const preparedGraph = await preparePhaseEDogfoodTSLGraph(engine, selection)

  if (!preparedGraph) {
    pushScenarioStep(
      scenario,
      'TSL graph preparation',
      'blocked',
      'Unable to prepare the sample TSL graph from the current selection.',
      'Preparation should only block when the current selection cannot provide the runtime binding prerequisites for the sample graph.'
    )
  } else {
    try {
      await engine.tsl.activateGraph(PHASE_E_DOGFOOD_IDS.tslGraph)
      pushScenarioStep(
        scenario,
        'TSL activation',
        'passed',
        `Activated sample graph on ${selection.name ?? selection.objectId}.`,
        'Expected when the selected object can satisfy TSL material and runtime binding ownership.'
      )
    } catch (error) {
      const message = resolveScenarioErrorMessage(error)
      pushScenarioStep(
        scenario,
        'TSL activation',
        resolvePhaseEScenarioOutcome(message),
        message,
        'A blocked result is acceptable when TSL support is unavailable or when the selection cannot satisfy activation preconditions.'
      )
    }
  }

  const preparedBody = preparePhaseEDogfoodPhysicsBody(engine, selection)

  if (!preparedBody.ok) {
    pushScenarioStep(
      scenario,
      'Physics body preparation',
      'blocked',
      preparedBody.reason ?? 'Unable to prepare the sample physics body.',
      'Preparation should only block when the world is already active or when there is no valid selection to bind.'
    )
  } else {
    try {
      await engine.physics.startWorld(PHASE_E_DOGFOOD_IDS.physicsWorld)
      pushScenarioStep(
        scenario,
        'Physics world start',
        'passed',
        `Started sample world for ${selection.name ?? selection.objectId}.`,
        'Expected when the current selection can be coordinated into the sample world and the physics feature remains enabled.'
      )

      await engine.physics.stepWorld(PHASE_E_DOGFOOD_IDS.physicsWorld, 1 / 60)
      pushScenarioStep(
        scenario,
        'Physics world step',
        'passed',
        'Stepped the sample physics world once.',
        'Expected immediately after a successful world start; this verifies the world/body runtime step path.'
      )

      await engine.physics.stopWorld(PHASE_E_DOGFOOD_IDS.physicsWorld)
      pushScenarioStep(
        scenario,
        'Physics world stop',
        'passed',
        'Stopped the sample physics world cleanly.',
        'Expected after a successful step; shutdown should remain symmetrical and release runtime coordination cleanly.'
      )
    } catch (error) {
      const message = resolveScenarioErrorMessage(error)
      pushScenarioStep(
        scenario,
        'Physics lifecycle',
        resolvePhaseEScenarioOutcome(message),
        message,
        'A blocked result is acceptable when physics is disabled or the runtime cannot satisfy world startup preconditions.'
      )
    }
  }

  try {
    const deactivated = await engine.tsl.deactivateGraph(PHASE_E_DOGFOOD_IDS.tslGraph)
    pushScenarioStep(
      scenario,
      'TSL deactivation',
      deactivated ? 'passed' : 'blocked',
      deactivated
        ? 'Deactivated the sample TSL graph cleanly.'
        : 'Sample TSL graph was already idle.',
      deactivated
        ? 'Expected after a successful activation attempt; teardown should remain symmetrical.'
        : 'An idle graph is acceptable when activation never succeeded or the graph had already been deactivated.'
    )
  } catch (error) {
    pushScenarioStep(
      scenario,
      'TSL deactivation',
      'failed',
      resolveScenarioErrorMessage(error),
      'Unexpected: teardown should not surface an unclassified failure once the dogfood graph has been registered.'
    )
  }

  return buildScenarioResult(
    scenario,
    'selection sweep',
    'Completed Phase E selection lifecycle sweep'
  )
}

export async function runPhaseERepeatabilitySweepScenario(
  engine: CerebroEngine
): Promise<PhaseEScenarioRunResult> {
  const scenario = createScenarioAccumulator(
    'repeatability sweep running',
    'This flow verifies that Phase E sample coordination can be entered, cleaned up, and entered again. Blocked is acceptable when selection or support preconditions are not satisfied; unexpected failures indicate cleanup asymmetry or re-entry regressions.'
  )
  const selection = engine.selection.current

  if (!selection) {
    pushScenarioStep(
      scenario,
      'Selection precondition',
      'blocked',
      'Select an object before running the repeatability sweep.',
      'This scenario is selection-driven, so a missing selection is an expected blocked precondition.'
    )

    return {
      ...buildSelectionRequiredScenarioResult(scenario),
      label: 'repeatability sweep blocked',
      statusMessage: 'Select an object before running the Phase E repeatability sweep',
    }
  }

  const preparedGraph = await preparePhaseEDogfoodTSLGraph(engine, selection)

  if (!preparedGraph) {
    pushScenarioStep(
      scenario,
      'TSL graph preparation',
      'blocked',
      'Unable to prepare the sample TSL graph from the current selection.',
      'Preparation should only block when the current selection cannot provide the runtime binding prerequisites for the sample graph.'
    )
  } else {
    try {
      await engine.tsl.activateGraph(PHASE_E_DOGFOOD_IDS.tslGraph)
      pushScenarioStep(
        scenario,
        'TSL first activation',
        'passed',
        `Activated sample graph on ${selection.name ?? selection.objectId}.`,
        'Expected when the selected object can satisfy TSL activation preconditions on the first pass.'
      )
    } catch (error) {
      const message = resolveScenarioErrorMessage(error)
      pushScenarioStep(
        scenario,
        'TSL first activation',
        resolvePhaseEScenarioOutcome(message),
        message,
        'A blocked result is acceptable when TSL support is unavailable or the selection cannot satisfy activation preconditions.'
      )
    }

    try {
      const deactivated = await engine.tsl.deactivateGraph(PHASE_E_DOGFOOD_IDS.tslGraph)
      pushScenarioStep(
        scenario,
        'TSL first cleanup',
        deactivated ? 'passed' : 'blocked',
        deactivated
          ? 'Cleaned up the sample TSL graph after the first activation.'
          : 'Sample TSL graph was already idle before the repeatability check.',
        deactivated
          ? 'Expected after a successful first activation; cleanup should release graph coordination symmetrically.'
          : 'An idle graph is acceptable when the first activation never completed.'
      )
    } catch (error) {
      pushScenarioStep(
        scenario,
        'TSL first cleanup',
        'failed',
        resolveScenarioErrorMessage(error),
        'Unexpected: cleanup should not fail before the second entry attempt.'
      )
    }

    try {
      await engine.tsl.activateGraph(PHASE_E_DOGFOOD_IDS.tslGraph)
      pushScenarioStep(
        scenario,
        'TSL second activation',
        'passed',
        `Re-activated sample graph on ${selection.name ?? selection.objectId}.`,
        'Expected when the first cleanup released graph ownership correctly and the path remains re-enterable.'
      )
    } catch (error) {
      const message = resolveScenarioErrorMessage(error)
      pushScenarioStep(
        scenario,
        'TSL second activation',
        resolvePhaseEScenarioOutcome(message),
        message,
        'A blocked result is acceptable when TSL remains unsupported, but an unexpected failure may indicate cleanup asymmetry.'
      )
    }
  }

  const preparedBody = preparePhaseEDogfoodPhysicsBody(engine, selection)

  if (!preparedBody.ok) {
    pushScenarioStep(
      scenario,
      'Physics body preparation',
      'blocked',
      preparedBody.reason ?? 'Unable to prepare the sample physics body.',
      'Preparation should only block when the world is already active or when there is no valid selection to bind.'
    )
  } else {
    try {
      await engine.physics.startWorld(PHASE_E_DOGFOOD_IDS.physicsWorld)
      pushScenarioStep(
        scenario,
        'Physics first start',
        'passed',
        `Started sample world for ${selection.name ?? selection.objectId}.`,
        'Expected when the selection can be coordinated into the sample world on the first pass.'
      )

      await engine.physics.stopWorld(PHASE_E_DOGFOOD_IDS.physicsWorld)
      pushScenarioStep(
        scenario,
        'Physics first cleanup',
        'passed',
        'Stopped the sample physics world after the first start.',
        'Expected when the world can cleanly release body coordination before a second entry attempt.'
      )

      await engine.physics.startWorld(PHASE_E_DOGFOOD_IDS.physicsWorld)
      pushScenarioStep(
        scenario,
        'Physics second start',
        'passed',
        'Started the sample physics world again after cleanup.',
        'Expected when the first cleanup released world/body coordination correctly and the path remains re-enterable.'
      )

      await engine.physics.stepWorld(PHASE_E_DOGFOOD_IDS.physicsWorld, 1 / 60)
      pushScenarioStep(
        scenario,
        'Physics second step',
        'passed',
        'Stepped the sample physics world after re-entry.',
        'Expected immediately after the second start; this confirms the second entry is fully usable, not merely startable.'
      )

      await engine.physics.stopWorld(PHASE_E_DOGFOOD_IDS.physicsWorld)
      pushScenarioStep(
        scenario,
        'Physics final cleanup',
        'passed',
        'Stopped the sample physics world cleanly after the second pass.',
        'Expected after the second step; cleanup should remain symmetrical across repeated entries.'
      )
    } catch (error) {
      const message = resolveScenarioErrorMessage(error)
      pushScenarioStep(
        scenario,
        'Physics repeatability',
        resolvePhaseEScenarioOutcome(message),
        message,
        'A blocked result is acceptable when physics is disabled or unsupported, but an unexpected failure may indicate cleanup or re-entry regressions.'
      )
    }
  }

  try {
    const deactivated = await engine.tsl.deactivateGraph(PHASE_E_DOGFOOD_IDS.tslGraph)
    pushScenarioStep(
      scenario,
      'TSL final cleanup',
      deactivated ? 'passed' : 'blocked',
      deactivated
        ? 'Deactivated the sample TSL graph cleanly after the second pass.'
        : 'Sample TSL graph was already idle during the final cleanup.',
      deactivated
        ? 'Expected after the second activation; cleanup should remain symmetrical across repeated entries.'
        : 'An idle graph is acceptable when the second activation never completed.'
    )
  } catch (error) {
    pushScenarioStep(
      scenario,
      'TSL final cleanup',
      'failed',
      resolveScenarioErrorMessage(error),
      'Unexpected: final cleanup should not surface an unclassified failure after the repeatability check.'
    )
  }

  return buildScenarioResult(
    scenario,
    'repeatability sweep',
    'Completed Phase E repeatability sweep'
  )
}

export async function runPhaseERecommendedSuiteScenario(
  engine: CerebroEngine
): Promise<PhaseEScenarioRunResult> {
  const scenario = createScenarioAccumulator(
    'phase e recommended suite running',
    'This suite runs the recommended Phase E dogfood order: unsupported path probing, selection lifecycle validation, and repeatability verification. Expected blocked results remain acceptable when runtime preconditions are missing; unexpected failures indicate contract regressions that deserve follow-up.'
  )

  const unsupportedSweep = await runPhaseEUnsupportedSweepScenario(engine)
  scenario.steps.push(
    ...prefixScenarioSteps('Unsupported Sweep', unsupportedSweep.steps)
  )
  pushScenarioStep(
    scenario,
    'Unsupported Sweep summary',
    unsupportedSweep.summary.tone === 'passed'
      ? 'passed'
      : unsupportedSweep.summary.tone === 'blocked'
        ? 'blocked'
        : 'failed',
    unsupportedSweep.summary.detail,
    'This summary condenses the current runtime support probe for Compute, WebGPU PostFX, and XR.'
  )

  const selectionSweep = await runPhaseESelectionSweepScenario(engine)
  scenario.steps.push(
    ...prefixScenarioSteps('Selection Lifecycle Sweep', selectionSweep.steps)
  )
  pushScenarioStep(
    scenario,
    'Selection Lifecycle Sweep summary',
    selectionSweep.summary.tone === 'passed'
      ? 'passed'
      : selectionSweep.summary.tone === 'blocked'
        ? 'blocked'
        : 'failed',
    selectionSweep.summary.detail,
    'This summary condenses whether the current selection can drive the TSL and Physics lifecycle path cleanly.'
  )

  const repeatabilitySweep = await runPhaseERepeatabilitySweepScenario(engine)
  scenario.steps.push(
    ...prefixScenarioSteps('Repeatability Sweep', repeatabilitySweep.steps)
  )
  pushScenarioStep(
    scenario,
    'Repeatability Sweep summary',
    repeatabilitySweep.summary.tone === 'passed'
      ? 'passed'
      : repeatabilitySweep.summary.tone === 'blocked'
        ? 'blocked'
        : 'failed',
    repeatabilitySweep.summary.detail,
    'This summary condenses whether cleanup released enough coordination to re-enter the same runtime path safely.'
  )

  return buildScenarioResult(
    scenario,
    'phase e recommended suite',
    'Completed the Phase E recommended suite'
  )
}

export async function runPhaseFProviderSmokeScenario(
  engine: CerebroEngine
): Promise<PhaseEScenarioRunResult> {
  const scenario = createScenarioAccumulator(
    'phase f provider smoke running',
    'This smoke path exercises the provider-backed samples for Compute, TSL, WebGPU PostFX, XR, and Physics. Blocked remains acceptable when the current browser, backend, or selection cannot satisfy a provider precondition; unexpected failures need follow-up.'
  )

  const computeTask = engine.compute.state.tasks.find(
    (task) => task.id === PHASE_E_DOGFOOD_IDS.computeTask
  )
  pushScenarioStep(
    scenario,
    'Compute provider attachment',
    computeTask?.providerAttached ? 'passed' : 'failed',
    computeTask?.providerAttached
      ? 'Compute sample task is registered with a provider adapter.'
      : 'Compute sample task is missing its provider adapter.',
    'The Phase F smoke path expects the compute task to expose providerAttached=true before dispatch.'
  )

  try {
    await engine.compute.runTask(PHASE_E_DOGFOOD_IDS.computeTask)
    const dispatchedTask = engine.compute.state.tasks.find(
      (task) => task.id === PHASE_E_DOGFOOD_IDS.computeTask
    )
    pushScenarioStep(
      scenario,
      'Compute provider dispatch',
      'passed',
      'Compute sample task dispatched through the provider path.',
      'Expected when the active backend supports compute and the provider runtime can create resources/views.'
    )
    pushScenarioStep(
      scenario,
      'Compute provider dispatch result',
      dispatchedTask?.lastDispatchResult ? 'passed' : 'blocked',
      dispatchedTask?.lastDispatchResult
        ? `Provider reported ${dispatchedTask.lastDispatchResult.status} dispatch result for attempt ${dispatchedTask.lastDispatchResult.attempt}.`
        : 'Compute provider dispatch completed without a provider dispatch result snapshot.',
      'Expected from Phase F compute providers; blocked remains acceptable for older provider adapters that dispatch successfully without returning observability metadata.'
    )
  } catch (error) {
    const message = resolveScenarioErrorMessage(error)
    pushScenarioStep(
      scenario,
      'Compute provider dispatch',
      resolvePhaseEScenarioOutcome(message),
      message,
      'A blocked result is acceptable on non-WebGPU runtimes or when compute provider prerequisites are unavailable.'
    )
  }

  const selection = engine.selection.current

  if (!selection) {
    pushScenarioStep(
      scenario,
      'TSL provider selection precondition',
      'blocked',
      'Select an object before running the TSL provider smoke path.',
      'TSL provider smoke is object-bound, so missing selection is an expected blocked precondition.'
    )
  } else {
    const preparedGraph = await preparePhaseEDogfoodTSLGraph(engine, selection)
    const graph = engine.tsl.state.graphs.find(
      (entry) => entry.id === PHASE_E_DOGFOOD_IDS.tslGraph
    )

    pushScenarioStep(
      scenario,
      'TSL provider attachment',
      preparedGraph && graph?.providerAttached ? 'passed' : 'failed',
      preparedGraph && graph?.providerAttached
        ? 'TSL sample graph is registered with a provider adapter.'
        : 'TSL sample graph could not be prepared with a provider adapter.',
      'The Phase F smoke path expects the prepared TSL graph to expose providerAttached=true before activation.'
    )

    if (preparedGraph) {
      try {
        await engine.tsl.activateGraph(PHASE_E_DOGFOOD_IDS.tslGraph)
        const activatedGraph = engine.tsl.state.graphs.find(
          (entry) => entry.id === PHASE_E_DOGFOOD_IDS.tslGraph
        )
        pushScenarioStep(
          scenario,
          'TSL provider activation',
          'passed',
          `Activated provider-backed TSL graph on ${selection.name ?? selection.objectId}.`,
          'Expected when the selected object can satisfy material and runtime binding ownership.'
        )
        pushScenarioStep(
          scenario,
          'TSL provider activation result',
          activatedGraph?.lastActivationResult ? 'passed' : 'blocked',
          activatedGraph?.lastActivationResult
            ? `Provider reported ${activatedGraph.lastActivationResult.status} activation result for activation ${activatedGraph.lastActivationResult.activation} with ${activatedGraph.lastActivationResult.metrics.graphNodeCount ?? activatedGraph.graphNodeCount} graph nodes.`
            : 'TSL provider activation completed without a provider activation result snapshot.',
          'Expected from Phase F TSL providers; blocked remains acceptable for older provider adapters that activate successfully without returning observability metadata.'
        )
      } catch (error) {
        const message = resolveScenarioErrorMessage(error)
        pushScenarioStep(
          scenario,
          'TSL provider activation',
          resolvePhaseEScenarioOutcome(message),
          message,
          'A blocked result is acceptable when TSL is unsupported or the selected object cannot satisfy provider prerequisites.'
        )
      }

      try {
        const deactivated = await engine.tsl.deactivateGraph(PHASE_E_DOGFOOD_IDS.tslGraph)
        pushScenarioStep(
          scenario,
          'TSL provider cleanup',
          deactivated ? 'passed' : 'blocked',
          deactivated
            ? 'Deactivated provider-backed TSL graph cleanly.'
            : 'Provider-backed TSL graph was already idle.',
          'Cleanup should release provider graph runtime and manager-owned coordination.'
        )
      } catch (error) {
        pushScenarioStep(
          scenario,
          'TSL provider cleanup',
          'failed',
          resolveScenarioErrorMessage(error),
          'Unexpected: provider cleanup should not surface an unclassified failure.'
        )
      }
    }
  }

  const postfxEffect = engine.webgpuPostfx.state.effects.find(
    (effect) => effect.id === PHASE_E_DOGFOOD_IDS.webgpuEffect
  )
  pushScenarioStep(
    scenario,
    'WebGPU PostFX provider attachment',
    postfxEffect?.providerAttached ? 'passed' : 'failed',
    postfxEffect?.providerAttached
      ? 'WebGPU PostFX sample effect is registered with a provider adapter.'
      : 'WebGPU PostFX sample effect is missing its provider adapter.',
    'The Phase F smoke path expects the post-FX effect to expose providerAttached=true before enable.'
  )

  try {
    await engine.webgpuPostfx.enableEffect(PHASE_E_DOGFOOD_IDS.webgpuEffect)
    const enabledPostfxEffect = engine.webgpuPostfx.state.effects.find(
      (effect) => effect.id === PHASE_E_DOGFOOD_IDS.webgpuEffect
    )
    pushScenarioStep(
      scenario,
      'WebGPU PostFX provider enable',
      'passed',
      'Enabled provider-backed WebGPU PostFX effect.',
      'Expected when WebGPU PostFX support and post-processing coordination are available.'
    )
    pushScenarioStep(
      scenario,
      'WebGPU PostFX provider apply result',
      enabledPostfxEffect?.lastApplyResult ? 'passed' : 'blocked',
      enabledPostfxEffect?.lastApplyResult
        ? `Provider reported ${enabledPostfxEffect.lastApplyResult.status} apply result for enable ${enabledPostfxEffect.lastApplyResult.enableCount}.`
        : 'WebGPU PostFX provider enable completed without a provider apply result snapshot.',
      'Expected from Phase F WebGPU PostFX providers; blocked remains acceptable for older provider adapters that enable successfully without returning observability metadata.'
    )
    await engine.webgpuPostfx.disableEffect(PHASE_E_DOGFOOD_IDS.webgpuEffect)
    pushScenarioStep(
      scenario,
      'WebGPU PostFX provider cleanup',
      'passed',
      'Disabled provider-backed WebGPU PostFX effect cleanly.',
      'Cleanup should release provider pipeline runtime and post-processing bindings.'
    )
  } catch (error) {
    const message = resolveScenarioErrorMessage(error)
    pushScenarioStep(
      scenario,
      'WebGPU PostFX provider enable',
      resolvePhaseEScenarioOutcome(message),
      message,
      'A blocked result is acceptable when WebGPU PostFX support is unavailable on the current runtime.'
    )
  }

  const xrSession = engine.xr.state.sessions.find(
    (sessionEntry) => sessionEntry.id === PHASE_E_DOGFOOD_IDS.xrSession
  )
  pushScenarioStep(
    scenario,
    'XR provider attachment',
    xrSession?.providerAttached ? 'passed' : 'failed',
    xrSession?.providerAttached
      ? 'XR sample session is registered with a runtime provider adapter.'
      : 'XR sample session is missing its runtime provider adapter.',
    'The Phase F smoke path expects the XR session to expose providerAttached=true before start.'
  )

  try {
    await engine.xr.startSession(PHASE_E_DOGFOOD_IDS.xrSession)
    const startedXRSession = engine.xr.state.sessions.find(
      (sessionEntry) => sessionEntry.id === PHASE_E_DOGFOOD_IDS.xrSession
    )
    pushScenarioStep(
      scenario,
      'XR provider start',
      'passed',
      'Started provider-backed XR sample session.',
      'Expected when WebXR API availability and XR support both satisfy the sample session.'
    )
    pushScenarioStep(
      scenario,
      'XR provider start result',
      startedXRSession?.lastStartResult ? 'passed' : 'blocked',
      startedXRSession?.lastStartResult
        ? `Provider reported ${startedXRSession.lastStartResult.status} start result for start ${startedXRSession.lastStartResult.startCount}.`
        : 'XR provider start completed without a provider start result snapshot.',
      'Expected from Phase F XR providers; blocked remains acceptable for older provider adapters that start successfully without returning observability metadata.'
    )
    await engine.xr.stopSession(PHASE_E_DOGFOOD_IDS.xrSession)
    pushScenarioStep(
      scenario,
      'XR provider cleanup',
      'passed',
      'Stopped provider-backed XR sample session cleanly.',
      'Cleanup should release provider runtime bindings and end the provider session.'
    )
  } catch (error) {
    const message = resolveScenarioErrorMessage(error)
    pushScenarioStep(
      scenario,
      'XR provider start',
      resolvePhaseEScenarioOutcome(message),
      message,
      'A blocked result is acceptable when WebXR is unavailable, unsupported, or denied by browser/runtime preconditions.'
    )
  }

  const physicsBackend = engine.physics.state.backends.find(
    (backend) => backend.id === PHASE_E_DOGFOOD_IDS.physicsBackend
  )
  pushScenarioStep(
    scenario,
    'Physics provider attachment',
    physicsBackend?.providerAttached ? 'passed' : 'failed',
    physicsBackend?.providerAttached
      ? 'Physics sample backend is registered with a provider adapter.'
      : 'Physics sample backend is missing its provider adapter.',
    'The Phase F smoke path expects the physics backend to expose providerAttached=true before world start.'
  )

  const preparedBody = preparePhaseEDogfoodPhysicsBody(engine, selection)

  if (!preparedBody.ok) {
    pushScenarioStep(
      scenario,
      'Physics provider body preparation',
      'blocked',
      preparedBody.reason ?? 'Unable to prepare the provider-backed physics body.',
      'Physics provider smoke is object-bound, so missing selection or active world state can block preparation.'
    )
  } else {
    try {
      await engine.physics.startWorld(PHASE_E_DOGFOOD_IDS.physicsWorld)
      pushScenarioStep(
        scenario,
        'Physics provider start',
        'passed',
        'Started provider-backed physics world.',
        'Expected when the selected object can be coordinated into the Rapier-backed world.'
      )

      await engine.physics.stepWorld(PHASE_E_DOGFOOD_IDS.physicsWorld, 1 / 60)
      const physicsWorld = engine.physics.state.worlds.find(
        (world) => world.id === PHASE_E_DOGFOOD_IDS.physicsWorld
      )
      const physicsBodyStates = engine.physics.state.bodies.filter(
        (body) => body.worldId === PHASE_E_DOGFOOD_IDS.physicsWorld && body.providerState
      )
      pushScenarioStep(
        scenario,
        'Physics provider step',
        'passed',
        'Stepped provider-backed physics world once.',
        'Expected after provider world/body creation; this verifies the simulation write-back path.'
      )
      pushScenarioStep(
        scenario,
        'Physics provider contacts',
        physicsWorld && physicsWorld.recentContacts.length > 0 ? 'passed' : 'blocked',
        physicsWorld && physicsWorld.recentContacts.length > 0
          ? `Reported ${physicsWorld.recentContacts.length} provider contact event(s).`
          : 'No provider contact events were reported for the current selected body.',
        'A blocked result is acceptable when the current smoke scene contains only one selected physics body or no contact pair.'
      )
      pushScenarioStep(
        scenario,
        'Physics provider body state',
        physicsBodyStates.length > 0 ? 'passed' : 'blocked',
        physicsBodyStates.length > 0
          ? `Reported ${physicsBodyStates.length} provider body state snapshot(s).`
          : 'No provider body state snapshots were reported for the current selected body.',
        'A blocked result is acceptable when physics body preparation is skipped or no provider-backed body is active.'
      )
      pushScenarioStep(
        scenario,
        'Physics provider step metrics',
        physicsWorld?.recentStepMetrics ? 'passed' : 'blocked',
        physicsWorld?.recentStepMetrics
          ? `Reported provider step metrics for backend ${physicsWorld.recentStepMetrics.backendId}.`
          : 'No provider step metrics were reported for the current physics step.',
        'A blocked result is acceptable when physics body preparation is skipped or the provider does not expose profiling metrics.'
      )
      pushScenarioStep(
        scenario,
        'Physics provider debug lines',
        physicsWorld && physicsWorld.recentDebugLines.length > 0 ? 'passed' : 'blocked',
        physicsWorld && physicsWorld.recentDebugLines.length > 0
          ? `Reported ${physicsWorld.recentDebugLines.length} provider debug line(s).`
          : 'No provider debug lines were reported for the current selected body.',
        'A blocked result is acceptable when the current smoke scene cannot create a provider debug renderable body.'
      )

      await engine.physics.stopWorld(PHASE_E_DOGFOOD_IDS.physicsWorld)
      pushScenarioStep(
        scenario,
        'Physics provider cleanup',
        'passed',
        'Stopped provider-backed physics world cleanly.',
        'Cleanup should release provider body/world runtime and manager-owned coordination.'
      )
    } catch (error) {
      const message = resolveScenarioErrorMessage(error)
      pushScenarioStep(
        scenario,
        'Physics provider lifecycle',
        resolvePhaseEScenarioOutcome(message),
        message,
        'A blocked result is acceptable when physics support or selection preconditions cannot satisfy the provider-backed world.'
      )
    }
  }

  return buildScenarioResult(
    scenario,
    'phase f provider smoke',
    'Completed the Phase F provider smoke path'
  )
}

export async function runPhaseGComputeHardeningScenario(
  engine: CerebroEngine
): Promise<PhaseEScenarioRunResult> {
  const scenario = createScenarioAccumulator(
    'phase g compute hardening running',
    'This hardening path verifies that the compute provider can report a multi-dispatch result through the stable compute facade.'
  )
  const computeTask = engine.compute.state.tasks.find(
    (task) => task.id === PHASE_E_DOGFOOD_IDS.computeHardeningTask
  )

  pushScenarioStep(
    scenario,
    'Compute hardening task registration',
    computeTask?.providerAttached ? 'passed' : 'failed',
    computeTask?.providerAttached
      ? 'Compute hardening task is registered with a provider adapter.'
      : 'Compute hardening task is missing its provider adapter.',
    'The G2 hardening path expects a provider-backed compute task with multi-dispatch metadata.'
  )

  if (!computeTask?.providerAttached) {
    return buildScenarioResult(
      scenario,
      'phase g compute hardening',
      'Completed the Phase G compute hardening path'
    )
  }

  pushScenarioStep(
    scenario,
    'Compute hardening dispatch contract',
    computeTask.dispatches.length >= 2 ? 'passed' : 'failed',
    computeTask.dispatches.length >= 2
      ? `Compute hardening task declares ${computeTask.dispatches.length} dispatch passes.`
      : 'Compute hardening task does not declare enough dispatch passes.',
    'The G2 alpha path requires a visible multi-dispatch contract before runtime execution.'
  )

  try {
    await engine.compute.runTask(PHASE_E_DOGFOOD_IDS.computeHardeningTask)
    const dispatchedTask = engine.compute.state.tasks.find(
      (task) => task.id === PHASE_E_DOGFOOD_IDS.computeHardeningTask
    )
    const dispatchCount =
      dispatchedTask?.lastDispatchResult?.metrics.dispatchCount ?? 0
    const diagnosticsSummary = formatComputeDiagnosticsSummary(
      dispatchedTask?.lastDispatchResult?.metrics ?? null
    )

    pushScenarioStep(
      scenario,
      'Compute hardening multi-dispatch result',
      dispatchCount >= 2 ? 'passed' : 'failed',
      dispatchedTask?.lastDispatchResult
        ? `Provider reported ${dispatchCount} dispatch passes with ${dispatchedTask.lastDispatchResult.status} status.`
        : 'Compute hardening task completed without a provider dispatch result snapshot.',
      'The G2 hardening smoke expects provider result metrics to distinguish single-dispatch from multi-dispatch execution.'
    )
    pushScenarioStep(
      scenario,
      'Compute hardening diagnostics summary',
      dispatchedTask?.lastDispatchResult ? 'passed' : 'failed',
      diagnosticsSummary,
      'The G2 hardening smoke expects provider diagnostics metrics for reuse and GPU error scope observability.'
    )
  } catch (error) {
    const message = resolveScenarioErrorMessage(error)
    pushScenarioStep(
      scenario,
      'Compute hardening multi-dispatch result',
      resolvePhaseEScenarioOutcome(message),
      message,
      'A blocked result is acceptable on non-WebGPU runtimes or when compute prerequisites are unavailable; failed indicates a provider result regression.'
    )
    pushScenarioStep(
      scenario,
      'Compute hardening diagnostics summary',
      resolvePhaseEScenarioOutcome(message),
      'Provider diagnostics metrics are unavailable because the compute task did not dispatch on this runtime.',
      'The G2 hardening smoke still requires a diagnostics step so expected-blocked runtimes preserve the full automation contract.'
    )
  }

  return buildScenarioResult(
    scenario,
    'phase g compute hardening',
    'Completed the Phase G compute hardening path'
  )
}

function formatComputeDiagnosticsSummary(
  metrics: ComputeProviderDispatchMetricsSnapshot | null
): string {
  if (!metrics) {
    return 'No provider diagnostics metrics were reported.'
  }

  return [
    `createdPipelines=${metrics.createdPipelineCount ?? 0}`,
    `reusedPipelines=${metrics.reusedPipelineCount ?? 0}`,
    `createdBindGroupLayouts=${metrics.createdBindGroupLayoutCount ?? 0}`,
    `reusedBindGroupLayouts=${metrics.reusedBindGroupLayoutCount ?? 0}`,
    `createdBindGroups=${metrics.createdBindGroupCount ?? 0}`,
    `reusedBindGroups=${metrics.reusedBindGroupCount ?? 0}`,
    `gpuErrors=${metrics.gpuErrorCount ?? 0}`,
  ].join(', ')
}

export async function runPhaseGPostFXHardeningScenario(
  engine: CerebroEngine
): Promise<PhaseEScenarioRunResult> {
  const scenario = createScenarioAccumulator(
    'phase g postfx hardening running',
    'This hardening path verifies that a provider-backed WebGPU PostFX effect exposes multi-pass pipeline metrics through the stable facade.'
  )
  const postfxEffect = engine.webgpuPostfx.state.effects.find(
    (effect) => effect.id === PHASE_E_DOGFOOD_IDS.webgpuHardeningEffect
  )

  pushScenarioStep(
    scenario,
    'PostFX hardening provider attachment',
    postfxEffect?.providerAttached ? 'passed' : 'failed',
    postfxEffect?.providerAttached
      ? 'PostFX hardening effect is registered with a provider adapter.'
      : 'PostFX hardening effect is missing its provider adapter.',
    'The G4 hardening path expects a provider-backed effect before enable.'
  )

  if (!postfxEffect?.providerAttached) {
    return buildScenarioResult(
      scenario,
      'phase g postfx hardening',
      'Completed the Phase G WebGPU PostFX hardening path'
    )
  }

  const computePipelineCount = postfxEffect.boundPipelines.filter(
    (pipeline) => pipeline.pipelineKind === 'compute'
  ).length
  const renderPipelineCount = postfxEffect.boundPipelines.filter(
    (pipeline) => pipeline.pipelineKind === 'render'
  ).length
  const pipelineBindingCount = postfxEffect.boundPipelines.length

  pushScenarioStep(
    scenario,
    'PostFX hardening multi-pass contract',
    computePipelineCount >= 1 && renderPipelineCount >= 1 ? 'passed' : 'failed',
    computePipelineCount >= 1 && renderPipelineCount >= 1
      ? `PostFX hardening effect declares ${pipelineBindingCount} pipeline passes with compute=${computePipelineCount}, render=${renderPipelineCount}.`
      : 'PostFX hardening effect does not declare both compute and render pipeline passes.',
    'The G4 alpha path requires a visible multi-pass contract before runtime enable.'
  )

  try {
    await engine.webgpuPostfx.enableEffect(PHASE_E_DOGFOOD_IDS.webgpuHardeningEffect)
    const enabledEffect = engine.webgpuPostfx.state.effects.find(
      (effect) => effect.id === PHASE_E_DOGFOOD_IDS.webgpuHardeningEffect
    )
    const metrics = enabledEffect?.lastApplyResult?.metrics ?? null

    pushScenarioStep(
      scenario,
      'PostFX hardening apply result',
      enabledEffect?.lastApplyResult ? 'passed' : 'failed',
      enabledEffect?.lastApplyResult
        ? `Provider reported ${enabledEffect.lastApplyResult.status} apply result for enable ${enabledEffect.lastApplyResult.enableCount}.`
        : 'PostFX hardening effect completed without a provider apply result snapshot.',
      'The G4 hardening smoke expects provider apply result observability.'
    )
    pushScenarioStep(
      scenario,
      'PostFX hardening metrics summary',
      metrics &&
        (metrics.pipelineCount ?? 0) >= 2 &&
        (metrics.computePipelineCount ?? 0) >= 1 &&
        (metrics.renderPipelineCount ?? 0) >= 1
        ? 'passed'
        : 'failed',
      formatPostFXHardeningMetricsSummary(metrics),
      'The G4 hardening smoke expects metrics that distinguish compute pipeline, render pipeline, command buffer, and GPU error counts.'
    )

    await engine.webgpuPostfx.disableEffect(PHASE_E_DOGFOOD_IDS.webgpuHardeningEffect)
    pushScenarioStep(
      scenario,
      'PostFX hardening cleanup',
      'passed',
      'Disabled provider-backed PostFX hardening effect cleanly.',
      'Cleanup should release provider pipeline runtime and post-processing bindings.'
    )
  } catch (error) {
    const message = resolveScenarioErrorMessage(error)
    pushScenarioStep(
      scenario,
      'PostFX hardening apply result',
      resolvePhaseEScenarioOutcome(message),
      message,
      'A blocked result is acceptable on non-WebGPU runtimes or when PostFX prerequisites are unavailable; failed indicates a provider result regression.'
    )
    pushScenarioStep(
      scenario,
      'PostFX hardening metrics summary',
      resolvePhaseEScenarioOutcome(message),
      'Provider apply metrics are unavailable because the PostFX effect did not enable on this runtime.',
      'The G4 hardening smoke still requires a metrics step so expected-blocked runtimes preserve the full automation contract.'
    )
    pushScenarioStep(
      scenario,
      'PostFX hardening cleanup',
      resolvePhaseEScenarioOutcome(message),
      'Provider-backed PostFX hardening effect was not enabled, so cleanup had no runtime to release.',
      'Cleanup remains part of the G4 smoke contract even when enable is expected-blocked.'
    )
  }

  return buildScenarioResult(
    scenario,
    'phase g postfx hardening',
    'Completed the Phase G WebGPU PostFX hardening path'
  )
}

function formatPostFXHardeningMetricsSummary(
  metrics: WebGPUPostFXProviderApplyMetricsSnapshot | null
): string {
  if (!metrics) {
    return 'No provider apply metrics were reported.'
  }

  return [
    `pipelines=${metrics.pipelineCount ?? 0}`,
    `postProcessingBindings=${metrics.postProcessingBindingCount ?? 0}`,
    `computePipelines=${metrics.computePipelineCount ?? 0}`,
    `renderPipelines=${metrics.renderPipelineCount ?? 0}`,
    `createdPipelines=${metrics.createdPipelineCount ?? 0}`,
    `reusedPipelines=${metrics.reusedPipelineCount ?? 0}`,
    `commandBuffers=${metrics.submittedCommandBufferCount ?? 0}`,
    `gpuErrors=${metrics.gpuErrorCount ?? 0}`,
  ].join(', ')
}

export async function runPhaseGXRHardeningScenario(
  engine: CerebroEngine
): Promise<PhaseEScenarioRunResult> {
  const scenario = createScenarioAccumulator(
    'phase g xr hardening running',
    'This hardening path verifies that a provider-backed XR session exposes start result metrics and cleanup through the stable XR facade.'
  )
  const xrSession = engine.xr.state.sessions.find(
    (sessionEntry) => sessionEntry.id === PHASE_E_DOGFOOD_IDS.xrSession
  )

  pushScenarioStep(
    scenario,
    'XR hardening provider attachment',
    xrSession?.providerAttached ? 'passed' : 'failed',
    xrSession?.providerAttached
      ? 'XR hardening session is registered with a runtime provider adapter.'
      : 'XR hardening session is missing its runtime provider adapter.',
    'The G5 hardening path expects a provider-backed XR session before start.'
  )

  if (!xrSession?.providerAttached) {
    return buildScenarioResult(
      scenario,
      'phase g xr hardening',
      'Completed the Phase G XR hardening path'
    )
  }

  pushScenarioStep(
    scenario,
    'XR hardening binding contract',
    engine.xr.state.registeredCapabilityCount >= 2 &&
      engine.xr.state.registeredSessionCount >= 1
      ? 'passed'
      : 'failed',
    `XR hardening runtime declares ${engine.xr.state.registeredCapabilityCount} capability definition(s) and ${engine.xr.state.registeredSessionCount} session definition(s).`,
    'The G5 alpha path expects the registered session and capabilities to be visible before provider start; concrete binding counts are verified through provider metrics.'
  )

  try {
    await engine.xr.startSession(PHASE_E_DOGFOOD_IDS.xrSession)
    const startedXRSession = engine.xr.state.sessions.find(
      (sessionEntry) => sessionEntry.id === PHASE_E_DOGFOOD_IDS.xrSession
    )
    const metrics = startedXRSession?.lastStartResult?.metrics ?? null

    pushScenarioStep(
      scenario,
      'XR hardening start result',
      startedXRSession?.lastStartResult ? 'passed' : 'failed',
      startedXRSession?.lastStartResult
        ? `Provider reported ${startedXRSession.lastStartResult.status} start result for start ${startedXRSession.lastStartResult.startCount}.`
        : 'XR hardening session completed without a provider start result snapshot.',
      'The G5 hardening smoke expects provider start result observability.'
    )
    pushScenarioStep(
      scenario,
      'XR hardening metrics summary',
      metrics &&
        (metrics.capabilityBindingCount ?? 0) >= 2 &&
        (metrics.runtimeBindingCount ?? 0) >= 2 &&
        (metrics.requiredCapabilityCount ?? 0) >= 1
        ? 'passed'
        : 'failed',
      formatXRHardeningMetricsSummary(metrics),
      'The G5 hardening smoke expects metrics that distinguish capability, runtime, required, and optional binding counts.'
    )

    await engine.xr.stopSession(PHASE_E_DOGFOOD_IDS.xrSession)
    pushScenarioStep(
      scenario,
      'XR hardening cleanup',
      'passed',
      'Stopped provider-backed XR hardening session cleanly.',
      'Cleanup should release provider runtime bindings and leave future smoke runs re-enterable.'
    )
  } catch (error) {
    const message = resolveScenarioErrorMessage(error)
    pushScenarioStep(
      scenario,
      'XR hardening start result',
      resolvePhaseEScenarioOutcome(message),
      message,
      'A blocked result is acceptable when WebXR is unavailable, unsupported, denied, or missing secure/device preconditions.'
    )
    pushScenarioStep(
      scenario,
      'XR hardening metrics summary',
      resolvePhaseEScenarioOutcome(message),
      'Provider start metrics are unavailable because the XR session did not start on this runtime.',
      'The G5 hardening smoke still requires a metrics step so expected-blocked runtimes preserve the full automation contract.'
    )
    pushScenarioStep(
      scenario,
      'XR hardening cleanup',
      resolvePhaseEScenarioOutcome(message),
      'Provider-backed XR hardening session was not active, so cleanup had no runtime to release.',
      'Cleanup remains part of the G5 smoke contract even when start is expected-blocked.'
    )
  }

  return buildScenarioResult(
    scenario,
    'phase g xr hardening',
    'Completed the Phase G XR hardening path'
  )
}

function formatXRHardeningMetricsSummary(
  metrics: {
    capabilityBindingCount: number | null
    runtimeBindingCount: number | null
    resolvedRuntimeBindingCount: number | null
    requiredCapabilityCount: number | null
    optionalCapabilityCount: number | null
    durationMs: number | null
    renderLoopProbeCount: number | null
    renderFrameCount: number | null
    renderLoopDurationMs: number | null
  } | null
): string {
  if (!metrics) {
    return 'No provider start metrics were reported.'
  }

  return [
    `capabilityBindings=${metrics.capabilityBindingCount ?? 0}`,
    `runtimeBindings=${metrics.runtimeBindingCount ?? 0}`,
    `resolvedRuntimeBindings=${metrics.resolvedRuntimeBindingCount ?? 0}`,
    `requiredCapabilities=${metrics.requiredCapabilityCount ?? 0}`,
    `optionalCapabilities=${metrics.optionalCapabilityCount ?? 0}`,
    `renderLoopProbes=${metrics.renderLoopProbeCount ?? 0}`,
    `renderFrames=${metrics.renderFrameCount ?? 0}`,
    `renderLoopDurationMs=${formatNullableMetric(metrics.renderLoopDurationMs)}`,
  ].join(', ')
}

function formatNullableMetric(value: number | null): string {
  return value === null ? 'null' : String(value)
}

export async function runPhaseGTSLHardeningScenario(
  engine: CerebroEngine
): Promise<PhaseEScenarioRunResult> {
  const scenario = createScenarioAccumulator(
    'phase g tsl hardening running',
    'This hardening path verifies that a provider-backed TSL graph exposes stable graph node detail and activation result metrics through the facade.'
  )
  const selection = engine.selection.current

  if (!selection) {
    pushScenarioStep(
      scenario,
      'TSL hardening fixture selection',
      'blocked',
      'Select or load the TSL hardening fixture before running this scenario.',
      'Browser automation should load the provider smoke fixture and select it before activation.'
    )

    return buildScenarioResult(
      scenario,
      'phase g tsl hardening',
      'Completed the Phase G TSL hardening path'
    )
  }

  pushScenarioStep(
    scenario,
    'TSL hardening fixture selection',
    'passed',
    `TSL hardening fixture is selected: ${selection.name ?? selection.objectId}.`,
    'Browser automation should load the provider smoke fixture and select it before activation.'
  )

  const preparedGraph = await preparePhaseEDogfoodTSLGraph(engine, selection)
  const graph = engine.tsl.state.graphs.find(
    (entry) => entry.id === PHASE_E_DOGFOOD_IDS.tslGraph
  )

  pushScenarioStep(
    scenario,
    'TSL hardening provider attachment',
    preparedGraph && graph?.providerAttached ? 'passed' : 'failed',
    preparedGraph && graph?.providerAttached
      ? 'TSL hardening graph is registered with a provider adapter.'
      : 'TSL hardening graph could not be prepared with a provider adapter.',
    'The G3 hardening path expects a provider-backed TSL graph before activation.'
  )

  pushScenarioStep(
    scenario,
    'TSL hardening graph node contract',
    (graph?.graphNodeCount ?? 0) >= 3 ? 'passed' : 'failed',
    graph
      ? `TSL hardening graph exposes ${graph.graphNodeCount} graph nodes.`
      : 'TSL hardening graph is missing graph node snapshots.',
    'The G3 hardening path expects stable graph node snapshots without exposing raw TSL runtime objects.'
  )

  if (!preparedGraph) {
    return buildScenarioResult(
      scenario,
      'phase g tsl hardening',
      'Completed the Phase G TSL hardening path'
    )
  }

  try {
    await engine.tsl.activateGraph(PHASE_E_DOGFOOD_IDS.tslGraph)
    const activatedGraph = engine.tsl.state.graphs.find(
      (entry) => entry.id === PHASE_E_DOGFOOD_IDS.tslGraph
    )
    const activationResult = activatedGraph?.lastActivationResult ?? null
    const graphNodeCount =
      activationResult?.metrics.graphNodeCount ?? activatedGraph?.graphNodeCount ?? 0

    pushScenarioStep(
      scenario,
      'TSL hardening activation result',
      activationResult && graphNodeCount >= 3 ? 'passed' : 'failed',
      activationResult
        ? `Provider reported ${activationResult.status} activation result with graphNodeCount=${graphNodeCount}.`
        : 'TSL hardening activation completed without provider activation result metrics.',
      'The G3 hardening smoke expects activation metrics to include graphNodeCount.'
    )
  } catch (error) {
    const message = resolveScenarioErrorMessage(error)
    pushScenarioStep(
      scenario,
      'TSL hardening activation result',
      resolvePhaseEScenarioOutcome(message),
      message,
      'A blocked result is acceptable when TSL is unsupported; failed indicates a provider activation result regression.'
    )
  }

  try {
    const deactivated = await engine.tsl.deactivateGraph(PHASE_E_DOGFOOD_IDS.tslGraph)
    pushScenarioStep(
      scenario,
      'TSL hardening cleanup',
      deactivated ? 'passed' : 'blocked',
      deactivated
        ? 'Deactivated provider-backed TSL hardening graph cleanly.'
        : 'Provider-backed TSL hardening graph was already idle.',
      'Cleanup should release provider graph runtime and manager-owned graph bindings.'
    )
  } catch (error) {
    pushScenarioStep(
      scenario,
      'TSL hardening cleanup',
      'failed',
      resolveScenarioErrorMessage(error),
      'Unexpected: TSL hardening cleanup should not surface an unclassified failure.'
    )
  }

  return buildScenarioResult(
    scenario,
    'phase g tsl hardening',
    'Completed the Phase G TSL hardening path'
  )
}

export async function runPhaseGPhysicsHardeningScenario(
  engine: CerebroEngine
): Promise<PhaseEScenarioRunResult> {
  const scenario = createScenarioAccumulator(
    'phase g physics hardening running',
    'This hardening path verifies that a prepared Rapier-backed contact pair can report contact events, body state, debug lines, and step metrics through the stable physics facade.'
  )

  const physicsBackend = engine.physics.state.backends.find(
    (backend) => backend.id === PHASE_E_DOGFOOD_IDS.physicsBackend
  )
  pushScenarioStep(
    scenario,
    'Physics hardening provider attachment',
    physicsBackend?.providerAttached ? 'passed' : 'failed',
    physicsBackend?.providerAttached
      ? 'Physics hardening backend is registered with a provider adapter.'
      : 'Physics hardening backend is missing its provider adapter.',
    'G1 expects the existing playground Rapier provider backend to remain attached.'
  )

  const preparedContactPair = preparePhaseGPhysicsContactPair(engine)

  if (!preparedContactPair.ok) {
    pushScenarioStep(
      scenario,
      'Physics hardening contact pair preparation',
      'blocked',
      preparedContactPair.reason ?? 'Unable to prepare the physics contact pair fixture.',
      'Preparation should only block when the contact pair fixture is missing or when the physics world is already active.'
    )

    return buildScenarioResult(
      scenario,
      'phase g physics hardening',
      'Completed the Phase G physics hardening path'
    )
  }

  pushScenarioStep(
    scenario,
    'Physics hardening contact pair preparation',
    'passed',
    `Prepared contact pair bodies ${preparedContactPair.bodyIds.join(' + ')} from ${preparedContactPair.objectNames.join(' + ')}.`,
    'Expected when the contact pair fixture is loaded and both named scene objects can bind through the stable facade.'
  )

  try {
    await engine.physics.startWorld(PHASE_E_DOGFOOD_IDS.physicsWorld)
    pushScenarioStep(
      scenario,
      'Physics hardening world start',
      'passed',
      'Started provider-backed physics world for contact pair hardening.',
      'Expected when the prepared contact pair can be coordinated into the Rapier-backed world.'
    )

    await engine.physics.stepWorld(PHASE_E_DOGFOOD_IDS.physicsWorld, 1 / 60)
    await engine.physics.stepWorld(PHASE_E_DOGFOOD_IDS.physicsWorld, 1 / 60)

    const physicsWorld = engine.physics.state.worlds.find(
      (world) => world.id === PHASE_E_DOGFOOD_IDS.physicsWorld
    )
    const physicsBodyStates = engine.physics.state.bodies.filter(
      (body) =>
        preparedContactPair.bodyIds.includes(body.id) && body.providerState
    )
    const providerMaterialSnapshots = physicsBodyStates.filter(
      (body) => body.providerState?.material
    )
    const providerFilterSnapshots = physicsBodyStates.filter(
      (body) => body.providerState?.filter
    )
    const contactPairReported =
      physicsWorld?.recentContacts.some(
        (contact) =>
          preparedContactPair.bodyIds.includes(contact.bodyAId) &&
          preparedContactPair.bodyIds.includes(contact.bodyBId)
      ) ?? false

    pushScenarioStep(
      scenario,
      'Physics hardening contact report',
      contactPairReported ? 'passed' : 'failed',
      contactPairReported && physicsWorld
        ? `Reported ${physicsWorld.recentContacts.length} provider contact event(s) for the prepared pair.`
        : 'The prepared contact pair did not produce a provider contact event.',
      'G1 expects the overlapping contact pair fixture to produce at least one provider contact event.'
    )
    pushScenarioStep(
      scenario,
      'Physics hardening body state',
      physicsBodyStates.length > 0
        ? 'passed'
        : 'failed',
      physicsBodyStates.length > 0
        ? `Reported provider body state for ${physicsBodyStates.length} prepared dynamic body/bodies.`
        : 'No provider body state was reported for the prepared dynamic body.',
      'G1 expects at least the prepared dynamic body to expose provider state through snapshots.'
    )
    pushScenarioStep(
      scenario,
      'Physics hardening material snapshot',
      providerMaterialSnapshots.length > 0 ? 'passed' : 'failed',
      providerMaterialSnapshots.length > 0
        ? `Reported provider material snapshot for ${providerMaterialSnapshots.length} prepared body/bodies.`
        : 'No provider material snapshot was reported for the prepared dynamic body.',
      'G1.2 expects material mapping to remain observable as a snapshot without exposing provider runtime objects.'
    )
    pushScenarioStep(
      scenario,
      'Physics hardening filter snapshot',
      providerFilterSnapshots.length > 0 ? 'passed' : 'failed',
      providerFilterSnapshots.length > 0
        ? `Reported provider filter snapshot for ${providerFilterSnapshots.length} prepared body/bodies.`
        : 'No provider filter snapshot was reported for the prepared dynamic body.',
      'G1.2 expects collision and solver filter mapping to remain observable as a snapshot without exposing provider runtime objects.'
    )
    pushScenarioStep(
      scenario,
      'Physics hardening step metrics',
      physicsWorld?.recentStepMetrics ? 'passed' : 'failed',
      physicsWorld?.recentStepMetrics
        ? `Reported provider step metrics for backend ${physicsWorld.recentStepMetrics.backendId}.`
        : 'No provider step metrics were reported for the hardening step.',
      'G1 expects the provider step to keep diagnostics-first metrics observability.'
    )
    pushScenarioStep(
      scenario,
      'Physics hardening debug lines',
      physicsWorld && physicsWorld.recentDebugLines.length > 0
        ? 'passed'
        : 'failed',
      physicsWorld && physicsWorld.recentDebugLines.length > 0
        ? `Reported ${physicsWorld.recentDebugLines.length} provider debug line(s).`
        : 'No provider debug lines were reported for the hardening pair.',
      'G1 expects provider debug line snapshots to remain available without exposing runtime objects.'
    )

    await engine.physics.stopWorld(PHASE_E_DOGFOOD_IDS.physicsWorld)
    pushScenarioStep(
      scenario,
      'Physics hardening cleanup',
      'passed',
      'Stopped provider-backed physics world after contact pair hardening.',
      'Cleanup should release provider body/world runtime and leave future smoke runs re-enterable.'
    )
  } catch (error) {
    const message = resolveScenarioErrorMessage(error)
    pushScenarioStep(
      scenario,
      'Physics hardening lifecycle',
      resolvePhaseEScenarioOutcome(message),
      message,
      'A blocked result is acceptable only when physics support or fixture preconditions cannot satisfy the provider-backed world.'
    )

    try {
      await engine.physics.stopWorld(PHASE_E_DOGFOOD_IDS.physicsWorld)
    } catch {
      // Ignore cleanup failures after the original lifecycle error has been recorded.
    }
  }

  return buildScenarioResult(
    scenario,
    'phase g physics hardening',
    'Completed the Phase G physics hardening path'
  )
}

const PHASE_E_SCENARIO_REGISTRATIONS: PhaseEScenarioRegistration[] = [
  {
    id: 'phase-e-suite',
    title: 'Phase E Recommended Suite',
    buttonLabel: 'Run Recommended Suite',
    description:
      'Run the recommended Phase E regression path in order: unsupported path probing, selection lifecycle validation, and repeatability verification.',
    recommended: true,
    runningLabel: 'phase e recommended suite running',
    runningExpectation:
      'This suite runs the recommended Phase E dogfood order: unsupported path probing, selection lifecycle validation, and repeatability verification. Expected blocked results remain acceptable when runtime preconditions are missing; unexpected failures indicate contract regressions that deserve follow-up.',
    run: runPhaseERecommendedSuiteScenario,
  },
  {
    id: 'provider-smoke-suite',
    title: 'Phase F Provider Smoke',
    buttonLabel: 'Run Provider Smoke',
    description:
      'Exercise the provider-backed sample paths for Compute, TSL, WebGPU PostFX, XR, and Physics.',
    recommended: true,
    runningLabel: 'phase f provider smoke running',
    runningExpectation:
      'This smoke path exercises provider-backed samples across Phase F. Expected blocked results remain acceptable when backend, browser API, or selection preconditions are missing; unexpected failures indicate provider adapter regressions.',
    run: runPhaseFProviderSmokeScenario,
  },
  {
    id: 'phase-g-xr-hardening',
    title: 'Phase G XR Hardening',
    buttonLabel: 'Run XR Hardening',
    description:
      'Exercise the WebXR runtime provider against a session start/result hardening path.',
    recommended: true,
    runningLabel: 'phase g xr hardening running',
    runningExpectation:
      'This hardening path expects WebXR session support. Blocked is acceptable when browser, device, permission, or secure-context preconditions are missing; failed indicates an XR provider result regression.',
    run: runPhaseGXRHardeningScenario,
  },
  {
    id: 'phase-g-postfx-hardening',
    title: 'Phase G PostFX Hardening',
    buttonLabel: 'Run PostFX Hardening',
    description:
      'Exercise the WebGPU PostFX provider against a multi-pass hardening effect.',
    recommended: true,
    runningLabel: 'phase g postfx hardening running',
    runningExpectation:
      'This hardening path expects WebGPU PostFX support. Blocked is acceptable when the runtime backend cannot enable PostFX; failed indicates a multi-pass provider result regression.',
    run: runPhaseGPostFXHardeningScenario,
  },
  {
    id: 'phase-g-tsl-hardening',
    title: 'Phase G TSL Hardening',
    buttonLabel: 'Run TSL Hardening',
    description:
      'Exercise the provider-backed TSL graph against a prepared graph detail fixture.',
    recommended: true,
    runningLabel: 'phase g tsl hardening running',
    runningExpectation:
      'This hardening path expects a selected fixture object and WebGPU TSL support. Blocked is acceptable when the runtime backend cannot activate TSL; failed indicates a graph detail or provider result regression.',
    run: runPhaseGTSLHardeningScenario,
  },
  {
    id: 'phase-g-compute-hardening',
    title: 'Phase G Compute Hardening',
    buttonLabel: 'Run Compute Hardening',
    description:
      'Exercise the compute provider against a multi-dispatch hardening task.',
    recommended: true,
    runningLabel: 'phase g compute hardening running',
    runningExpectation:
      'This hardening path expects WebGPU compute support. Blocked is acceptable when the runtime backend cannot run compute; failed indicates a multi-dispatch provider result regression.',
    run: runPhaseGComputeHardeningScenario,
  },
  {
    id: 'phase-g-physics-hardening',
    title: 'Phase G Physics Hardening',
    buttonLabel: 'Run Physics Hardening',
    description:
      'Exercise the Rapier-backed physics provider against a prepared contact pair fixture.',
    recommended: true,
    runningLabel: 'phase g physics hardening running',
    runningExpectation:
      'This hardening path expects a loaded Phase G contact pair fixture. Blocked is acceptable when the fixture is missing; failed indicates a provider contact, state, metrics, or debug-line regression.',
    run: runPhaseGPhysicsHardeningScenario,
  },
  {
    id: 'unsupported-sweep',
    title: 'Unsupported Sweep',
    buttonLabel: 'Run Unsupported Sweep',
    description:
      'Probe Compute, WebGPU PostFX, and XR on the current runtime to distinguish supported paths from expected blocked paths.',
    runningLabel: 'unsupported sweep running',
    runningExpectation:
      'Blocked results are expected on WebGL, on missing WebXR APIs, or when feature gates disable a capability. Only unexpected failures require investigation.',
    run: runPhaseEUnsupportedSweepScenario,
  },
  {
    id: 'selection-lifecycle-sweep',
    title: 'Selection Lifecycle Sweep',
    buttonLabel: 'Run Selection Lifecycle Sweep',
    description:
      'Use the current selection to verify the TSL and Physics lifecycle path from activation to cleanup.',
    runningLabel: 'selection sweep running',
    runningExpectation:
      'This flow requires a current selection. TSL and Physics may still report blocked when support or lifecycle preconditions are not satisfied; that is an expected result, not a regression by itself.',
    run: runPhaseESelectionSweepScenario,
  },
  {
    id: 'repeatability-sweep',
    title: 'Repeatability Sweep',
    buttonLabel: 'Run Repeatability Sweep',
    description:
      'Re-enter TSL and Physics sample coordination after cleanup to verify that the same runtime path can be exercised repeatedly.',
    runningLabel: 'repeatability sweep running',
    runningExpectation:
      'This flow verifies that Phase E sample coordination can be entered, cleaned up, and entered again. Blocked is acceptable when selection or support preconditions are not satisfied; unexpected failures indicate cleanup asymmetry or re-entry regressions.',
    run: runPhaseERepeatabilitySweepScenario,
  },
]

export const PHASE_E_SCENARIO_DEFINITIONS: PhaseEScenarioDefinition[] =
  PHASE_E_SCENARIO_REGISTRATIONS.map(
    ({ run, runningExpectation, runningLabel, ...definition }) => definition
  )

export function getPhaseEScenarioDefinition(
  scenarioId: PhaseEScenarioId
): PhaseEScenarioDefinition {
  const registration = PHASE_E_SCENARIO_REGISTRATIONS.find(
    (scenario) => scenario.id === scenarioId
  )

  if (!registration) {
    throw new Error(`Unknown Phase E scenario: ${scenarioId}`)
  }

  const { run, runningExpectation, runningLabel, ...definition } = registration

  return definition
}

export function getPhaseEScenarioRunningState(
  scenarioId: PhaseEScenarioId
): { label: string; expectation: string } {
  const registration = PHASE_E_SCENARIO_REGISTRATIONS.find(
    (scenario) => scenario.id === scenarioId
  )

  if (!registration) {
    throw new Error(`Unknown Phase E scenario: ${scenarioId}`)
  }

  return {
    label: registration.runningLabel,
    expectation: registration.runningExpectation,
  }
}

export async function runPhaseEScenarioById(
  engine: CerebroEngine,
  scenarioId: PhaseEScenarioId
): Promise<PhaseEScenarioRunResult> {
  const registration = PHASE_E_SCENARIO_REGISTRATIONS.find(
    (scenario) => scenario.id === scenarioId
  )

  if (!registration) {
    throw new Error(`Unknown Phase E scenario: ${scenarioId}`)
  }

  return registration.run(engine)
}

export function createPhaseEScenarioRunRecord(
  scenarioId: PhaseEScenarioId,
  result: PhaseEScenarioRunResult,
  timestamp = Date.now()
): PhaseEScenarioRunRecord {
  const definition = getPhaseEScenarioDefinition(scenarioId)

  return {
    scenarioId,
    scenarioTitle: definition.title,
    label: result.label,
    expectation: result.expectation,
    summary: result.summary,
    statusMessage: result.statusMessage,
    counts: result.counts,
    timestamp,
    steps: result.steps.map((step) => ({
      label: step.label,
      outcome: step.outcome,
      detail: step.detail,
      expectation: step.expectation,
    })),
  }
}

export function buildPhaseEScenarioReportSnapshot(
  currentScenario: PhaseEScenarioRunRecord | null,
  recentHistory: PhaseEScenarioRunRecord[],
  generatedAt = Date.now()
): PhaseEScenarioReportSnapshot {
  return {
    generatedAt,
    currentScenario,
    recentHistory,
  }
}

export function formatPhaseEScenarioReportText(
  snapshot: PhaseEScenarioReportSnapshot
): string {
  const lines: string[] = []
  const generatedAtLabel = new Date(snapshot.generatedAt).toLocaleString('zh-CN', {
    hour12: false,
  })

  lines.push(`Phase E Scenario Report`)
  lines.push(`Generated At: ${generatedAtLabel}`)
  lines.push('')

  if (snapshot.currentScenario) {
    lines.push(`Current Scenario: ${snapshot.currentScenario.scenarioTitle}`)
    lines.push(`Status: ${snapshot.currentScenario.label}`)
    lines.push(
      `Counts: ${snapshot.currentScenario.counts.passed} passed / ${snapshot.currentScenario.counts.blocked} blocked / ${snapshot.currentScenario.counts.failed} failed / ${snapshot.currentScenario.counts.total} total`
    )
    lines.push(`Summary: ${snapshot.currentScenario.summary.detail}`)
    lines.push(`Expectation: ${snapshot.currentScenario.expectation}`)
    lines.push('')
  } else {
    lines.push(`Current Scenario: none`)
    lines.push('')
  }

  lines.push(`Recent History:`)

  if (snapshot.recentHistory.length === 0) {
    lines.push(`- none`)
    return lines.join('\n')
  }

  snapshot.recentHistory.forEach((record) => {
    const timestampLabel = new Date(record.timestamp).toLocaleString('zh-CN', {
      hour12: false,
    })

    lines.push(`- ${record.scenarioTitle} @ ${timestampLabel}`)
    lines.push(`  Status: ${record.label}`)
    lines.push(
      `  Counts: ${record.counts.passed} passed / ${record.counts.blocked} blocked / ${record.counts.failed} failed / ${record.counts.total} total`
    )
    lines.push(`  Summary: ${record.summary.detail}`)
  })

  return lines.join('\n')
}
