import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CapabilityManager } from '../src/capabilities/CapabilityManager'
import { ConfigManager } from '../src/config/ConfigManager'
import { EngineContext } from '../src/core/EngineContext'
import { DiagnosticsManager } from '../src/diagnostics/DiagnosticsManager'
import { CerebroError } from '../src/diagnostics/CerebroError'
import { RENDER_ERROR_CODES } from '../src/diagnostics/error-codes'
import { Logger } from '../src/diagnostics/Logger'
import { EventBus } from '../src/events/EventBus'
import { RenderBackendManager } from '../src/render/RenderBackendManager'

const backendSpies = vi.hoisted(() => ({
  webgl: {
    init: vi.fn(),
    dispose: vi.fn(),
    render: vi.fn(),
    resize: vi.fn(),
    getRuntimeInfo: vi.fn(),
    getRendererInstance: vi.fn(),
    getWebGLRenderer: vi.fn(),
  },
  webgpu: {
    init: vi.fn(),
    dispose: vi.fn(),
    render: vi.fn(),
    resize: vi.fn(),
    getRuntimeInfo: vi.fn(),
    getRendererInstance: vi.fn(),
  },
}))

vi.mock('../src/render/WebGLRenderBackend', () => ({
  WebGLRenderBackend: class {
    public readonly kind = 'webgl'
    public init = backendSpies.webgl.init
    public dispose = backendSpies.webgl.dispose
    public render = backendSpies.webgl.render
    public resize = backendSpies.webgl.resize
    public getRuntimeInfo = backendSpies.webgl.getRuntimeInfo
    public getRendererInstance = backendSpies.webgl.getRendererInstance
    public getWebGLRenderer = backendSpies.webgl.getWebGLRenderer

    public get domElement(): HTMLCanvasElement {
      return { tagName: 'CANVAS' } as HTMLCanvasElement
    }
  },
}))

vi.mock('../src/render/WebGPURenderBackend', () => ({
  WebGPURenderBackend: class {
    public readonly kind = 'webgpu'
    public init = backendSpies.webgpu.init
    public dispose = backendSpies.webgpu.dispose
    public render = backendSpies.webgpu.render
    public resize = backendSpies.webgpu.resize
    public getRuntimeInfo = backendSpies.webgpu.getRuntimeInfo
    public getRendererInstance = backendSpies.webgpu.getRendererInstance

    public get domElement(): HTMLCanvasElement {
      return { tagName: 'CANVAS' } as HTMLCanvasElement
    }
  },
}))

function stubBrowserCapabilities(options: {
  webgpu?: boolean
  webgl?: boolean
  webgl2?: boolean
} = {}) {
  vi.stubGlobal('navigator', options.webgpu === false ? {} : { gpu: {} })
  vi.stubGlobal('document', {
    createElement: vi.fn(() => ({
      getContext: vi.fn((type: string) => {
        if (type === 'webgl2') {
          return options.webgl2 === false ? null : {}
        }

        if (type === 'webgl' || type === 'experimental-webgl') {
          return options.webgl === false ? null : {}
        }

        return null
      }),
    })),
  })
}

function createContext(rendererOptions: Partial<ConfigManager['renderer']> = {}) {
  const diagnosticsManager = new DiagnosticsManager(new Logger('debug'), {
    enabled: true,
    maxStoredErrors: 10,
    maxStoredEvents: 10,
    sdkVersion: 'test-sdk',
  })
  const eventBus = new EventBus(diagnosticsManager)

  return new EngineContext(
    {
      appendChild: vi.fn(),
      innerHTML: '',
    } as unknown as HTMLElement,
    new ConfigManager({
      renderer: rendererOptions,
    }),
    eventBus,
    diagnosticsManager
  )
}

