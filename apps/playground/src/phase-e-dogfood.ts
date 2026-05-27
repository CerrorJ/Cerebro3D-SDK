import {
  createBasicComputeProvider,
  createBasicTSLProvider,
  createBasicWebGPUPostFXProvider,
  createBasicXRRuntimeProvider,
  createWebXRRuntimeProvider,
  createRapierPhysicsProvider,
  type CerebroEngine,
  type ComputeState,
  type PhysicsState,
  type SelectionSnapshot,
  type TSLState,
  type WebGPUPostFXState,
  type WebXRRuntime,
  type XRState,
} from '@cerebro3d/core'

export const PHASE_E_DOGFOOD_IDS = {
  computeBuffer: 'playground-phase-e-buffer',
  computeTexture: 'playground-phase-e-texture',
  computeTask: 'playground-phase-e-task',
  computeHardeningTask: 'playground-phase-g-compute-hardening-task',
  tslGraph: 'playground-phase-e-graph',
  webgpuPipeline: 'playground-phase-e-postfx-pipeline',
  webgpuHardeningComputePipeline: 'playground-phase-g-postfx-compute-pipeline',
  webgpuHardeningRenderPipeline: 'playground-phase-g-postfx-render-pipeline',
  webgpuEffect: 'playground-phase-e-postfx-effect',
  webgpuHardeningEffect: 'playground-phase-g-postfx-hardening-effect',
  xrReferenceSpace: 'playground-phase-e-xr-reference-space',
  xrHitTest: 'playground-phase-e-xr-hit-test',
  xrSession: 'playground-phase-e-xr-session',
  physicsBackend: 'playground-phase-e-physics-backend',
  physicsWorld: 'playground-phase-e-physics-world',
  physicsBody: 'playground-phase-e-physics-body',
  physicsContactBodyA: 'playground-phase-g-physics-contact-body-a',
  physicsContactBodyB: 'playground-phase-g-physics-contact-body-b',
} as const

export const PHASE_G_PHYSICS_CONTACT_PAIR_OBJECT_NAMES = {
  bodyA: 'phase-g-physics-contact-a',
  bodyB: 'phase-g-physics-contact-b',
} as const

export type PhaseEDogfoodXRRuntimeMode = 'provider-smoke' | 'webxr'

export interface PhaseEDogfoodRegistrationOptions {
  xrRuntimeMode?: PhaseEDogfoodXRRuntimeMode
}

const PHASE_E_DOGFOOD_COMPUTE_PROVIDER = createBasicComputeProvider()
const PHASE_E_DOGFOOD_TSL_PROVIDER = createBasicTSLProvider()
const PHASE_E_DOGFOOD_POSTFX_PROVIDER = createBasicWebGPUPostFXProvider({
  applyEffect: (context) => ({
    status: 'applied',
    label: context.effectLabel ?? context.effectId,
    metrics: {
      pipelineCount: context.pipelineBindings.length,
      postProcessingBindingCount: context.postProcessingBindings.length,
      computePipelineCount: context.pipelineBindings.filter(
        (pipeline) => pipeline.pipelineKind === 'compute'
      ).length,
      renderPipelineCount: context.pipelineBindings.filter(
        (pipeline) => pipeline.pipelineKind === 'render'
      ).length,
      createdPipelineCount: context.pipelineBindings.length,
      reusedPipelineCount: 0,
      submittedCommandBufferCount: 0,
      gpuErrorCount: 0,
    },
  }),
})
const PHASE_E_DOGFOOD_PHYSICS_PROVIDER = createRapierPhysicsProvider()

