import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { PerspectiveCamera, Scene } from 'three'
import { XRSceneRenderBridge } from '../src/xr/XRSceneRenderBridge'
import { XRManager } from '../src/xr/XRManager'
import { createWebXRRuntimeProvider } from '../src/xr/WebXRRuntimeProvider'
import { RenderLoopManager } from '../src/render/RenderLoopManager'
import { TimeManager } from '../src/time/TimeManager'
import { EventBus } from '../src/events/EventBus'
import { DiagnosticsManager } from '../src/diagnostics/DiagnosticsManager'
import { Logger } from '../src/diagnostics/Logger'

// Two mock views verify SDK/Three wiring only; they do not certify a headset.
function harness(backend = 'webgl', setup?: () => Promise<void>) {
  const events = new EventBus()
  const diagnostics = new DiagnosticsManager(new Logger('fatal'), { enabled: true, maxStoredEvents: 50, maxStoredErrors: 20, sdkVersion: 'test' })
  const screenRender = vi.fn()
  const loop = new RenderLoopManager({ render: screenRender } as never, new TimeManager(), events, diagnostics)
  const native = new EventTarget() as XRSession
  const end = vi.fn(async () => { renderer.xr.isPresenting = false; native.dispatchEvent(new Event('end')) })
  Object.assign(native, { end, updateRenderState: vi.fn() })
  let frame: ((time: number, frame: XRFrame) => void) | null = null
  const renderer = {
    xr: {
      enabled: false, isPresenting: false,
      setReferenceSpaceType: vi.fn(),
      setSession: vi.fn(async () => { if (setup) await setup(); renderer.xr.isPresenting = true }),
      getBaseLayer: vi.fn(() => ({ framebuffer: {} })),
      getReferenceSpace: vi.fn(() => ({})),
      getCamera: () => ({ cameras: [{}, {}] }),
    },
    setAnimationLoop: vi.fn((callback) => { frame = callback }),
    render: vi.fn(),
  }
  const restore = vi.fn()
  const scene = new Scene(), camera = new PerspectiveCamera()
  const bridge = new XRSceneRenderBridge({ backendKind: backend, getWebGLRenderer: () => renderer } as never,
    loop, scene, camera, diagnostics, restore, 500)
  return { bridge, renderer, native, end, loop, events, diagnostics, screenRender, restore, scene, camera,
    frame: () => frame?.(performance.now(), { getViewerPose: () => ({ views: [{}, {}] }) } as unknown as XRFrame) }
}

