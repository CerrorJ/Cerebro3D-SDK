import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_ENGINE_CONFIG } from '../src/config/defaults'
import { DiagnosticsManager } from '../src/diagnostics/DiagnosticsManager'
import { Logger } from '../src/diagnostics/Logger'

function createDiagnosticsManager() {
  return new DiagnosticsManager(new Logger('debug'), {
    enabled: true,
    maxStoredErrors: 2,
    maxStoredEvents: 2,
    sdkVersion: 'test-sdk',
  })
}

describe('DiagnosticsManager', () => {
  beforeEach(() => {
    vi.spyOn(console, 'log').mockImplementation(() => undefined)
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('uses the centralized default feature config before explicit overrides', () => {
    const manager = createDiagnosticsManager()

    expect(manager.getSnapshot().featureConfig).toEqual(DEFAULT_ENGINE_CONFIG.features)
  })

  it('returns diagnostics snapshots with scene summary, feature config, and defensive copies', () => {
    const manager = createDiagnosticsManager()

    manager.setRendererState({
      backend: 'webgl',
      capabilities: {
        requestedBackend: 'auto',
        resolvedBackend: 'webgl',
        selectionMode: 'auto-default',
        selectionReason: 'auto-prefer-webgl-stable-default',
        webgl: true,
        webgpu: false,
        webgl2: true,
        antialias: true,
        precision: 'highp',
        fallbackApplied: false,
        fallbackReason: null,
      },
      features: ['baseline-webgl'],
      initialized: true,
    })
    manager.setFeatureConfigSummary({
      environment: {
        enabled: true,
      },
      postprocessing: {
        enabled: false,
      },
      shadow: {
        enabled: true,
      },
      webgpuPostfx: {
        enabled: true,
      },
      xr: {
        enabled: true,
      },
      physics: {
        enabled: true,
      },
    })
    manager.setViewportState({
      width: 1280,
      height: 720,
      pixelRatio: 2,
    })
    manager.setSceneState({
      rootChildren: 3,
      totalObjects: 14,
      loadedModelCount: 2,
      loadedModelNames: ['robot', 'car'],
    })
    manager.trackResourceLoadStart('/models/robot.glb')
    manager.trackResourceLoadSuccess('/models/robot.glb')
    manager.recordEvent({
      level: 'info',
      module: 'DiagnosticsManager.test',
      event: 'snapshotRequested',
      message: 'Testing diagnostics snapshot.',
      phase: 'runtime',
    })
    manager.recordDegradation({
      module: 'RenderBackendManager',
      target: 'renderer',
      kind: 'fallback',
      backend: 'webgpu',
      reason: 'Testing fallback summary.',
      phase: 'init',
      context: {
        requestedBackend: 'auto',
      },
    })
    manager.recordError({
      code: 'C3D-TEST-001',
      level: 'error',
      module: 'DiagnosticsManager.test',
      message: 'Testing diagnostics error snapshot.',
      phase: 'runtime',
      action: 'testSnapshot',
    })

    const snapshot = manager.getSnapshot()

    expect(snapshot.sdkVersion).toBe('test-sdk')
    expect(snapshot.backend).toBe('webgl')
    expect(snapshot.features).toEqual(['baseline-webgl'])
    expect(snapshot.featureConfig).toEqual({
      environment: {
        enabled: true,
      },
      postprocessing: {
        enabled: false,
      },
      shadow: {
        enabled: true,
      },
      webgpuPostfx: {
        enabled: true,
      },
      xr: {
        enabled: true,
      },
      physics: {
        enabled: true,
      },
    })
    expect(snapshot.scene).toEqual({
      rootChildren: 3,
      totalObjects: 14,
      loadedModelCount: 2,
      loadedModelNames: ['robot', 'car'],
    })
    expect(snapshot.runtime.viewport).toEqual({
      width: 1280,
      height: 720,
      pixelRatio: 2,
    })
    expect(snapshot.resources).toMatchObject({
      started: 1,
      succeeded: 1,
      failed: 0,
      lastResourceUrl: '/models/robot.glb',
      lastFailureCode: null,
    })
    expect(snapshot.recentDegradations).toEqual([
      expect.objectContaining({
        module: 'RenderBackendManager',
        target: 'renderer',
        kind: 'fallback',
        backend: 'webgpu',
        reason: 'Testing fallback summary.',
      }),
    ])

    snapshot.features.push('mutated-feature')
    snapshot.featureConfig.postprocessing.enabled = true
    snapshot.scene.loadedModelNames.push('mutated-model')
    snapshot.recentDegradations[0]!.reason = 'mutated-reason'
    snapshot.recentEvents.length = 0

    const nextSnapshot = manager.getSnapshot()

    expect(nextSnapshot.features).toEqual(['baseline-webgl'])
    expect(nextSnapshot.featureConfig.postprocessing.enabled).toBe(false)
    expect(nextSnapshot.scene.loadedModelNames).toEqual(['robot', 'car'])
    expect(nextSnapshot.recentDegradations[0]?.reason).toBe('Testing fallback summary.')
    expect(nextSnapshot.recentEvents).toHaveLength(1)
  })

  it('trims stored events and errors to the configured max size', () => {
    const manager = createDiagnosticsManager()

    manager.recordEvent({
      level: 'info',
      module: 'DiagnosticsManager.test',
      event: 'event-1',
      message: 'event-1',
    })
    manager.recordEvent({
      level: 'info',
      module: 'DiagnosticsManager.test',
      event: 'event-2',
      message: 'event-2',
    })
    manager.recordEvent({
      level: 'info',
      module: 'DiagnosticsManager.test',
      event: 'event-3',
      message: 'event-3',
    })

    manager.recordDegradation({
      module: 'EnvironmentManager',
      target: 'environment',
      kind: 'degraded',
      backend: 'webgpu',
      reason: 'degrade-1',
    })
    manager.recordDegradation({
      module: 'PostProcessingManager',
      target: 'postprocessing',
      kind: 'unsupported',
      backend: 'webgpu',
      reason: 'degrade-2',
    })
    manager.recordDegradation({
      module: 'ShadowManager',
      target: 'shadow',
      kind: 'feature-disabled',
      backend: 'webgl',
      reason: 'degrade-3',
    })

    manager.recordError({
      code: 'C3D-TEST-001',
      level: 'error',
      module: 'DiagnosticsManager.test',
      message: 'error-1',
    })
    manager.recordError({
      code: 'C3D-TEST-002',
      level: 'error',
      module: 'DiagnosticsManager.test',
      message: 'error-2',
    })
    manager.recordError({
      code: 'C3D-TEST-003',
      level: 'error',
      module: 'DiagnosticsManager.test',
      message: 'error-3',
    })

    const snapshot = manager.getSnapshot()

    expect(snapshot.recentEvents).toHaveLength(2)
    expect(snapshot.recentEvents.map((record) => record.event)).toEqual([
      'event-2',
      'event-3',
    ])
    expect(snapshot.recentDegradations).toHaveLength(2)
    expect(snapshot.recentDegradations.map((record) => record.reason)).toEqual([
      'degrade-2',
      'degrade-3',
    ])
    expect(snapshot.recentErrors).toHaveLength(2)
    expect(snapshot.recentErrors.map((record) => record.code)).toEqual([
      'C3D-TEST-002',
      'C3D-TEST-003',
    ])
  })

  it('deduplicates consecutive degradations with the same signature while preserving events', () => {
    const manager = createDiagnosticsManager()

    manager.recordDegradation({
      module: 'RenderBackendManager',
      target: 'renderer',
      kind: 'fallback',
      backend: 'webgpu',
      reason: 'WebGL is not available in the current environment, so the auto strategy falls back to WebGPU.',
      phase: 'init',
      context: {
        requestedBackend: 'auto',
        resolvedBackend: 'webgpu',
      },
    })
    manager.recordDegradation({
      module: 'RenderBackendManager',
      target: 'renderer',
      kind: 'fallback',
      backend: 'webgpu',
      reason: 'WebGL is not available in the current environment, so the auto strategy falls back to WebGPU.',
      phase: 'init',
      context: {
        requestedBackend: 'auto',
        resolvedBackend: 'webgpu',
      },
    })
    manager.recordEvent({
      level: 'warn',
      module: 'RenderBackendManager',
      event: 'rendererFallbackApplied',
      message: 'Renderer fallback applied.',
      phase: 'init',
    })
    manager.recordEvent({
      level: 'warn',
      module: 'RenderBackendManager',
      event: 'rendererFallbackApplied',
      message: 'Renderer fallback applied.',
      phase: 'init',
    })
    manager.recordDegradation({
      module: 'RenderBackendManager',
      target: 'renderer',
      kind: 'fallback',
      backend: 'webgpu',
      reason: 'WebGL is not available in the current environment, so the auto strategy falls back to WebGPU.',
      phase: 'init',
      context: {
        requestedBackend: 'auto',
        resolvedBackend: 'webgpu',
        cycle: 'restart',
      },
    })

    const snapshot = manager.getSnapshot()

    expect(snapshot.recentDegradations).toHaveLength(2)
    expect(snapshot.recentDegradations[0]).toMatchObject({
      module: 'RenderBackendManager',
      target: 'renderer',
      kind: 'fallback',
      backend: 'webgpu',
      context: {
        requestedBackend: 'auto',
        resolvedBackend: 'webgpu',
      },
    })
    expect(snapshot.recentDegradations[1]).toMatchObject({
      context: {
        requestedBackend: 'auto',
        resolvedBackend: 'webgpu',
        cycle: 'restart',
      },
    })
    expect(snapshot.recentEvents).toHaveLength(2)
    expect(snapshot.recentEvents.map((record) => record.event)).toEqual([
      'rendererFallbackApplied',
      'rendererFallbackApplied',
    ])
  })

  it('keeps fallback degradations separate when recovered-init-failure context differs', () => {
    const manager = createDiagnosticsManager()

    manager.recordDegradation({
      module: 'RenderBackendManager',
      target: 'renderer',
      kind: 'fallback',
      backend: 'webgpu',
      reason: 'Renderer fallback applied.',
      phase: 'init',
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
    manager.recordDegradation({
      module: 'RenderBackendManager',
      target: 'renderer',
      kind: 'fallback',
      backend: 'webgpu',
      reason: 'Renderer fallback applied.',
      phase: 'init',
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

    const snapshot = manager.getSnapshot()

    expect(snapshot.recentDegradations).toHaveLength(2)
    expect(snapshot.recentDegradations[0]).toMatchObject({
      kind: 'fallback',
      backend: 'webgpu',
      context: {
        selectionReason: 'auto-fallback-webgpu-when-webgl-unavailable',
        recoveredInitFailure: false,
        failedBackend: null,
        fallbackBackend: 'webgpu',
      },
    })
    expect(snapshot.recentDegradations[1]).toMatchObject({
      kind: 'fallback',
      backend: 'webgpu',
      context: {
        selectionReason: 'auto-fallback-webgpu-when-webgl-init-failed',
        recoveredInitFailure: true,
        failedBackend: 'webgl',
        fallbackBackend: 'webgpu',
      },
    })
  })

  it('marks the most recent matching error as recovered when fallback succeeds later', () => {
    const manager = createDiagnosticsManager()

    manager.recordError({
      code: 'C3D-RENDER-001',
      level: 'fatal',
      module: 'WebGLRenderBackend',
      message: 'Failed to create WebGL renderer.',
      phase: 'init',
      action: 'init',
    })
    manager.recordError({
      code: 'C3D-TEXTURE-001',
      level: 'error',
      module: 'TextureManager',
      message: 'Texture load failed.',
      phase: 'runtime',
      action: 'loadTexture',
    })
    manager.markMostRecentErrorRecovered({
      code: 'C3D-RENDER-001',
      module: 'WebGLRenderBackend',
      action: 'init',
      recoveredBy: 'RenderBackendManager',
      recoveryReason:
        'The WEBGL backend failed during initialization, so the auto strategy falls back to WEBGPU. Error: webgl context creation failed',
      fallbackApplied: true,
      fallbackTarget: 'webgpu',
    })

    const snapshot = manager.getSnapshot()
    const recoveredRendererError = snapshot.recentErrors.find(
      (error) => error.module === 'WebGLRenderBackend'
    )
    const textureError = snapshot.recentErrors.find(
      (error) => error.module === 'TextureManager'
    )

    expect(recoveredRendererError).toMatchObject({
      code: 'C3D-RENDER-001',
      module: 'WebGLRenderBackend',
      action: 'init',
      recovered: true,
      recoveredBy: 'RenderBackendManager',
      fallbackApplied: true,
      fallbackTarget: 'webgpu',
    })
    expect(recoveredRendererError?.recoveryReason).toContain('WEBGL')
    expect(recoveredRendererError?.recoveryReason).toContain('WEBGPU')
    expect(textureError?.code).toBe('C3D-TEXTURE-001')
    expect(textureError).not.toHaveProperty('recovered')
    expect(textureError).not.toHaveProperty('recoveredBy')
    expect(textureError).not.toHaveProperty('recoveryReason')
  })

  it('marks only the most recent matching error as recovered when multiple init failures exist', () => {
    const manager = createDiagnosticsManager()

    manager.recordError({
      code: 'C3D-RENDER-001',
      level: 'fatal',
      module: 'WebGLRenderBackend',
      message: 'First WebGL init failure.',
      phase: 'init',
      action: 'init',
    })
    manager.recordError({
      code: 'C3D-RENDER-001',
      level: 'fatal',
      module: 'WebGLRenderBackend',
      message: 'Second WebGL init failure.',
      phase: 'init',
      action: 'init',
    })

    manager.markMostRecentErrorRecovered({
      code: 'C3D-RENDER-001',
      module: 'WebGLRenderBackend',
      action: 'init',
      recoveredBy: 'RenderBackendManager',
      recoveryReason:
        'The WEBGL backend failed during initialization, so the auto strategy falls back to WEBGPU. Error: second init failed',
      fallbackApplied: true,
      fallbackTarget: 'webgpu',
    })

    const snapshot = manager.getSnapshot()

    expect(snapshot.recentErrors).toHaveLength(2)
    expect(snapshot.recentErrors[0]).toMatchObject({
      code: 'C3D-RENDER-001',
      module: 'WebGLRenderBackend',
      message: 'First WebGL init failure.',
    })
    expect(snapshot.recentErrors[0]).not.toHaveProperty('recovered')
    expect(snapshot.recentErrors[1]).toMatchObject({
      code: 'C3D-RENDER-001',
      module: 'WebGLRenderBackend',
      message: 'Second WebGL init failure.',
      recovered: true,
      recoveredBy: 'RenderBackendManager',
      fallbackApplied: true,
      fallbackTarget: 'webgpu',
    })
    expect(snapshot.recentErrors[1]?.recoveryReason).toContain('WEBGL')
    expect(snapshot.recentErrors[1]?.recoveryReason).toContain('WEBGPU')
  })
})
