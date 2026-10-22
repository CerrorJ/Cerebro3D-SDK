import { afterEach, describe, expect, it, vi } from 'vitest'
import { Matrix4, Vector2 } from 'three'
import { WebXRManager } from 'three/src/renderers/webxr/WebXRManager.js'
import { attachThreeXRSession } from '../src/xr/attachThreeXRSession'

// Actual, unpatched Three implementation with a simulated native API surface.
// This checks library integration, not WebXR hardware or WebGL driver output.
function deferred() {
  let resolve!: () => void
  let reject!: (error: unknown) => void
  const promise = new Promise<void>((done, fail) => { resolve = done; reject = fail })
  return { promise, resolve, reject }
}

function harness(pending?: 'compatible' | 'reference') {
  const compatible = deferred(), reference = deferred()
  let ended = false, nextFrame = 0
  const frames = new Map<number, XRFrameRequestCallback>()
  const native = new EventTarget()
  const endListeners = new Set<EventListenerOrEventListenerObject>()
  const add = native.addEventListener.bind(native), remove = native.removeEventListener.bind(native)
  native.addEventListener = (type, listener, options) => {
    if (type === 'end' && listener) endListeners.add(listener)
    add(type, listener, options)
  }
  native.removeEventListener = (type, listener, options) => {
    if (type === 'end' && listener) endListeners.delete(listener)
    remove(type, listener, options)
  }
  const originalAdd = native.addEventListener, originalRemove = native.removeEventListener
  Object.assign(native, {
    inputSources: [], enabledFeatures: [],
    updateRenderState: vi.fn(),
    requestReferenceSpace: vi.fn(async () => { if (pending === 'reference') await reference.promise; return {} }),
    requestAnimationFrame: vi.fn((callback: XRFrameRequestCallback) => {
      if (ended) return 0
      frames.set(++nextFrame, callback)
      return nextFrame
    }),
    cancelAnimationFrame: vi.fn((id: number) => frames.delete(id)),
  })
  const layerSessions: unknown[] = []
  vi.stubGlobal('XRWebGLLayer', class {
    framebufferWidth = 32
    framebufferHeight = 16
    framebuffer = {}
    constructor(session: unknown) { layerSessions.push(session) }
    getViewport() { return { x: 0, y: 0, width: 16, height: 16 } }
  })
  const ratio = { value: 2 }, size = new Vector2(640, 480)
  const renderer = {
    outputColorSpace: 'srgb',
    getRenderTarget: () => null,
    setRenderTarget: vi.fn(), setRenderTargetFramebuffer: vi.fn(),
    getPixelRatio: () => ratio.value,
    setPixelRatio: vi.fn((value: number) => { ratio.value = value }),
    getSize: (target: Vector2) => target.copy(size),
    setSize: vi.fn((width: number, height: number) => { size.set(width, height) }),
  }
  const gl = {
    getContextAttributes: () => ({ xrCompatible: pending !== 'compatible', depth: true, stencil: false, antialias: false }),
    makeXRCompatible: vi.fn(() => compatible.promise),
  }
  const xr = new WebXRManager(renderer as never, gl as never)
  const cleanupFailure = vi.fn()
  const session = native as unknown as XRSession
  return {
    xr, renderer, native, session, layerSessions, cleanupFailure, compatible, reference, frames, ratio, size, endListeners,
    attach: () => attachThreeXRSession({ xr } as never, session, cleanupFailure),
    methodsRestored: () => native.addEventListener === originalAdd && native.removeEventListener === originalRemove,
    end() { ended = true; native.dispatchEvent(new Event('end')) },
    frame() {
      const entry = [...frames.entries()][0]!
      frames.delete(entry[0])
      const matrix = new Matrix4().toArray()
      entry[1](100, { getViewerPose: () => ({ views: [0, 1].map(() => ({ transform: { matrix }, projectionMatrix: matrix })) }) } as unknown as XRFrame)
    },
  }
}

afterEach(() => { vi.unstubAllGlobals() })

describe('unpatched Three native XR setup/end contract', () => {
  it('preserves native identity, renders two actual Three camera views, and removes the wrapped end listener', async () => {
    const h = harness()
    const pending = h.attach()
    expect(h.methodsRestored()).toBe(true)
    await pending
    expect(h.layerSessions).toEqual([h.session])
    expect(h.xr.getSession()).toBe(h.session)
    const frame = vi.fn()
    h.xr.setAnimationLoop(frame)
    h.frame()
    expect(h.xr.getCamera().cameras).toHaveLength(2)
    expect(frame).toHaveBeenCalledOnce()
    expect(h.frames.size).toBe(1)
    h.end()
    expect(h.cleanupFailure).not.toHaveBeenCalled()
    expect(h.xr.isPresenting).toBe(false)
    expect(h.xr.getSession()).toBe(null)
    expect(h.frames.size).toBe(0)
    expect(h.endListeners.size).toBe(0)
    expect(h.methodsRestored()).toBe(true)
    expect(h.ratio.value).toBe(2)
    expect(h.size.toArray()).toEqual([640, 480])
  })

  it.each(['compatible', 'reference'] as const)('defers native end during %s and prevents a late active Three session', async (phase) => {
    const h = harness(phase)
    const pending = h.attach()
    expect(h.methodsRestored()).toBe(true)
    h.end()
    expect(h.cleanupFailure).not.toHaveBeenCalled()
    h[phase].resolve()
    await pending
    expect(h.xr.isPresenting).toBe(false)
    expect(h.xr.getSession()).toBe(null)
    expect(h.frames.size).toBe(0)
    expect(h.endListeners.size).toBe(0)
    expect(h.cleanupFailure).not.toHaveBeenCalled()
    expect(h.methodsRestored()).toBe(true)
    expect(h.ratio.value).toBe(2)
    expect(h.size.toArray()).toEqual([640, 480])
  })

  it.each(['compatible', 'reference'] as const)('preserves %s setup failure and reports Three partial-cleanup failure without leaking an event exception', async (phase) => {
    const h = harness(phase)
    const failure = new Error(`${phase} rejected`)
    const pending = h.attach()
    h.end()
    h[phase].reject(failure)
    await expect(pending).rejects.toBe(failure)
    // Real Three stop() has a null animation context before successful setup.
    expect(h.cleanupFailure).toHaveBeenCalledOnce()
    expect(h.xr.isPresenting).toBe(false)
    expect(h.xr.getSession()).toBe(null)
    expect(h.frames.size).toBe(0)
    expect(h.endListeners.size).toBe(0)
    expect(h.methodsRestored()).toBe(true)
  })

  it('cleans registered listeners when setSession throws synchronously and restores method descriptors', async () => {
    const native = new EventTarget() as unknown as XRSession
    const originalAdd = Object.getOwnPropertyDescriptor(native, 'addEventListener')
    const originalRemove = Object.getOwnPropertyDescriptor(native, 'removeEventListener')
    const cleaned = vi.fn(), failure = new Error('synchronous setup failure')
    const renderer = { xr: { setSession(session: XRSession) { session.addEventListener('end', cleaned); throw failure } } }
    await expect(attachThreeXRSession(renderer as never, native, vi.fn())).rejects.toBe(failure)
    expect(cleaned).toHaveBeenCalledOnce()
    expect(Object.getOwnPropertyDescriptor(native, 'addEventListener')).toEqual(originalAdd)
    expect(Object.getOwnPropertyDescriptor(native, 'removeEventListener')).toEqual(originalRemove)
    native.dispatchEvent(new Event('end'))
    expect(cleaned).toHaveBeenCalledOnce()
  })
})
