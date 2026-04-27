import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DiagnosticsManager } from '../src/diagnostics/DiagnosticsManager'
import { Logger } from '../src/diagnostics/Logger'
import { XR_ERROR_CODES } from '../src/diagnostics/error-codes'
import type { RenderBackendState } from '../src/render/types'
import { XRManager } from '../src/xr/XRManager'

function createDiagnosticsManager(): DiagnosticsManager {
  return new DiagnosticsManager(new Logger('debug'), {
    enabled: true,
    maxStoredErrors: 10,
    maxStoredEvents: 20,
    sdkVersion: 'test-sdk',
  })
}

function createXRManager(
  activeBackend: RenderBackendState,
  options: {
    featureEnabled?: boolean
    xrApiAvailable?: boolean
  } = {}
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
    manager: new XRManager(capabilityManager as never, diagnosticsManager, options),
  }
}

describe('XRManager', () => {
  beforeEach(() => {
    vi.spyOn(console, 'log').mockImplementation(() => undefined)
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('registers and unregisters xr sessions while exposing a stable state snapshot', () => {
    const { manager, diagnosticsManager } = createXRManager('webgl', {
      xrApiAvailable: true,
    })
    const start = vi.fn()

    expect(
      manager.registerSession({
        id: '  showroom-vr  ',
        label: '  Showroom VR  ',
        mode: 'immersive-vr',
        start,
      })
    ).toBe(true)
    expect(
      manager.registerSession({
        id: 'showroom-vr',
        mode: 'immersive-vr',
        start,
      })
    ).toBe(false)
    expect(manager.registerSession({ id: '   ', mode: 'inline', start })).toBe(false)
    expect(manager.state).toEqual({
      activeBackend: 'webgl',
      support: {
        activeBackend: 'webgl',
        mode: 'native',
        reason: null,
      },
      xrApiAvailable: true,
      xrSupported: true,
      registeredSessionCount: 1,
      activeSessionId: null,
      activeSessionMode: null,
      sessions: [
        {
          id: 'showroom-vr',
          label: 'Showroom VR',
          mode: 'immersive-vr',
          status: 'idle',
          startCount: 0,
          lastStartedAt: null,
          lastStoppedAt: null,
          lastDurationMs: null,
          lastErrorMessage: null,
        },
      ],
    })
    expect(manager.unregisterSession('showroom-vr')).toBe(true)
    expect(manager.unregisterSession('showroom-vr')).toBe(false)
    expect(manager.state.registeredSessionCount).toBe(0)
    expect(diagnosticsManager.getSnapshot().recentEvents).toEqual([
      expect.objectContaining({
        module: 'XRManager',
        event: 'xrSessionRegistered',
        context: expect.objectContaining({
          sessionId: 'showroom-vr',
          mode: 'immersive-vr',
        }),
      }),
      expect.objectContaining({
        module: 'XRManager',
        event: 'xrSessionUnregistered',
        context: expect.objectContaining({
          sessionId: 'showroom-vr',
          mode: 'immersive-vr',
        }),
      }),
    ])
  })

  it('starts and stops xr sessions while exposing lifecycle diagnostics', async () => {
    const { manager, diagnosticsManager } = createXRManager('webgpu', {
      xrApiAvailable: true,
    })
    let resolveStart: (() => void) | null = null
    const stop = vi.fn()

    manager.registerSession({
      id: 'showroom-vr',
      mode: 'immersive-vr',
      start: () =>
        new Promise<void>((resolve) => {
          resolveStart = resolve
        }),
      stop,
    })

    const pendingStart = manager.startSession('showroom-vr')

    expect(manager.state.activeSessionId).toBeNull()
    expect(manager.state.sessions[0]).toMatchObject({
      id: 'showroom-vr',
      status: 'starting',
      startCount: 0,
      lastErrorMessage: null,
    })

    expect(resolveStart).not.toBeNull()
    resolveStart!()
    await expect(pendingStart).resolves.toBeUndefined()
    await expect(manager.stopSession('showroom-vr')).resolves.toBe(true)

    expect(manager.state).toMatchObject({
      activeBackend: 'webgpu',
      xrApiAvailable: true,
      xrSupported: true,
      registeredSessionCount: 1,
      activeSessionId: null,
      activeSessionMode: null,
    })
    expect(manager.state.sessions[0]).toMatchObject({
      id: 'showroom-vr',
      mode: 'immersive-vr',
      status: 'idle',
      startCount: 1,
      lastErrorMessage: null,
    })
    expect(manager.state.sessions[0]?.lastStartedAt).toEqual(expect.any(Number))
    expect(manager.state.sessions[0]?.lastStoppedAt).toEqual(expect.any(Number))
    expect(manager.state.sessions[0]?.lastDurationMs).toEqual(expect.any(Number))
    expect(stop).toHaveBeenCalled()
    expect(diagnosticsManager.getSnapshot().recentEvents).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          module: 'XRManager',
          event: 'xrSessionStartRequested',
          context: expect.objectContaining({
            sessionId: 'showroom-vr',
            mode: 'immersive-vr',
            startCount: 1,
          }),
        }),
        expect.objectContaining({
          module: 'XRManager',
          event: 'xrSessionStarted',
          context: expect.objectContaining({
            sessionId: 'showroom-vr',
            mode: 'immersive-vr',
            startCount: 1,
          }),
        }),
        expect.objectContaining({
          module: 'XRManager',
          event: 'xrSessionStopped',
          context: expect.objectContaining({
            sessionId: 'showroom-vr',
            mode: 'immersive-vr',
          }),
        }),
      ])
    )
  })

  it('rejects xr session start when the feature gate is disabled', async () => {
    const { manager, diagnosticsManager } = createXRManager('webgl', {
      featureEnabled: false,
      xrApiAvailable: true,
    })

    manager.registerSession({
      id: 'showroom-vr',
      mode: 'immersive-vr',
      start: vi.fn(),
    })

    await expect(manager.startSession('showroom-vr')).rejects.toMatchObject({
      payload: {
        code: XR_ERROR_CODES.FEATURE_DISABLED,
        level: 'error',
        module: 'XRManager',
        phase: 'runtime',
        action: 'startSession',
        context: {
          sessionId: 'showroom-vr',
          mode: 'immersive-vr',
        },
      },
    })

    expect(manager.state.support).toEqual({
      activeBackend: 'webgl',
      mode: 'unsupported',
      reason: 'XRManager is disabled by config.features.xr.enabled.',
    })
    expect(diagnosticsManager.getSnapshot().recentDegradations).toEqual([
      expect.objectContaining({
        module: 'XRManager',
        target: 'xr',
        kind: 'feature-disabled',
        backend: 'webgl',
        phase: 'runtime',
        context: expect.objectContaining({
          sessionId: 'showroom-vr',
          mode: 'immersive-vr',
        }),
      }),
    ])
  })

  it('rejects xr session start when the webxr api is unavailable', async () => {
    const { manager, diagnosticsManager } = createXRManager('webgpu', {
      xrApiAvailable: false,
    })

    manager.registerSession({
      id: 'showroom-vr',
      mode: 'immersive-vr',
      start: vi.fn(),
    })

    await expect(manager.startSession('showroom-vr')).rejects.toMatchObject({
      payload: {
        code: XR_ERROR_CODES.XR_UNSUPPORTED,
        level: 'error',
        module: 'XRManager',
        phase: 'runtime',
        action: 'startSession',
        context: {
          sessionId: 'showroom-vr',
          mode: 'immersive-vr',
        },
      },
    })

    expect(manager.state.support).toEqual({
      activeBackend: 'webgpu',
      mode: 'unsupported',
      reason:
        'XRManager cannot start WebXR sessions because the WebXR API is not available in the current runtime.',
    })
    expect(diagnosticsManager.getSnapshot().recentDegradations).toEqual([
      expect.objectContaining({
        module: 'XRManager',
        target: 'xr',
        kind: 'unsupported',
        backend: 'webgpu',
      }),
    ])
  })

  it('records structured start failures and keeps failed session diagnostics', async () => {
    const { manager, diagnosticsManager } = createXRManager('webgpu', {
      xrApiAvailable: true,
    })
    const failure = new Error('session request rejected')

    manager.registerSession({
      id: 'showroom-vr',
      mode: 'immersive-vr',
      start: async () => {
        throw failure
      },
    })

    await expect(manager.startSession('showroom-vr')).rejects.toMatchObject({
      payload: {
        code: XR_ERROR_CODES.SESSION_START_FAILED,
        level: 'error',
        module: 'XRManager',
        phase: 'runtime',
        action: 'startSession',
        cause: failure,
        context: {
          sessionId: 'showroom-vr',
          mode: 'immersive-vr',
          startCount: 1,
          activeBackend: 'webgpu',
        },
      },
    })

    expect(manager.state.sessions[0]).toMatchObject({
      id: 'showroom-vr',
      status: 'failed',
      startCount: 1,
      lastErrorMessage: 'session request rejected',
    })
    expect(diagnosticsManager.getSnapshot().recentErrors).toEqual([
      expect.objectContaining({
        code: XR_ERROR_CODES.SESSION_START_FAILED,
        module: 'XRManager',
        action: 'startSession',
      }),
    ])
  })
})