export function ensurePhaseEDogfoodBaseRegistrations(
  engine: CerebroEngine,
  options: PhaseEDogfoodRegistrationOptions = {}
): void {
  const xrRuntimeMode = options.xrRuntimeMode ?? 'provider-smoke'
  const xrProvider = createPhaseEDogfoodXRProvider(xrRuntimeMode)

  engine.compute.registerResource({
    id: PHASE_E_DOGFOOD_IDS.computeBuffer,
    label: 'Playground Compute Buffer',
    kind: 'storage-buffer',
    size: 2048,
    bufferAlignment: 128,
  })

  engine.compute.registerResource({
    id: PHASE_E_DOGFOOD_IDS.computeTexture,
    label: 'Playground Compute Texture',
    kind: 'storage-texture',
    size: 256,
    format: 'rgba16float',
    textureExtent: [16, 16, 1],
  })

  engine.compute.registerTask({
    id: PHASE_E_DOGFOOD_IDS.computeTask,
    label: 'Playground Runtime Binding Task',
    provider: PHASE_E_DOGFOOD_COMPUTE_PROVIDER,
    resourceBindings: [
      {
        resourceId: PHASE_E_DOGFOOD_IDS.computeBuffer,
        access: 'read-write',
        alias: 'buffer',
      },
      {
        resourceId: PHASE_E_DOGFOOD_IDS.computeTexture,
        access: 'write',
        alias: 'texture',
      },
    ],
    runtimeBindings: [
      {
        id: 'selection-buffer-range',
        kind: 'buffer-range',
        resourceAlias: 'buffer',
        alias: 'selection-window',
        byteOffset: 128,
        byteLength: 512,
      },
      {
        id: 'selection-texture-region',
        kind: 'texture-region',
        resourceAlias: 'texture',
        alias: 'selection-region',
        origin: [0, 0, 0],
        size: [8, 8, 1],
      },
    ],
    coordinate: () => undefined,
    run: () => undefined,
    decoordinate: () => undefined,
  })

  engine.compute.registerTask({
    id: PHASE_E_DOGFOOD_IDS.computeHardeningTask,
    label: 'Playground Compute Multi-dispatch Hardening Task',
    provider: PHASE_E_DOGFOOD_COMPUTE_PROVIDER,
    dispatches: [
      {
        label: 'Playground Compute Integrate Pass',
        shaderCode: '@compute @workgroup_size(64) fn integrate() {}',
        entryPoint: 'integrate',
        workgroups: [2, 1, 1],
      },
      {
        label: 'Playground Compute Constrain Pass',
        shaderCode: '@compute @workgroup_size(64) fn constrain() {}',
        entryPoint: 'constrain',
        workgroups: [1, 1, 1],
      },
    ],
    resourceBindings: [
      {
        resourceId: PHASE_E_DOGFOOD_IDS.computeBuffer,
        access: 'read-write',
        alias: 'buffer',
      },
      {
        resourceId: PHASE_E_DOGFOOD_IDS.computeTexture,
        access: 'write',
        alias: 'texture',
      },
    ],
    runtimeBindings: [
      {
        id: 'hardening-buffer-range',
        kind: 'buffer-range',
        resourceAlias: 'buffer',
        alias: 'hardening-buffer',
        byteOffset: 0,
        byteLength: 1024,
      },
      {
        id: 'hardening-texture-region',
        kind: 'texture-region',
        resourceAlias: 'texture',
        alias: 'hardening-texture',
        origin: [0, 0, 0],
        size: [16, 16, 1],
      },
    ],
    coordinate: () => undefined,
    run: () => undefined,
    decoordinate: () => undefined,
  })

  engine.webgpuPostfx.registerPipeline({
    id: PHASE_E_DOGFOOD_IDS.webgpuPipeline,
    label: 'Playground Composite Pipeline',
    kind: 'render',
    stage: 'composite',
    providerDescriptor: {
      label: 'Playground Composite Pass',
      shaderCode: '@fragment fn main() {}',
      entryPoint: 'main',
      colorFormat: 'rgba16float',
      blendMode: 'alpha',
    },
  })

  engine.webgpuPostfx.registerEffect({
    id: PHASE_E_DOGFOOD_IDS.webgpuEffect,
    label: 'Playground Runtime Coordination Effect',
    provider: PHASE_E_DOGFOOD_POSTFX_PROVIDER,
    pipelineBindings: [
      {
        pipelineId: PHASE_E_DOGFOOD_IDS.webgpuPipeline,
        stage: 'composite',
        alias: 'composite-pipeline',
      },
    ],
    postProcessingBindings: [
      {
        id: 'postfx-enabled',
        kind: 'enabled',
        alias: 'postfx-enabled',
        value: true,
      },
      {
        id: 'postfx-quality',
        kind: 'quality-profile',
        alias: 'quality-profile',
        value: 'balanced',
      },
      {
        id: 'postfx-resolution',
        kind: 'resolution-strategy',
        alias: 'resolution-strategy',
        value: 'auto-balanced',
      },
      {
        id: 'postfx-output-style',
        kind: 'output-style',
        alias: 'output-style',
        value: 'filmic',
      },
    ],
    enable: () => undefined,
    disable: () => undefined,
  })

  engine.webgpuPostfx.registerPipeline({
    id: PHASE_E_DOGFOOD_IDS.webgpuHardeningComputePipeline,
    label: 'Playground PostFX Compute Hardening Pipeline',
    kind: 'compute',
    stage: 'setup',
    providerDescriptor: {
      label: 'Playground PostFX Luminance Compute Pass',
      shaderCode: '@compute @workgroup_size(8, 8, 1) fn main() {}',
      entryPoint: 'main',
      workgroups: [2, 2, 1],
    },
  })

  engine.webgpuPostfx.registerPipeline({
    id: PHASE_E_DOGFOOD_IDS.webgpuHardeningRenderPipeline,
    label: 'Playground PostFX Render Hardening Pipeline',
    kind: 'render',
    stage: 'composite',
    providerDescriptor: {
      label: 'Playground PostFX Tonemap Render Pass',
      shaderCode: '@fragment fn main() {}',
      entryPoint: 'main',
      colorFormat: 'rgba16float',
      blendMode: 'alpha',
    },
  })

  engine.webgpuPostfx.registerEffect({
    id: PHASE_E_DOGFOOD_IDS.webgpuHardeningEffect,
    label: 'Playground PostFX Multi-pass Hardening Effect',
    provider: PHASE_E_DOGFOOD_POSTFX_PROVIDER,
    pipelineBindings: [
      {
        pipelineId: PHASE_E_DOGFOOD_IDS.webgpuHardeningComputePipeline,
        stage: 'setup',
        alias: 'luminance-compute',
      },
      {
        pipelineId: PHASE_E_DOGFOOD_IDS.webgpuHardeningRenderPipeline,
        stage: 'composite',
        alias: 'tonemap-render',
      },
    ],
    postProcessingBindings: [
      {
        id: 'postfx-hardening-enabled',
        kind: 'enabled',
        alias: 'postfx-hardening-enabled',
        value: true,
      },
      {
        id: 'postfx-hardening-quality',
        kind: 'quality-profile',
        alias: 'quality-profile',
        value: 'quality',
      },
      {
        id: 'postfx-hardening-resolution-scale',
        kind: 'resolution-scale',
        alias: 'resolution-scale',
        value: 1,
      },
      {
        id: 'postfx-hardening-tone-mapping',
        kind: 'tone-mapping',
        alias: 'tone-mapping',
        value: 'aces',
      },
    ],
    enable: () => undefined,
    disable: () => undefined,
  })

  engine.xr.registerCapability({
    id: PHASE_E_DOGFOOD_IDS.xrReferenceSpace,
    label: 'Playground Reference Space',
    kind: 'reference-space',
  })

  engine.xr.registerCapability({
    id: PHASE_E_DOGFOOD_IDS.xrHitTest,
    label: 'Playground Hit Test',
    kind: 'hit-test',
  })

  engine.xr.registerSession({
    id: PHASE_E_DOGFOOD_IDS.xrSession,
    label: 'Playground Inline Session',
    mode: 'inline',
    provider: xrProvider,
    capabilityBindings: [
      {
        capabilityId: PHASE_E_DOGFOOD_IDS.xrReferenceSpace,
        alias: 'space',
        required: true,
      },
      {
        capabilityId: PHASE_E_DOGFOOD_IDS.xrHitTest,
        alias: 'hit-test',
        required: false,
      },
    ],
    runtimeBindings: [
      {
        id: 'viewer-space',
        kind: 'reference-space',
        capabilityAlias: 'space',
        alias: 'viewer-space',
        required: true,
        referenceSpaceType: 'viewer',
      },
      {
        id: 'surface-hit-test',
        kind: 'hit-test',
        capabilityAlias: 'hit-test',
        alias: 'surface-hit-test',
        required: false,
        entityTypes: ['point', 'plane'],
        referenceSpaceBindingId: 'viewer-space',
      },
    ],
    start: () => undefined,
    stop: () => undefined,
  })

  engine.physics.registerBackend({
    id: PHASE_E_DOGFOOD_IDS.physicsBackend,
    label: 'Playground Physics Backend',
    kind: 'rigid-body',
    provider: PHASE_E_DOGFOOD_PHYSICS_PROVIDER,
  })

  engine.physics.registerWorld({
    id: PHASE_E_DOGFOOD_IDS.physicsWorld,
    label: 'Playground Physics World',
    simulation: {
      gravity: [0, -9.81, 0],
      fixedTimeStepSeconds: 1 / 60,
      maxSubSteps: 2,
    },
    backendBindings: [
      {
        backendId: PHASE_E_DOGFOOD_IDS.physicsBackend,
        alias: 'main-backend',
        required: true,
      },
    ],
    start: () => undefined,
    step: () => undefined,
    stop: () => undefined,
  })
}

