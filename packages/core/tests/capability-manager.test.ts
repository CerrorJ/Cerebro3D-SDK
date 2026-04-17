import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CapabilityManager } from '../src/capabilities/CapabilityManager'
import { ConfigManager } from '../src/config/ConfigManager'
import { EngineContext } from '../src/core/EngineContext'
import { DiagnosticsManager } from '../src/diagnostics/DiagnosticsManager'
import { Logger } from '../src/diagnostics/Logger'
import { EventBus } from '../src/events/EventBus'

function stubBrowserCapabilities(options: {
  webgpu?: boolean
  webgl?: boolean
  webgl2?: boolean
} = {}): void {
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

function createContext(config: ConstructorParameters<typeof ConfigManager>[0] = {}) {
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
    new ConfigManager(config),
    eventBus,
    diagnosticsManager
  )
}

describe('CapabilityManager', () => {
  beforeEach(() => {
    vi.spyOn(console, 'log').mockImplementation(() => undefined)
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    stubBrowserCapabilities()
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('surfaces managed feature-gate markers and queries in probe state', () => {
    const manager = new CapabilityManager(
      createContext({
        renderer: {
          backend: 'auto',
        },
        features: {
          environment: {
            enabled: true,
          },
          postprocessing: {
            enabled: false,
          },
          shadow: {
            enabled: true,
          },
        },
      })
    )

    manager.init()

    expect(manager.state).toMatchObject({
      backend: 'unknown',
      summary: {
        requestedBackend: 'auto',
        resolvedBackend: 'unknown',
        webgl: true,
        webgpu: true,
        webgl2: true,
      },
    })
    expect(manager.state.features).toEqual(
      expect.arrayContaining([
        'feature:environment',
        'feature:environment:enabled',
        'feature:postprocessing:disabled',
        'feature:shadow',
        'feature:shadow:enabled',
        'webgl-available',
        'webgpu-available',
        'requested-backend:auto',
      ])
    )
    expect(manager.state.features).not.toContain('feature:postprocessing')
    expect(manager.hasFeature('environment')).toBe(true)
    expect(manager.hasFeature('feature:environment')).toBe(true)
    expect(manager.hasFeature('postprocessing')).toBe(false)
    expect(manager.hasFeature('feature:postprocessing')).toBe(false)
    expect(manager.hasFeature('feature:postprocessing:disabled')).toBe(true)
    expect(manager.hasFeature('feature:shadow:enabled')).toBe(true)
    expect(manager.hasFeature('feature:missing')).toBe(false)
  })

  it('separates feature gate markers from runtime support markers after managed support sync', () => {
    const context = createContext({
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
    })
    const manager = new CapabilityManager(context)

    manager.init()
    manager.setManagedFeatureSupport('environment', {
      activeBackend: 'webgpu',
      mode: 'degraded',
      reason: 'EnvironmentManager falls back to direct textures on WebGPU in the current phase.',
    })
    manager.setManagedFeatureSupport('postprocessing', {
      activeBackend: 'webgpu',
      mode: 'degraded',
      reason: 'PostProcessingManager currently supports only output controls on WebGPU.',
    })
    manager.setManagedFeatureSupport('shadow', {
      activeBackend: 'webgpu',
      mode: 'unsupported',
      reason: 'ShadowManager is disabled by config.features.shadow.enabled.',
    })
    manager.resolveBackend({
      backend: 'webgpu',
      features: ['backend:webgpu', 'webgpu-async-init'],
      capabilities: {
        webgl2: null,
        antialias: true,
        precision: null,
      },
      selectionMode: 'auto-fallback',
      selectionReason: 'auto-fallback-webgpu-when-webgl-unavailable',
      fallbackApplied: true,
      fallbackReason:
        'WebGL is not available in the current environment, so the auto strategy falls back to WebGPU.',
    })

    const diagnosticsState = manager.toRendererDiagnosticsState({
      backend: 'webgpu',
      features: ['backend:webgpu', 'webgpu-async-init'],
      capabilities: {
        webgl2: null,
        antialias: true,
        precision: null,
      },
      selectionMode: 'auto-fallback',
      selectionReason: 'auto-fallback-webgpu-when-webgl-unavailable',
      fallbackApplied: true,
      fallbackReason:
        'WebGL is not available in the current environment, so the auto strategy falls back to WebGPU.',
    })

    expect(manager.state).toMatchObject({
      backend: 'webgpu',
      summary: {
        requestedBackend: 'auto',
        resolvedBackend: 'webgpu',
        selectionMode: 'auto-fallback',
        selectionReason: 'auto-fallback-webgpu-when-webgl-unavailable',
        fallbackApplied: true,
      },
    })
    expect(manager.state.features).toEqual(
      expect.arrayContaining([
        'feature:environment',
        'feature:environment:enabled',
        'feature:postprocessing',
        'feature:postprocessing:enabled',
        'support:environment:degraded',
        'support:postprocessing:degraded',
        'feature:shadow:disabled',
        'support:shadow:unsupported',
        'backend:webgpu',
        'webgpu-async-init',
      ])
    )
    expect(manager.state.features).not.toContain('feature:shadow')
    expect(manager.hasFeature('environment')).toBe(true)
    expect(manager.hasFeature('feature:environment')).toBe(true)
    expect(manager.hasFeature('support:environment:degraded')).toBe(true)
    expect(manager.hasFeature('postprocessing')).toBe(true)
    expect(manager.hasFeature('support:postprocessing:degraded')).toBe(true)
    expect(manager.hasFeature('shadow')).toBe(false)
    expect(manager.hasFeature('support:shadow:unsupported')).toBe(true)
    expect(diagnosticsState.features).toEqual(manager.state.features)
    expect(diagnosticsState.capabilities).toEqual(manager.state.summary)
    expect(diagnosticsState.initialized).toBe(true)
  })
})