describe('RenderBackendManager', () => {
  beforeEach(() => {
    vi.spyOn(console, 'log').mockImplementation(() => undefined)
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    vi.clearAllMocks()
    stubBrowserCapabilities()

    backendSpies.webgl.init.mockImplementation(() => undefined)
    backendSpies.webgl.getRuntimeInfo.mockReturnValue({
      backend: 'webgl',
      features: ['backend:webgl', 'webgl2', 'precision:highp'],
      capabilities: {
        webgl2: true,
        antialias: true,
        precision: 'highp',
      },
    })
    backendSpies.webgl.getRendererInstance.mockReturnValue({} as never)
    backendSpies.webgl.getWebGLRenderer.mockReturnValue({} as never)

    backendSpies.webgpu.init.mockResolvedValue(undefined)
    backendSpies.webgpu.getRuntimeInfo.mockReturnValue({
      backend: 'webgpu',
      features: ['backend:webgpu', 'webgpu-async-init'],
      capabilities: {
        webgl2: null,
        antialias: true,
        precision: null,
      },
    })
    backendSpies.webgpu.getRendererInstance.mockReturnValue({} as never)
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('selects the real webgpu backend when webgpu is explicitly requested and available', async () => {
    const context = createContext({
      backend: 'webgpu',
    })
    const capabilityManager = new CapabilityManager(context)
    capabilityManager.init()
    const manager = new RenderBackendManager(context, capabilityManager)

    await manager.init()

    const snapshot = context.diagnosticsManager.getSnapshot()

    expect(snapshot.backend).toBe('webgpu')
    expect(snapshot.features).toContain('backend:webgpu')
    expect(snapshot.features).toContain('webgpu-async-init')
    expect(snapshot.capabilities).toMatchObject({
      resolvedBackend: 'webgpu',
      selectionMode: 'explicit',
      selectionReason: 'explicit-webgpu',
      fallbackApplied: false,
      fallbackReason: null,
    })
    expect(backendSpies.webgpu.init).toHaveBeenCalledTimes(1)
    expect(backendSpies.webgl.init).not.toHaveBeenCalled()
  })

  it('records auto-default selection when webgl stays the stable backend under auto strategy', async () => {
    const context = createContext({
      backend: 'auto',
    })
    const capabilityManager = new CapabilityManager(context)
    capabilityManager.init()
    const manager = new RenderBackendManager(context, capabilityManager)

    await manager.init()

    const snapshot = context.diagnosticsManager.getSnapshot()
    const autoDefaultEvent = snapshot.recentEvents.find(
      (event) => event.event === 'rendererAutoDefaultSelected'
    )

    expect(snapshot.backend).toBe('webgl')
    expect(snapshot.features).toContain('backend:webgl')
    expect(snapshot.features).not.toContain('backend:webgpu')
    expect(snapshot.capabilities).toMatchObject({
      resolvedBackend: 'webgl',
      selectionMode: 'auto-default',
      selectionReason: 'auto-prefer-webgl-stable-default',
      fallbackApplied: false,
      fallbackReason: null,
    })
    expect(autoDefaultEvent).toMatchObject({
      level: 'info',
      event: 'rendererAutoDefaultSelected',
      context: {
        requestedBackend: 'auto',
        resolvedBackend: 'webgl',
        selectionMode: 'auto-default',
      },
    })
    expect(backendSpies.webgl.init).toHaveBeenCalledTimes(1)
    expect(backendSpies.webgpu.init).not.toHaveBeenCalled()
  })

  it('records auto fallback when webgl is unavailable and auto strategy resolves to webgpu', async () => {
    stubBrowserCapabilities({
      webgl: false,
      webgl2: false,
    })

    const context = createContext({
      backend: 'auto',
    })
    const capabilityManager = new CapabilityManager(context)
    capabilityManager.init()
    const manager = new RenderBackendManager(context, capabilityManager)

    await manager.init()

    const snapshot = context.diagnosticsManager.getSnapshot()
    const fallbackEvent = snapshot.recentEvents.find(
      (event) => event.event === 'rendererFallbackApplied'
    )
    const fallbackSummary = snapshot.recentDegradations.find(
      (record) => record.target === 'renderer' && record.kind === 'fallback'
    )

    expect(snapshot.backend).toBe('webgpu')
    expect(snapshot.features).toContain('backend:webgpu')
    expect(snapshot.capabilities).toMatchObject({
      resolvedBackend: 'webgpu',
      selectionMode: 'auto-fallback',
      selectionReason: 'auto-fallback-webgpu-when-webgl-unavailable',
      fallbackApplied: true,
      fallbackReason:
        'WebGL is not available in the current environment, so the auto strategy falls back to WebGPU.',
    })
    expect(fallbackEvent).toMatchObject({
      level: 'warn',
      event: 'rendererFallbackApplied',
      context: {
        requestedBackend: 'auto',
        resolvedBackend: 'webgpu',
        selectionMode: 'auto-fallback',
        fallbackApplied: true,
        recoveredInitFailure: false,
        failedBackend: null,
        fallbackBackend: 'webgpu',
      },
    })
    expect(fallbackSummary).toMatchObject({
      module: 'RenderBackendManager',
      target: 'renderer',
      kind: 'fallback',
      backend: 'webgpu',
      context: {
        requestedBackend: 'auto',
        resolvedBackend: 'webgpu',
        selectionMode: 'auto-fallback',
        selectionReason: 'auto-fallback-webgpu-when-webgl-unavailable',
        recoveredInitFailure: false,
        failedBackend: null,
        fallbackBackend: 'webgpu',
      },
    })
    expect(backendSpies.webgpu.init).toHaveBeenCalledTimes(1)
    expect(backendSpies.webgl.init).not.toHaveBeenCalled()
  })

  it('falls back to webgpu when auto-selected webgl fails during initialization', async () => {
    const initFailure = new Error('webgl context creation failed')
    backendSpies.webgl.init.mockImplementation(() => {
      throw initFailure
    })

    const context = createContext({
      backend: 'auto',
    })
    const capabilityManager = new CapabilityManager(context)
    capabilityManager.init()
    const manager = new RenderBackendManager(context, capabilityManager)

    await manager.init()

    const snapshot = context.diagnosticsManager.getSnapshot()
    const fallbackEvent = snapshot.recentEvents.find(
      (event) => event.event === 'rendererFallbackApplied'
    )
    const recoveredEvent = snapshot.recentEvents.find(
      (event) => event.event === 'rendererInitFailureRecovered'
    )
    const fallbackSummary = snapshot.recentDegradations.find(
      (record) => record.target === 'renderer' && record.kind === 'fallback'
    )

    expect(snapshot.backend).toBe('webgpu')
    expect(snapshot.features).toContain('backend:webgpu')
    expect(snapshot.capabilities).toMatchObject({
      resolvedBackend: 'webgpu',
      selectionMode: 'auto-fallback',
      selectionReason: 'auto-fallback-webgpu-when-webgl-init-failed',
      fallbackApplied: true,
    })
    expect(snapshot.capabilities.fallbackReason).toContain('WEBGL')
    expect(snapshot.capabilities.fallbackReason).toContain('WEBGPU')
    expect(snapshot.capabilities.fallbackReason).toContain(initFailure.message)
    expect(fallbackEvent).toMatchObject({
      level: 'warn',
      event: 'rendererFallbackApplied',
      context: {
        requestedBackend: 'auto',
        resolvedBackend: 'webgpu',
        selectionMode: 'auto-fallback',
        selectionReason: 'auto-fallback-webgpu-when-webgl-init-failed',
        fallbackApplied: true,
        recoveredInitFailure: true,
        failedBackend: 'webgl',
        fallbackBackend: 'webgpu',
      },
    })
    expect(recoveredEvent).toMatchObject({
      level: 'info',
      event: 'rendererInitFailureRecovered',
      context: {
        requestedBackend: 'auto',
        failedBackend: 'webgl',
        fallbackBackend: 'webgpu',
        resolvedBackend: 'webgpu',
        selectionMode: 'auto-fallback',
        selectionReason: 'auto-fallback-webgpu-when-webgl-init-failed',
        fallbackApplied: true,
      },
    })
    expect(recoveredEvent?.message).toContain(initFailure.message)
    expect(fallbackSummary).toMatchObject({
      module: 'RenderBackendManager',
      target: 'renderer',
      kind: 'fallback',
      backend: 'webgpu',
      context: {
        requestedBackend: 'auto',
        resolvedBackend: 'webgpu',
        selectionMode: 'auto-fallback',
        selectionReason: 'auto-fallback-webgpu-when-webgl-init-failed',
        recoveredInitFailure: true,
        failedBackend: 'webgl',
        fallbackBackend: 'webgpu',
      },
    })
    expect(fallbackSummary?.reason).toContain(initFailure.message)
    expect(backendSpies.webgl.init).toHaveBeenCalledTimes(1)
    expect(backendSpies.webgl.dispose).toHaveBeenCalledTimes(1)
    expect(backendSpies.webgpu.init).toHaveBeenCalledTimes(1)
  })

  it('surfaces configured feature-gate markers alongside backend capability features', async () => {
    const diagnosticsManager = new DiagnosticsManager(new Logger('debug'), {
      enabled: true,
      maxStoredErrors: 10,
      maxStoredEvents: 10,
      sdkVersion: 'test-sdk',
    })
    const eventBus = new EventBus(diagnosticsManager)
    const context = new EngineContext(
      {
        appendChild: vi.fn(),
        innerHTML: '',
      } as unknown as HTMLElement,
      new ConfigManager({
        renderer: {
          backend: 'auto',
        },
        features: {
          environment: {
            enabled: true,
          },
          postprocessing: {
            enabled: true,
          },
          shadow: {
            enabled: false,
          },
        },
      }),
      eventBus,
      diagnosticsManager
    )
    const capabilityManager = new CapabilityManager(context)
    capabilityManager.init()
    const manager = new RenderBackendManager(context, capabilityManager)

    await manager.init()

    const snapshot = context.diagnosticsManager.getSnapshot()

    expect(snapshot.features).toContain('feature:environment')
    expect(snapshot.features).toContain('feature:environment:enabled')
    expect(snapshot.features).toContain('feature:postprocessing')
    expect(snapshot.features).toContain('feature:postprocessing:enabled')
    expect(snapshot.features).toContain('feature:shadow:disabled')
    expect(snapshot.features).not.toContain('feature:shadow')
    expect(capabilityManager.hasFeature('environment')).toBe(true)
    expect(capabilityManager.hasFeature('feature:environment')).toBe(true)
    expect(capabilityManager.hasFeature('shadow')).toBe(false)
    expect(capabilityManager.hasFeature('feature:shadow')).toBe(false)
    expect(capabilityManager.hasFeature('feature:shadow:disabled')).toBe(true)
    expect(capabilityManager.state.features).toEqual(snapshot.features)
  })

  it('fails fast when webgpu is explicitly requested but the current environment does not support it', async () => {
    stubBrowserCapabilities({
      webgpu: false,
    })

    const context = createContext({
      backend: 'webgpu',
    })
    const capabilityManager = new CapabilityManager(context)
    capabilityManager.init()
    const manager = new RenderBackendManager(context, capabilityManager)

    let capturedError: unknown

    try {
      await manager.init()
    } catch (error) {
      capturedError = error
    }

    expect(capturedError).toBeInstanceOf(CerebroError)
    expect((capturedError as CerebroError).payload).toMatchObject({
      code: RENDER_ERROR_CODES.BACKEND_NOT_AVAILABLE,
      level: 'fatal',
      action: 'selectBackend',
      context: {
        requestedBackend: 'webgpu',
      },
    })
    expect(backendSpies.webgpu.init).not.toHaveBeenCalled()
  })

  it('does not auto-fallback when an explicitly requested webgl backend fails during initialization', async () => {
    const initFailure = new Error('webgl renderer boot failed')
    backendSpies.webgl.init.mockImplementation(() => {
      throw initFailure
    })

    const context = createContext({
      backend: 'webgl',
    })
    const capabilityManager = new CapabilityManager(context)
    capabilityManager.init()
    const manager = new RenderBackendManager(context, capabilityManager)

    await expect(manager.init()).rejects.toBe(initFailure)

    const snapshot = context.diagnosticsManager.getSnapshot()

    expect(snapshot.backend).toBe('unknown')
    expect(snapshot.capabilities.resolvedBackend).toBe('unknown')
    expect(snapshot.capabilities.fallbackApplied).toBe(false)
    expect(snapshot.recentEvents.find((event) => event.event === 'rendererFallbackApplied')).toBe(
      undefined
    )
    expect(
      snapshot.recentDegradations.find(
        (record) => record.target === 'renderer' && record.kind === 'fallback'
      )
    ).toBeUndefined()
    expect(backendSpies.webgl.init).toHaveBeenCalledTimes(1)
    expect(backendSpies.webgl.dispose).toHaveBeenCalledTimes(1)
    expect(backendSpies.webgpu.init).not.toHaveBeenCalled()
  })

  it('does not synthesize fallback or recovered diagnostics when auto-selected webgpu fails without an alternate backend', async () => {
    stubBrowserCapabilities({
      webgl: false,
      webgl2: false,
    })

    const initFailure = new Error('webgpu device request failed')
    const context = createContext({
      backend: 'auto',
    })
    backendSpies.webgpu.init.mockImplementation(async () => {
      context.diagnosticsManager.recordError({
        code: RENDER_ERROR_CODES.RENDERER_CREATE_FAILED,
        level: 'fatal',
        message: 'Failed to create WebGPU renderer.',
        module: 'WebGPURenderBackend',
        phase: 'init',
        action: 'init',
        cause: initFailure,
      })
      throw initFailure
    })
    const capabilityManager = new CapabilityManager(context)
    capabilityManager.init()
    const manager = new RenderBackendManager(context, capabilityManager)

    await expect(manager.init()).rejects.toBe(initFailure)

    const snapshot = context.diagnosticsManager.getSnapshot()
    const webgpuInitError = snapshot.recentErrors.find(
      (error) =>
        error.code === RENDER_ERROR_CODES.RENDERER_CREATE_FAILED &&
        error.module === 'WebGPURenderBackend' &&
        error.action === 'init'
    )

    expect(snapshot.backend).toBe('unknown')
    expect(snapshot.capabilities.resolvedBackend).toBe('unknown')
    expect(snapshot.capabilities.fallbackApplied).toBe(false)
    expect(snapshot.capabilities.fallbackReason).toBeNull()
    expect(snapshot.recentEvents.find((event) => event.event === 'rendererFallbackApplied')).toBe(
      undefined
    )
    expect(
      snapshot.recentEvents.find((event) => event.event === 'rendererInitFailureRecovered')
    ).toBeUndefined()
    expect(
      snapshot.recentDegradations.find(
        (record) => record.target === 'renderer' && record.kind === 'fallback'
      )
    ).toBeUndefined()
    expect(webgpuInitError).toMatchObject({
      code: RENDER_ERROR_CODES.RENDERER_CREATE_FAILED,
      module: 'WebGPURenderBackend',
      action: 'init',
    })
    expect(webgpuInitError).not.toHaveProperty('recovered')
    expect(webgpuInitError).not.toHaveProperty('recoveredBy')
    expect(webgpuInitError).not.toHaveProperty('recoveryReason')
    expect(backendSpies.webgl.init).not.toHaveBeenCalled()
    expect(backendSpies.webgpu.init).toHaveBeenCalledTimes(1)
    expect(backendSpies.webgpu.dispose).toHaveBeenCalledTimes(1)
  })

  it('clears runtime backend features after dispose while preserving probe features', async () => {
    const context = createContext({
      backend: 'auto',
    })
    const capabilityManager = new CapabilityManager(context)
    capabilityManager.init()
    const manager = new RenderBackendManager(context, capabilityManager)

    await manager.init()
    manager.dispose()

    const snapshot = context.diagnosticsManager.getSnapshot()

    expect(snapshot.backend).toBe('unknown')
    expect(snapshot.features).toContain('webgl-available')
    expect(snapshot.features).toContain('webgl2-available')
    expect(snapshot.features).toContain('webgpu-available')
    expect(snapshot.features).toContain('requested-backend:auto')
    expect(snapshot.features).not.toContain('backend:webgl')
    expect(snapshot.features).not.toContain('webgl2')
    expect(snapshot.features).not.toContain('precision:highp')
    expect(snapshot.capabilities.selectionMode).toBeNull()
    expect(snapshot.capabilities.selectionReason).toBeNull()
    expect(capabilityManager.state.features).toEqual(snapshot.features)
    expect(backendSpies.webgl.dispose).toHaveBeenCalledTimes(1)
  })

  it('clears managed runtime support markers when the resolved renderer backend is disposed', async () => {
    const context = createContext({
      backend: 'auto',
    })
    const capabilityManager = new CapabilityManager(context)
    capabilityManager.init()
    const manager = new RenderBackendManager(context, capabilityManager)

    await manager.init()
    capabilityManager.setManagedFeatureSupport('environment', {
      activeBackend: 'webgl',
      mode: 'native',
      reason: null,
    })
    capabilityManager.setManagedFeatureSupport('postprocessing', {
      activeBackend: 'webgl',
      mode: 'native',
      reason: null,
    })
    capabilityManager.setManagedFeatureSupport('shadow', {
      activeBackend: 'webgl',
      mode: 'unsupported',
      reason: 'ShadowManager is disabled by config.features.shadow.enabled.',
    })
    context.diagnosticsManager.setRendererState(
      capabilityManager.toCurrentRendererDiagnosticsState(true)
    )

    const runningSnapshot = context.diagnosticsManager.getSnapshot()
    expect(runningSnapshot.features).toEqual(
      expect.arrayContaining([
        'support:environment:native',
        'support:postprocessing:native',
        'support:shadow:unsupported',
        'backend:webgl',
      ])
    )

    manager.dispose()

    const disposedSnapshot = context.diagnosticsManager.getSnapshot()

    expect(disposedSnapshot.backend).toBe('unknown')
    expect(disposedSnapshot.features).toContain('webgl-available')
    expect(disposedSnapshot.features).toContain('webgpu-available')
    expect(disposedSnapshot.features).toContain('requested-backend:auto')
    expect(disposedSnapshot.features).not.toContain('backend:webgl')
    expect(disposedSnapshot.features).not.toContain('support:environment:native')
    expect(disposedSnapshot.features).not.toContain('support:postprocessing:native')
    expect(disposedSnapshot.features).not.toContain('support:shadow:unsupported')
    expect(capabilityManager.state.features).toEqual(disposedSnapshot.features)
  })

  it('reinitializes after dispose with fresh runtime features and managed support markers', async () => {
    const context = createContext({
      backend: 'auto',
    })
    const capabilityManager = new CapabilityManager(context)
    capabilityManager.init()
    const manager = new RenderBackendManager(context, capabilityManager)

    await manager.init()
    capabilityManager.setManagedFeatureSupport('environment', {
      activeBackend: 'webgl',
      mode: 'native',
      reason: null,
    })
    capabilityManager.setManagedFeatureSupport('postprocessing', {
      activeBackend: 'webgl',
      mode: 'native',
      reason: null,
    })
    capabilityManager.setManagedFeatureSupport('shadow', {
      activeBackend: 'webgl',
      mode: 'unsupported',
      reason: 'ShadowManager is disabled by config.features.shadow.enabled.',
    })
    context.diagnosticsManager.setRendererState(
      capabilityManager.toCurrentRendererDiagnosticsState(true)
    )

    manager.dispose()

    backendSpies.webgl.getRuntimeInfo.mockReturnValue({
      backend: 'webgl',
      features: ['backend:webgl', 'precision:mediump'],
      capabilities: {
        webgl2: true,
        antialias: true,
        precision: 'mediump',
      },
    })

    await manager.init()
    capabilityManager.setManagedFeatureSupport('environment', {
      activeBackend: 'webgl',
      mode: 'native',
      reason: null,
    })
    capabilityManager.setManagedFeatureSupport('postprocessing', {
      activeBackend: 'webgl',
      mode: 'degraded',
      reason:
        'PostProcessingManager re-entered with a runtime-limited configuration during restart validation.',
    })
    capabilityManager.setManagedFeatureSupport('shadow', {
      activeBackend: 'webgl',
      mode: 'native',
      reason: null,
    })
    context.diagnosticsManager.setRendererState(
      capabilityManager.toCurrentRendererDiagnosticsState(true)
    )

    const snapshot = context.diagnosticsManager.getSnapshot()
    const initializedEvents = snapshot.recentEvents.filter(
      (event) => event.event === 'rendererInitialized'
    )
    const disposedEvents = snapshot.recentEvents.filter(
      (event) => event.event === 'rendererDisposed'
    )

    expect(snapshot.backend).toBe('webgl')
    expect(snapshot.features).toContain('backend:webgl')
    expect(snapshot.features).toContain('precision:mediump')
    expect(snapshot.features).not.toContain('precision:highp')
    expect(snapshot.features).toContain('support:environment:native')
    expect(snapshot.features).toContain('support:postprocessing:degraded')
    expect(snapshot.features).toContain('support:shadow:native')
    expect(snapshot.features).not.toContain('support:postprocessing:native')
    expect(snapshot.features).not.toContain('support:shadow:unsupported')
    expect(snapshot.capabilities).toMatchObject({
      resolvedBackend: 'webgl',
      selectionMode: 'auto-default',
      selectionReason: 'auto-prefer-webgl-stable-default',
      fallbackApplied: false,
      fallbackReason: null,
      precision: 'mediump',
    })
    expect(initializedEvents).toHaveLength(2)
    expect(disposedEvents).toHaveLength(1)
    expect(backendSpies.webgl.init).toHaveBeenCalledTimes(2)
    expect(backendSpies.webgl.dispose).toHaveBeenCalledTimes(1)
    expect(capabilityManager.state.features).toEqual(snapshot.features)
  })

  it('deduplicates identical fallback degradations across restart cycles while keeping lifecycle events', async () => {
    stubBrowserCapabilities({
      webgl: false,
      webgl2: false,
    })

    const context = createContext({
      backend: 'auto',
    })
    const capabilityManager = new CapabilityManager(context)
    capabilityManager.init()
    const manager = new RenderBackendManager(context, capabilityManager)

    await manager.init()
    manager.dispose()
    await manager.init()

    const snapshot = context.diagnosticsManager.getSnapshot()
    const fallbackEvents = snapshot.recentEvents.filter(
      (event) => event.event === 'rendererFallbackApplied'
    )
    const fallbackDegradations = snapshot.recentDegradations.filter(
      (record) => record.target === 'renderer' && record.kind === 'fallback'
    )

    expect(snapshot.backend).toBe('webgpu')
    expect(fallbackEvents).toHaveLength(2)
    expect(fallbackDegradations).toHaveLength(1)
    expect(fallbackDegradations[0]).toMatchObject({
      module: 'RenderBackendManager',
      target: 'renderer',
      kind: 'fallback',
      backend: 'webgpu',
      reason:
        'WebGL is not available in the current environment, so the auto strategy falls back to WebGPU.',
      context: {
        requestedBackend: 'auto',
        resolvedBackend: 'webgpu',
        selectionMode: 'auto-fallback',
        selectionReason: 'auto-fallback-webgpu-when-webgl-unavailable',
        recoveredInitFailure: false,
        failedBackend: null,
        fallbackBackend: 'webgpu',
      },
    })
    expect(backendSpies.webgpu.init).toHaveBeenCalledTimes(2)
    expect(backendSpies.webgpu.dispose).toHaveBeenCalledTimes(1)
  })

  it('preserves repeated recovered init failures across restart cycles while deduplicating identical fallback summaries', async () => {
    const initFailure = new Error('webgl context creation failed')
    const context = createContext({
      backend: 'auto',
    })
    backendSpies.webgl.init.mockImplementation(() => {
      context.diagnosticsManager.recordError({
        code: RENDER_ERROR_CODES.RENDERER_CREATE_FAILED,
        level: 'fatal',
        message: 'Failed to create WebGL renderer.',
        module: 'WebGLRenderBackend',
        phase: 'init',
        action: 'init',
        cause: initFailure,
      })
      throw initFailure
    })
    const capabilityManager = new CapabilityManager(context)
    capabilityManager.init()
    const manager = new RenderBackendManager(context, capabilityManager)

    await manager.init()
    manager.dispose()
    await manager.init()

    const snapshot = context.diagnosticsManager.getSnapshot()
    const fallbackEvents = snapshot.recentEvents.filter(
      (event) => event.event === 'rendererFallbackApplied'
    )
    const recoveredEvents = snapshot.recentEvents.filter(
      (event) => event.event === 'rendererInitFailureRecovered'
    )
    const fallbackDegradations = snapshot.recentDegradations.filter(
      (record) => record.target === 'renderer' && record.kind === 'fallback'
    )
    const recoveredRendererErrors = snapshot.recentErrors.filter(
      (error) =>
        error.code === RENDER_ERROR_CODES.RENDERER_CREATE_FAILED &&
        error.module === 'WebGLRenderBackend' &&
        error.action === 'init'
    )

    expect(snapshot.backend).toBe('webgpu')
    expect(fallbackEvents).toHaveLength(2)
    expect(recoveredEvents).toHaveLength(2)
    expect(fallbackDegradations).toHaveLength(1)
    expect(fallbackDegradations[0]).toMatchObject({
      module: 'RenderBackendManager',
      target: 'renderer',
      kind: 'fallback',
      backend: 'webgpu',
      context: {
        requestedBackend: 'auto',
        resolvedBackend: 'webgpu',
        selectionMode: 'auto-fallback',
        selectionReason: 'auto-fallback-webgpu-when-webgl-init-failed',
        recoveredInitFailure: true,
        failedBackend: 'webgl',
        fallbackBackend: 'webgpu',
      },
    })
    expect(recoveredRendererErrors).toHaveLength(2)
    expect(recoveredRendererErrors[0]).toMatchObject({
      recovered: true,
      recoveredBy: 'RenderBackendManager',
      fallbackApplied: true,
      fallbackTarget: 'webgpu',
    })
    expect(recoveredRendererErrors[1]).toMatchObject({
      recovered: true,
      recoveredBy: 'RenderBackendManager',
      fallbackApplied: true,
      fallbackTarget: 'webgpu',
    })
    expect(recoveredRendererErrors[0]?.recoveryReason).toContain(initFailure.message)
    expect(recoveredRendererErrors[1]?.recoveryReason).toContain(initFailure.message)
    expect(backendSpies.webgl.init).toHaveBeenCalledTimes(2)
    expect(backendSpies.webgl.dispose).toHaveBeenCalledTimes(2)
    expect(backendSpies.webgpu.init).toHaveBeenCalledTimes(2)
    expect(backendSpies.webgpu.dispose).toHaveBeenCalledTimes(1)
  })
})