describe('native XR scene and frame ownership bridge', () => {
  let raf: Map<number, FrameRequestCallback>
  beforeEach(() => {
    raf = new Map()
    let next = 0
    vi.stubGlobal('requestAnimationFrame', vi.fn((callback) => { raf.set(++next, callback); return next }))
    vi.stubGlobal('cancelAnimationFrame', vi.fn((id) => raf.delete(id)))
  })
  afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers() })

  it('attaches native projection targets, renders SDK scene through Three, and restores one normal RAF on end', async () => {
    const h = harness()
    h.loop.start()
    const before = vi.fn(), after = vi.fn(), tick = vi.fn(), ended = vi.fn()
    h.events.on('beforeRender', before); h.events.on('afterRender', after); h.events.on('frameTick', tick)
    const attached = h.bridge.attach(h.native, ended, 'local-floor')
    await vi.waitFor(() => expect(h.renderer.setAnimationLoop).toHaveBeenCalled())
    expect(raf.size).toBe(0)
    expect(h.renderer.xr.setSession).toHaveBeenCalledExactlyOnceWith(h.native)
    expect(h.renderer.xr.setReferenceSpaceType).toHaveBeenCalledWith('local-floor')
    h.frame()
    await expect(attached).resolves.toEqual({ renderFrameCount: 1, renderedViewCount: 2 })
    expect(h.renderer.render).toHaveBeenCalledExactlyOnceWith(h.scene, h.camera)
    expect(before).toHaveBeenCalledOnce(); expect(after).toHaveBeenCalledOnce(); expect(tick).toHaveBeenCalledOnce()
    expect(h.screenRender).toHaveBeenCalledOnce()
    await h.end()
    await Promise.resolve()
    expect(ended).toHaveBeenCalledOnce()
    expect(h.renderer.xr.enabled).toBe(false)
    expect(h.restore).toHaveBeenCalledOnce()
    expect(raf.size).toBe(1)
    h.loop.dispose()
  })

  it('does not resume frame work after engine disposal', async () => {
    const h = harness()
    h.loop.start()
    const pending = h.bridge.attach(h.native, vi.fn())
    void pending.catch(() => {})
    await vi.waitFor(() => expect(h.renderer.setAnimationLoop).toHaveBeenCalled())
    h.loop.dispose(); await h.bridge.detach()
    await expect(pending).rejects.toThrow(/disposed|disposal/)
    h.frame()
    expect(h.renderer.render).not.toHaveBeenCalled()
    expect(h.restore).not.toHaveBeenCalled()
    expect(raf.size).toBe(0)
  })

  it('bounds waiting for an inline session with no viewer frame', async () => {
    vi.useFakeTimers()
    const h = harness()
    const pending = h.bridge.attach(h.native, vi.fn())
    const assertion = expect(pending).rejects.toThrow('first view frame')
    await vi.advanceTimersByTimeAsync(501)
    await assertion
    await h.end(); await Promise.resolve()
    expect(h.renderer.setAnimationLoop).toHaveBeenLastCalledWith(null)
    expect(h.renderer.xr.enabled).toBe(false)
  })

  it('does not count stale Three cameras when the current XRFrame has no viewer pose', async () => {
    vi.useFakeTimers()
    const h = harness()
    h.renderer.xr.getReferenceSpace.mockReturnValue(null as never)
    const pending = h.bridge.attach(h.native, vi.fn())
    const assertion = expect(pending).rejects.toThrow('first view frame')
    await vi.advanceTimersByTimeAsync(0)
    h.frame()
    expect(h.renderer.render).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(501)
    await assertion
    await h.end(); await Promise.resolve()
  })

  it('preserves setup error while attempting every renderer cleanup stage', async () => {
    const failure = new Error('makeXRCompatible failed')
    const h = harness('webgl', async () => { throw failure })
    h.loop.start()
    h.restore.mockImplementation(() => { throw new Error('viewport restore failed') })
    await expect(h.bridge.attach(h.native, vi.fn())).rejects.toBe(failure)
    expect(h.renderer.setAnimationLoop).toHaveBeenLastCalledWith(null)
    expect(h.renderer.xr.enabled).toBe(false)
    expect(raf.size).toBe(0)
    h.loop.dispose()
  })

  it('cancels first-frame waiting while setSession is pending and rejects concurrent late setup', async () => {
    let settle!: () => void
    const h = harness('webgl', () => new Promise<void>((resolve) => { settle = resolve }))
    const pending = h.bridge.attach(h.native, vi.fn())
    void pending.catch(() => {})
    h.loop.dispose(); const detached = h.bridge.detach()
    await expect(pending).rejects.toThrow('disposed')
    await expect(h.bridge.attach(h.native, vi.fn())).rejects.toThrow('still settling')
    settle()
    await detached
    await h.end(); await Promise.resolve()
    expect(h.renderer.setAnimationLoop.mock.calls.slice(1).every(([callback]) => callback === null)).toBe(true)
    expect(raf.size).toBe(0)
  })

  it('routes XR render failures into the engine render-loop failure event', async () => {
    const h = harness()
    const failure = vi.fn()
    h.events.on('renderLoopFailed', failure)
    const pending = h.bridge.attach(h.native, vi.fn())
    await vi.waitFor(() => expect(h.renderer.setAnimationLoop).toHaveBeenCalled())
    h.renderer.render.mockImplementation(() => { throw new Error('XR draw failed') })
    h.frame()
    await expect(pending).rejects.toThrow(/XR scene render failed|cancelled/)
    expect(failure).toHaveBeenCalledExactlyOnceWith({ message: 'XR draw failed' })
    expect(raf.size).toBe(0)
  })

  it('engine XR lifecycle uses real frame metrics and native end does not recursively stop twice', async () => {
    const h = harness()
    const manager = new XRManager({ state: { backend: 'webgl' } } as never, h.diagnostics,
      { xrApiAvailable: true, sceneRenderer: h.bridge })
    const stop = vi.fn()
    manager.registerSession({ id: 'native', mode: 'immersive-vr', start() {}, stop,
      provider: createWebXRRuntimeProvider({ xr: { requestSession: async () => h.native } }) })
    const starting = manager.startSession('native')
    await vi.waitFor(() => expect(h.renderer.setAnimationLoop).toHaveBeenCalled())
    h.frame()
    await starting
    expect(manager.state.sessions[0]!.lastStartResult!.metrics).toMatchObject({ renderedViewCount: 2, renderFrameCount: 1 })
    await h.end()
    await vi.waitFor(() => expect(manager.state.activeSessionId).toBe(null))
    expect(stop).toHaveBeenCalledOnce()
    expect(h.end).toHaveBeenCalledOnce()
    await manager.dispose()
  })

  it('rejects native WebGPU XR before permission is requested', async () => {
    const h = harness('webgpu')
    const request = vi.fn(async () => h.native)
    const manager = new XRManager({ state: { backend: 'webgpu' } } as never, h.diagnostics,
      { xrApiAvailable: true, sceneRenderer: h.bridge })
    expect(manager.state).toMatchObject({ xrSupported: false, support: { mode: 'unsupported' } })
    manager.registerSession({ id: 'native', mode: 'immersive-vr', start() {},
      provider: createWebXRRuntimeProvider({ xr: { requestSession: request } }) })
    await expect(manager.startSession('native')).rejects.toThrow('WebGL backend')
    expect(request).not.toHaveBeenCalled()
    expect(h.renderer.xr.setSession).not.toHaveBeenCalled()
    await manager.dispose()
  })

  it('shares programmatic stops and cancels startup when native end occurs after the first frame', async () => {
    for (const duringStart of [false, true]) {
      const h = harness()
      let finish!: () => void
      const wait = new Promise<void>((resolve) => { finish = resolve })
      const stop = vi.fn()
      const start = vi.fn(async () => { if (duringStart) await wait })
      const manager = new XRManager({ state: { backend: 'webgl' } } as never, h.diagnostics,
        { xrApiAvailable: true, sceneRenderer: h.bridge })
      manager.registerSession({ id: 'native', mode: 'immersive-vr', start, stop,
        provider: createWebXRRuntimeProvider({ xr: { requestSession: async () => h.native } }) })
      const starting = manager.startSession('native')
      void starting.catch(() => {})
      await vi.waitFor(() => expect(h.renderer.setAnimationLoop).toHaveBeenCalled())
      h.frame()
      await vi.waitFor(() => expect(start).toHaveBeenCalledOnce())
      if (duringStart) {
        await h.end(); finish()
        await expect(starting).rejects.toThrow('failed to start')
        expect(manager.state.sessions[0]!.status).toBe('failed')
      } else {
        await starting
        const one = manager.stopSession('native'), two = manager.stopSession('native')
        expect(one).toBe(two)
        await one
        expect(stop).toHaveBeenCalledOnce()
        expect(h.end).toHaveBeenCalledOnce()
      }
      await manager.dispose()
    }
  })

  it('cancels unresolved native renderer setup without waiting indefinitely', async () => {
    const h = harness('webgl', () => new Promise<void>(() => {}))
    const failed = vi.fn()
    h.events.on('renderLoopFailed', failed)
    const starting = h.bridge.attach(h.native, vi.fn())
    const assertion = expect(starting).rejects.toThrow('disposed')
    await h.bridge.detach()
    await assertion
    expect(failed).toHaveBeenCalledOnce()
    expect(raf.size).toBe(0)
  })

  it('does not resume ordinary frames while native session end is still pending', async () => {
    const h = harness()
    h.loop.start()
    const pending = h.bridge.attach(h.native, vi.fn())
    await vi.waitFor(() => expect(h.renderer.setAnimationLoop).toHaveBeenCalled())
    h.frame(); await pending
    await h.bridge.detach()
    expect(raf.size).toBe(0)
    expect(h.restore).not.toHaveBeenCalled()
    await h.end(); await Promise.resolve()
    expect(raf.size).toBe(1)
    h.loop.dispose()
  })

  it('does not reenter stop callbacks while engine disposal closes native presentation', async () => {
    const h = harness()
    const stop = vi.fn()
    const manager = new XRManager({ state: { backend: 'webgl' } } as never, h.diagnostics,
      { xrApiAvailable: true, sceneRenderer: h.bridge })
    manager.registerSession({ id: 'native', mode: 'immersive-vr', start() {}, stop,
      provider: createWebXRRuntimeProvider({ xr: { requestSession: async () => h.native } }) })
    const starting = manager.startSession('native')
    await vi.waitFor(() => expect(h.renderer.setAnimationLoop).toHaveBeenCalled())
    h.frame(); await starting
    h.loop.dispose()
    await manager.dispose()
    await Promise.resolve()
    expect(stop).toHaveBeenCalledOnce()
    expect(h.end).toHaveBeenCalledOnce()
    expect(manager.state.registeredSessionCount).toBe(0)
    expect(raf.size).toBe(0)
  })
})
