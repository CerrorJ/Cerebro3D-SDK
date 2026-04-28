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
      registeredCapabilityCount: 0,
      registeredSessionCount: 1,
      activeSessionId: null,
      activeSessionMode: null,
      activeBindingCount: 0,
      activeRuntimeBindingCount: 0,
      capabilities: [],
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
          boundCapabilityCount: 0,
          boundCapabilities: [],
          boundRuntimeBindingCount: 0,
          boundRuntimeBindings: [],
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
    const referenceSpaceAcquire = vi.fn(async () => undefined)
    const referenceSpaceRelease = vi.fn(async () => undefined)
    const referenceSpaceCoordinate = vi.fn(async () => undefined)
    const referenceSpaceDecoordinate = vi.fn(async () => undefined)
    const inputSourceAcquire = vi.fn(async () => undefined)
    const inputSourceRelease = vi.fn(async () => undefined)
    const inputSourceCoordinate = vi.fn(async () => undefined)
    const inputSourceDecoordinate = vi.fn(async () => undefined)
    const stop = vi.fn(async () => undefined)

    manager.registerCapability({
      id: 'local-floor',
      label: 'Local Floor',
      kind: 'reference-space',
      acquire: referenceSpaceAcquire,
      release: referenceSpaceRelease,
      coordinate: referenceSpaceCoordinate,
      decoordinate: referenceSpaceDecoordinate,
    })
    manager.registerCapability({
      id: 'right-hand-input',
      label: 'Right Hand Input',
      kind: 'input-source',
      acquire: inputSourceAcquire,
      release: inputSourceRelease,
      coordinate: inputSourceCoordinate,
      decoordinate: inputSourceDecoordinate,
    })

    manager.registerSession({
      id: 'showroom-vr',
      mode: 'immersive-vr',
      capabilityBindings: [
        {
          capabilityId: 'local-floor',
          alias: 'floorSpace',
        },
        {
          capabilityId: 'right-hand-input',
          alias: 'primaryInput',
        },
      ],
      runtimeBindings: [
        {
          id: 'floor-space',
          kind: 'reference-space',
          capabilityAlias: 'floorSpace',
          alias: 'floorSpaceRuntime',
          referenceSpaceType: 'local-floor',
        },
        {
          id: 'primary-controller',
          kind: 'input-source',
          capabilityAlias: 'primaryInput',
          alias: 'controller',
          handedness: 'right',
          targetRayMode: 'tracked-pointer',
          profile: 'meta-touch-plus',
        },
      ],
      start: () =>
        new Promise<void>((resolve) => {
          resolveStart = resolve
        }),
      stop,
    })

    const pendingStart = manager.startSession('showroom-vr')

    await vi.waitFor(() => {
      expect(resolveStart).not.toBeNull()
    })
    expect(manager.state.activeSessionId).toBeNull()
    expect(manager.state.activeBindingCount).toBe(2)
    expect(manager.state.activeRuntimeBindingCount).toBe(2)
    expect(manager.state.capabilities[0]).toMatchObject({
      id: 'local-floor',
      activeBindingCount: 1,
      ownerSessionIds: ['showroom-vr'],
    })
    expect(manager.state.capabilities[1]).toMatchObject({
      id: 'right-hand-input',
      activeBindingCount: 1,
      ownerSessionIds: ['showroom-vr'],
    })
    expect(manager.state.sessions[0]).toMatchObject({
      id: 'showroom-vr',
      status: 'starting',
      startCount: 0,
      lastErrorMessage: null,
      boundCapabilityCount: 0,
      boundRuntimeBindingCount: 2,
    })
    expect(referenceSpaceAcquire).toHaveBeenCalledWith({
      activeBackend: 'webgpu',
      sessionId: 'showroom-vr',
      sessionMode: 'immersive-vr',
      startCount: 1,
      capabilityId: 'local-floor',
      alias: 'floorSpace',
      required: true,
    })
    expect(referenceSpaceCoordinate).toHaveBeenCalledWith({
      activeBackend: 'webgpu',
      sessionId: 'showroom-vr',
      sessionMode: 'immersive-vr',
      startCount: 1,
      capabilityId: 'local-floor',
      capabilityAlias: 'floorSpace',
      bindingId: 'floor-space',
      bindingKind: 'reference-space',
      bindingAlias: 'floorSpaceRuntime',
      required: true,
      referenceSpaceType: 'local-floor',
      handedness: null,
      targetRayMode: null,
      profile: null,
      entityTypes: [],
      referenceSpaceBindingId: null,
    })
    expect(inputSourceCoordinate).toHaveBeenCalledWith({
      activeBackend: 'webgpu',
      sessionId: 'showroom-vr',
      sessionMode: 'immersive-vr',
      startCount: 1,
      capabilityId: 'right-hand-input',
      capabilityAlias: 'primaryInput',
      bindingId: 'primary-controller',
      bindingKind: 'input-source',
      bindingAlias: 'controller',
      required: true,
      referenceSpaceType: null,
      handedness: 'right',
      targetRayMode: 'tracked-pointer',
      profile: 'meta-touch-plus',
      entityTypes: [],
      referenceSpaceBindingId: null,
    })
    resolveStart!()
    await expect(pendingStart).resolves.toBeUndefined()
    await expect(manager.stopSession('showroom-vr')).resolves.toBe(true)

    expect(manager.state).toMatchObject({
      activeBackend: 'webgpu',
      xrApiAvailable: true,
      xrSupported: true,
      registeredCapabilityCount: 2,
      registeredSessionCount: 1,
      activeSessionId: null,
      activeSessionMode: null,
      activeBindingCount: 0,
      activeRuntimeBindingCount: 0,
    })
    expect(manager.state.sessions[0]).toMatchObject({
      id: 'showroom-vr',
      mode: 'immersive-vr',
      status: 'idle',
      startCount: 1,
      lastErrorMessage: null,
      boundCapabilityCount: 0,
      boundRuntimeBindingCount: 0,
    })
    expect(manager.state.sessions[0]?.lastStartedAt).toEqual(expect.any(Number))
    expect(manager.state.sessions[0]?.lastStoppedAt).toEqual(expect.any(Number))
    expect(manager.state.sessions[0]?.lastDurationMs).toEqual(expect.any(Number))
    expect(referenceSpaceRelease).toHaveBeenCalledWith({
      activeBackend: 'webgpu',
      sessionId: 'showroom-vr',
      sessionMode: 'immersive-vr',
      startCount: 1,
      capabilityId: 'local-floor',
      alias: 'floorSpace',
      required: true,
    })
    expect(referenceSpaceDecoordinate).toHaveBeenCalledWith({
      activeBackend: 'webgpu',
      sessionId: 'showroom-vr',
      sessionMode: 'immersive-vr',
      startCount: 1,
      capabilityId: 'local-floor',
      capabilityAlias: 'floorSpace',
      bindingId: 'floor-space',
      bindingKind: 'reference-space',
      bindingAlias: 'floorSpaceRuntime',
      required: true,
      referenceSpaceType: 'local-floor',
      handedness: null,
      targetRayMode: null,
      profile: null,
      entityTypes: [],
      referenceSpaceBindingId: null,
    })
    expect(stop).toHaveBeenCalledWith({
      activeBackend: 'webgpu',
      mode: 'immersive-vr',
      startCount: 1,
      capabilityBindings: [
        {
          capabilityId: 'local-floor',
          capabilityLabel: 'Local Floor',
          capabilityKind: 'reference-space',
          alias: 'floorSpace',
          required: true,
        },
        {
          capabilityId: 'right-hand-input',
          capabilityLabel: 'Right Hand Input',
          capabilityKind: 'input-source',
          alias: 'primaryInput',
          required: true,
        },
      ],
      runtimeBindings: [
        {
          id: 'floor-space',
          kind: 'reference-space',
          capabilityId: 'local-floor',
          capabilityLabel: 'Local Floor',
          capabilityKind: 'reference-space',
          capabilityAlias: 'floorSpace',
          alias: 'floorSpaceRuntime',
          required: true,
          referenceSpaceType: 'local-floor',
          handedness: null,
          targetRayMode: null,
          profile: null,
          entityTypes: [],
          referenceSpaceBindingId: null,
        },
        {
          id: 'primary-controller',
          kind: 'input-source',
          capabilityId: 'right-hand-input',
          capabilityLabel: 'Right Hand Input',
          capabilityKind: 'input-source',
          capabilityAlias: 'primaryInput',
          alias: 'controller',
          required: true,
          referenceSpaceType: null,
          handedness: 'right',
          targetRayMode: 'tracked-pointer',
          profile: 'meta-touch-plus',
          entityTypes: [],
          referenceSpaceBindingId: null,
        },
      ],
    })
    expect(diagnosticsManager.getSnapshot().recentEvents).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          module: 'XRManager',
          event: 'xrSessionStartRequested',
          context: expect.objectContaining({
            sessionId: 'showroom-vr',
            mode: 'immersive-vr',
            startCount: 1,
            boundCapabilityCount: 2,
            runtimeBindingCount: 2,
          }),
        }),
        expect.objectContaining({
          module: 'XRManager',
          event: 'xrSessionStarted',
          context: expect.objectContaining({
            sessionId: 'showroom-vr',
            mode: 'immersive-vr',
            startCount: 1,
            boundCapabilityCount: 2,
            runtimeBindingCount: 2,
          }),
        }),
        expect.objectContaining({
          module: 'XRManager',
          event: 'xrSessionStopped',
          context: expect.objectContaining({
            sessionId: 'showroom-vr',
            mode: 'immersive-vr',
            runtimeBindingCount: 0,
          }),
        }),
      ])
    )
  })

  it('rolls back coordinated xr runtime bindings when a later coordination step fails', async () => {
    const { manager } = createXRManager('webgpu', {
      xrApiAvailable: true,
    })
    const referenceSpaceRelease = vi.fn(async () => undefined)
    const referenceSpaceDecoordinate = vi.fn(async () => undefined)

    manager.registerCapability({
      id: 'local-floor',
      kind: 'reference-space',
      acquire: vi.fn(async () => undefined),
      release: referenceSpaceRelease,
      coordinate: vi.fn(async () => undefined),
      decoordinate: referenceSpaceDecoordinate,
    })
    manager.registerCapability({
      id: 'viewer-hit-test',
      kind: 'hit-test',
      acquire: vi.fn(async () => undefined),
      release: vi.fn(async () => undefined),
      coordinate: vi.fn(async () => {
        throw new Error('hit-test source unavailable')
      }),
      decoordinate: vi.fn(async () => undefined),
    })
    manager.registerSession({
      id: 'showroom-vr',
      mode: 'immersive-ar',
      capabilityBindings: [
        {
          capabilityId: 'local-floor',
          alias: 'floorSpace',
        },
        {
          capabilityId: 'viewer-hit-test',
          alias: 'hitTestSource',
        },
      ],
      runtimeBindings: [
        {
          id: 'floor-space',
          kind: 'reference-space',
          capabilityAlias: 'floorSpace',
          referenceSpaceType: 'local-floor',
        },
        {
          id: 'placement-hit-test',
          kind: 'hit-test',
          capabilityAlias: 'hitTestSource',
          referenceSpaceBindingId: 'floor-space',
          entityTypes: ['plane'],
        },
      ],
      start: vi.fn(),
    })

    await expect(manager.startSession('showroom-vr')).rejects.toMatchObject({
      payload: {
        code: XR_ERROR_CODES.RUNTIME_COORDINATION_FAILED,
        context: expect.objectContaining({
          sessionId: 'showroom-vr',
          bindingId: 'placement-hit-test',
          capabilityId: 'viewer-hit-test',
          bindingKind: 'hit-test',
        }),
      },
    })

    expect(referenceSpaceDecoordinate).toHaveBeenCalledOnce()
    expect(referenceSpaceRelease).toHaveBeenCalledOnce()
    expect(manager.state.activeBindingCount).toBe(0)
    expect(manager.state.activeRuntimeBindingCount).toBe(0)
    expect(manager.state.sessions[0]).toMatchObject({
      id: 'showroom-vr',
      status: 'failed',
      boundCapabilityCount: 0,
      boundRuntimeBindingCount: 0,
      lastErrorMessage: 'XR session "showroom-vr" failed while coordinating runtime binding "placement-hit-test".',
    })
  })

  it('rejects xr session start when a referenced capability is missing', async () => {
    const { manager } = createXRManager('webgpu', {
      xrApiAvailable: true,
    })

    manager.registerSession({
      id: 'showroom-vr',
      mode: 'immersive-vr',
      capabilityBindings: [
        {
          capabilityId: 'local-floor',
        },
      ],
      start: vi.fn(),
    })

    await expect(manager.startSession('showroom-vr')).rejects.toMatchObject({
      payload: {
        code: XR_ERROR_CODES.CAPABILITY_NOT_FOUND,
        module: 'XRManager',
        action: 'startSession',
        context: expect.objectContaining({
          sessionId: 'showroom-vr',
          capabilityId: 'local-floor',
        }),
      },
    })
  })

  it('rolls back acquired xr capabilities when a later capability acquire fails', async () => {
    const { manager } = createXRManager('webgpu', {
      xrApiAvailable: true,
    })
    const release = vi.fn(async () => undefined)

    manager.registerCapability({
      id: 'local-floor',
      kind: 'reference-space',
      acquire: vi.fn(async () => undefined),
      release,
    })
    manager.registerCapability({
      id: 'anchors',
      kind: 'anchor',
      acquire: vi.fn(async () => {
        throw new Error('anchor subsystem unavailable')
      }),
      release: vi.fn(async () => undefined),
    })
    manager.registerSession({
      id: 'showroom-vr',
      mode: 'immersive-vr',
      capabilityBindings: [
        {
          capabilityId: 'local-floor',
        },
        {
          capabilityId: 'anchors',
        },
      ],
      start: vi.fn(),
    })

    await expect(manager.startSession('showroom-vr')).rejects.toMatchObject({
      payload: {
        code: XR_ERROR_CODES.SESSION_BINDING_FAILED,
        context: expect.objectContaining({
          sessionId: 'showroom-vr',
          capabilityId: 'anchors',
        }),
      },
    })

    expect(release).toHaveBeenCalledOnce()
    expect(manager.state.activeBindingCount).toBe(0)
    expect(manager.state.sessions[0]).toMatchObject({
      id: 'showroom-vr',
      status: 'failed',
      boundCapabilityCount: 0,
    })
    expect(manager.state.capabilities[1]).toMatchObject({
      id: 'anchors',
      lastErrorMessage: 'anchor subsystem unavailable',
    })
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
