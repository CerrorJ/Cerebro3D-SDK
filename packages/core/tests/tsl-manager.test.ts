import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DiagnosticsManager } from '../src/diagnostics/DiagnosticsManager'
import { Logger } from '../src/diagnostics/Logger'
import { TSL_ERROR_CODES } from '../src/diagnostics/error-codes'
import type { RenderBackendState } from '../src/render/types'
import { TSLManager } from '../src/tsl/TSLManager'

function createDiagnosticsManager(): DiagnosticsManager {
  return new DiagnosticsManager(new Logger('debug'), {
    enabled: true,
    maxStoredErrors: 10,
    maxStoredEvents: 20,
    sdkVersion: 'test-sdk',
  })
}

function createTSLManager(activeBackend: RenderBackendState) {
  const diagnosticsManager = createDiagnosticsManager()
  const capabilityManager = {
    state: {
      backend: activeBackend,
    },
  }

  return {
    diagnosticsManager,
    capabilityManager,
    manager: new TSLManager(capabilityManager as never, diagnosticsManager),
  }
}

describe('TSLManager', () => {
  beforeEach(() => {
    vi.spyOn(console, 'log').mockImplementation(() => undefined)
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('registers and unregisters tsl graphs while exposing a stable state snapshot', () => {
    const { manager, diagnosticsManager } = createTSLManager('webgpu')
    const activate = vi.fn()

    expect(
      manager.registerGraph({
        id: '  toon-surface  ',
        label: '  Toon Surface  ',
        activate,
      })
    ).toBe(true)
    expect(
      manager.registerGraph({
        id: 'toon-surface',
        activate,
      })
    ).toBe(false)
    expect(manager.registerGraph({ id: '   ', activate })).toBe(false)
    expect(manager.state).toEqual({
      activeBackend: 'webgpu',
      tslSupported: true,
      registeredGraphCount: 1,
      activeGraphCount: 0,
      graphs: [
        {
          id: 'toon-surface',
          label: 'Toon Surface',
          backend: 'webgpu',
          status: 'idle',
          activationCount: 0,
          lastActivatedAt: null,
          lastDeactivatedAt: null,
          lastDurationMs: null,
          lastErrorMessage: null,
        },
      ],
    })
    expect(manager.unregisterGraph('toon-surface')).toBe(true)
    expect(manager.unregisterGraph('toon-surface')).toBe(false)
    expect(manager.state).toEqual({
      activeBackend: 'webgpu',
      tslSupported: true,
      registeredGraphCount: 0,
      activeGraphCount: 0,
      graphs: [],
    })
    expect(diagnosticsManager.getSnapshot().recentEvents).toEqual([
      expect.objectContaining({
        module: 'TSLManager',
        event: 'tslGraphRegistered',
        context: expect.objectContaining({
          graphId: 'toon-surface',
          backend: 'webgpu',
        }),
      }),
      expect.objectContaining({
        module: 'TSLManager',
        event: 'tslGraphUnregistered',
        context: expect.objectContaining({
          graphId: 'toon-surface',
          backend: 'webgpu',
        }),
      }),
    ])
  })

  it('activates and deactivates tsl graphs on the webgpu backend', async () => {
    const { manager, diagnosticsManager } = createTSLManager('webgpu')
    let resolveActivation: (() => void) | null = null
    const deactivate = vi.fn()

    manager.registerGraph({
      id: 'toon-surface',
      activate: () =>
        new Promise<void>((resolve) => {
          resolveActivation = resolve
        }),
      deactivate,
    })

    const pendingActivation = manager.activateGraph('toon-surface')

    expect(manager.state.activeGraphCount).toBe(0)
    expect(manager.state.graphs[0]).toMatchObject({
      id: 'toon-surface',
      status: 'activating',
      activationCount: 0,
      lastErrorMessage: null,
    })

    expect(resolveActivation).not.toBeNull()
    resolveActivation!()
    await expect(pendingActivation).resolves.toBeUndefined()
    await expect(manager.deactivateGraph('toon-surface')).resolves.toBe(true)

    expect(manager.state).toMatchObject({
      activeBackend: 'webgpu',
      tslSupported: true,
      registeredGraphCount: 1,
      activeGraphCount: 0,
    })
    expect(manager.state.graphs[0]).toMatchObject({
      id: 'toon-surface',
      status: 'idle',
      activationCount: 1,
      lastErrorMessage: null,
    })
    expect(manager.state.graphs[0]?.lastActivatedAt).toEqual(expect.any(Number))
    expect(manager.state.graphs[0]?.lastDeactivatedAt).toEqual(expect.any(Number))
    expect(manager.state.graphs[0]?.lastDurationMs).toEqual(expect.any(Number))
    expect(deactivate).toHaveBeenCalled()
    expect(diagnosticsManager.getSnapshot().recentEvents).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          module: 'TSLManager',
          event: 'tslGraphActivationStarted',
          context: expect.objectContaining({
            graphId: 'toon-surface',
            activation: 1,
          }),
        }),
        expect.objectContaining({
          module: 'TSLManager',
          event: 'tslGraphActivated',
          context: expect.objectContaining({
            graphId: 'toon-surface',
            activation: 1,
          }),
        }),
        expect.objectContaining({
          module: 'TSLManager',
          event: 'tslGraphDeactivated',
          context: expect.objectContaining({
            graphId: 'toon-surface',
          }),
        }),
      ])
    )
  })

  it('rejects tsl activation on unsupported backends and records the degradation boundary', async () => {
    const { manager, diagnosticsManager } = createTSLManager('webgl')
    const activate = vi.fn()

    manager.registerGraph({
      id: 'toon-surface',
      activate,
    })

    await expect(manager.activateGraph('toon-surface')).rejects.toMatchObject({
      payload: {
        code: TSL_ERROR_CODES.BACKEND_UNSUPPORTED,
        level: 'error',
        module: 'TSLManager',
        phase: 'runtime',
        action: 'activateGraph',
        context: {
          graphId: 'toon-surface',
          requiredBackend: 'webgpu',
          activeBackend: 'webgl',
        },
      },
    })

    expect(activate).not.toHaveBeenCalled()
    expect(manager.state).toEqual({
      activeBackend: 'webgl',
      tslSupported: false,
      registeredGraphCount: 1,
      activeGraphCount: 0,
      graphs: [
        {
          id: 'toon-surface',
          label: null,
          backend: 'webgpu',
          status: 'idle',
          activationCount: 0,
          lastActivatedAt: null,
          lastDeactivatedAt: null,
          lastDurationMs: null,
          lastErrorMessage: null,
        },
      ],
    })
    expect(diagnosticsManager.getSnapshot().recentDegradations).toEqual([
      expect.objectContaining({
        module: 'TSLManager',
        target: 'tsl',
        kind: 'unsupported',
        backend: 'webgl',
        phase: 'runtime',
        context: expect.objectContaining({
          graphId: 'toon-surface',
          requiredBackend: 'webgpu',
          activeBackend: 'webgl',
        }),
      }),
    ])
    expect(diagnosticsManager.getSnapshot().recentErrors).toEqual([
      expect.objectContaining({
        code: TSL_ERROR_CODES.BACKEND_UNSUPPORTED,
        module: 'TSLManager',
        action: 'activateGraph',
      }),
    ])
  })

  it('records structured activation failures and leaves failed-state diagnostics behind', async () => {
    const { manager, diagnosticsManager } = createTSLManager('webgpu')
    const failure = new Error('node graph compile failed')

    manager.registerGraph({
      id: 'toon-surface',
      activate: async () => {
        throw failure
      },
    })

    await expect(manager.activateGraph('toon-surface')).rejects.toMatchObject({
      payload: {
        code: TSL_ERROR_CODES.GRAPH_ACTIVATION_FAILED,
        level: 'error',
        module: 'TSLManager',
        phase: 'runtime',
        action: 'activateGraph',
        cause: failure,
        context: {
          graphId: 'toon-surface',
          backend: 'webgpu',
          activation: 1,
        },
      },
    })

    expect(manager.state.graphs[0]).toMatchObject({
      id: 'toon-surface',
      backend: 'webgpu',
      status: 'failed',
      activationCount: 1,
      lastErrorMessage: 'node graph compile failed',
    })
    expect(manager.state.graphs[0]?.lastActivatedAt).toEqual(expect.any(Number))
    expect(manager.state.graphs[0]?.lastDurationMs).toEqual(expect.any(Number))
    expect(diagnosticsManager.getSnapshot().recentErrors).toEqual([
      expect.objectContaining({
        code: TSL_ERROR_CODES.GRAPH_ACTIVATION_FAILED,
        module: 'TSLManager',
        action: 'activateGraph',
        cause: failure,
        context: expect.objectContaining({
          graphId: 'toon-surface',
          backend: 'webgpu',
          activation: 1,
        }),
      }),
    ])
  })
})
