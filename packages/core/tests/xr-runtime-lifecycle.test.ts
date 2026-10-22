import { describe, expect, it, vi } from 'vitest'
import { createWebXRRuntimeProvider } from '../src/index'
import type { XRProviderSessionContext, XRProviderRuntimeBindingContext, WebXRRuntimeSession } from '../src/index'
import { XRManager } from '../src/xr/XRManager'
import { DiagnosticsManager } from '../src/diagnostics/DiagnosticsManager'
import { Logger } from '../src/diagnostics/Logger'

function acceptsNativeXR(xr: XRSystem) {
  return createWebXRRuntimeProvider({ xr })
}
void acceptsNativeXR

function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((done) => { resolve = done })
  return { promise, resolve }
}

function manager() {
  return new XRManager({ state: { backend: 'webgl' } } as never,
    new DiagnosticsManager(new Logger('fatal'), { enabled: true, maxStoredEvents: 20, maxStoredErrors: 10, sdkVersion: 'test' }),
    { xrApiAvailable: true })
}

const context: XRProviderSessionContext = { activeBackend: 'webgl', sessionId: 'native', sessionLabel: null,
  mode: 'immersive-vr', startCount: 1, capabilityBindings: [], runtimeBindings: [] }

function binding(kind: 'reference-space' | 'hit-test', id: string): XRProviderRuntimeBindingContext {
  return { ...context, runtimeBinding: { id, kind, capabilityId: id, capabilityLabel: null, capabilityKind: kind,
    capabilityAlias: null, alias: null, required: true, referenceSpaceType: kind === 'reference-space' ? 'viewer' : null,
    handedness: null, targetRayMode: null, profile: null, entityTypes: [], referenceSpaceBindingId: kind === 'hit-test' ? 'space' : null } }
}

