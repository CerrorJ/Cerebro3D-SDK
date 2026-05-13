import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DiagnosticsManager } from '../src/diagnostics/DiagnosticsManager'
import { Logger } from '../src/diagnostics/Logger'
import { WEBGPU_POSTFX_ERROR_CODES } from '../src/diagnostics/error-codes'
import type { PostProcessingState } from '../src/postprocessing/types'
import type { RenderBackendState } from '../src/render/types'
import { WebGPUPostFXManager } from '../src/postfx/WebGPUPostFXManager'

function createDiagnosticsManager(): DiagnosticsManager {
  return new DiagnosticsManager(new Logger('debug'), {
    enabled: true,
    maxStoredErrors: 10,
    maxStoredEvents: 20,
    sdkVersion: 'test-sdk',
  })
}

function createWebGPUPostFXManager(
  activeBackend: RenderBackendState,
  featureEnabled = true
) {
  const diagnosticsManager = createDiagnosticsManager()
  const capabilityManager = {
    state: {
      backend: activeBackend,
    },
  }
  const postProcessingState: PostProcessingState = {
    enabled: false,
    support: {
      activeBackend,
      mode: activeBackend === 'webgpu' ? 'degraded' : 'native',
      reason:
        activeBackend === 'webgpu'
          ? 'PostProcessingManager currently supports only output controls and resolution state on the WebGPU backend; composer-based bloom, outline and FXAA passes remain disabled.'
          : null,
    },
    preset: null,
    viewMode: null,
    visualStyle: null,
    qualityProfile: null,
    passOrder: 'outline-before-bloom',
    resolutionStrategy: 'manual',
    resolutionScale: 1,
    effectiveResolutionScale: 1,
    bloomStyle: null,
    outlineStyle: null,
    outlineScope: 'all',
    outputStyle: null,
    antiAliasingStyle: null,
    toneMapping: 'none',
    toneMappingExposure: 1,
    outputColorSpace: 'srgb',
    outlineEnabled: false,
    bloomEnabled: false,
    fxaaEnabled: false,
    bloomStrength: 0.8,
    bloomRadius: 0.2,
    bloomThreshold: 0.85,
    semanticBase: {
      kind: 'manual',
      label: null,
    },
    overrideKeys: [],
  }
  const postProcessingCoordinator = {
    get state() {
      return postProcessingState
    },
    setEnabled: vi.fn((enabled: boolean) => {
      postProcessingState.enabled = enabled
    }),
    applyQualityProfile: vi.fn((profile: 'performance' | 'balanced' | 'quality') => {
      postProcessingState.qualityProfile = profile
    }),
    setResolutionStrategy: vi.fn(
      (strategy: 'manual' | 'auto-performance' | 'auto-balanced' | 'auto-quality') => {
        postProcessingState.resolutionStrategy = strategy
      }
    ),
    setResolutionScale: vi.fn((scale: number) => {
      postProcessingState.resolutionStrategy = 'manual'
      postProcessingState.resolutionScale = scale
    }),
    applyOutputStyle: vi.fn((style: 'neutral' | 'vivid' | 'filmic') => {
      postProcessingState.outputStyle = style
    }),
    setToneMapping: vi.fn((toneMapping: 'none' | 'linear' | 'aces') => {
      postProcessingState.toneMapping = toneMapping
    }),
    setToneMappingExposure: vi.fn((exposure: number) => {
      postProcessingState.toneMappingExposure = exposure
    }),
    setOutputColorSpace: vi.fn((colorSpace: 'srgb' | 'linear-srgb') => {
      postProcessingState.outputColorSpace = colorSpace
    }),
  }

  return {
    diagnosticsManager,
    capabilityManager,
    postProcessingCoordinator,
    manager: new WebGPUPostFXManager(capabilityManager as never, diagnosticsManager, {
      featureEnabled,
      postProcessingCoordinator: postProcessingCoordinator as never,
    }),
  }
}