function createPhaseEDogfoodXRProvider(mode: PhaseEDogfoodXRRuntimeMode) {
  if (mode === 'webxr') {
    return createWebXRRuntimeProvider({
      xr: resolveBrowserWebXRRuntime,
      renderLoopProbe: {
        timeoutMs: 1_000,
      },
      sessionInit: (context) => ({
        optionalFeatures: context.capabilityBindings
          .filter((binding) => binding.capabilityKind === 'hit-test')
          .map((binding) => binding.capabilityKind ?? 'hit-test'),
      }),
    })
  }

  return createBasicXRRuntimeProvider()
}

function resolveBrowserWebXRRuntime(): WebXRRuntime | null {
  const navigatorLike = globalThis.navigator as
    | (Navigator & {
        xr?: WebXRRuntime
      })
    | undefined

  return navigatorLike?.xr ?? null
}

export async function preparePhaseEDogfoodTSLGraph(
  engine: CerebroEngine,
  selection: SelectionSnapshot | null
): Promise<boolean> {
  const existingGraph = engine.tsl.state.graphs.find(
    (graph) => graph.id === PHASE_E_DOGFOOD_IDS.tslGraph
  )

  if (existingGraph?.status === 'active') {
    await engine.tsl.deactivateGraph(PHASE_E_DOGFOOD_IDS.tslGraph)
  }

  if (existingGraph) {
    engine.tsl.unregisterGraph(PHASE_E_DOGFOOD_IDS.tslGraph)
  }

  if (!selection) {
    return false
  }

  engine.tsl.registerGraph({
    id: PHASE_E_DOGFOOD_IDS.tslGraph,
    label: 'Playground Selection Graph',
    provider: PHASE_E_DOGFOOD_TSL_PROVIDER,
    nodes: [
      {
        id: 'selection-color',
        label: 'Selection Color',
        kind: 'input',
      },
      {
        id: 'selection-material',
        label: 'Selection Material',
        kind: 'material',
      },
      {
        id: 'selection-output',
        label: 'Selection Output',
        kind: 'output',
      },
    ],
    materialBindings: [
      {
        objectId: selection.objectId,
        objectName: selection.name ?? undefined,
        color: '#8bd3ff',
      },
    ],
    runtimeBindings: [
      {
        id: 'selection-object',
        objectId: selection.objectId,
        objectName: selection.name ?? undefined,
        alias: 'selection-object',
      },
    ],
    coordinate: () => undefined,
    activate: () => undefined,
    deactivate: () => undefined,
    decoordinate: () => undefined,
  })

  return true
}

