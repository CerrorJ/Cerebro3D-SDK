import { CerebroError, type CerebroEngine } from '@cerebro3d/core'
import {
  PHASE_E_DOGFOOD_IDS,
  preparePhaseEDogfoodPhysicsBody,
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

export interface PhaseEScenarioRunResult {
  label: string
  expectation: string
  summary: PhaseEScenarioSummary
  statusMessage: string
  steps: PhaseEScenarioStepResult[]
}

export interface PhaseEScenarioDefinition {
  id: string
  title: string
  buttonLabel: string
  description: string
}

interface PhaseEScenarioAccumulator {
  label: string
  expectation: string
  steps: PhaseEScenarioStepResult[]
}

const PHASE_E_EXPECTED_BLOCKED_TOKENS = [
  'requires an active',
  'disabled by',
  'requires webgpu backend',
  'cannot start webxr sessions',
  'webxr api',
  'unsupported',
  'not supported',
  'not available',
  'missing',
]

const resolveScenarioErrorMessage = (error: unknown): string =>
  error instanceof CerebroError
    ? error.message
    : error instanceof Error
      ? error.message
      : 'Unexpected Error'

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
})

export const PHASE_E_SCENARIO_DEFINITIONS: PhaseEScenarioDefinition[] = [
  {
    id: 'unsupported-sweep',
    title: 'Unsupported Sweep',
    buttonLabel: 'Run Unsupported Sweep',
    description:
      'Probe Compute, WebGPU PostFX, and XR on the current runtime to distinguish supported paths from expected blocked paths.',
  },
  {
    id: 'selection-lifecycle-sweep',
    title: 'Selection Lifecycle Sweep',
    buttonLabel: 'Run Selection Lifecycle Sweep',
    description:
      'Use the current selection to verify the TSL and Physics lifecycle path from activation to cleanup.',
  },
  {
    id: 'repeatability-sweep',
    title: 'Repeatability Sweep',
    buttonLabel: 'Run Repeatability Sweep',
    description:
      'Re-enter TSL and Physics sample coordination after cleanup to verify that the same runtime path can be exercised repeatedly.',
  },
]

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
