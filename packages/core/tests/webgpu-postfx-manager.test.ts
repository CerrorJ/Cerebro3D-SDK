import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DiagnosticsManager } from '../src/diagnostics/DiagnosticsManager'
import { Logger } from '../src/diagnostics/Logger'
import { WEBGPU_POSTFX_ERROR_CODES } from '../src/diagnostics/error-codes'
import type { PostProcessingState } from '../src/postprocessing/types'
import type { RenderBackendState } from '../src/render/types'
import { createBasicWebGPUPostFXProvider } from '../src/postfx/BasicWebGPUPostFXProvider'
import { createWebGPUPostFXProvider } from '../src/postfx/WebGPUPostFXProvider'
import type { WebGPUPostFXProviderEffectRuntime } from '../src/postfx/WebGPUPostFXProvider'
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
          providerDescriptor: null,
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
          lastApplyResult: null,
          providerAttached: false,
          boundPipelineCount: 0,
          boundPipelines: [
            {
              pipelineId: 'bloom-composite',
              pipelineLabel: 'Bloom Composite',
              pipelineKind: 'render',
              stage: 'composite',
              alias: 'composite',
              providerDescriptor: null,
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
          providerDescriptor: null,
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

  it('drives a webgpu post-fx provider through pipeline and effect lifecycle', async () => {
    const { manager } = createWebGPUPostFXManager('webgpu')
    const createPipeline = vi.fn(async () => undefined)
    const acquirePipeline = vi.fn(async () => undefined)
    const applyEffect = vi.fn(async () => undefined)
    const releasePipeline = vi.fn(async () => undefined)
    const disposePipeline = vi.fn(async () => undefined)
    const provider = createBasicWebGPUPostFXProvider({
      createPipeline,
      acquirePipeline,
      applyEffect,
      releasePipeline,
      disposePipeline,
    })
    const enable = vi.fn(async () => undefined)
    const disable = vi.fn(async () => undefined)

    manager.registerPipeline({
      id: 'bloom-composite',
      label: 'Bloom Composite',
      kind: 'render',
      stage: 'composite',
      providerDescriptor: {
        label: '  Bloom Composite Pass  ',
        shaderCode: ' @fragment fn main() {} ',
        entryPoint: '  main  ',
        colorFormat: '  rgba16float  ',
        depthFormat: '  depth24plus  ',
        blendMode: 'alpha',
      },
    })
    manager.registerEffect({
      id: 'webgpu-bloom',
      label: 'WebGPU Bloom',
      provider,
      pipelineBindings: [
        {
          pipelineId: 'bloom-composite',
          stage: 'composite',
          alias: 'composite',
        },
      ],
      postProcessingBindings: [
        {
          id: 'output-style',
          kind: 'output-style',
          value: 'filmic',
        },
      ],
      enable,
      disable,
    })

    await expect(manager.enableEffect('webgpu-bloom')).resolves.toBeUndefined()

    const pipelineContext = expect.objectContaining({
      backend: 'webgpu',
      effectId: 'webgpu-bloom',
      effectLabel: 'WebGPU Bloom',
      enableCount: 1,
      pipeline: expect.objectContaining({
        pipelineId: 'bloom-composite',
        pipelineLabel: 'Bloom Composite',
        pipelineKind: 'render',
        stage: 'composite',
        alias: 'composite',
        providerDescriptor: {
          label: 'Bloom Composite Pass',
          shaderCode: '@fragment fn main() {}',
          entryPoint: 'main',
          workgroups: null,
          colorFormat: 'rgba16float',
          depthFormat: 'depth24plus',
          blendMode: 'alpha',
        },
      }),
      pipelineBindings: [
        expect.objectContaining({
          pipelineId: 'bloom-composite',
          stage: 'composite',
        }),
      ],
      postProcessingBindings: [
        expect.objectContaining({
          id: 'output-style',
          kind: 'output-style',
          value: 'filmic',
        }),
      ],
    })
    expect(createPipeline).toHaveBeenCalledWith(pipelineContext)
    expect(acquirePipeline).toHaveBeenCalledWith(pipelineContext)
    expect(applyEffect).toHaveBeenCalledWith(
      expect.objectContaining({
        backend: 'webgpu',
        effectId: 'webgpu-bloom',
        effectLabel: 'WebGPU Bloom',
        enableCount: 1,
        pipelineBindings: [
          expect.objectContaining({
            pipelineId: 'bloom-composite',
          }),
        ],
      })
    )
    expect(manager.state.effects[0]).toMatchObject({
      id: 'webgpu-bloom',
      status: 'enabled',
      providerAttached: true,
      lastApplyResult: {
        status: 'applied',
        label: 'WebGPU Bloom',
        metrics: {
          pipelineCount: 1,
          postProcessingBindingCount: 1,
          computePipelineCount: null,
          renderPipelineCount: null,
          submittedCommandBufferCount: null,
          gpuErrorCount: null,
          durationMs: expect.any(Number),
        },
        messages: [],
        enableCount: 1,
        backend: 'webgpu',
      },
      boundPipelines: [
        expect.objectContaining({
          providerDescriptor: {
            label: 'Bloom Composite Pass',
            shaderCode: '@fragment fn main() {}',
            entryPoint: 'main',
            workgroups: null,
            colorFormat: 'rgba16float',
            depthFormat: 'depth24plus',
            blendMode: 'alpha',
          },
        }),
      ],
    })
    expect(provider.getSnapshot()).toMatchObject({
      activeEffectCount: 1,
      effects: [
        {
          effectId: 'webgpu-bloom',
          effectLabel: 'WebGPU Bloom',
          enableCount: 1,
          pipelineCount: 1,
          acquiredPipelineIds: ['bloom-composite'],
          applied: true,
        },
      ],
    })

    await expect(manager.disableEffect('webgpu-bloom')).resolves.toBe(true)

    expect(disable).toHaveBeenCalledOnce()
    expect(releasePipeline).toHaveBeenCalledWith(pipelineContext)
    expect(disposePipeline).toHaveBeenCalledWith(pipelineContext)
    expect(provider.getSnapshot()).toEqual({
      activeEffectCount: 0,
      effects: [],
    })
  })

  it('records webgpu post-fx provider apply results on effect snapshots', async () => {
    const { manager } = createWebGPUPostFXManager('webgpu')
    const provider = createBasicWebGPUPostFXProvider({
      applyEffect: vi.fn(async () => ({
        status: 'applied' as const,
        label: '  Bloom Apply  ',
        metrics: {
          pipelineCount: 1,
          postProcessingBindingCount: 0,
          renderPipelineCount: 1,
          submittedCommandBufferCount: 1,
          durationMs: 0.5,
        },
        messages: [' applied ', ''],
      })),
    })

    manager.registerPipeline({
      id: 'bloom-composite',
      kind: 'render',
      stage: 'composite',
    })
    manager.registerEffect({
      id: 'webgpu-bloom',
      provider,
      pipelineBindings: [
        {
          pipelineId: 'bloom-composite',
          stage: 'composite',
        },
      ],
      enable: vi.fn(async () => undefined),
    })

    await expect(manager.enableEffect('webgpu-bloom')).resolves.toBeUndefined()

    expect(manager.state.effects[0]).toMatchObject({
      id: 'webgpu-bloom',
      status: 'enabled',
      lastApplyResult: {
        status: 'applied',
        label: 'Bloom Apply',
        metrics: {
          pipelineCount: 1,
          postProcessingBindingCount: 0,
          computePipelineCount: null,
          renderPipelineCount: 1,
          submittedCommandBufferCount: 1,
          gpuErrorCount: null,
          durationMs: 0.5,
        },
        messages: ['applied'],
        enableCount: 1,
        backend: 'webgpu',
      },
    })
  })

  it('rejects invalid webgpu post-fx provider apply results', async () => {
    const { manager } = createWebGPUPostFXManager('webgpu')

    manager.registerPipeline({
      id: 'bloom-composite',
      kind: 'render',
      stage: 'composite',
    })
    manager.registerEffect({
      id: 'webgpu-bloom',
      provider: createBasicWebGPUPostFXProvider({
        applyEffect: vi.fn(async () => ({
          metrics: {
            pipelineCount: -1,
          },
        })),
      }),
      pipelineBindings: [
        {
          pipelineId: 'bloom-composite',
          stage: 'composite',
        },
      ],
      enable: vi.fn(async () => undefined),
    })

    await expect(manager.enableEffect('webgpu-bloom')).rejects.toMatchObject({
      payload: {
        code: WEBGPU_POSTFX_ERROR_CODES.EFFECT_ENABLE_FAILED,
        message:
          'WebGPU post-FX provider apply result for effect "webgpu-bloom" contains an invalid metric "pipelineCount".',
        context: expect.objectContaining({
          effectId: 'webgpu-bloom',
          backend: 'webgpu',
          enableCount: 1,
          field: 'pipelineCount',
        }),
      },
    })
  })

  it('creates shader-backed render pipeline runtime through the webgpu post-fx provider prototype', async () => {
    const { manager } = createWebGPUPostFXManager('webgpu')
    const shaderModule = {}
    const renderPipeline = {}
    const createShaderModule = vi.fn(() => shaderModule)
    const createRenderPipeline = vi.fn(() => renderPipeline)
    const createPipeline = vi.fn(async () => undefined)
    const acquirePipeline = vi.fn(async () => undefined)
    const applyEffect = vi.fn(async () => undefined)
    const releasePipeline = vi.fn(async () => undefined)
    const disposePipeline = vi.fn(async () => undefined)
    const provider = createWebGPUPostFXProvider({
      device: {
        createShaderModule,
        createRenderPipeline,
      },
      createPipeline,
      acquirePipeline,
      applyEffect,
      releasePipeline,
      disposePipeline,
    })

    manager.registerPipeline({
      id: 'bloom-composite',
      label: 'Bloom Composite',
      kind: 'render',
      stage: 'composite',
      providerDescriptor: {
        label: 'Bloom Composite Pass',
        shaderCode: '@fragment fn main() {}',
        entryPoint: 'main',
        colorFormat: 'rgba16float',
        depthFormat: 'depth24plus',
        blendMode: 'alpha',
      },
    })
    manager.registerEffect({
      id: 'webgpu-bloom',
      provider,
      pipelineBindings: [
        {
          pipelineId: 'bloom-composite',
          stage: 'composite',
        },
      ],
      enable: vi.fn(async () => undefined),
    })

    await expect(manager.enableEffect('webgpu-bloom')).resolves.toBeUndefined()

    expect(createShaderModule).toHaveBeenCalledWith({
      label: 'Bloom Composite Pass',
      code: '@fragment fn main() {}',
    })
    expect(createRenderPipeline).toHaveBeenCalledWith({
      label: 'Bloom Composite Pass',
      layout: 'auto',
      vertex: { module: shaderModule, entryPoint: 'main' },
      fragment: {
        module: shaderModule,
        entryPoint: 'main',
        targets: [
          {
            format: 'rgba16float',
            blend: {
              color: { operation: 'add', srcFactor: 'src-alpha', dstFactor: 'one-minus-src-alpha' },
              alpha: { operation: 'add', srcFactor: 'one', dstFactor: 'one-minus-src-alpha' },
            },
          },
        ],
      },
      depthStencil: {
        format: 'depth24plus',
        depthWriteEnabled: false,
        depthCompare: 'always',
      },
    })
    expect(createPipeline).toHaveBeenCalledWith(
      expect.objectContaining({
        effectId: 'webgpu-bloom',
        pipeline: expect.objectContaining({
          pipelineId: 'bloom-composite',
        }),
      }),
      expect.objectContaining({
        shaderModule,
        computePipeline: null,
        renderPipeline,
        acquired: true,
      })
    )
    expect(acquirePipeline).toHaveBeenCalledWith(
      expect.any(Object),
      expect.objectContaining({
        renderPipeline,
        acquired: true,
      })
    )
    expect(applyEffect).toHaveBeenCalledWith(
      expect.objectContaining({
        effectId: 'webgpu-bloom',
      }),
      {
        pipelines: [
          expect.objectContaining({
            renderPipeline,
            acquired: true,
          }),
        ],
      }
    )

    await expect(manager.disableEffect('webgpu-bloom')).resolves.toBe(true)
    expect(releasePipeline).toHaveBeenCalledWith(
      expect.any(Object),
      expect.objectContaining({
        renderPipeline,
        acquired: false,
      })
    )
    expect(disposePipeline).toHaveBeenCalledWith(
      expect.any(Object),
      expect.objectContaining({
        renderPipeline,
        acquired: false,
      })
    )
  })

  it('creates shader-backed compute pipeline runtime through the webgpu post-fx provider prototype', async () => {
    const { manager } = createWebGPUPostFXManager('webgpu')
    const shaderModule = {}
    const computePipeline = {}
    const createShaderModule = vi.fn(() => shaderModule)
    const createComputePipeline = vi.fn(() => computePipeline)
    const applyEffect = vi.fn(async () => undefined)
    const provider = createWebGPUPostFXProvider({
      device: {
        createShaderModule,
        createComputePipeline,
      },
      applyEffect,
    })

    manager.registerPipeline({
      id: 'bloom-setup',
      label: 'Bloom Setup',
      kind: 'compute',
      stage: 'setup',
      providerDescriptor: {
        label: 'Bloom Setup Compute',
        shaderCode: '@compute @workgroup_size(1) fn main() {}',
        entryPoint: 'main',
        workgroups: [2, 3, 4],
      },
    })
    manager.registerEffect({
      id: 'webgpu-bloom',
      provider,
      pipelineBindings: [
        {
          pipelineId: 'bloom-setup',
          stage: 'setup',
        },
      ],
      enable: vi.fn(async () => undefined),
    })

    await expect(manager.enableEffect('webgpu-bloom')).resolves.toBeUndefined()

    expect(createShaderModule).toHaveBeenCalledWith({
      label: 'Bloom Setup Compute',
      code: '@compute @workgroup_size(1) fn main() {}',
    })
    expect(createComputePipeline).toHaveBeenCalledWith({
      label: 'Bloom Setup Compute',
      layout: 'auto',
      compute: {
        module: shaderModule,
        entryPoint: 'main',
      },
    })
    expect(applyEffect).toHaveBeenCalledWith(
      expect.any(Object),
      {
        pipelines: [
          expect.objectContaining({
            shaderModule,
            computePipeline,
            renderPipeline: null,
            acquired: true,
          }),
        ],
      }
    )
  })

  it('auto dispatches compute pipeline commands through the webgpu post-fx provider prototype', async () => {
    const { manager } = createWebGPUPostFXManager('webgpu')
    const shaderModule = {}
    const computePipeline = {}
    const commandBuffer = {}
    const submittedWorkDone = Promise.resolve()
    const computePass = {
      setPipeline: vi.fn(),
      dispatchWorkgroups: vi.fn(),
      end: vi.fn(),
    }
    const commandEncoder = {
      beginComputePass: vi.fn(() => computePass),
      beginRenderPass: vi.fn(),
      finish: vi.fn(() => commandBuffer),
    }
    const queue = {
      submit: vi.fn(),
      onSubmittedWorkDone: vi.fn(() => submittedWorkDone),
    }
    const applyEffect = vi.fn(async () => undefined)
    const provider = createWebGPUPostFXProvider({
      device: {
        createShaderModule: vi.fn(() => shaderModule),
        createComputePipeline: vi.fn(() => computePipeline),
        createCommandEncoder: vi.fn(() => commandEncoder),
        queue,
      },
      autoDispatch: true,
      awaitSubmittedWorkDone: true,
      applyEffect,
    })

    manager.registerPipeline({
      id: 'bloom-setup',
      kind: 'compute',
      stage: 'setup',
      providerDescriptor: {
        label: 'Bloom Setup Compute',
        shaderCode: '@compute @workgroup_size(1) fn main() {}',
        entryPoint: 'main',
        workgroups: [4, 2, 1],
      },
    })
    manager.registerEffect({
      id: 'webgpu-bloom',
      provider,
      pipelineBindings: [
        {
          pipelineId: 'bloom-setup',
          stage: 'setup',
        },
      ],
      enable: vi.fn(async () => undefined),
    })

    await expect(manager.enableEffect('webgpu-bloom')).resolves.toBeUndefined()

    expect(commandEncoder.beginComputePass).toHaveBeenCalledWith({
      label: 'Bloom Setup Compute',
    })
    expect(computePass.setPipeline).toHaveBeenCalledWith(computePipeline)
    expect(computePass.dispatchWorkgroups).toHaveBeenCalledWith(4, 2, 1)
    expect(computePass.end).toHaveBeenCalledOnce()
    expect(commandEncoder.finish).toHaveBeenCalledOnce()
    expect(queue.submit).toHaveBeenCalledWith([commandBuffer])
    expect(queue.onSubmittedWorkDone).toHaveBeenCalledOnce()
    expect(applyEffect).toHaveBeenCalledWith(
      expect.any(Object),
      {
        pipelines: [
          expect.objectContaining({
            commandEncoder,
            computePass,
            renderPass: null,
            commandBuffer,
            submittedWorkDone,
          }),
        ],
      }
    )
  })

  it('captures gpu error scopes during webgpu post-fx command submission', async () => {
    const { manager } = createWebGPUPostFXManager('webgpu')
    const shaderModule = {}
    const computePipeline = {}
    const commandBuffer = {}
    const gpuError = {
      message: 'dispatch validation failed',
    }
    const computePass = {
      setPipeline: vi.fn(),
      dispatchWorkgroups: vi.fn(),
      end: vi.fn(),
    }
    const commandEncoder = {
      beginComputePass: vi.fn(() => computePass),
      beginRenderPass: vi.fn(),
      finish: vi.fn(() => commandBuffer),
    }
    const queue = {
      submit: vi.fn(),
    }
    const pushErrorScope = vi.fn()
    const popErrorScope = vi.fn(async () => gpuError)
    const applyEffect = vi.fn(
      async (
        _context: unknown,
        _runtime: WebGPUPostFXProviderEffectRuntime
      ) => undefined
    )
    const provider = createWebGPUPostFXProvider({
      device: {
        createShaderModule: vi.fn(() => shaderModule),
        createComputePipeline: vi.fn(() => computePipeline),
        createCommandEncoder: vi.fn(() => commandEncoder),
        pushErrorScope,
        popErrorScope,
        queue,
      },
      autoDispatch: true,
      errorScope: 'validation',
      applyEffect,
    })

    manager.registerPipeline({
      id: 'bloom-setup',
      kind: 'compute',
      stage: 'setup',
      providerDescriptor: {
        label: 'Bloom Setup Compute',
        shaderCode: '@compute @workgroup_size(1) fn main() {}',
        entryPoint: 'main',
        workgroups: [1, 1, 1],
      },
    })
    manager.registerEffect({
      id: 'webgpu-bloom',
      provider,
      pipelineBindings: [
        {
          pipelineId: 'bloom-setup',
          stage: 'setup',
        },
      ],
      enable: vi.fn(async () => undefined),
    })

    await expect(manager.enableEffect('webgpu-bloom')).resolves.toBeUndefined()

    expect(pushErrorScope).toHaveBeenCalledWith('validation')
    expect(popErrorScope).toHaveBeenCalledTimes(2)
    expect(applyEffect).toHaveBeenCalledOnce()
    const runtime = applyEffect.mock.calls[0]![1].pipelines[0]!
    await expect(runtime.gpuErrorScope).resolves.toBe(gpuError)
    expect(runtime.gpuError).toBe(gpuError)
  })

  it('rolls back when awaited gpu error scope reports a webgpu post-fx command error', async () => {
    const { manager } = createWebGPUPostFXManager('webgpu')
    const shaderModule = {}
    const computePipeline = {}
    const commandBuffer = {}
    const computePass = {
      setPipeline: vi.fn(),
      dispatchWorkgroups: vi.fn(),
      end: vi.fn(),
    }
    const commandEncoder = {
      beginComputePass: vi.fn(() => computePass),
      beginRenderPass: vi.fn(),
      finish: vi.fn(() => commandBuffer),
    }
    const queue = {
      submit: vi.fn(),
    }
    const releasePipeline = vi.fn(async () => undefined)
    const disposePipeline = vi.fn(async () => undefined)
    const applyEffect = vi.fn(async () => undefined)
    const provider = createWebGPUPostFXProvider({
      device: {
        createShaderModule: vi.fn(() => shaderModule),
        createComputePipeline: vi.fn(() => computePipeline),
        createCommandEncoder: vi.fn(() => commandEncoder),
        pushErrorScope: vi.fn(),
        popErrorScope: vi.fn(async () => ({
          message: 'dispatch validation failed',
        })).mockResolvedValueOnce(null as never),
        queue,
      },
      autoDispatch: true,
      errorScope: 'validation',
      awaitErrorScope: true,
      applyEffect,
      releasePipeline,
      disposePipeline,
    })

    manager.registerPipeline({
      id: 'bloom-setup',
      kind: 'compute',
      stage: 'setup',
      providerDescriptor: {
        label: 'Bloom Setup Compute',
        shaderCode: '@compute @workgroup_size(1) fn main() {}',
        entryPoint: 'main',
        workgroups: [1, 1, 1],
      },
    })
    manager.registerEffect({
      id: 'webgpu-bloom',
      provider,
      pipelineBindings: [
        {
          pipelineId: 'bloom-setup',
          stage: 'setup',
        },
      ],
      enable: vi.fn(async () => undefined),
    })

    await expect(manager.enableEffect('webgpu-bloom')).rejects.toMatchObject({
      payload: {
        code: WEBGPU_POSTFX_ERROR_CODES.EFFECT_ENABLE_FAILED,
        cause: expect.objectContaining({
          message:
            'WebGPUPostFXProvider GPU validation error: dispatch validation failed',
        }),
      },
    })

    expect(applyEffect).not.toHaveBeenCalled()
    expect(releasePipeline).toHaveBeenCalledOnce()
    expect(disposePipeline).toHaveBeenCalledOnce()
    expect(manager.state).toMatchObject({
      activeBindingCount: 0,
      activePostProcessingBindingCount: 0,
    })
  })

  it('auto renders render pipeline commands through the webgpu post-fx provider prototype', async () => {
    const { manager } = createWebGPUPostFXManager('webgpu')
    const shaderModule = {}
    const renderPipeline = {}
    const commandBuffer = {}
    const textureView = {}
    const renderPass = {
      setPipeline: vi.fn(),
      draw: vi.fn(),
      end: vi.fn(),
    }
    const commandEncoder = {
      beginRenderPass: vi.fn(() => renderPass),
      finish: vi.fn(() => commandBuffer),
    }
    const queue = {
      submit: vi.fn(),
    }
    const applyEffect = vi.fn(async () => undefined)
    const renderPassDescriptor = vi.fn(() => ({
      label: 'Bloom Composite Pass',
      colorAttachments: [
        {
          view: textureView,
          loadOp: 'clear' as const,
          storeOp: 'store' as const,
        },
      ],
    }))
    const provider = createWebGPUPostFXProvider({
      device: {
        createShaderModule: vi.fn(() => shaderModule),
        createRenderPipeline: vi.fn(() => renderPipeline),
        createCommandEncoder: vi.fn(() => commandEncoder),
        queue,
      },
      autoRender: true,
      renderVertexCount: 6,
      renderInstanceCount: 2,
      renderPassDescriptor,
      applyEffect,
    })

    manager.registerPipeline({
      id: 'bloom-composite',
      kind: 'render',
      stage: 'composite',
      providerDescriptor: {
        label: 'Bloom Composite Pass',
        shaderCode: '@fragment fn main() {}',
        entryPoint: 'main',
        colorFormat: 'rgba16float',
      },
    })
    manager.registerEffect({
      id: 'webgpu-bloom',
      provider,
      pipelineBindings: [
        {
          pipelineId: 'bloom-composite',
          stage: 'composite',
        },
      ],
      enable: vi.fn(async () => undefined),
    })

    await expect(manager.enableEffect('webgpu-bloom')).resolves.toBeUndefined()

    expect(renderPassDescriptor).toHaveBeenCalledWith(
      expect.objectContaining({
        effectId: 'webgpu-bloom',
        pipeline: expect.objectContaining({
          pipelineId: 'bloom-composite',
        }),
      }),
      expect.objectContaining({
        renderPipeline,
      })
    )
    expect(commandEncoder.beginRenderPass).toHaveBeenCalledWith({
      label: 'Bloom Composite Pass',
      colorAttachments: [
        {
          view: textureView,
          loadOp: 'clear',
          storeOp: 'store',
        },
      ],
    })
    expect(renderPass.setPipeline).toHaveBeenCalledWith(renderPipeline)
    expect(renderPass.draw).toHaveBeenCalledWith(6, 2)
    expect(renderPass.end).toHaveBeenCalledOnce()
    expect(commandEncoder.finish).toHaveBeenCalledOnce()
    expect(queue.submit).toHaveBeenCalledWith([commandBuffer])
    expect(applyEffect).toHaveBeenCalledWith(
      expect.any(Object),
      {
        pipelines: [
          expect.objectContaining({
            commandEncoder,
            computePass: null,
            renderPass,
            commandBuffer,
          }),
        ],
      }
    )
  })

  it('auto submits mixed compute and render post-fx passes in pipeline order', async () => {
    const { manager } = createWebGPUPostFXManager('webgpu')
    const computeShaderModule = {}
    const renderShaderModule = {}
    const computePipeline = {}
    const renderPipeline = {}
    const commandBuffers = [{}, {}]
    const textureView = {}
    const computePass = {
      setPipeline: vi.fn(),
      dispatchWorkgroups: vi.fn(),
      end: vi.fn(),
    }
    const renderPass = {
      setPipeline: vi.fn(),
      draw: vi.fn(),
      end: vi.fn(),
    }
    const commandEncoders = [
      {
        beginComputePass: vi.fn(() => computePass),
        finish: vi.fn(() => commandBuffers[0]),
      },
      {
        beginRenderPass: vi.fn(() => renderPass),
        finish: vi.fn(() => commandBuffers[1]),
      },
    ]
    const queue = {
      submit: vi.fn(),
    }
    const createShaderModule = vi
      .fn()
      .mockReturnValueOnce(computeShaderModule)
      .mockReturnValueOnce(renderShaderModule)
    const createComputePipeline = vi.fn(() => computePipeline)
    const createRenderPipeline = vi.fn(() => renderPipeline)
    const createCommandEncoder = vi
      .fn()
      .mockReturnValueOnce(commandEncoders[0])
      .mockReturnValueOnce(commandEncoders[1])
    const applyEffect = vi.fn(async () => undefined)
    const renderPassDescriptor = vi.fn(() => ({
      label: 'Bloom Composite Pass',
      colorAttachments: [
        {
          view: textureView,
          loadOp: 'clear' as const,
          storeOp: 'store' as const,
        },
      ],
    }))
    const provider = createWebGPUPostFXProvider({
      device: {
        createShaderModule,
        createComputePipeline,
        createRenderPipeline,
        createCommandEncoder,
        queue,
      },
      autoDispatch: true,
      autoRender: true,
      renderVertexCount: 3,
      renderInstanceCount: 1,
      renderPassDescriptor,
      applyEffect,
    })

    manager.registerPipeline({
      id: 'bloom-prefilter',
      kind: 'compute',
      stage: 'setup',
      providerDescriptor: {
        label: 'Bloom Prefilter Compute',
        shaderCode: '@compute @workgroup_size(8, 8, 1) fn main() {}',
        entryPoint: 'main',
        workgroups: [2, 2, 1],
      },
    })
    manager.registerPipeline({
      id: 'bloom-composite',
      kind: 'render',
      stage: 'composite',
      providerDescriptor: {
        label: 'Bloom Composite Pass',
        shaderCode: '@fragment fn main() {}',
        entryPoint: 'main',
        colorFormat: 'rgba16float',
        blendMode: 'alpha',
      },
    })
    manager.registerEffect({
      id: 'webgpu-bloom',
      provider,
      pipelineBindings: [
        {
          pipelineId: 'bloom-prefilter',
          stage: 'setup',
          alias: 'prefilter',
        },
        {
          pipelineId: 'bloom-composite',
          stage: 'composite',
          alias: 'composite',
        },
      ],
      enable: vi.fn(async () => undefined),
    })

    await expect(manager.enableEffect('webgpu-bloom')).resolves.toBeUndefined()

    expect(createShaderModule).toHaveBeenNthCalledWith(1, {
      label: 'Bloom Prefilter Compute',
      code: '@compute @workgroup_size(8, 8, 1) fn main() {}',
    })
    expect(createShaderModule).toHaveBeenNthCalledWith(2, {
      label: 'Bloom Composite Pass',
      code: '@fragment fn main() {}',
    })
    expect(createComputePipeline).toHaveBeenCalledOnce()
    expect(createRenderPipeline).toHaveBeenCalledOnce()
    expect(createCommandEncoder).toHaveBeenCalledTimes(2)
    expect(computePass.setPipeline).toHaveBeenCalledWith(computePipeline)
    expect(computePass.dispatchWorkgroups).toHaveBeenCalledWith(2, 2, 1)
    expect(renderPass.setPipeline).toHaveBeenCalledWith(renderPipeline)
    expect(renderPass.draw).toHaveBeenCalledWith(3, 1)
    expect(queue.submit).toHaveBeenNthCalledWith(1, [commandBuffers[0]])
    expect(queue.submit).toHaveBeenNthCalledWith(2, [commandBuffers[1]])
    expect(renderPassDescriptor).toHaveBeenCalledWith(
      expect.objectContaining({
        effectId: 'webgpu-bloom',
        pipeline: expect.objectContaining({
          pipelineId: 'bloom-composite',
          pipelineKind: 'render',
        }),
      }),
      expect.objectContaining({
        renderPipeline,
      })
    )
    expect(applyEffect).toHaveBeenCalledWith(
      expect.any(Object),
      {
        pipelines: [
          expect.objectContaining({
            pipeline: expect.objectContaining({
              pipelineId: 'bloom-prefilter',
              pipelineKind: 'compute',
            }),
            commandEncoder: commandEncoders[0],
            computePass,
            renderPass: null,
            commandBuffer: commandBuffers[0],
          }),
          expect.objectContaining({
            pipeline: expect.objectContaining({
              pipelineId: 'bloom-composite',
              pipelineKind: 'render',
            }),
            commandEncoder: commandEncoders[1],
            computePass: null,
            renderPass,
            commandBuffer: commandBuffers[1],
          }),
        ],
      }
    )
    expect(manager.state.effects[0]?.lastApplyResult).toMatchObject({
      metrics: {
        pipelineCount: 2,
        computePipelineCount: 1,
        renderPipelineCount: 1,
        createdPipelineCount: 2,
        reusedPipelineCount: 0,
        submittedCommandBufferCount: 2,
        gpuErrorCount: 0,
      },
    })
  })

  it('reports webgpu post-fx pipeline reuse metrics', async () => {
    const { manager } = createWebGPUPostFXManager('webgpu')
    const shaderModule = {}
    const computePipeline = {}
    const commandBuffers = [{}, {}]
    const computePasses = [
      {
        setPipeline: vi.fn(),
        dispatchWorkgroups: vi.fn(),
        end: vi.fn(),
      },
      {
        setPipeline: vi.fn(),
        dispatchWorkgroups: vi.fn(),
        end: vi.fn(),
      },
    ]
    const commandEncoders = [
      {
        beginComputePass: vi.fn(() => computePasses[0]),
        finish: vi.fn(() => commandBuffers[0]),
      },
      {
        beginComputePass: vi.fn(() => computePasses[1]),
        finish: vi.fn(() => commandBuffers[1]),
      },
    ]
    const queue = {
      submit: vi.fn(),
    }
    const createShaderModule = vi.fn(() => shaderModule)
    const createComputePipeline = vi.fn(() => computePipeline)
    const createCommandEncoder = vi
      .fn()
      .mockReturnValueOnce(commandEncoders[0])
      .mockReturnValueOnce(commandEncoders[1])
    const provider = createWebGPUPostFXProvider({
      device: {
        createShaderModule,
        createComputePipeline,
        createCommandEncoder,
        queue,
      },
      autoDispatch: true,
      reusePipelines: true,
    })

    manager.registerPipeline({
      id: 'bloom-setup-a',
      kind: 'compute',
      stage: 'setup',
      providerDescriptor: {
        label: 'Bloom Setup Compute',
        shaderCode: '@compute @workgroup_size(1) fn main() {}',
        entryPoint: 'main',
        workgroups: [1, 1, 1],
      },
    })
    manager.registerPipeline({
      id: 'bloom-setup-b',
      kind: 'compute',
      stage: 'setup',
      providerDescriptor: {
        label: 'Bloom Setup Compute',
        shaderCode: '@compute @workgroup_size(1) fn main() {}',
        entryPoint: 'main',
        workgroups: [1, 1, 1],
      },
    })
    manager.registerEffect({
      id: 'webgpu-bloom',
      provider,
      pipelineBindings: [
        {
          pipelineId: 'bloom-setup-a',
          stage: 'setup',
          alias: 'first-pass',
        },
        {
          pipelineId: 'bloom-setup-b',
          stage: 'setup',
          alias: 'second-pass',
        },
      ],
      enable: vi.fn(async () => undefined),
    })

    await expect(manager.enableEffect('webgpu-bloom')).resolves.toBeUndefined()

    expect(createShaderModule).toHaveBeenCalledOnce()
    expect(createComputePipeline).toHaveBeenCalledOnce()
    expect(createCommandEncoder).toHaveBeenCalledTimes(2)
    expect(queue.submit).toHaveBeenCalledWith([commandBuffers[0]])
    expect(queue.submit).toHaveBeenCalledWith([commandBuffers[1]])
    expect(computePasses[0].setPipeline).toHaveBeenCalledWith(computePipeline)
    expect(computePasses[1].setPipeline).toHaveBeenCalledWith(computePipeline)
    expect(manager.state.effects[0]?.lastApplyResult).toMatchObject({
      metrics: {
        pipelineCount: 2,
        computePipelineCount: 2,
        renderPipelineCount: 0,
        createdPipelineCount: 1,
        reusedPipelineCount: 1,
        submittedCommandBufferCount: 2,
        gpuErrorCount: 0,
      },
    })
  })

  it('rolls back provider runtime when webgpu post-fx provider apply fails', async () => {
    const { manager, diagnosticsManager, postProcessingCoordinator } =
      createWebGPUPostFXManager('webgpu')
    const failure = new Error('post-fx pass graph rejected')
    const release = vi.fn(async () => undefined)
    const releasePipeline = vi.fn(async () => undefined)
    const disposePipeline = vi.fn(async () => undefined)
    const provider = createBasicWebGPUPostFXProvider({
      applyEffect: async () => {
        throw failure
      },
      releasePipeline,
      disposePipeline,
    })
    const enable = vi.fn(async () => undefined)

    manager.registerPipeline({
      id: 'bloom-composite',
      kind: 'render',
      stage: 'composite',
      release,
    })
    manager.registerEffect({
      id: 'webgpu-bloom',
      provider,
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
      enable,
    })

    await expect(manager.enableEffect('webgpu-bloom')).rejects.toMatchObject({
      payload: {
        code: WEBGPU_POSTFX_ERROR_CODES.EFFECT_ENABLE_FAILED,
        context: expect.objectContaining({
          effectId: 'webgpu-bloom',
          backend: 'webgpu',
          enableCount: 1,
          boundPipelineCount: 1,
          postProcessingBindingCount: 1,
        }),
      },
    })

    expect(enable).toHaveBeenCalledOnce()
    expect(releasePipeline).toHaveBeenCalledOnce()
    expect(disposePipeline).toHaveBeenCalledOnce()
    expect(release).toHaveBeenCalledOnce()
    expect(postProcessingCoordinator.applyOutputStyle).toHaveBeenCalledWith('filmic')
    expect(postProcessingCoordinator.applyOutputStyle).toHaveBeenLastCalledWith(null)
    expect(provider.getSnapshot()).toEqual({
      activeEffectCount: 0,
      effects: [],
    })
    expect(manager.state).toMatchObject({
      activeBindingCount: 0,
      activePostProcessingBindingCount: 0,
    })
    expect(manager.state.effects[0]).toMatchObject({
      id: 'webgpu-bloom',
      status: 'failed',
      providerAttached: true,
      boundPipelineCount: 0,
      boundPostProcessingCount: 0,
    })
    expect(diagnosticsManager.getSnapshot().recentErrors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: WEBGPU_POSTFX_ERROR_CODES.EFFECT_ENABLE_FAILED,
          module: 'WebGPUPostFXManager',
          action: 'enableEffect',
        }),
      ])
    )
  })

  it('records provider cleanup failures without replacing the original enable error', async () => {
    const { manager, diagnosticsManager } = createWebGPUPostFXManager('webgpu')
    const applyFailure = new Error('apply failed')
    const cleanupFailure = new Error('release failed')
    const provider = createBasicWebGPUPostFXProvider({
      applyEffect: async () => {
        throw applyFailure
      },
      releasePipeline: async () => {
        throw cleanupFailure
      },
    })

    manager.registerPipeline({
      id: 'bloom-composite',
      kind: 'render',
      stage: 'composite',
    })
    manager.registerEffect({
      id: 'webgpu-bloom',
      provider,
      pipelineBindings: [
        {
          pipelineId: 'bloom-composite',
          stage: 'composite',
        },
      ],
      enable: vi.fn(async () => undefined),
    })

    await expect(manager.enableEffect('webgpu-bloom')).rejects.toMatchObject({
      payload: {
        code: WEBGPU_POSTFX_ERROR_CODES.EFFECT_ENABLE_FAILED,
      },
    })

    expect(diagnosticsManager.getSnapshot().recentErrors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: WEBGPU_POSTFX_ERROR_CODES.PROVIDER_CLEANUP_FAILED,
          action: 'releasePipeline',
          cause: cleanupFailure,
        }),
        expect.objectContaining({
          code: WEBGPU_POSTFX_ERROR_CODES.EFFECT_ENABLE_FAILED,
          action: 'enableEffect',
        }),
      ])
    )
    expect(manager.state.activeBindingCount).toBe(0)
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

  it('rejects invalid pipeline provider descriptors before pipeline acquire', async () => {
    const { manager, diagnosticsManager } = createWebGPUPostFXManager('webgpu')
    const acquire = vi.fn(async () => undefined)

    manager.registerPipeline({
      id: 'bloom-composite',
      kind: 'render',
      stage: 'composite',
      providerDescriptor: {
        shaderCode: '@fragment fn main() {}',
        entryPoint: 'main',
        blendMode: 'screen' as never,
      },
      acquire,
    })
    manager.registerEffect({
      id: 'webgpu-bloom',
      pipelineBindings: [
        {
          pipelineId: 'bloom-composite',
          stage: 'composite',
        },
      ],
      enable: vi.fn(),
    })

    await expect(manager.enableEffect('webgpu-bloom')).rejects.toMatchObject({
      payload: {
        code: WEBGPU_POSTFX_ERROR_CODES.PIPELINE_DESCRIPTOR_FAILED,
        message:
          'WebGPU post-FX pipeline "bloom-composite" contains an invalid provider descriptor blend mode.',
        context: expect.objectContaining({
          effectId: 'webgpu-bloom',
          pipelineId: 'bloom-composite',
          pipelineKind: 'render',
          pipelineStage: 'composite',
          blendMode: 'screen',
        }),
      },
    })

    expect(acquire).not.toHaveBeenCalled()
    expect(manager.state.activeBindingCount).toBe(0)
    expect(diagnosticsManager.getSnapshot().recentErrors).toEqual([
      expect.objectContaining({
        code: WEBGPU_POSTFX_ERROR_CODES.PIPELINE_DESCRIPTOR_FAILED,
        module: 'WebGPUPostFXManager',
        action: 'enableEffect',
      }),
    ])
  })

  it('rejects render pipeline descriptors that declare compute workgroups', async () => {
    const { manager } = createWebGPUPostFXManager('webgpu')
    const acquire = vi.fn(async () => undefined)

    manager.registerPipeline({
      id: 'bloom-composite',
      kind: 'render',
      stage: 'composite',
      providerDescriptor: {
        workgroups: [1, 1, 1],
      },
      acquire,
    })
    manager.registerEffect({
      id: 'webgpu-bloom',
      pipelineBindings: [
        {
          pipelineId: 'bloom-composite',
          stage: 'composite',
        },
      ],
      enable: vi.fn(),
    })

    await expect(manager.enableEffect('webgpu-bloom')).rejects.toMatchObject({
      payload: {
        code: WEBGPU_POSTFX_ERROR_CODES.PIPELINE_DESCRIPTOR_FAILED,
        message:
          'WebGPU post-FX render pipeline "bloom-composite" cannot declare compute workgroups in provider descriptor.',
        context: expect.objectContaining({
          effectId: 'webgpu-bloom',
          pipelineId: 'bloom-composite',
          workgroups: [1, 1, 1],
        }),
      },
    })

    expect(acquire).not.toHaveBeenCalled()
    expect(manager.state.activeBindingCount).toBe(0)
  })

  it('rejects pipeline descriptor entry points without shader code', async () => {
    const { manager } = createWebGPUPostFXManager('webgpu')
    const acquire = vi.fn(async () => undefined)

    manager.registerPipeline({
      id: 'bloom-setup',
      kind: 'compute',
      stage: 'setup',
      providerDescriptor: {
        entryPoint: 'main',
      },
      acquire,
    })
    manager.registerEffect({
      id: 'webgpu-bloom',
      pipelineBindings: [
        {
          pipelineId: 'bloom-setup',
          stage: 'setup',
        },
      ],
      enable: vi.fn(),
    })

    await expect(manager.enableEffect('webgpu-bloom')).rejects.toMatchObject({
      payload: {
        code: WEBGPU_POSTFX_ERROR_CODES.PIPELINE_DESCRIPTOR_FAILED,
        message:
          'WebGPU post-FX pipeline "bloom-setup" cannot declare a provider descriptor entry point without shader code.',
        context: expect.objectContaining({
          effectId: 'webgpu-bloom',
          pipelineId: 'bloom-setup',
          entryPoint: 'main',
        }),
      },
    })

    expect(acquire).not.toHaveBeenCalled()
    expect(manager.state.activeBindingCount).toBe(0)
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