export function preparePhaseEDogfoodPhysicsBody(
  engine: CerebroEngine,
  selection: SelectionSnapshot | null
): { ok: boolean; reason: string | null } {
  const existingWorld = engine.physics.state.worlds.find(
    (world) => world.id === PHASE_E_DOGFOOD_IDS.physicsWorld
  )

  if (
    existingWorld &&
    (existingWorld.status === 'active' || existingWorld.status === 'starting')
  ) {
    return {
      ok: false,
      reason: 'Stop the playground physics world before rebinding the sample body.',
    }
  }

  const existingBody = engine.physics.state.bodies.find(
    (body) => body.id === PHASE_E_DOGFOOD_IDS.physicsBody
  )

  if (existingBody) {
    engine.physics.unregisterBody(PHASE_E_DOGFOOD_IDS.physicsBody)
  }

  if (!selection) {
    return {
      ok: false,
      reason: 'Select an object before starting the playground physics world.',
    }
  }

  engine.physics.registerBody({
    id: PHASE_E_DOGFOOD_IDS.physicsBody,
    worldId: PHASE_E_DOGFOOD_IDS.physicsWorld,
    objectId: selection.objectId,
    objectName: selection.name,
    bodyType: 'dynamic',
    mass: 1,
    shape: {
      kind: 'box',
      size: [1, 1, 1],
    },
    material: {
      friction: 0.7,
      restitution: 0.15,
      density: 1,
    },
    filter: {
      collisionMemberships: [0],
      collisionFilters: [0],
      solverMemberships: [0],
      solverFilters: [0],
    },
    coordinate: () => undefined,
    decoordinate: () => undefined,
  })

  return {
    ok: true,
    reason: null,
  }
}

