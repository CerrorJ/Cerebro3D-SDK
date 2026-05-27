import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DiagnosticsManager } from '../src/diagnostics/DiagnosticsManager'
import { Logger } from '../src/diagnostics/Logger'
import { XR_ERROR_CODES } from '../src/diagnostics/error-codes'
import type { RenderBackendState } from '../src/render/types'
import { createBasicXRRuntimeProvider } from '../src/xr/BasicXRRuntimeProvider'
import { createWebXRRuntimeProvider } from '../src/xr/WebXRRuntimeProvider'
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
          lastStartResult: null,
          providerAttached: false,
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

  it('drives an xr runtime provider through session and runtime binding lifecycle', async () => {
    const { manager } = createXRManager('webgpu', {
      xrApiAvailable: true,
    })
    const requestSession = vi.fn(async () => undefined)
    const resolveReferenceSpace = vi.fn(async () => undefined)
    const resolveInputSource = vi.fn(async () => undefined)
    const createHitTestSource = vi.fn(async () => undefined)
    const disposeRuntimeBinding = vi.fn(
      async (_context: { runtimeBinding: { id: string } }) => undefined
    )
    const endSession = vi.fn(async () => undefined)
    const start = vi.fn(async () => undefined)
    const stop = vi.fn(async () => undefined)

    manager.registerCapability({
      id: 'viewer-space-capability',
      label: 'Viewer Space',
      kind: 'reference-space',
    })
    manager.registerCapability({
      id: 'hand-input',
      label: 'Hand Input',
      kind: 'input-source',
    })
    manager.registerCapability({
      id: 'hit-test',
      label: 'Hit Test',
      kind: 'hit-test',
    })
    manager.registerSession({
      id: 'showroom-ar',
      label: 'Showroom AR',
      mode: 'immersive-ar',
      provider: {
        requestSession,
        resolveReferenceSpace,
        resolveInputSource,
        createHitTestSource,
        disposeRuntimeBinding,
        endSession,
      },
      capabilityBindings: [
        {
          capabilityId: 'viewer-space-capability',
          alias: 'viewerSpace',
        },
        {
          capabilityId: 'hand-input',
          alias: 'handInput',
        },
        {
          capabilityId: 'hit-test',
          alias: 'hitTest',
          required: false,
        },
      ],
      runtimeBindings: [
        {
          id: 'viewer-space',
          kind: 'reference-space',
          capabilityAlias: 'viewerSpace',
          alias: 'viewer',
          referenceSpaceType: 'viewer',
        },
        {
          id: 'right-hand',
          kind: 'input-source',
          capabilityAlias: 'handInput',
          handedness: 'right',
          targetRayMode: 'tracked-pointer',
          profile: 'meta-touch-plus',
        },
        {
          id: 'placement-hit-test',
          kind: 'hit-test',
          capabilityAlias: 'hitTest',
          required: false,
          referenceSpaceBindingId: 'viewer-space',
          entityTypes: ['plane'],
        },
      ],
      start,
      stop,
    })

    await expect(manager.startSession('showroom-ar')).resolves.toBeUndefined()

    expect(requestSession).toHaveBeenCalledWith(
      expect.objectContaining({
        activeBackend: 'webgpu',
        sessionId: 'showroom-ar',
        sessionLabel: 'Showroom AR',
        mode: 'immersive-ar',
        startCount: 1,
        capabilityBindings: expect.arrayContaining([
          expect.objectContaining({
            capabilityId: 'viewer-space-capability',
            alias: 'viewerSpace',
          }),
        ]),
        runtimeBindings: expect.arrayContaining([
          expect.objectContaining({
            id: 'viewer-space',
            kind: 'reference-space',
          }),
        ]),
      })
    )
    expect(resolveReferenceSpace).toHaveBeenCalledWith(
      expect.objectContaining({
        sessionId: 'showroom-ar',
        runtimeBinding: expect.objectContaining({
          id: 'viewer-space',
          referenceSpaceType: 'viewer',
        }),
      })
    )
    expect(resolveInputSource).toHaveBeenCalledWith(
      expect.objectContaining({
        runtimeBinding: expect.objectContaining({
          id: 'right-hand',
          handedness: 'right',
        }),
      })
    )
    expect(createHitTestSource).toHaveBeenCalledWith(
      expect.objectContaining({
        runtimeBinding: expect.objectContaining({
          id: 'placement-hit-test',
          entityTypes: ['plane'],
          referenceSpaceBindingId: 'viewer-space',
        }),
      })
    )
    expect(start).toHaveBeenCalledOnce()
    expect(manager.state.sessions[0]).toMatchObject({
      id: 'showroom-ar',
      status: 'active',
      providerAttached: true,
      boundRuntimeBindingCount: 3,
    })

    await expect(manager.stopSession('showroom-ar')).resolves.toBe(true)

    expect(stop).toHaveBeenCalledOnce()
    expect(disposeRuntimeBinding).toHaveBeenCalledTimes(3)
    const disposedRuntimeBindingIds = disposeRuntimeBinding.mock.calls.map(
      ([context]: [
        {
          runtimeBinding: {
            id: string
          }
        },
      ]) => context.runtimeBinding.id
    )
    expect(disposedRuntimeBindingIds).toEqual([
      'placement-hit-test',
      'right-hand',
      'viewer-space',
    ])
    expect(endSession).toHaveBeenCalledWith(
      expect.objectContaining({
        sessionId: 'showroom-ar',
        mode: 'immersive-ar',
        runtimeBindings: expect.arrayContaining([
          expect.objectContaining({
            id: 'viewer-space',
          }),
        ]),
      })
    )
    expect(manager.state.sessions[0]).toMatchObject({
      id: 'showroom-ar',
      status: 'idle',
      providerAttached: true,
      boundRuntimeBindingCount: 0,
    })
  })

  it('tracks xr runtime snapshots through the basic xr runtime provider', async () => {
    const { manager } = createXRManager('webgpu', {
      xrApiAvailable: true,
    })
    const provider = createBasicXRRuntimeProvider()

    manager.registerCapability({
      id: 'viewer-space-capability',
      label: 'Viewer Space',
      kind: 'reference-space',
    })
    manager.registerCapability({
      id: 'hit-test',
      label: 'Hit Test',
      kind: 'hit-test',
    })
    manager.registerSession({
      id: 'showroom-ar',
      label: 'Showroom AR',
      mode: 'immersive-ar',
      provider,
      capabilityBindings: [
        {
          capabilityId: 'viewer-space-capability',
          alias: 'viewerSpace',
        },
        {
          capabilityId: 'hit-test',
          alias: 'hitTest',
        },
      ],
      runtimeBindings: [
        {
          id: 'viewer-space',
          kind: 'reference-space',
          capabilityAlias: 'viewerSpace',
          referenceSpaceType: 'viewer',
        },
        {
          id: 'placement-hit-test',
          kind: 'hit-test',
          capabilityAlias: 'hitTest',
          referenceSpaceBindingId: 'viewer-space',
          entityTypes: ['plane'],
        },
      ],
      start: vi.fn(async () => undefined),
      stop: vi.fn(async () => undefined),
    })

    await expect(manager.startSession('showroom-ar')).resolves.toBeUndefined()

    expect(manager.state.sessions[0]).toMatchObject({
      id: 'showroom-ar',
      status: 'active',
      providerAttached: true,
      lastStartResult: {
        status: 'started',
        label: 'Showroom AR',
        metrics: {
          capabilityBindingCount: 2,
          runtimeBindingCount: 2,
          resolvedRuntimeBindingCount: 2,
          requiredCapabilityCount: 2,
          optionalCapabilityCount: 0,
          durationMs: expect.any(Number),
        },
        messages: [],
        startCount: 1,
        activeBackend: 'webgpu',
      },
    })
    expect(provider.getSnapshot()).toMatchObject({
      activeSessionCount: 1,
      sessions: [
        {
          sessionId: 'showroom-ar',
          sessionLabel: 'Showroom AR',
          mode: 'immersive-ar',
          startCount: 1,
          resolvedRuntimeBindingIds: ['viewer-space', 'placement-hit-test'],
          ended: false,
          capabilityBindings: [
            expect.objectContaining({
              capabilityId: 'viewer-space-capability',
              alias: 'viewerSpace',
            }),
            expect.objectContaining({
              capabilityId: 'hit-test',
              alias: 'hitTest',
            }),
          ],
          runtimeBindings: [
            expect.objectContaining({
              id: 'viewer-space',
              kind: 'reference-space',
            }),
            expect.objectContaining({
              id: 'placement-hit-test',
              kind: 'hit-test',
              entityTypes: ['plane'],
            }),
          ],
        },
      ],
    })

    await expect(manager.stopSession('showroom-ar')).resolves.toBe(true)

    expect(provider.getSnapshot()).toEqual({
      activeSessionCount: 0,
      sessions: [],
    })
  })

  it('records xr provider start results on session snapshots', async () => {
    const { manager } = createXRManager('webgpu', {
      xrApiAvailable: true,
    })

    manager.registerCapability({
      id: 'viewer-space-capability',
      kind: 'reference-space',
    })
    manager.registerSession({
      id: 'showroom-ar',
      mode: 'immersive-ar',
      provider: {
        requestSession: vi.fn(async () => ({
          status: 'started' as const,
          label: '  XR Start  ',
          metrics: {
            capabilityBindingCount: 1,
            runtimeBindingCount: 1,
            durationMs: 0.5,
          },
          messages: [' started ', ''],
        })),
        resolveReferenceSpace: vi.fn(async () => undefined),
        endSession: vi.fn(async () => undefined),
      },
      capabilityBindings: [
        {
          capabilityId: 'viewer-space-capability',
        },
      ],
      runtimeBindings: [
        {
          id: 'viewer-space',
          kind: 'reference-space',
          capabilityId: 'viewer-space-capability',
        },
      ],
      start: vi.fn(async () => undefined),
    })

    await expect(manager.startSession('showroom-ar')).resolves.toBeUndefined()

    expect(manager.state.sessions[0]).toMatchObject({
      id: 'showroom-ar',
      status: 'active',
      lastStartResult: {
        status: 'started',
        label: 'XR Start',
        metrics: {
          capabilityBindingCount: 1,
          runtimeBindingCount: 1,
          resolvedRuntimeBindingCount: 1,
          requiredCapabilityCount: 1,
          optionalCapabilityCount: 0,
          durationMs: 0.5,
        },
        messages: ['started'],
        startCount: 1,
        activeBackend: 'webgpu',
      },
    })
  })

  it('rejects invalid xr provider start results', async () => {
    const { manager } = createXRManager('webgpu', {
      xrApiAvailable: true,
    })

    manager.registerSession({
      id: 'showroom-ar',
      mode: 'immersive-ar',
      provider: {
        requestSession: vi.fn(async () => ({
          metrics: {
            capabilityBindingCount: -1,
          },
        })),
      },
      start: vi.fn(async () => undefined),
    })

    await expect(manager.startSession('showroom-ar')).rejects.toMatchObject({
      payload: {
        code: XR_ERROR_CODES.SESSION_START_FAILED,
        message:
          'XR provider start result for session "showroom-ar" contains an invalid metric "capabilityBindingCount".',
        context: expect.objectContaining({
          sessionId: 'showroom-ar',
          mode: 'immersive-ar',
          startCount: 1,
          activeBackend: 'webgpu',
          field: 'capabilityBindingCount',
        }),
      },
    })
  })

  it('bridges xr runtime bindings through the webxr runtime provider prototype', async () => {
    const { manager } = createXRManager('webgpu', {
      xrApiAvailable: true,
    })
    const sessionInit = {
      requiredFeatures: ['hit-test'],
      optionalFeatures: ['local-floor'],
    }
    const referenceSpace = { id: 'viewer-space' }
    const inputSource = {
      handedness: 'right',
      targetRayMode: 'tracked-pointer',
      profiles: ['meta-touch-plus'],
    }
    const hitTestSource = {
      cancel: vi.fn(),
    }
    const session = {
      inputSources: [inputSource],
      requestReferenceSpace: vi.fn(async (_type: string) => referenceSpace),
      requestHitTestSource: vi.fn(async (_options: unknown) => hitTestSource),
      end: vi.fn(async () => undefined),
    }
    const xr = {
      requestSession: vi.fn(async (_mode: string, _options?: unknown) => session),
    }
    const requestSession = vi.fn(async () => undefined)
    const resolveReferenceSpace = vi.fn(async () => undefined)
    const resolveInputSource = vi.fn(async () => undefined)
    const createHitTestSource = vi.fn(async () => undefined)
    const disposeRuntimeBinding = vi.fn(
      async (_context: { runtimeBinding: { id: string } }) => undefined
    )
    const endSession = vi.fn(async () => undefined)
    const start = vi.fn(async () => undefined)
    const stop = vi.fn(async () => undefined)

    manager.registerCapability({
      id: 'viewer-space-capability',
      kind: 'reference-space',
    })
    manager.registerCapability({
      id: 'hand-input',
      kind: 'input-source',
    })
    manager.registerCapability({
      id: 'hit-test',
      kind: 'hit-test',
    })
    manager.registerSession({
      id: 'showroom-ar',
      mode: 'immersive-ar',
      provider: createWebXRRuntimeProvider({
        xr,
        sessionInit,
        requestSession,
        resolveReferenceSpace,
        resolveInputSource,
        createHitTestSource,
        disposeRuntimeBinding,
        endSession,
      }),
      capabilityBindings: [
        {
          capabilityId: 'viewer-space-capability',
          alias: 'viewerSpace',
        },
        {
          capabilityId: 'hand-input',
          alias: 'handInput',
        },
        {
          capabilityId: 'hit-test',
          alias: 'hitTest',
        },
      ],
      runtimeBindings: [
        {
          id: 'viewer-space',
          kind: 'reference-space',
          capabilityAlias: 'viewerSpace',
          referenceSpaceType: 'viewer',
        },
        {
          id: 'right-hand',
          kind: 'input-source',
          capabilityAlias: 'handInput',
          handedness: 'right',
          targetRayMode: 'tracked-pointer',
          profile: 'meta-touch-plus',
        },
        {
          id: 'placement-hit-test',
          kind: 'hit-test',
          capabilityAlias: 'hitTest',
          referenceSpaceBindingId: 'viewer-space',
          entityTypes: ['plane'],
        },
      ],
      start,
      stop,
    })

    await expect(manager.startSession('showroom-ar')).resolves.toBeUndefined()

    expect(xr.requestSession).toHaveBeenCalledWith('immersive-ar', {
      requiredFeatures: ['hit-test'],
      optionalFeatures: ['local-floor'],
    })
    expect(xr.requestSession.mock.calls[0]?.[1]).not.toBe(sessionInit)
    expect(requestSession).toHaveBeenCalledWith(
      expect.objectContaining({
        sessionId: 'showroom-ar',
        mode: 'immersive-ar',
      }),
      expect.objectContaining({
        session,
      })
    )
    expect(session.requestReferenceSpace).toHaveBeenCalledWith('viewer')
    expect(resolveReferenceSpace).toHaveBeenCalledWith(
      expect.objectContaining({
        runtimeBinding: expect.objectContaining({
          id: 'viewer-space',
        }),
      }),
      expect.objectContaining({
        referenceSpaces: expect.any(Map),
      }),
      referenceSpace
    )
    expect(resolveInputSource).toHaveBeenCalledWith(
      expect.objectContaining({
        runtimeBinding: expect.objectContaining({
          id: 'right-hand',
        }),
      }),
      expect.any(Object),
      inputSource
    )
    expect(session.requestHitTestSource).toHaveBeenCalledWith({
      space: referenceSpace,
      entityTypes: ['plane'],
    })
    expect(createHitTestSource).toHaveBeenCalledWith(
      expect.objectContaining({
        runtimeBinding: expect.objectContaining({
          id: 'placement-hit-test',
        }),
      }),
      expect.any(Object),
      hitTestSource
    )
    expect(start).toHaveBeenCalledOnce()
    expect(manager.state.sessions[0]).toMatchObject({
      id: 'showroom-ar',
      status: 'active',
      providerAttached: true,
      boundRuntimeBindingCount: 3,
      lastStartResult: {
        status: 'started',
        label: 'showroom-ar',
        metrics: {
          capabilityBindingCount: 3,
          runtimeBindingCount: 3,
          resolvedRuntimeBindingCount: 3,
          requiredCapabilityCount: 3,
          optionalCapabilityCount: 0,
          durationMs: expect.any(Number),
        },
        messages: ['WebXR runtime session was requested.'],
        startCount: 1,
        activeBackend: 'webgpu',
      },
    })

    await expect(manager.stopSession('showroom-ar')).resolves.toBe(true)

    expect(stop).toHaveBeenCalledOnce()
    expect(hitTestSource.cancel).toHaveBeenCalledOnce()
    expect(session.end).toHaveBeenCalledOnce()
    const disposedRuntimeBindingIds = disposeRuntimeBinding.mock.calls.map(
      ([context]: [
        {
          runtimeBinding: {
            id: string
          }
        },
      ]) => context.runtimeBinding.id
    )
    expect(disposedRuntimeBindingIds).toEqual([
      'placement-hit-test',
      'right-hand',
      'viewer-space',
    ])
    expect(endSession).toHaveBeenCalledWith(
      expect.objectContaining({
        sessionId: 'showroom-ar',
        runtimeBindings: expect.arrayContaining([
          expect.objectContaining({
            id: 'viewer-space',
          }),
        ]),
      }),
      expect.objectContaining({
        session,
      })
    )
    expect(manager.state.sessions[0]).toMatchObject({
      id: 'showroom-ar',
      status: 'idle',
      boundRuntimeBindingCount: 0,
    })
  })

  it('records opt-in webxr render-loop probe metrics without exposing native frames', async () => {
    const { manager } = createXRManager('webgpu', {
      xrApiAvailable: true,
    })
    const nativeFrame = {
      nativeFrameMarker: 'do-not-expose',
    }
    const session = {
      requestAnimationFrame: vi.fn(
        (callback: (time: number, frame: unknown) => void) => {
          callback(16, nativeFrame)
          return 1
        }
      ),
      end: vi.fn(async () => undefined),
    }
    const xr = {
      requestSession: vi.fn(async (_mode: string, _options?: unknown) => session),
    }

    manager.registerSession({
      id: 'showroom-ar',
      mode: 'immersive-ar',
      provider: createWebXRRuntimeProvider({
        xr,
        renderLoopProbe: true,
      }),
      start: vi.fn(async () => undefined),
    })

    await expect(manager.startSession('showroom-ar')).resolves.toBeUndefined()

    const lastStartResult = manager.state.sessions[0]?.lastStartResult

    expect(session.requestAnimationFrame).toHaveBeenCalledOnce()
    expect(lastStartResult).toMatchObject({
      status: 'started',
      metrics: {
        renderLoopProbeCount: 1,
        renderFrameCount: 1,
        renderLoopDurationMs: expect.any(Number),
      },
      messages: [
        'WebXR runtime session was requested.',
        'WebXR render-loop probe observed the first XR frame.',
      ],
    })
    expect(JSON.stringify(lastStartResult)).not.toContain(nativeFrame.nativeFrameMarker)
  })

  it('rolls back the webxr runtime provider prototype when hit-test setup fails', async () => {
    const { manager } = createXRManager('webgpu', {
      xrApiAvailable: true,
    })
    const session = {
      requestHitTestSource: vi.fn(async (_options: unknown) => ({
        cancel: vi.fn(),
      })),
      end: vi.fn(async () => undefined),
    }
    const xr = {
      requestSession: vi.fn(async (_mode: string, _options?: unknown) => session),
    }
    const start = vi.fn(async () => undefined)

    manager.registerCapability({
      id: 'hit-test',
      kind: 'hit-test',
    })
    manager.registerSession({
      id: 'showroom-ar',
      mode: 'immersive-ar',
      provider: createWebXRRuntimeProvider({
        xr,
      }),
      capabilityBindings: [
        {
          capabilityId: 'hit-test',
          alias: 'hitTest',
        },
      ],
      runtimeBindings: [
        {
          id: 'placement-hit-test',
          kind: 'hit-test',
          capabilityAlias: 'hitTest',
          entityTypes: ['plane'],
        },
      ],
      start,
    })

    await expect(manager.startSession('showroom-ar')).rejects.toMatchObject({
      payload: {
        code: XR_ERROR_CODES.SESSION_START_FAILED,
        cause: expect.objectContaining({
          message:
            'WebXRRuntimeProvider hit-test binding "placement-hit-test" requires a resolved reference space.',
        }),
        context: expect.objectContaining({
          sessionId: 'showroom-ar',
          runtimeBindingCount: 1,
        }),
      },
    })

    expect(start).not.toHaveBeenCalled()
    expect(session.requestHitTestSource).not.toHaveBeenCalled()
    expect(session.end).toHaveBeenCalledOnce()
    expect(manager.state).toMatchObject({
      activeBindingCount: 0,
      activeRuntimeBindingCount: 0,
    })
    expect(manager.state.sessions[0]).toMatchObject({
      id: 'showroom-ar',
      status: 'failed',
      providerAttached: true,
      boundRuntimeBindingCount: 0,
      lastErrorMessage:
        'WebXRRuntimeProvider hit-test binding "placement-hit-test" requires a resolved reference space.',
    })
  })

  it('rolls back xr provider runtime when provider runtime resolution fails', async () => {
    const { manager, diagnosticsManager } = createXRManager('webgpu', {
      xrApiAvailable: true,
    })
    const requestSession = vi.fn(async () => undefined)
    const resolveReferenceSpace = vi.fn(async () => undefined)
    const createHitTestSource = vi.fn(async () => {
      throw new Error('hit-test source rejected')
    })
    const disposeRuntimeBinding = vi.fn(async () => undefined)
    const endSession = vi.fn(async () => undefined)
    const referenceSpaceDecoordinate = vi.fn(async () => undefined)
    const referenceSpaceRelease = vi.fn(async () => undefined)
    const start = vi.fn(async () => undefined)

    manager.registerCapability({
      id: 'viewer-space-capability',
      kind: 'reference-space',
      acquire: vi.fn(async () => undefined),
      release: referenceSpaceRelease,
      coordinate: vi.fn(async () => undefined),
      decoordinate: referenceSpaceDecoordinate,
    })
    manager.registerCapability({
      id: 'hit-test',
      kind: 'hit-test',
      acquire: vi.fn(async () => undefined),
      release: vi.fn(async () => undefined),
      coordinate: vi.fn(async () => undefined),
      decoordinate: vi.fn(async () => undefined),
    })
    manager.registerSession({
      id: 'showroom-ar',
      mode: 'immersive-ar',
      provider: {
        requestSession,
        resolveReferenceSpace,
        createHitTestSource,
        disposeRuntimeBinding,
        endSession,
      },
      capabilityBindings: [
        {
          capabilityId: 'viewer-space-capability',
          alias: 'viewerSpace',
        },
        {
          capabilityId: 'hit-test',
          alias: 'hitTest',
        },
      ],
      runtimeBindings: [
        {
          id: 'viewer-space',
          kind: 'reference-space',
          capabilityAlias: 'viewerSpace',
          referenceSpaceType: 'viewer',
        },
        {
          id: 'placement-hit-test',
          kind: 'hit-test',
          capabilityAlias: 'hitTest',
          referenceSpaceBindingId: 'viewer-space',
          entityTypes: ['plane'],
        },
      ],
      start,
    })

    await expect(manager.startSession('showroom-ar')).rejects.toMatchObject({
      payload: {
        code: XR_ERROR_CODES.SESSION_START_FAILED,
        cause: expect.objectContaining({
          message: 'hit-test source rejected',
        }),
        context: expect.objectContaining({
          sessionId: 'showroom-ar',
          runtimeBindingCount: 2,
        }),
      },
    })

    expect(start).not.toHaveBeenCalled()
    expect(disposeRuntimeBinding).toHaveBeenCalledOnce()
    expect(disposeRuntimeBinding).toHaveBeenCalledWith(
      expect.objectContaining({
        runtimeBinding: expect.objectContaining({
          id: 'viewer-space',
        }),
      })
    )
    expect(endSession).toHaveBeenCalledOnce()
    expect(referenceSpaceDecoordinate).toHaveBeenCalledOnce()
    expect(referenceSpaceRelease).toHaveBeenCalledOnce()
    expect(manager.state).toMatchObject({
      activeBindingCount: 0,
      activeRuntimeBindingCount: 0,
    })
    expect(manager.state.sessions[0]).toMatchObject({
      id: 'showroom-ar',
      status: 'failed',
      providerAttached: true,
      boundCapabilityCount: 0,
      boundRuntimeBindingCount: 0,
      lastErrorMessage: 'hit-test source rejected',
    })
    expect(diagnosticsManager.getSnapshot().recentErrors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: XR_ERROR_CODES.SESSION_START_FAILED,
          module: 'XRManager',
          action: 'startSession',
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