describe('WebGPUPostFXManager', () => {
  beforeEach(() => {
    vi.spyOn(console, 'log').mockImplementation(() => undefined)
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('registers and unregisters pipelines/effects while exposing a stable state snapshot', () => {
    const { manager, diagnosticsManager } = createWebGPUPostFXManager('webgpu')
    const enable = vi.fn()

    expect(
      manager.registerPipeline({
        id: '  bloom-composite  ',
        label: '  Bloom Composite  ',
        kind: 'render',
        stage: 'composite',
      })
    ).toBe(true)
    expect(
      manager.registerEffect({
        id: '  webgpu-bloom  ',
        label: '  WebGPU Bloom  ',
        pipelineBindings: [
          {
            pipelineId: 'bloom-composite',
            stage: 'composite',
            alias: 'composite',
          },
        ],
        enable,
      })
    ).toBe(true)
    expect(
      manager.registerPipeline({
        id: 'bloom-composite',
        kind: 'render',
      })
    ).toBe(false)
    expect(
      manager.registerEffect({
        id: 'webgpu-bloom',
        enable,
      })
    ).toBe(false)
    expect(manager.state).toEqual({
      activeBackend: 'webgpu',
      support: {
        activeBackend: 'webgpu',
        mode: 'native',
        reason: null,
      },
      webgpuPostFXSupported: true,
      registeredPipelineCount: 1,
      registeredEffectCount: 1,
      enabledEffectCount: 0,
      activeBindingCount: 0,
      activePostProcessingBindingCount: 0,
      pipelines: [
        {
          id: 'bloom-composite',
          label: 'Bloom Composite',
          kind: 'render',
          stage: 'composite',
          activeBindingCount: 0,
          ownerEffectIds: [],
          lastAcquiredAt: null,
          lastReleasedAt: null,
          lastErrorMessage: null,
        },
      ],
      effects: [
        {
          id: 'webgpu-bloom',
          label: 'WebGPU Bloom',
          backend: 'webgpu',
          status: 'idle',
          enableCount: 0,
          lastEnabledAt: null,
          lastDisabledAt: null,
          lastDurationMs: null,
          lastErrorMessage: null,
          boundPipelineCount: 0,
          boundPipelines: [
            {
              pipelineId: 'bloom-composite',
              pipelineLabel: 'Bloom Composite',
              pipelineKind: 'render',
              stage: 'composite',
              alias: 'composite',
            },
          ],
          boundPostProcessingCount: 0,
          boundPostProcessingBindings: [],
        },
      ],
    })
    expect(manager.unregisterEffect('webgpu-bloom')).toBe(true)
    expect(manager.unregisterPipeline('bloom-composite')).toBe(true)
    expect(manager.state).toEqual({
      activeBackend: 'webgpu',
      support: {
        activeBackend: 'webgpu',
        mode: 'native',
        reason: null,
      },
      webgpuPostFXSupported: true,
      registeredPipelineCount: 0,
      registeredEffectCount: 0,
      enabledEffectCount: 0,
      activeBindingCount: 0,
      activePostProcessingBindingCount: 0,
      pipelines: [],
      effects: [],
    })
    expect(diagnosticsManager.getSnapshot().recentEvents).toEqual([
      expect.objectContaining({
        module: 'WebGPUPostFXManager',
        event: 'webgpuPostFxPipelineRegistered',
      }),
      expect.objectContaining({
        module: 'WebGPUPostFXManager',
        event: 'webgpuPostFxEffectRegistered',
      }),
      expect.objectContaining({
        module: 'WebGPUPostFXManager',
        event: 'webgpuPostFxEffectUnregistered',
      }),
      expect.objectContaining({
        module: 'WebGPUPostFXManager',
        event: 'webgpuPostFxPipelineUnregistered',
      }),
    ])
  })

  it('enables and disables webgpu post-fx effects with resolved pipeline bindings', async () => {
    const { manager, diagnosticsManager, postProcessingCoordinator } =
      createWebGPUPostFXManager('webgpu')
    let resolveEnable: (() => void) | null = null
    const acquire = vi.fn(async () => undefined)
    const release = vi.fn(async () => undefined)
    const disable = vi.fn(async () => undefined)

    manager.registerPipeline({
      id: 'bloom-composite',
      label: 'Bloom Composite',
      kind: 'render',
      stage: 'composite',
      acquire,
      release,
    })
    manager.registerEffect({
      id: 'webgpu-bloom',
      pipelineBindings: [
        {
          pipelineId: 'bloom-composite',
          stage: 'composite',
          alias: 'composite',
        },
      ],
      postProcessingBindings: [
        {
          id: 'quality-profile',
          kind: 'quality-profile',
          value: 'quality',
        },
        {
          id: 'output-style',
          kind: 'output-style',
          value: 'filmic',
        },
      ],
      enable: () =>
        new Promise<void>((resolve) => {
          resolveEnable = resolve
        }),
      disable,
    })

    const pendingEnable = manager.enableEffect('webgpu-bloom')

    expect(manager.state.enabledEffectCount).toBe(0)
    expect(manager.state.activeBindingCount).toBe(1)
    expect(manager.state.pipelines[0]).toMatchObject({
      id: 'bloom-composite',
      activeBindingCount: 1,
      ownerEffectIds: ['webgpu-bloom'],
    })
    expect(acquire).toHaveBeenCalledWith({
      backend: 'webgpu',
      effectId: 'webgpu-bloom',
      enableCount: 1,
      pipelineId: 'bloom-composite',
      stage: 'composite',
      alias: 'composite',
    })

    await vi.waitFor(() => {
      expect(resolveEnable).not.toBeNull()
    })
    expect(manager.state.activePostProcessingBindingCount).toBe(2)
    expect(postProcessingCoordinator.applyQualityProfile).toHaveBeenCalledWith('quality')
    expect(postProcessingCoordinator.applyOutputStyle).toHaveBeenCalledWith('filmic')
    resolveEnable!()
    await expect(pendingEnable).resolves.toBeUndefined()
    await expect(manager.disableEffect('webgpu-bloom')).resolves.toBe(true)

    expect(manager.state).toMatchObject({
      activeBackend: 'webgpu',
      webgpuPostFXSupported: true,
      registeredPipelineCount: 1,
      registeredEffectCount: 1,
      enabledEffectCount: 0,
      activeBindingCount: 0,
      activePostProcessingBindingCount: 0,
    })
    expect(manager.state.effects[0]).toMatchObject({
      id: 'webgpu-bloom',
      status: 'idle',
      enableCount: 1,
      lastErrorMessage: null,
      boundPipelineCount: 0,
      boundPostProcessingCount: 0,
    })
    expect(manager.state.effects[0]?.lastEnabledAt).toEqual(expect.any(Number))
    expect(manager.state.effects[0]?.lastDisabledAt).toEqual(expect.any(Number))
    expect(manager.state.effects[0]?.lastDurationMs).toEqual(expect.any(Number))
    expect(release).toHaveBeenCalledWith({
      backend: 'webgpu',
      effectId: 'webgpu-bloom',
      enableCount: 1,
      pipelineId: 'bloom-composite',
      stage: 'composite',
      alias: 'composite',
    })
    expect(disable).toHaveBeenCalledWith({
      backend: 'webgpu',
      enableCount: 1,
      pipelineBindings: [
        {
          pipelineId: 'bloom-composite',
          pipelineLabel: 'Bloom Composite',
          pipelineKind: 'render',
          stage: 'composite',
          alias: 'composite',
        },
      ],
      postProcessingBindings: [
        {
          id: 'quality-profile',
          kind: 'quality-profile',
          alias: null,
          value: 'quality',
          previousValue: null,
        },
        {
          id: 'output-style',
          kind: 'output-style',
          alias: null,
          value: 'filmic',
          previousValue: null,
        },
      ],
    })
    expect(diagnosticsManager.getSnapshot().recentEvents).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          module: 'WebGPUPostFXManager',
          event: 'webgpuPostFxEffectEnableStarted',
          context: expect.objectContaining({
            effectId: 'webgpu-bloom',
            enableCount: 1,
            boundPipelineCount: 1,
            postProcessingBindingCount: 2,
          }),
        }),
        expect.objectContaining({
          module: 'WebGPUPostFXManager',
          event: 'webgpuPostFxEffectEnabled',
          context: expect.objectContaining({
            effectId: 'webgpu-bloom',
            enableCount: 1,
            boundPipelineCount: 1,
            postProcessingBindingCount: 2,
          }),
        }),
        expect.objectContaining({
          module: 'WebGPUPostFXManager',
          event: 'webgpuPostFxEffectDisabled',
          context: expect.objectContaining({
            effectId: 'webgpu-bloom',
            postProcessingBindingCount: 0,
          }),
        }),
      ])
    )
  })

  it('rejects effect enable when the feature gate is disabled and records the degradation boundary', async () => {
    const { manager, diagnosticsManager } = createWebGPUPostFXManager('webgpu', false)
    const enable = vi.fn()

    manager.registerEffect({
      id: 'webgpu-bloom',
      enable,
    })

    await expect(manager.enableEffect('webgpu-bloom')).rejects.toMatchObject({
      payload: {
        code: WEBGPU_POSTFX_ERROR_CODES.FEATURE_DISABLED,
        level: 'error',
        module: 'WebGPUPostFXManager',
        phase: 'runtime',
        action: 'enableEffect',
        context: {
          effectId: 'webgpu-bloom',
          requiredBackend: 'webgpu',
          activeBackend: 'webgpu',
        },
      },
    })

    expect(enable).not.toHaveBeenCalled()
    expect(manager.state.support).toEqual({
      activeBackend: 'webgpu',
      mode: 'unsupported',
      reason: 'WebGPUPostFXManager is disabled by config.features.webgpuPostfx.enabled.',
    })
    expect(diagnosticsManager.getSnapshot().recentDegradations).toEqual([
      expect.objectContaining({
        module: 'WebGPUPostFXManager',
        target: 'webgpu-postfx',
        kind: 'feature-disabled',
      }),
    ])
  })

  it('rejects effect enable on unsupported backends and records structured failures', async () => {
    const { manager, diagnosticsManager } = createWebGPUPostFXManager('webgl')

    manager.registerEffect({
      id: 'webgpu-bloom',
      enable: vi.fn(),
    })

    await expect(manager.enableEffect('webgpu-bloom')).rejects.toMatchObject({
      payload: {
        code: WEBGPU_POSTFX_ERROR_CODES.BACKEND_UNSUPPORTED,
        level: 'error',
        module: 'WebGPUPostFXManager',
        phase: 'runtime',
        action: 'enableEffect',
        context: {
          effectId: 'webgpu-bloom',
          requiredBackend: 'webgpu',
          activeBackend: 'webgl',
        },
      },
    })

    expect(manager.state.support).toEqual({
      activeBackend: 'webgl',
      mode: 'unsupported',
      reason:
        'WebGPUPostFXManager requires an active "webgpu" backend before WebGPU post-FX effects can be enabled.',
    })
    expect(diagnosticsManager.getSnapshot().recentErrors).toEqual([
      expect.objectContaining({
        code: WEBGPU_POSTFX_ERROR_CODES.BACKEND_UNSUPPORTED,
        module: 'WebGPUPostFXManager',
        action: 'enableEffect',
      }),
    ])
  })

  it('rolls back acquired pipelines when a later pipeline acquire fails', async () => {
    const { manager } = createWebGPUPostFXManager('webgpu')
    const releaseComposite = vi.fn(async () => undefined)

    manager.registerPipeline({
      id: 'bloom-setup',
      kind: 'compute',
      stage: 'setup',
      acquire: vi.fn(async () => undefined),
      release: releaseComposite,
    })
    manager.registerPipeline({
      id: 'bloom-main',
      kind: 'render',
      stage: 'main',
      acquire: vi.fn(async () => {
        throw new Error('render pipeline compile failed')
      }),
      release: vi.fn(async () => undefined),
    })
    manager.registerEffect({
      id: 'webgpu-bloom',
      pipelineBindings: [
        {
          pipelineId: 'bloom-setup',
          stage: 'setup',
        },
        {
          pipelineId: 'bloom-main',
          stage: 'main',
        },
      ],
      enable: vi.fn(),
    })

    await expect(manager.enableEffect('webgpu-bloom')).rejects.toMatchObject({
      payload: {
        code: WEBGPU_POSTFX_ERROR_CODES.EFFECT_BINDING_FAILED,
        context: expect.objectContaining({
          effectId: 'webgpu-bloom',
          pipelineId: 'bloom-main',
        }),
      },
    })

    expect(releaseComposite).toHaveBeenCalledOnce()
    expect(manager.state.activeBindingCount).toBe(0)
    expect(manager.state.effects[0]).toMatchObject({
      id: 'webgpu-bloom',
      status: 'failed',
      boundPipelineCount: 0,
    })
    expect(manager.state.pipelines[1]).toMatchObject({
      id: 'bloom-main',
      lastErrorMessage: 'render pipeline compile failed',
    })
  })

  it('rejects pipeline binding stage mismatches before pipeline acquire', async () => {
    const { manager } = createWebGPUPostFXManager('webgpu')
    const acquire = vi.fn(async () => undefined)

    manager.registerPipeline({
      id: 'bloom-main',
      kind: 'render',
      stage: 'main',
      acquire,
    })
    manager.registerEffect({
      id: 'webgpu-bloom',
      pipelineBindings: [
        {
          pipelineId: 'bloom-main',
          stage: 'composite',
        },
      ],
      enable: vi.fn(),
    })

    await expect(manager.enableEffect('webgpu-bloom')).rejects.toMatchObject({
      payload: {
        code: WEBGPU_POSTFX_ERROR_CODES.EFFECT_BINDING_FAILED,
        message:
          'WebGPU post-FX effect "webgpu-bloom" contains a pipeline binding stage mismatch for pipeline "bloom-main".',
        context: expect.objectContaining({
          effectId: 'webgpu-bloom',
          pipelineId: 'bloom-main',
          bindingStage: 'composite',
          pipelineStage: 'main',
        }),
      },
    })

    expect(acquire).not.toHaveBeenCalled()
    expect(manager.state.activeBindingCount).toBe(0)
    expect(manager.state.activePostProcessingBindingCount).toBe(0)
  })

  it('rejects incompatible pipeline kind and stage contracts before pipeline acquire', async () => {
    const { manager } = createWebGPUPostFXManager('webgpu')
    const acquire = vi.fn(async () => undefined)

    manager.registerPipeline({
      id: 'compute-composite',
      kind: 'compute',
      stage: 'composite',
      acquire,
    })
    manager.registerEffect({
      id: 'webgpu-bloom',
      pipelineBindings: [
        {
          pipelineId: 'compute-composite',
          stage: 'composite',
        },
      ],
      enable: vi.fn(),
    })

    await expect(manager.enableEffect('webgpu-bloom')).rejects.toMatchObject({
      payload: {
        code: WEBGPU_POSTFX_ERROR_CODES.EFFECT_BINDING_FAILED,
        message:
          'WebGPU post-FX effect "webgpu-bloom" contains an incompatible pipeline kind/stage contract for pipeline "compute-composite".',
        context: expect.objectContaining({
          effectId: 'webgpu-bloom',
          pipelineId: 'compute-composite',
          pipelineKind: 'compute',
          pipelineStage: 'composite',
        }),
      },
    })

    expect(acquire).not.toHaveBeenCalled()
    expect(manager.state.activeBindingCount).toBe(0)
    expect(manager.state.activePostProcessingBindingCount).toBe(0)
  })

  it('inherits pipeline stage metadata when a pipeline binding omits stage', async () => {
    const { manager } = createWebGPUPostFXManager('webgpu')
    const acquire = vi.fn(async () => undefined)

    manager.registerPipeline({
      id: 'bloom-composite',
      kind: 'render',
      stage: 'composite',
      acquire,
    })
    manager.registerEffect({
      id: 'webgpu-bloom',
      pipelineBindings: [
        {
          pipelineId: 'bloom-composite',
          alias: 'composite',
        },
      ],
      enable: vi.fn(async () => undefined),
    })

    await expect(manager.enableEffect('webgpu-bloom')).resolves.toBeUndefined()

    expect(acquire).toHaveBeenCalledWith({
      backend: 'webgpu',
      effectId: 'webgpu-bloom',
      enableCount: 1,
      pipelineId: 'bloom-composite',
      stage: 'composite',
      alias: 'composite',
    })
    expect(manager.state.effects[0]).toMatchObject({
      id: 'webgpu-bloom',
      status: 'enabled',
      boundPipelines: [
        {
          pipelineId: 'bloom-composite',
          pipelineKind: 'render',
          stage: 'composite',
          alias: 'composite',
        },
      ],
    })
  })

  it('rejects duplicated pipeline binding targets within the same effect', async () => {
    const { manager } = createWebGPUPostFXManager('webgpu')
    const acquire = vi.fn(async () => undefined)

    manager.registerPipeline({
      id: 'bloom-main',
      kind: 'render',
      stage: 'main',
      acquire,
    })
    manager.registerEffect({
      id: 'webgpu-bloom',
      pipelineBindings: [
        {
          pipelineId: 'bloom-main',
          alias: 'primary',
        },
        {
          pipelineId: 'bloom-main',
          alias: 'secondary',
        },
      ],
      enable: vi.fn(),
    })

    await expect(manager.enableEffect('webgpu-bloom')).rejects.toMatchObject({
      payload: {
        code: WEBGPU_POSTFX_ERROR_CODES.EFFECT_BINDING_FAILED,
        message:
          'WebGPU post-FX effect "webgpu-bloom" contains a duplicated pipeline binding target "bloom-main".',
        context: expect.objectContaining({
          effectId: 'webgpu-bloom',
          pipelineId: 'bloom-main',
        }),
      },
    })

    expect(acquire).not.toHaveBeenCalled()
    expect(manager.state.activeBindingCount).toBe(0)
    expect(manager.state.activePostProcessingBindingCount).toBe(0)
  })

  it('rejects duplicated pipeline binding aliases within the same effect', async () => {
    const { manager } = createWebGPUPostFXManager('webgpu')

    manager.registerPipeline({
      id: 'bloom-setup',
      kind: 'compute',
      stage: 'setup',
    })
    manager.registerPipeline({
      id: 'bloom-main',
      kind: 'render',
      stage: 'main',
    })
    manager.registerEffect({
      id: 'webgpu-bloom',
      pipelineBindings: [
        {
          pipelineId: 'bloom-setup',
          stage: 'setup',
          alias: 'shared-pipeline',
        },
        {
          pipelineId: 'bloom-main',
          stage: 'main',
          alias: 'shared-pipeline',
        },
      ],
      enable: vi.fn(),
    })

    await expect(manager.enableEffect('webgpu-bloom')).rejects.toMatchObject({
      payload: {
        code: WEBGPU_POSTFX_ERROR_CODES.EFFECT_BINDING_FAILED,
        message:
          'WebGPU post-FX effect "webgpu-bloom" contains a duplicated pipeline binding alias "shared-pipeline".',
        context: expect.objectContaining({
          effectId: 'webgpu-bloom',
          pipelineId: 'bloom-main',
          alias: 'shared-pipeline',
        }),
      },
    })

    expect(manager.state.activeBindingCount).toBe(0)
    expect(manager.state.activePostProcessingBindingCount).toBe(0)
  })

  it('rolls back coordinated post-processing bindings when a later coordination step fails', async () => {
    const { manager, postProcessingCoordinator } = createWebGPUPostFXManager('webgpu')

    manager.registerPipeline({
      id: 'bloom-composite',
      kind: 'render',
      stage: 'composite',
      acquire: vi.fn(async () => undefined),
      release: vi.fn(async () => undefined),
    })
    ;(
      postProcessingCoordinator.applyOutputStyle as ReturnType<typeof vi.fn>
    ).mockImplementation(() => {
      throw new Error('output controls unavailable')
    })
    manager.registerEffect({
      id: 'webgpu-bloom',
      pipelineBindings: [
        {
          pipelineId: 'bloom-composite',
          stage: 'composite',
        },
      ],
      postProcessingBindings: [
        {
          id: 'quality-profile',
          kind: 'quality-profile',
          value: 'quality',
        },
        {
          id: 'output-style',
          kind: 'output-style',
          value: 'filmic',
        },
      ],
      enable: vi.fn(),
    })

    await expect(manager.enableEffect('webgpu-bloom')).rejects.toMatchObject({
      payload: {
        code: WEBGPU_POSTFX_ERROR_CODES.POSTPROCESSING_COORDINATION_FAILED,
        context: expect.objectContaining({
          effectId: 'webgpu-bloom',
          bindingId: 'output-style',
          bindingKind: 'output-style',
        }),
      },
    })

    expect(postProcessingCoordinator.applyQualityProfile).toHaveBeenCalledWith('quality')
    expect(postProcessingCoordinator.applyQualityProfile).toHaveBeenLastCalledWith(null)
    expect(manager.state.activeBindingCount).toBe(0)
    expect(manager.state.activePostProcessingBindingCount).toBe(0)
    expect(manager.state.effects[0]).toMatchObject({
      id: 'webgpu-bloom',
      status: 'failed',
      boundPostProcessingCount: 0,
    })
  })

  it('rejects duplicated post-processing binding kinds within the same effect', async () => {
    const { manager } = createWebGPUPostFXManager('webgpu')

    manager.registerPipeline({
      id: 'bloom-composite',
      kind: 'render',
      stage: 'composite',
    })
    manager.registerEffect({
      id: 'webgpu-bloom',
      pipelineBindings: [
        {
          pipelineId: 'bloom-composite',
          stage: 'composite',
        },
      ],
      postProcessingBindings: [
        {
          id: 'quality-profile',
          kind: 'output-style',
          value: 'filmic',
        },
        {
          id: 'output-style',
          kind: 'output-style',
          value: 'vivid',
        },
      ],
      enable: vi.fn(),
    })

    await expect(manager.enableEffect('webgpu-bloom')).rejects.toMatchObject({
      payload: {
        code: WEBGPU_POSTFX_ERROR_CODES.POSTPROCESSING_BINDING_FAILED,
        message:
          'WebGPU post-FX effect "webgpu-bloom" contains a duplicated post-processing binding kind "output-style".',
        context: expect.objectContaining({
          effectId: 'webgpu-bloom',
          bindingId: 'output-style',
          bindingKind: 'output-style',
        }),
      },
    })

    expect(manager.state.activeBindingCount).toBe(0)
    expect(manager.state.activePostProcessingBindingCount).toBe(0)
  })

  it('rejects duplicated post-processing binding aliases within the same effect', async () => {
    const { manager } = createWebGPUPostFXManager('webgpu')

    manager.registerPipeline({
      id: 'bloom-composite',
      kind: 'render',
      stage: 'composite',
    })
    manager.registerEffect({
      id: 'webgpu-bloom',
      pipelineBindings: [
        {
          pipelineId: 'bloom-composite',
          stage: 'composite',
        },
      ],
      postProcessingBindings: [
        {
          id: 'quality-profile',
          kind: 'quality-profile',
          alias: 'shared-binding',
          value: 'quality',
        },
        {
          id: 'output-style',
          kind: 'output-style',
          alias: 'shared-binding',
          value: 'filmic',
        },
      ],
      enable: vi.fn(),
    })

    await expect(manager.enableEffect('webgpu-bloom')).rejects.toMatchObject({
      payload: {
        code: WEBGPU_POSTFX_ERROR_CODES.POSTPROCESSING_BINDING_FAILED,
        message:
          'WebGPU post-FX effect "webgpu-bloom" contains a duplicated post-processing binding alias "shared-binding".',
        context: expect.objectContaining({
          effectId: 'webgpu-bloom',
          bindingId: 'output-style',
          alias: 'shared-binding',
        }),
      },
    })

    expect(manager.state.activeBindingCount).toBe(0)
    expect(manager.state.activePostProcessingBindingCount).toBe(0)
  })

  it('blocks conflicting post-processing coordination across effects', async () => {
    const { manager } = createWebGPUPostFXManager('webgpu')
    let resolveEnable: (() => void) | null = null

    manager.registerPipeline({
      id: 'bloom-composite',
      kind: 'render',
      stage: 'composite',
    })
    manager.registerPipeline({
      id: 'outline-main',
      kind: 'render',
      stage: 'main',
    })
    manager.registerEffect({
      id: 'webgpu-bloom',
      pipelineBindings: [
        {
          pipelineId: 'bloom-composite',
          stage: 'composite',
        },
      ],
      postProcessingBindings: [
        {
          id: 'output-style',
          kind: 'output-style',
          value: 'filmic',
        },
      ],
      enable: () =>
        new Promise<void>((resolve) => {
          resolveEnable = resolve
        }),
    })
    manager.registerEffect({
      id: 'webgpu-outline',
      pipelineBindings: [
        {
          pipelineId: 'outline-main',
          stage: 'main',
        },
      ],
      postProcessingBindings: [
        {
          id: 'output-style',
          kind: 'output-style',
          value: 'vivid',
        },
      ],
      enable: vi.fn(),
    })

    const pendingEnable = manager.enableEffect('webgpu-bloom')
    await vi.waitFor(() => {
      expect(resolveEnable).not.toBeNull()
    })

    await expect(manager.enableEffect('webgpu-outline')).rejects.toMatchObject({
      payload: {
        code: WEBGPU_POSTFX_ERROR_CODES.POSTPROCESSING_BINDING_FAILED,
        context: expect.objectContaining({
          effectId: 'webgpu-outline',
          ownerEffectId: 'webgpu-bloom',
        }),
      },
    })

    resolveEnable!()
    await expect(pendingEnable).resolves.toBeUndefined()
    await expect(manager.disableEffect('webgpu-bloom')).resolves.toBe(true)
  })

  it('blocks conflicting pipeline claims across effects and records structured enable failures', async () => {
    const { manager, diagnosticsManager } = createWebGPUPostFXManager('webgpu')
    let resolveEnable: (() => void) | null = null
    const failure = new Error('bind group layout compile failed')

    manager.registerPipeline({
      id: 'bloom-composite',
      kind: 'render',
      stage: 'composite',
    })
    manager.registerEffect({
      id: 'webgpu-bloom',
      pipelineBindings: [
        {
          pipelineId: 'bloom-composite',
          stage: 'composite',
        },
      ],
      enable: () =>
        new Promise<void>((resolve) => {
          resolveEnable = resolve
        }),
    })
    manager.registerEffect({
      id: 'webgpu-outline',
      pipelineBindings: [
        {
          pipelineId: 'bloom-composite',
          stage: 'composite',
        },
      ],
      enable: async () => {
        throw failure
      },
    })

    const pendingEnable = manager.enableEffect('webgpu-bloom')

    await expect(manager.enableEffect('webgpu-outline')).rejects.toMatchObject({
      payload: {
        code: WEBGPU_POSTFX_ERROR_CODES.EFFECT_BINDING_FAILED,
        context: expect.objectContaining({
          effectId: 'webgpu-outline',
          pipelineId: 'bloom-composite',
          ownerEffectIds: ['webgpu-bloom'],
        }),
      },
    })
    expect(manager.state.activeBindingCount).toBe(1)

    expect(resolveEnable).not.toBeNull()
    resolveEnable!()
    await expect(pendingEnable).resolves.toBeUndefined()
    await expect(manager.disableEffect('webgpu-bloom')).resolves.toBe(true)

    manager.registerPipeline({
      id: 'outline-main',
      kind: 'render',
      stage: 'main',
    })
    manager.registerEffect({
      id: 'webgpu-failed',
      pipelineBindings: [
        {
          pipelineId: 'outline-main',
          stage: 'main',
        },
      ],
      enable: async () => {
        throw failure
      },
    })

    await expect(manager.enableEffect('webgpu-failed')).rejects.toMatchObject({
      payload: {
        code: WEBGPU_POSTFX_ERROR_CODES.EFFECT_ENABLE_FAILED,
        level: 'error',
        module: 'WebGPUPostFXManager',
        phase: 'runtime',
        action: 'enableEffect',
        cause: failure,
        context: expect.objectContaining({
          effectId: 'webgpu-failed',
          backend: 'webgpu',
          enableCount: 1,
          boundPipelineCount: 1,
        }),
      },
    })

    expect(diagnosticsManager.getSnapshot().recentErrors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: WEBGPU_POSTFX_ERROR_CODES.EFFECT_ENABLE_FAILED,
          module: 'WebGPUPostFXManager',
          action: 'enableEffect',
          cause: failure,
        }),
      ])
    )
  })
})