export function preparePhaseGPhysicsContactPair(
  engine: CerebroEngine
): {
  ok: boolean
  reason: string | null
  bodyIds: string[]
  objectNames: string[]
} {
  const existingWorld = engine.physics.state.worlds.find(
    (world) => world.id === PHASE_E_DOGFOOD_IDS.physicsWorld
  )

  if (
    existingWorld &&
    (existingWorld.status === 'active' || existingWorld.status === 'starting')
  ) {
    return {
      ok: false,
      reason: 'Stop the playground physics world before preparing the contact pair fixture.',
      bodyIds: [],
      objectNames: [],
    }
  }

  const bodyIds = [
    PHASE_E_DOGFOOD_IDS.physicsBody,
    PHASE_E_DOGFOOD_IDS.physicsContactBodyA,
    PHASE_E_DOGFOOD_IDS.physicsContactBodyB,
  ]

  bodyIds.forEach((bodyId) => {
    if (engine.physics.state.bodies.some((body) => body.id === bodyId)) {
      engine.physics.unregisterBody(bodyId)
    }
  })

  const bodyA = resolvePhaseGPhysicsContactObject(
    engine,
    PHASE_G_PHYSICS_CONTACT_PAIR_OBJECT_NAMES.bodyA
  )
  const bodyB = resolvePhaseGPhysicsContactObject(
    engine,
    PHASE_G_PHYSICS_CONTACT_PAIR_OBJECT_NAMES.bodyB
  )

  if (!bodyA || !bodyB) {
    const missingNames = [
      bodyA ? null : PHASE_G_PHYSICS_CONTACT_PAIR_OBJECT_NAMES.bodyA,
      bodyB ? null : PHASE_G_PHYSICS_CONTACT_PAIR_OBJECT_NAMES.bodyB,
    ].filter((name) => name !== null)

    return {
      ok: false,
      reason: `Load the Phase G physics contact pair fixture before running hardening smoke. Missing: ${missingNames.join(', ')}.`,
      bodyIds: [],
      objectNames: [],
    }
  }

  engine.physics.registerBody({
    id: PHASE_E_DOGFOOD_IDS.physicsContactBodyA,
    worldId: PHASE_E_DOGFOOD_IDS.physicsWorld,
    objectId: bodyA.objectId,
    objectName: bodyA.name,
    bodyType: 'dynamic',
    mass: 1,
    shape: {
      kind: 'box',
      size: [1, 1, 1],
    },
    material: {
      friction: 0.6,
      restitution: 0,
      density: 1,
    },
    filter: {
      collisionMemberships: [0],
      collisionFilters: [0],
      solverMemberships: [0],
      solverFilters: [0],
    },
    coordinate: () => undefined,
    decoordinate: () => undefined,
  })

  engine.physics.registerBody({
    id: PHASE_E_DOGFOOD_IDS.physicsContactBodyB,
    worldId: PHASE_E_DOGFOOD_IDS.physicsWorld,
    objectId: bodyB.objectId,
    objectName: bodyB.name,
    bodyType: 'static',
    shape: {
      kind: 'box',
      size: [1, 1, 1],
    },
    material: {
      friction: 0.6,
      restitution: 0,
      density: 1,
    },
    filter: {
      collisionMemberships: [0],
      collisionFilters: [0],
      solverMemberships: [0],
      solverFilters: [0],
    },
    coordinate: () => undefined,
    decoordinate: () => undefined,
  })

  return {
    ok: true,
    reason: null,
    bodyIds: [
      PHASE_E_DOGFOOD_IDS.physicsContactBodyA,
      PHASE_E_DOGFOOD_IDS.physicsContactBodyB,
    ],
    objectNames: [bodyA.name ?? bodyA.objectId, bodyB.name ?? bodyB.objectId],
  }
}

