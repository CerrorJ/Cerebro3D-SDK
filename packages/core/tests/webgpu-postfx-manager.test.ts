import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DiagnosticsManager } from '../src/diagnostics/DiagnosticsManager'
import { Logger } from '../src/diagnostics/Logger'
import { WEBGPU_POSTFX_ERROR_CODES } from '../src/diagnostics/error-codes'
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

  return {
    diagnosticsManager,
    capabilityManager,
    manager: new WebGPUPostFXManager(capabilityManager as never, diagnosticsManager, {
      featureEnabled,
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

  it('registers and unregisters webgpu post-fx effects while exposing a stable state snapshot', () => {
    const { manager, diagnosticsManager } = createWebGPUPostFXManager('webgpu')
    const enable = vi.fn()

    expect(
      manager.registerEffect({
        id: '  webgpu-bloom  ',
        label: '  WebGPU Bloom  ',
        enable,
      })
    ).toBe(true)
    expect(
      manager.registerEffect({
        id: 'webgpu-bloom',
        enable,
      })
    ).toBe(false)
    expect(manager.registerEffect({ id: '   ', enable })).toBe(false)
    expect(manager.state).toEqual({
      activeBackend: 'webgpu',
      support: {
        activeBackend: 'webgpu',
        mode: 'native',
        reason: null,
      },
      webgpuPostFXSupported: true,
      registeredEffectCount: 1,
      enabledEffectCount: 0,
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
        },
      ],
    })
    expect(manager.unregisterEffect('webgpu-bloom')).toBe(true)
    expect(manager.unregisterEffect('webgpu-bloom')).toBe(false)
    expect(manager.state).toEqual({
      activeBackend: 'webgpu',
      support: {
        activeBackend: 'webgpu',
        mode: 'native',
        reason: null,
      },
      webgpuPostFXSupported: true,
      registeredEffectCount: 0,
      enabledEffectCount: 0,
      effects: [],
    })
    expect(diagnosticsManager.getSnapshot().recentEvents).toEqual([
      expect.objectContaining({
        module: 'WebGPUPostFXManager',
        event: 'webgpuPostFxEffectRegistered',
        context: expect.objectContaining({
          effectId: 'webgpu-bloom',
          backend: 'webgpu',
        }),
      }),
      expect.objectContaining({
        module: 'WebGPUPostFXManager',
        event: 'webgpuPostFxEffectUnregistered',
        context: expect.objectContaining({
          effectId: 'webgpu-bloom',
          backend: 'webgpu',
        }),
      }),
    ])
  })

  it('enables and disables webgpu post-fx effects on the webgpu backend', async () => {
    const { manager, diagnosticsManager } = createWebGPUPostFXManager('webgpu')
    let resolveEnable: (() => void) | null = null
    const disable = vi.fn()

    manager.registerEffect({
      id: 'webgpu-bloom',
      enable: () =>
        new Promise<void>((resolve) => {
          resolveEnable = resolve
        }),
      disable,
    })

    const pendingEnable = manager.enableEffect('webgpu-bloom')

    expect(manager.state.enabledEffectCount).toBe(0)
    expect(manager.state.effects[0]).toMatchObject({
      id: 'webgpu-bloom',
      status: 'enabling',
      enableCount: 0,
      lastErrorMessage: null,
    })

    expect(resolveEnable).not.toBeNull()
    resolveEnable!()
    await expect(pendingEnable).resolves.toBeUndefined()
    await expect(manager.disableEffect('webgpu-bloom')).resolves.toBe(true)

    expect(manager.state).toMatchObject({
      activeBackend: 'webgpu',
      webgpuPostFXSupported: true,
      registeredEffectCount: 1,
      enabledEffectCount: 0,
    })
    expect(manager.state.effects[0]).toMatchObject({
      id: 'webgpu-bloom',
      status: 'idle',
      enableCount: 1,
      lastErrorMessage: null,
    })
    expect(manager.state.effects[0]?.lastEnabledAt).toEqual(expect.any(Number))
    expect(manager.state.effects[0]?.lastDisabledAt).toEqual(expect.any(Number))
    expect(manager.state.effects[0]?.lastDurationMs).toEqual(expect.any(Number))
    expect(disable).toHaveBeenCalled()
    expect(diagnosticsManager.getSnapshot().recentEvents).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          module: 'WebGPUPostFXManager',
          event: 'webgpuPostFxEffectEnableStarted',
          context: expect.objectContaining({
            effectId: 'webgpu-bloom',
            enableCount: 1,
          }),
        }),
        expect.objectContaining({
          module: 'WebGPUPostFXManager',
          event: 'webgpuPostFxEffectEnabled',
          context: expect.objectContaining({
            effectId: 'webgpu-bloom',
            enableCount: 1,
          }),
        }),
        expect.objectContaining({
          module: 'WebGPUPostFXManager',
          event: 'webgpuPostFxEffectDisabled',
          context: expect.objectContaining({
            effectId: 'webgpu-bloom',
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
        backend: 'webgpu',
        phase: 'runtime',
        context: expect.objectContaining({
          effectId: 'webgpu-bloom',
          requiredBackend: 'webgpu',
          activeBackend: 'webgpu',
        }),
      }),
    ])
    expect(diagnosticsManager.getSnapshot().recentErrors).toEqual([
      expect.objectContaining({
        code: WEBGPU_POSTFX_ERROR_CODES.FEATURE_DISABLED,
        module: 'WebGPUPostFXManager',
        action: 'enableEffect',
      }),
    ])
  })

  it('rejects effect enable on unsupported backends and records structured failures', async () => {
    const { manager, diagnosticsManager } = createWebGPUPostFXManager('webgl')
    const failure = new Error('bind group layout compile failed')

    manager.registerEffect({
      id: 'webgpu-bloom',
      enable: async () => {
        throw failure
      },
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

  it('records structured effect enable failures and leaves failed-state diagnostics behind', async () => {
    const { manager, diagnosticsManager } = createWebGPUPostFXManager('webgpu')
    const failure = new Error('bind group layout compile failed')

    manager.registerEffect({
      id: 'webgpu-bloom',
      enable: async () => {
        throw failure
      },
    })

    await expect(manager.enableEffect('webgpu-bloom')).rejects.toMatchObject({
      payload: {
        code: WEBGPU_POSTFX_ERROR_CODES.EFFECT_ENABLE_FAILED,
        level: 'error',
        module: 'WebGPUPostFXManager',
        phase: 'runtime',
        action: 'enableEffect',
        cause: failure,
        context: {
          effectId: 'webgpu-bloom',
          backend: 'webgpu',
          enableCount: 1,
        },
      },
    })

    expect(manager.state.effects[0]).toMatchObject({
      id: 'webgpu-bloom',
      backend: 'webgpu',
      status: 'failed',
      enableCount: 1,
      lastErrorMessage: 'bind group layout compile failed',
    })
    expect(manager.state.effects[0]?.lastEnabledAt).toEqual(expect.any(Number))
    expect(manager.state.effects[0]?.lastDurationMs).toEqual(expect.any(Number))
    expect(diagnosticsManager.getSnapshot().recentErrors).toEqual([
      expect.objectContaining({
        code: WEBGPU_POSTFX_ERROR_CODES.EFFECT_ENABLE_FAILED,
        module: 'WebGPUPostFXManager',
        action: 'enableEffect',
        cause: failure,
        context: expect.objectContaining({
          effectId: 'webgpu-bloom',
          backend: 'webgpu',
          enableCount: 1,
        }),
      }),
    ])
  })
})
