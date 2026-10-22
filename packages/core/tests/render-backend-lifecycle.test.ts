import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { WebGLRenderBackend } from '../src/render/WebGLRenderBackend'
import { WebGPURenderBackend } from '../src/render/WebGPURenderBackend'
import { EventBus } from '../src/events/EventBus'
import type { EngineContext } from '../src/core/EngineContext'

const instances = vi.hoisted(() => ({ webgl: [] as any[], webgpu: [] as any[] }))

function fakeCanvas() {
  return Object.assign(new EventTarget(), {
    setAttribute: vi.fn(),
    remove: vi.fn(),
  })
}

vi.mock('three', () => ({
  WebGLRenderer: class {
    domElement = fakeCanvas()
    dispose = vi.fn()
    forceContextLoss = vi.fn()
    capabilities = { isWebGL2: true, precision: 'highp' }
    constructor() { instances.webgl.push(this) }
  },
}))

vi.mock('three/webgpu', () => ({
  WebGPURenderer: class {
    domElement = fakeCanvas()
    dispose = vi.fn()
    init = vi.fn(async () => undefined)
    onDeviceLost = vi.fn()
    constructor() { instances.webgpu.push(this) }
  },
}))

function createContext() {
  const context = {
    configManager: { renderer: { antialias: true } },
    container: { appendChild: vi.fn() },
    diagnosticsManager: { recordError: vi.fn() },
    eventBus: new EventBus(),
  }
  return context as unknown as EngineContext
}

describe('native render backend cleanup', () => {
  beforeEach(() => {
    instances.webgl.length = 0
    instances.webgpu.length = 0
  })
  afterEach(() => vi.restoreAllMocks())

  it('reports unexpected WebGL loss and removes its listener before intentional context destruction', () => {
    const context = createContext()
    const lost = vi.fn()
    context.eventBus.on('renderContextLost', lost)
    const backend = new WebGLRenderBackend(context)
    backend.init()
    const renderer = instances.webgl[0]!
    renderer.domElement.dispatchEvent(new Event('webglcontextlost'))
    expect(lost).toHaveBeenCalledWith(expect.objectContaining({ backend: 'webgl' }))
    renderer.forceContextLoss.mockImplementation(() => {
      renderer.domElement.dispatchEvent(new Event('webglcontextlost'))
    })
    backend.dispose()
    expect(lost).toHaveBeenCalledTimes(1)
    expect(renderer.forceContextLoss).toHaveBeenCalledTimes(1)
    expect(renderer.domElement.remove).toHaveBeenCalledTimes(1)
    expect(() => backend.getRendererInstance()).toThrow('not initialized')
  })

  it('detaches a WebGL canvas and releases its context when renderer.dispose throws', () => {
    const backend = new WebGLRenderBackend(createContext())
    backend.init()
    const renderer = instances.webgl[0]!
    renderer.dispose.mockImplementation(() => { throw new Error('dispose listener failed') })
    expect(() => backend.dispose()).toThrow('dispose listener failed')
    expect(renderer.forceContextLoss).toHaveBeenCalledTimes(1)
    expect(renderer.domElement.remove).toHaveBeenCalledTimes(1)
    backend.dispose()
    expect(renderer.dispose).toHaveBeenCalledTimes(1)
  })

  it('retains ownership if WebGL initialization fails while appending its canvas', () => {
    const context = createContext()
    vi.mocked(context.container.appendChild).mockImplementation(() => { throw new Error('DOM failure') })
    const backend = new WebGLRenderBackend(context)
    expect(() => backend.init()).toThrow('DOM failure')
    backend.dispose()
    expect(instances.webgl[0]!.dispose).toHaveBeenCalledTimes(1)
    expect(instances.webgl[0]!.domElement.remove).toHaveBeenCalledTimes(1)
  })

  it('shares WebGPU initialization and reports device loss only while owned', async () => {
    const context = createContext()
    const backend = new WebGPURenderBackend(context)
    const first = backend.init()
    const second = backend.init()
    await Promise.all([first, second])
    expect(instances.webgpu).toHaveLength(1)
    const renderer = instances.webgpu[0]!
    const lost = vi.fn()
    context.eventBus.on('renderContextLost', lost)
    renderer.onDeviceLost({ message: 'driver reset' })
    expect(lost).toHaveBeenCalledWith({ backend: 'webgpu', message: 'driver reset' })
    backend.dispose()
    renderer.onDeviceLost({ message: 'stale callback' })
    expect(lost).toHaveBeenCalledTimes(1)
    expect(renderer.domElement.remove).toHaveBeenCalledTimes(1)
  })

  it('rejects and releases a late WebGPU initialization after disposal', async () => {
    const context = createContext()
    let settleInit!: () => void
    vi.mocked(context.container.appendChild).mockImplementation(() => {
      instances.webgpu[0]!.init.mockImplementation(() => new Promise<void>((resolve) => {
        settleInit = resolve
      }))
      return {} as Node
    })
    const backend = new WebGPURenderBackend(context)
    const initialization = backend.init()
    backend.dispose()
    expect(instances.webgpu[0]!.domElement.remove).toHaveBeenCalledTimes(1)
    settleInit()
    await expect(initialization).rejects.toThrow('cancelled by disposal')
    expect(instances.webgpu[0]!.dispose).toHaveBeenCalledTimes(1)
    expect(() => backend.getRendererInstance()).toThrow('not initialized')
  })

  it('preserves the WebGPU initialization failure when cleanup also throws', async () => {
    const context = createContext()
    vi.mocked(context.container.appendChild).mockImplementation(() => {
      const renderer = instances.webgpu[0]!
      renderer.init.mockRejectedValue(new Error('adapter failed'))
      renderer.dispose.mockImplementation(() => { throw new Error('cleanup failed') })
      return {} as Node
    })
    const backend = new WebGPURenderBackend(context)
    await expect(backend.init()).rejects.toThrow('adapter failed')
    expect(instances.webgpu[0]!.domElement.remove).toHaveBeenCalledTimes(1)
  })
})