function resolvePhaseGPhysicsContactObject(
  engine: CerebroEngine,
  objectName: string
): SelectionSnapshot | null {
  if (!engine.selection.selectByName(objectName)) {
    return null
  }

  engine.transform.setPositionByName(objectName, [0, 0, 0])
  engine.transform.setRotationByName(objectName, [0, 0, 0])
  engine.transform.setScaleByName(objectName, [1, 1, 1])

  return engine.selection.current
}

export function formatPhaseEDogfoodTSLLabel(state: TSLState): string {
  const firstGraph = state.graphs[0]

  return [
    state.tslSupported ? 'native' : `unsupported:${state.activeBackend}`,
    `${state.registeredGraphCount} graphs`,
    `${state.activeGraphCount} active`,
    `${state.activeRuntimeBindingCount} runtime`,
    firstGraph
      ? `provider:${firstGraph.providerAttached ? 'adapter' : 'none'}`
      : 'provider:none',
    firstGraph?.lastActivationResult
      ? `activation:${firstGraph.lastActivationResult.status}`
      : 'activation:none',
    firstGraph
      ? `${firstGraph.id}:${firstGraph.status}/${firstGraph.boundRuntimeBindingCount}`
      : 'sample:none',
  ].join(' / ')
}

export function formatPhaseEDogfoodComputeLabel(state: ComputeState): string {
  const firstTask = state.tasks[0]

  return [
    state.computeSupported ? 'native' : `unsupported:${state.activeBackend}`,
    `${state.registeredResourceCount} resources`,
    `${state.registeredTaskCount} tasks`,
    `${state.runningTaskCount} running`,
    `${state.activeRuntimeBindingCount} runtime`,
    firstTask
      ? `provider:${firstTask.providerAttached ? 'adapter' : 'none'}`
      : 'provider:none',
    firstTask?.lastDispatchResult
      ? `dispatch:${firstTask.lastDispatchResult.status}`
      : 'dispatch:none',
    firstTask
      ? `${firstTask.id}:${firstTask.status}/${firstTask.boundRuntimeBindingCount}`
      : 'sample:none',
  ].join(' / ')
}