describe('XR cleanup and pending native requests', () => {
  it.each(['stop', 'decoordinate', 'release'] as const)('closes native sessions and releases every claim when %s fails', async (phase) => {
    const xr = manager()
    const failure = new Error(`${phase} failed`)
    const end = vi.fn(async () => undefined)
    const releases = [vi.fn(), vi.fn()]
    const decoordinates = [vi.fn(), vi.fn()]
    for (let index = 0; index < 2; index++) {
      xr.registerCapability({ id: `space-${index}`, kind: 'reference-space',
        release() { releases[index]!(); if (phase === 'release' && index === 1) throw failure },
        decoordinate() { decoordinates[index]!(); if (phase === 'decoordinate' && index === 1) throw failure },
      })
    }
    const provider = createWebXRRuntimeProvider({ xr: { requestSession: async () => ({ end, requestReferenceSpace: async () => ({}) }) } })
    xr.registerSession({ id: 'native', mode: 'immersive-vr', provider,
      capabilityBindings: [0, 1].map((index) => ({ capabilityId: `space-${index}` })),
      runtimeBindings: [0, 1].map((index) => ({ id: `binding-${index}`, kind: 'reference-space', capabilityId: `space-${index}`, referenceSpaceType: 'viewer' })),
      start() {}, stop() { if (phase === 'stop') throw failure },
    })
    await xr.startSession('native')
    await expect(xr.stopSession('native')).rejects.toBe(failure)
    expect(end).toHaveBeenCalledOnce()
    releases.forEach((spy) => expect(spy).toHaveBeenCalledOnce())
    decoordinates.forEach((spy) => expect(spy).toHaveBeenCalledOnce())
    expect(xr.state).toMatchObject({ activeSessionId: null, activeBindingCount: 0, activeRuntimeBindingCount: 0 })
    expect(xr.state.sessions[0]!.status).toBe('idle')
    await xr.dispose()
  })

  it('disposes manager state and ends the native session despite a stop callback failure', async () => {
    const xr = manager()
    const end = vi.fn(async () => undefined)
    const failure = new Error('stop failed')
    xr.registerSession({ id: 'native', mode: 'immersive-vr', start() {}, stop() { throw failure },
      provider: createWebXRRuntimeProvider({ xr: { requestSession: async () => ({ end }) } }),
    })
    await xr.startSession('native')
    await expect(xr.dispose()).rejects.toBe(failure)
    expect(end).toHaveBeenCalledOnce()
    expect(xr.state.registeredSessionCount).toBe(0)
    expect(xr.registerSession({ id: 'late', mode: 'inline', start() {} })).toBe(false)
  })

  it('closes partially created native state when the application request hook rejects', async () => {
    const failure = new Error('request hook failed')
    const end = vi.fn(async () => undefined)
    const provider = createWebXRRuntimeProvider({ xr: { requestSession: async () => ({ end }) },
      requestSession() { throw failure }, endSession() { throw new Error('cleanup failed') },
    })
    await expect(provider.requestSession!(context)).rejects.toBe(failure)
    expect(end).toHaveBeenCalledOnce()
    await expect(provider.resolveReferenceSpace!(binding('reference-space', 'space'))).rejects.toThrow('has no runtime')
    await provider.endSession!(context)
    expect(end).toHaveBeenCalledOnce()
  })

  it('always attempts native end and forgets runtime after application and native end failures', async () => {
    const failure = new Error('end hook failed')
    const end = vi.fn(async () => { throw new Error('native end failed') })
    const provider = createWebXRRuntimeProvider({ xr: { requestSession: async () => ({ end }) }, endSession() { throw failure } })
    await provider.requestSession!(context)
    await expect(provider.endSession!(context)).rejects.toBe(failure)
    await provider.endSession!(context)
    expect(end).toHaveBeenCalledOnce()
  })

  it('invalidates pending headset permission requests and closes late sessions after manager disposal', async () => {
    const xr = manager()
    const native = deferred<WebXRRuntimeSession>()
    const requested = deferred<void>()
    const end = vi.fn(async () => undefined)
    const hook = vi.fn()
    const start = vi.fn()
    const provider = createWebXRRuntimeProvider({ xr: { requestSession() { requested.resolve(); return native.promise } }, requestSession: hook })
    xr.registerSession({ id: 'native', mode: 'immersive-vr', provider, start })
    const pending = xr.startSession('native')
    await requested.promise
    await xr.dispose()
    native.resolve({ end })
    await expect(pending).rejects.toMatchObject({ payload: { cause: { message: expect.stringContaining('pending') } } })
    expect(end).toHaveBeenCalledOnce()
    expect(hook).not.toHaveBeenCalled()
    expect(start).not.toHaveBeenCalled()
    expect(xr.state.registeredSessionCount).toBe(0)
    expect(xr.state.activeSessionId).toBeNull()
  })

  it('ends an acquired native session while an application startup hook remains pending', async () => {
    const xr = manager()
    const entered = deferred<void>()
    const finish = deferred<void>()
    const end = vi.fn(async () => undefined)
    const start = vi.fn()
    const provider = createWebXRRuntimeProvider({ xr: { requestSession: async () => ({ end }) },
      async requestSession() { entered.resolve(); await finish.promise },
    })
    xr.registerSession({ id: 'native', mode: 'immersive-vr', provider, start })
    const pending = xr.startSession('native')
    await entered.promise
    await xr.dispose()
    expect(end).toHaveBeenCalledOnce()
    finish.resolve()
    await expect(pending).rejects.toMatchObject({ payload: { cause: { message: expect.stringContaining('ended during startup') } } })
    expect(start).not.toHaveBeenCalled()
    expect(end).toHaveBeenCalledOnce()
  })

  it('rejects a second session while the first native permission request is pending', async () => {
    const xr = manager()
    const requested = deferred<void>()
    const native = deferred<WebXRRuntimeSession>()
    xr.registerSession({ id: 'one', mode: 'immersive-vr', start() {}, provider: createWebXRRuntimeProvider({
      xr: { requestSession() { requested.resolve(); return native.promise } },
    }) })
    xr.registerSession({ id: 'two', mode: 'inline', start() {} })
    const pending = xr.startSession('one')
    await requested.promise
    await expect(xr.startSession('two')).rejects.toThrow('already active')
    await xr.dispose()
    native.resolve({ end: async () => undefined })
    await expect(pending).rejects.toBeInstanceOf(Error)
  })

  it('cancels a hit-test source returned after session end instead of retaining it', async () => {
    const source = deferred<{ cancel(): void }>()
    const cancel = vi.fn()
    const provider = createWebXRRuntimeProvider({ xr: { requestSession: async () => ({
      requestReferenceSpace: async () => ({}), requestHitTestSource: () => source.promise, end: async () => undefined,
    }) } })
    await provider.requestSession!(context)
    await provider.resolveReferenceSpace!(binding('reference-space', 'space'))
    const pending = provider.createHitTestSource!(binding('hit-test', 'hit'))
    await provider.endSession!(context)
    source.resolve({ cancel })
    await expect(pending).rejects.toThrow('ended while creating')
    expect(cancel).toHaveBeenCalledOnce()
  })

  it('settles a timed-out frame probe even when native cancelAnimationFrame throws', async () => {
    vi.useFakeTimers()
    try {
      const provider = createWebXRRuntimeProvider({ xr: { requestSession: async () => ({
        requestAnimationFrame: () => 1, cancelAnimationFrame() { throw new Error('cancel failed') }, end: async () => undefined,
      }) }, renderLoopProbe: { timeoutMs: 5 } })
      const pending = provider.requestSession!(context)
      await vi.advanceTimersByTimeAsync(10)
      await expect(pending).resolves.toMatchObject({ metrics: { renderFrameCount: 0 } })
      await provider.endSession!(context)
    } finally { vi.useRealTimers() }
  })

  it('releases a capability acquired late after disposal and never requests a native session', async () => {
    const xr = manager()
    const entered = deferred<void>()
    const acquisition = deferred<void>()
    const release = vi.fn()
    const requestSession = vi.fn(async () => ({ end: async () => undefined }))
    xr.registerCapability({ id: 'space', kind: 'reference-space',
      async acquire() { entered.resolve(); await acquisition.promise }, release,
    })
    xr.registerSession({ id: 'native', mode: 'immersive-vr', start() {},
      capabilityBindings: [{ capabilityId: 'space' }], provider: createWebXRRuntimeProvider({ xr: { requestSession } }),
    })
    const pending = xr.startSession('native')
    await entered.promise
    await xr.dispose()
    acquisition.resolve()
    await expect(pending).rejects.toMatchObject({ payload: { cause: { message: expect.stringContaining('disposed while starting') } } })
    expect(requestSession).not.toHaveBeenCalled()
    expect(release).toHaveBeenCalledOnce()
    expect(xr.state.activeBindingCount).toBe(0)
  })

  it('keeps the start failure while rollback hooks fail and still releases every capability', async () => {
    const xr = manager()
    const failure = new Error('start callback failed')
    const releases = [vi.fn(), vi.fn()]
    const end = vi.fn(async () => undefined)
    for (let index = 0; index < 2; index++) {
      xr.registerCapability({ id: `space-${index}`, kind: 'reference-space',
        release() { releases[index]!(); throw new Error('release failed') },
        decoordinate() { throw new Error('decoordinate failed') },
      })
    }
    xr.registerSession({ id: 'native', mode: 'immersive-vr', start() { throw failure },
      capabilityBindings: [0, 1].map((index) => ({ capabilityId: `space-${index}` })),
      runtimeBindings: [0, 1].map((index) => ({ id: `binding-${index}`, kind: 'reference-space', capabilityId: `space-${index}`, referenceSpaceType: 'viewer' })),
      provider: createWebXRRuntimeProvider({ xr: { requestSession: async () => ({ end, requestReferenceSpace: async () => ({}) }) } }),
    })
    await expect(xr.startSession('native')).rejects.toMatchObject({ payload: { cause: failure } })
    expect(end).toHaveBeenCalledOnce()
    releases.forEach((spy) => expect(spy).toHaveBeenCalledOnce())
    expect(xr.state.activeBindingCount).toBe(0)
    await xr.dispose()
  })

  it('removes cancelled binding state and calls the application cleanup hook even if cancel throws', async () => {
    const failure = new Error('hit-test cancel failed')
    const cancel = vi.fn(() => { throw failure })
    const disposeRuntimeBinding = vi.fn()
    const end = vi.fn(async () => undefined)
    const provider = createWebXRRuntimeProvider({ xr: { requestSession: async () => ({
      requestReferenceSpace: async () => ({}), requestHitTestSource: async () => ({ cancel }), end,
    }) }, disposeRuntimeBinding })
    await provider.requestSession!(context)
    await provider.resolveReferenceSpace!(binding('reference-space', 'space'))
    await provider.createHitTestSource!(binding('hit-test', 'hit'))
    await expect(provider.disposeRuntimeBinding!(binding('hit-test', 'hit'))).rejects.toBe(failure)
    expect(disposeRuntimeBinding).toHaveBeenCalledOnce()
    await provider.endSession!(context)
    expect(cancel).toHaveBeenCalledOnce()
    expect(end).toHaveBeenCalledOnce()
  })
})