export function formatPhaseEDogfoodPostFXLabel(
  state: WebGPUPostFXState
): string {
  const firstEffect = state.effects[0]
  const support =
    state.support.mode === 'native'
      ? 'native'
      : `${state.support.mode}:${state.activeBackend}`

  return [
    support,
    `${state.registeredPipelineCount} pipelines`,
    `${state.registeredEffectCount} effects`,
    `${state.enabledEffectCount} enabled`,
    `${state.activePostProcessingBindingCount} bindings`,
    firstEffect
      ? `provider:${firstEffect.providerAttached ? 'adapter' : 'none'}`
      : 'provider:none',
    firstEffect?.lastApplyResult
      ? `apply:${firstEffect.lastApplyResult.status}`
      : 'apply:none',
    firstEffect
      ? `${firstEffect.id}:${firstEffect.status}/${firstEffect.boundPostProcessingCount}`
      : 'sample:none',
  ].join(' / ')
}

export function formatPhaseEDogfoodXRLabel(state: XRState): string {
  const firstSession = state.sessions[0]
  const support =
    state.support.mode === 'native'
      ? 'native'
      : `${state.support.mode}:${state.activeBackend}`

  return [
    support,
    state.xrApiAvailable ? 'api:on' : 'api:off',
    `${state.registeredCapabilityCount} capabilities`,
    `${state.registeredSessionCount} sessions`,
    `${state.activeRuntimeBindingCount} runtime`,
    firstSession
      ? `provider:${firstSession.providerAttached ? 'adapter' : 'none'}`
      : 'provider:none',
    firstSession?.lastStartResult
      ? `start:${firstSession.lastStartResult.status}`
      : 'start:none',
    firstSession
      ? `${firstSession.id}:${firstSession.status}/${firstSession.boundRuntimeBindingCount}`
      : 'sample:none',
  ].join(' / ')
}

export function formatPhaseEDogfoodPhysicsLabel(state: PhysicsState): string {
  const firstBackend = state.backends[0]
  const firstWorld = state.worlds[0]
  const sampleBody = state.bodies.find(
    (body) => body.id === PHASE_E_DOGFOOD_IDS.physicsBody
  )
  const support =
    state.support.mode === 'native'
      ? 'native'
      : `${state.support.mode}:${state.activeBackend}`

  return [
    support,
    `${state.registeredBackendCount} backends`,
    `${state.registeredWorldCount} worlds`,
    `${state.registeredBodyCount} bodies`,
    `${state.activeRuntimeBindingCount} runtime`,
    firstWorld ? `${firstWorld.recentContacts.length} contacts` : '0 contacts',
    firstWorld ? `${firstWorld.recentDebugLines.length} debug lines` : '0 debug lines',
    firstWorld?.recentStepMetrics ? 'step metrics' : '0 metrics',
    `${state.bodies.filter((body) => body.providerState).length} body states`,
    firstBackend
      ? `provider:${firstBackend.providerAttached ? 'adapter' : 'none'}`
      : 'provider:none',
    firstWorld
      ? `${firstWorld.id}:${firstWorld.status}/${firstWorld.stepCount}`
      : 'world:none',
    sampleBody
      ? `body:${sampleBody.objectName ?? sampleBody.objectId}/${sampleBody.active ? 'active' : 'idle'}`
      : 'body:none',
  ].join(' / ')
}
