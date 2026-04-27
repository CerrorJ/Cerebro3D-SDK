import {
  ACESFilmicToneMapping,
  Color,
  LinearSRGBColorSpace,
  LinearToneMapping,
  NoToneMapping,
  Object3D,
  PerspectiveCamera,
  Scene,
  SRGBColorSpace,
  WebGLRenderer,
} from 'three'
import { describe, expect, it, vi } from 'vitest'
import { DiagnosticsManager } from '../src/diagnostics/DiagnosticsManager'
import { Logger } from '../src/diagnostics/Logger'
import { EventBus } from '../src/events/EventBus'
import { PostProcessingManager } from '../src/postprocessing/PostProcessingManager'

function createDiagnosticsManager() {
  return new DiagnosticsManager(new Logger('debug'), {
    enabled: true,
    maxStoredErrors: 10,
    maxStoredEvents: 10,
    sdkVersion: 'test-sdk',
  })
}

describe('PostProcessingManager', () => {
  it('falls back to raw renderer when disabled and routes through composer when enabled', () => {
    const eventBus = new EventBus()
    const rawRender = vi.fn()
    const composerRender = vi.fn()
    const composerSetSize = vi.fn()
    const composerSetPixelRatio = vi.fn()
    const composer = {
      passes: [] as Array<Record<string, unknown>>,
      addPass(pass: Record<string, unknown>) {
        this.passes.push(pass)
      },
      render: composerRender,
      setSize: composerSetSize,
      setPixelRatio: composerSetPixelRatio,
      dispose: vi.fn(),
    }
    const hoveredObject = new Object3D()
    const selectedObject = new Object3D()
    let highlightState: {
      hoverEnabled: boolean
      selectionEnabled: boolean
      hoverColor: string
      selectionColor: string
      hoveredObjectId: string | null
      selectedObjectId: string | null
    } = {
      hoverEnabled: true,
      selectionEnabled: true,
      hoverColor: '#66ccff',
      selectionColor: '#ffaa22',
      hoveredObjectId: hoveredObject.uuid,
      selectedObjectId: selectedObject.uuid,
    }
    const hoverOutlinePass = {
      enabled: false,
      selectedObjects: [] as Object3D[],
      visibleEdgeColor: new Color('#000000'),
      hiddenEdgeColor: new Color('#000000'),
      edgeStrength: 0,
    }
    const selectionOutlinePass = {
      enabled: false,
      selectedObjects: [] as Object3D[],
      visibleEdgeColor: new Color('#000000'),
      hiddenEdgeColor: new Color('#000000'),
      edgeStrength: 0,
    }
    const bloomPass = {
      enabled: false,
      strength: 0.8,
      radius: 0.2,
      threshold: 0.85,
    }
    const fxaaPass = {
      enabled: false,
      setSize: vi.fn(),
    }
    const rendererInstance = {
      getPixelRatio: () => 2,
      toneMapping: NoToneMapping,
      toneMappingExposure: 1,
      outputColorSpace: SRGBColorSpace,
    } as WebGLRenderer
    const manager = new PostProcessingManager(
      eventBus,
      {
        instance: rendererInstance,
        render: rawRender,
      } as never,
      new Scene(),
      new PerspectiveCamera(),
      {
        findById: vi.fn((objectId: string) => {
          if (objectId === hoveredObject.uuid) {
            return hoveredObject
          }

          if (objectId === selectedObject.uuid) {
            return selectedObject
          }

          return null
        }),
      } as never,
      () => highlightState,
      {
        createComposer: () => composer,
        createRenderPass: (scene, camera) => ({
          scene,
          camera,
        }),
        createOutlinePass: (() => {
          let callCount = 0

          return () => {
            callCount += 1
            return callCount === 1 ? hoverOutlinePass : selectionOutlinePass
          }
        })(),
        createBloomPass: () => bloomPass,
        createFxaaPass: () => fxaaPass,
      }
    )

    manager.init()
    manager.render()
    manager.applyPreset('clarity')
    manager.setEnabled(true)
    manager.setOutlineEnabled(true)
    manager.setBloomEnabled(true)
    manager.setFxaaEnabled(true)
    manager.setBloomStrength(1.3)
    manager.setBloomRadius(0.4)
    manager.setBloomThreshold(0.7)
    eventBus.emit('resize', 800, 600)
    manager.render()

    expect(rawRender).toHaveBeenCalledTimes(1)
    expect(composerRender).toHaveBeenCalledTimes(1)
    expect(hoverOutlinePass.enabled).toBe(true)
    expect(hoverOutlinePass.selectedObjects).toEqual([hoveredObject])
    expect(hoverOutlinePass.visibleEdgeColor.getHexString()).toBe('66ccff')
    expect(selectionOutlinePass.enabled).toBe(true)
    expect(selectionOutlinePass.selectedObjects).toEqual([selectedObject])
    expect(selectionOutlinePass.visibleEdgeColor.getHexString()).toBe('ffaa22')
    expect(manager.state.preset).toBeNull()
    expect(manager.state.viewMode).toBeNull()
    expect(manager.state.visualStyle).toBeNull()
    expect(manager.state.semanticBase).toEqual({
      kind: 'preset',
      label: 'clarity',
    })
    expect(manager.state.overrideKeys).toEqual([
      'bloom-enabled',
      'bloom-strength',
      'bloom-radius',
      'bloom-threshold',
    ])
    expect(manager.state.qualityProfile).toBe('balanced')
    expect(manager.state.passOrder).toBe('outline-before-bloom')
    expect(manager.state.resolutionStrategy).toBe('auto-balanced')
    expect(manager.state.resolutionScale).toBe(1)
    expect(manager.state.effectiveResolutionScale).toBe(1)
    expect(manager.state.bloomStyle).toBeNull()
    expect(manager.state.outlineStyle).toBe('balanced')
    expect(manager.state.outlineScope).toBe('all')
    expect(manager.state.outputStyle).toBe('vivid')
    expect(manager.state.antiAliasingStyle).toBe('refined')
    expect(bloomPass).toMatchObject({
      enabled: true,
      strength: 1.3,
      radius: 0.4,
      threshold: 0.7,
    })
    expect(fxaaPass.enabled).toBe(true)
    expect(fxaaPass.setSize).toHaveBeenCalledWith(1600, 1200)
    expect(composerSetPixelRatio).toHaveBeenCalledWith(2)
    expect(composerSetSize).toHaveBeenCalledWith(800, 600)
    expect(rendererInstance.toneMapping).toBe(LinearToneMapping)
    expect(rendererInstance.toneMappingExposure).toBe(1)
    expect(rendererInstance.outputColorSpace).toBe(SRGBColorSpace)
    expect(composer.passes).toEqual([
      expect.objectContaining({ scene: expect.any(Scene), camera: expect.any(PerspectiveCamera) }),
      hoverOutlinePass,
      selectionOutlinePass,
      bloomPass,
      fxaaPass,
    ])

    highlightState = {
      ...highlightState,
      hoveredObjectId: null,
      selectedObjectId: null,
      selectionEnabled: false,
      selectionColor: '#ff0000',
    }
    manager.render()

    expect(hoverOutlinePass.enabled).toBe(false)
    expect(hoverOutlinePass.selectedObjects).toEqual([])
    expect(selectionOutlinePass.enabled).toBe(false)
    expect(selectionOutlinePass.selectedObjects).toEqual([])
  })

  it('applies stable presets and exposes the active preset in state', () => {
    const eventBus = new EventBus()
    const bloomPass = {
      enabled: false,
      strength: 0.8,
      radius: 0.2,
      threshold: 0.85,
    }
    const fxaaPass = {
      enabled: false,
      setSize: vi.fn(),
    }
    const rendererInstance = {
      getPixelRatio: () => 1,
      toneMapping: NoToneMapping,
      toneMappingExposure: 1,
      outputColorSpace: SRGBColorSpace,
    } as WebGLRenderer
    const manager = new PostProcessingManager(
      eventBus,
      {
        instance: rendererInstance,
        render: vi.fn(),
      } as never,
      new Scene(),
      new PerspectiveCamera(),
      {
        findById: vi.fn(() => null),
      } as never,
      () => ({
        hoverEnabled: true,
        selectionEnabled: true,
        hoverColor: '#66ccff',
        selectionColor: '#ffaa22',
        hoveredObjectId: null,
        selectedObjectId: null,
      }),
      {
        createComposer: () => ({
          addPass: vi.fn(),
          render: vi.fn(),
          setSize: vi.fn(),
          setPixelRatio: vi.fn(),
          dispose: vi.fn(),
        }),
        createRenderPass: (scene, camera) => ({
          scene,
          camera,
        }),
        createOutlinePass: () => ({
          enabled: false,
          selectedObjects: [],
          visibleEdgeColor: new Color('#000000'),
          hiddenEdgeColor: new Color('#000000'),
          edgeStrength: 0,
        }),
        createBloomPass: () => bloomPass,
        createFxaaPass: () => fxaaPass,
      }
    )

    manager.init()
    manager.applyPreset('cinematic')

    expect(manager.state).toMatchObject({
      enabled: true,
      preset: 'cinematic',
      viewMode: null,
      visualStyle: 'cinematic',
      semanticBase: {
        kind: 'preset',
        label: 'cinematic',
      },
      overrideKeys: [],
      qualityProfile: 'quality',
      passOrder: 'bloom-before-outline',
      resolutionStrategy: 'auto-quality',
      resolutionScale: 1.25,
      effectiveResolutionScale: 1.25,
      bloomStyle: 'dramatic',
      outlineStyle: 'bold',
      outlineScope: 'all',
      outputStyle: 'filmic',
      antiAliasingStyle: 'refined',
      toneMapping: 'aces',
      toneMappingExposure: 1.1,
      outputColorSpace: 'srgb',
      outlineEnabled: true,
      bloomEnabled: true,
      fxaaEnabled: true,
      bloomStrength: 1.15,
      bloomRadius: 0.28,
      bloomThreshold: 0.72,
    })
    expect(bloomPass).toMatchObject({
      enabled: true,
      strength: 1.15,
      radius: 0.28,
      threshold: 0.72,
    })
    expect(fxaaPass.enabled).toBe(true)
    expect(rendererInstance.toneMapping).toBe(ACESFilmicToneMapping)
    expect(rendererInstance.toneMappingExposure).toBeCloseTo(1.1)
    expect(rendererInstance.outputColorSpace).toBe(SRGBColorSpace)

    manager.setBloomThreshold(0.6)

    expect(manager.state.preset).toBeNull()
    expect(manager.state.semanticBase).toEqual({
      kind: 'preset',
      label: 'cinematic',
    })
    expect(manager.state.overrideKeys).toEqual(['bloom-threshold'])
    expect(manager.state.qualityProfile).toBe('quality')
    expect(manager.state.bloomThreshold).toBe(0.6)
  })

  it('updates quality profile, tone mapping and output settings through stable runtime controls', () => {
    const eventBus = new EventBus()
    const composerSetPixelRatio = vi.fn()
    const composer = {
      passes: [] as Array<Record<string, unknown>>,
      addPass(pass: Record<string, unknown>) {
        this.passes.push(pass)
      },
      render: vi.fn(),
      setSize: vi.fn(),
      setPixelRatio: composerSetPixelRatio,
      dispose: vi.fn(),
    }
    const rendererInstance = {
      getPixelRatio: () => 1,
      toneMapping: NoToneMapping,
      toneMappingExposure: 1,
      outputColorSpace: SRGBColorSpace,
    } as WebGLRenderer
    const manager = new PostProcessingManager(
      eventBus,
      {
        instance: rendererInstance,
        render: vi.fn(),
      } as never,
      new Scene(),
      new PerspectiveCamera(),
      {
        findById: vi.fn(() => null),
      } as never,
      () => ({
        hoverEnabled: true,
        selectionEnabled: true,
        hoverColor: '#66ccff',
        selectionColor: '#ffaa22',
        hoveredObjectId: null,
        selectedObjectId: null,
      }),
      {
        createComposer: () => composer,
        createRenderPass: (scene, camera) => ({
          scene,
          camera,
        }),
        createOutlinePass: () => ({
          enabled: false,
          selectedObjects: [],
          visibleEdgeColor: new Color('#000000'),
          hiddenEdgeColor: new Color('#000000'),
          edgeStrength: 0,
        }),
        createBloomPass: () => ({
          enabled: false,
          strength: 0.8,
          radius: 0.2,
          threshold: 0.85,
        }),
        createFxaaPass: () => ({
          enabled: false,
          setSize: vi.fn(),
        }),
      }
    )

    manager.init()
    manager.applyQualityProfile('performance')
    expect(manager.state.qualityProfile).toBe('performance')
    expect(manager.state.resolutionStrategy).toBe('auto-performance')
    expect(manager.state.resolutionScale).toBe(0.75)
    expect(manager.state.effectiveResolutionScale).toBe(0.75)

    manager.setResolutionScale(1.4)
    manager.setToneMapping('none')
    manager.setToneMappingExposure(2.4)
    manager.setOutputColorSpace('linear-srgb')

    expect(manager.state).toMatchObject({
      preset: null,
      viewMode: null,
      visualStyle: null,
      semanticBase: {
        kind: 'manual',
        label: null,
      },
      overrideKeys: [],
      qualityProfile: null,
      resolutionStrategy: 'manual',
      resolutionScale: 1.4,
      effectiveResolutionScale: 1.4,
      bloomStyle: null,
      outlineStyle: null,
      outlineScope: 'all',
      outputStyle: null,
      antiAliasingStyle: null,
      toneMapping: 'none',
      toneMappingExposure: 2.4,
      outputColorSpace: 'linear-srgb',
    })
    expect(rendererInstance.toneMapping).toBe(NoToneMapping)
    expect(rendererInstance.toneMappingExposure).toBeCloseTo(2.4)
    expect(rendererInstance.outputColorSpace).toBe(LinearSRGBColorSpace)
    expect(composerSetPixelRatio).toHaveBeenLastCalledWith(1.4)

    manager.setResolutionStrategy('auto-performance')

    expect(manager.state.qualityProfile).toBe('performance')
  })

  it('adapts effective resolution scale for stable auto strategies on large viewports', () => {
    const eventBus = new EventBus()
    const composerSetPixelRatio = vi.fn()
    const composer = {
      passes: [] as Array<Record<string, unknown>>,
      addPass(pass: Record<string, unknown>) {
        this.passes.push(pass)
      },
      render: vi.fn(),
      setSize: vi.fn(),
      setPixelRatio: composerSetPixelRatio,
      dispose: vi.fn(),
    }
    const manager = new PostProcessingManager(
      eventBus,
      {
        instance: {
          getPixelRatio: () => 2,
          toneMapping: NoToneMapping,
          toneMappingExposure: 1,
          outputColorSpace: SRGBColorSpace,
        } as WebGLRenderer,
        render: vi.fn(),
      } as never,
      new Scene(),
      new PerspectiveCamera(),
      {
        findById: vi.fn(() => null),
      } as never,
      () => ({
        hoverEnabled: true,
        selectionEnabled: true,
        hoverColor: '#66ccff',
        selectionColor: '#ffaa22',
        hoveredObjectId: null,
        selectedObjectId: null,
      }),
      {
        createComposer: () => composer,
        createRenderPass: (scene, camera) => ({
          scene,
          camera,
        }),
        createOutlinePass: () => ({
          enabled: false,
          selectedObjects: [],
          visibleEdgeColor: new Color('#000000'),
          hiddenEdgeColor: new Color('#000000'),
          edgeStrength: 0,
        }),
        createBloomPass: () => ({
          enabled: false,
          strength: 0.8,
          radius: 0.2,
          threshold: 0.85,
        }),
        createFxaaPass: () => ({
          enabled: false,
          setSize: vi.fn(),
        }),
      }
    )

    manager.init()
    manager.setResolutionStrategy('auto-balanced')
    eventBus.emit('resize', 1920, 1080)

    expect(manager.state.resolutionStrategy).toBe('auto-balanced')
    expect(manager.state.resolutionScale).toBe(1)
    expect(manager.state.effectiveResolutionScale).toBe(0.7)
    expect(composerSetPixelRatio).toHaveBeenLastCalledWith(1.4)
  })

  it('applies stable bloom styles and falls back to custom after manual bloom tuning', () => {
    const eventBus = new EventBus()
    const bloomPass = {
      enabled: false,
      strength: 0.8,
      radius: 0.2,
      threshold: 0.85,
    }
    const manager = new PostProcessingManager(
      eventBus,
      {
        instance: {
          getPixelRatio: () => 1,
          toneMapping: NoToneMapping,
          toneMappingExposure: 1,
          outputColorSpace: SRGBColorSpace,
        } as WebGLRenderer,
        render: vi.fn(),
      } as never,
      new Scene(),
      new PerspectiveCamera(),
      {
        findById: vi.fn(() => null),
      } as never,
      () => ({
        hoverEnabled: true,
        selectionEnabled: true,
        hoverColor: '#66ccff',
        selectionColor: '#ffaa22',
        hoveredObjectId: null,
        selectedObjectId: null,
      }),
      {
        createComposer: () => ({
          addPass: vi.fn(),
          render: vi.fn(),
          setSize: vi.fn(),
          setPixelRatio: vi.fn(),
          dispose: vi.fn(),
        }),
        createRenderPass: (scene, camera) => ({
          scene,
          camera,
        }),
        createOutlinePass: () => ({
          enabled: false,
          selectedObjects: [],
          visibleEdgeColor: new Color('#000000'),
          hiddenEdgeColor: new Color('#000000'),
          edgeStrength: 0,
        }),
        createBloomPass: () => bloomPass,
        createFxaaPass: () => ({
          enabled: false,
          setSize: vi.fn(),
        }),
      }
    )

    manager.init()
    manager.applyBloomStyle('subtle')

    expect(manager.state).toMatchObject({
      bloomStyle: 'subtle',
      bloomEnabled: true,
      bloomStrength: 0.45,
      bloomRadius: 0.12,
      bloomThreshold: 0.92,
    })
    expect(bloomPass).toMatchObject({
      enabled: true,
      strength: 0.45,
      radius: 0.12,
      threshold: 0.92,
    })

    manager.setBloomStrength(1.1)

    expect(manager.state.bloomStyle).toBeNull()
    expect(manager.state.bloomStrength).toBe(1.1)

    manager.setBloomStrength(0.45)

    expect(manager.state.bloomStyle).toBe('subtle')
  })

  it('applies stable output styles and falls back to custom after manual output tuning', () => {
    const eventBus = new EventBus()
    const rendererInstance = {
      getPixelRatio: () => 1,
      toneMapping: NoToneMapping,
      toneMappingExposure: 1,
      outputColorSpace: SRGBColorSpace,
    } as WebGLRenderer
    const manager = new PostProcessingManager(
      eventBus,
      {
        instance: rendererInstance,
        render: vi.fn(),
      } as never,
      new Scene(),
      new PerspectiveCamera(),
      {
        findById: vi.fn(() => null),
      } as never,
      () => ({
        hoverEnabled: true,
        selectionEnabled: true,
        hoverColor: '#66ccff',
        selectionColor: '#ffaa22',
        hoveredObjectId: null,
        selectedObjectId: null,
      }),
      {
        createComposer: () => ({
          addPass: vi.fn(),
          render: vi.fn(),
          setSize: vi.fn(),
          setPixelRatio: vi.fn(),
          dispose: vi.fn(),
        }),
        createRenderPass: (scene, camera) => ({
          scene,
          camera,
        }),
        createOutlinePass: () => ({
          enabled: false,
          selectedObjects: [],
          visibleEdgeColor: new Color('#000000'),
          hiddenEdgeColor: new Color('#000000'),
          edgeStrength: 0,
        }),
        createBloomPass: () => ({
          enabled: false,
          strength: 0.8,
          radius: 0.2,
          threshold: 0.85,
        }),
        createFxaaPass: () => ({
          enabled: false,
          setSize: vi.fn(),
        }),
      }
    )

    manager.init()
    manager.applyOutputStyle('filmic')

    expect(manager.state).toMatchObject({
      outputStyle: 'filmic',
      toneMapping: 'aces',
      toneMappingExposure: 1.1,
      outputColorSpace: 'srgb',
    })
    expect(rendererInstance.toneMapping).toBe(ACESFilmicToneMapping)
    expect(rendererInstance.toneMappingExposure).toBeCloseTo(1.1)
    expect(rendererInstance.outputColorSpace).toBe(SRGBColorSpace)

    manager.setOutputColorSpace('linear-srgb')

    expect(manager.state.outputStyle).toBeNull()
    expect(manager.state.outputColorSpace).toBe('linear-srgb')

    manager.setOutputColorSpace('srgb')

    expect(manager.state.outputStyle).toBe('filmic')
  })

  it('applies stable visual styles and falls back to custom after manual look tuning', () => {
    const eventBus = new EventBus()
    const manager = new PostProcessingManager(
      eventBus,
      {
        instance: {
          getPixelRatio: () => 1,
          toneMapping: NoToneMapping,
          toneMappingExposure: 1,
          outputColorSpace: SRGBColorSpace,
        } as WebGLRenderer,
        render: vi.fn(),
      } as never,
      new Scene(),
      new PerspectiveCamera(),
      {
        findById: vi.fn(() => null),
      } as never,
      () => ({
        hoverEnabled: true,
        selectionEnabled: true,
        hoverColor: '#66ccff',
        selectionColor: '#ffaa22',
        hoveredObjectId: null,
        selectedObjectId: null,
      }),
      {
        createComposer: () => ({
          addPass: vi.fn(),
          render: vi.fn(),
          setSize: vi.fn(),
          setPixelRatio: vi.fn(),
          dispose: vi.fn(),
        }),
        createRenderPass: (scene, camera) => ({
          scene,
          camera,
        }),
        createOutlinePass: () => ({
          enabled: false,
          selectedObjects: [],
          visibleEdgeColor: new Color('#000000'),
          hiddenEdgeColor: new Color('#000000'),
          edgeStrength: 0,
        }),
        createBloomPass: () => ({
          enabled: false,
          strength: 0.8,
          radius: 0.2,
          threshold: 0.85,
        }),
        createFxaaPass: () => ({
          enabled: false,
          setSize: vi.fn(),
        }),
      }
    )

    manager.init()
    manager.applyVisualStyle('technical')

    expect(manager.state).toMatchObject({
      visualStyle: 'technical',
      viewMode: null,
      semanticBase: {
        kind: 'visual-style',
        label: 'technical',
      },
      overrideKeys: [],
      passOrder: 'outline-before-bloom',
      bloomStyle: null,
      outlineStyle: 'balanced',
      outlineScope: 'all',
      outputStyle: 'neutral',
      antiAliasingStyle: 'balanced',
      outlineEnabled: true,
      bloomEnabled: false,
      fxaaEnabled: true,
      toneMapping: 'none',
    })

    manager.applyBloomStyle('dramatic')

    expect(manager.state.visualStyle).toBeNull()
    expect(manager.state.semanticBase).toEqual({
      kind: 'visual-style',
      label: 'technical',
    })
    expect(manager.state.overrideKeys).toEqual(['bloom-style'])
    expect(manager.state.bloomStyle).toBe('dramatic')
  })

  it('derives visual style labels again when the current combination matches a stable style', () => {
    const eventBus = new EventBus()
    const manager = new PostProcessingManager(
      eventBus,
      {
        instance: {
          getPixelRatio: () => 1,
          toneMapping: NoToneMapping,
          toneMappingExposure: 1,
          outputColorSpace: SRGBColorSpace,
        } as WebGLRenderer,
        render: vi.fn(),
      } as never,
      new Scene(),
      new PerspectiveCamera(),
      {
        findById: vi.fn(() => null),
      } as never,
      () => ({
        hoverEnabled: true,
        selectionEnabled: true,
        hoverColor: '#66ccff',
        selectionColor: '#ffaa22',
        hoveredObjectId: null,
        selectedObjectId: null,
      }),
      {
        createComposer: () => ({
          addPass: vi.fn(),
          render: vi.fn(),
          setSize: vi.fn(),
          setPixelRatio: vi.fn(),
          dispose: vi.fn(),
        }),
        createRenderPass: (scene, camera) => ({
          scene,
          camera,
        }),
        createOutlinePass: () => ({
          enabled: false,
          selectedObjects: [],
          visibleEdgeColor: new Color('#000000'),
          hiddenEdgeColor: new Color('#000000'),
          edgeStrength: 0,
        }),
        createBloomPass: () => ({
          enabled: false,
          strength: 0.8,
          radius: 0.2,
          threshold: 0.85,
        }),
        createFxaaPass: () => ({
          enabled: false,
          setSize: vi.fn(),
        }),
      }
    )

    manager.init()
    manager.applyOutputStyle('neutral')
    manager.applyAntiAliasingStyle('balanced')
    manager.setPassOrder('outline-before-bloom')
    manager.applyOutlineStyle('balanced')
    manager.setOutlineScope('all')
    manager.setBloomEnabled(false)

    expect(manager.state.visualStyle).toBe('technical')
  })

  it('derives visual style from runtime combination even when child style labels differ', () => {
    const eventBus = new EventBus()
    const manager = new PostProcessingManager(
      eventBus,
      {
        instance: {
          getPixelRatio: () => 1,
          toneMapping: NoToneMapping,
          toneMappingExposure: 1,
          outputColorSpace: SRGBColorSpace,
        } as WebGLRenderer,
        render: vi.fn(),
      } as never,
      new Scene(),
      new PerspectiveCamera(),
      {
        findById: vi.fn(() => null),
      } as never,
      () => ({
        hoverEnabled: true,
        selectionEnabled: true,
        hoverColor: '#66ccff',
        selectionColor: '#ffaa22',
        hoveredObjectId: null,
        selectedObjectId: null,
      }),
      {
        createComposer: () => ({
          addPass: vi.fn(),
          render: vi.fn(),
          setSize: vi.fn(),
          setPixelRatio: vi.fn(),
          dispose: vi.fn(),
        }),
        createRenderPass: (scene, camera) => ({
          scene,
          camera,
        }),
        createOutlinePass: () => ({
          enabled: false,
          selectedObjects: [] as Object3D[],
          visibleEdgeColor: new Color('#000000'),
          hiddenEdgeColor: new Color('#000000'),
          edgeStrength: 0,
        }),
        createBloomPass: () => ({
          enabled: false,
          strength: 0.8,
          radius: 0.2,
          threshold: 0.85,
        }),
        createFxaaPass: () => ({
          enabled: false,
          setSize: vi.fn(),
        }),
      }
    )

    manager.init()
    manager.applyAntiAliasingStyle('refined')
    manager.setPassOrder('outline-before-bloom')
    manager.applyOutlineStyle('balanced')
    manager.setOutlineScope('all')
    manager.setBloomEnabled(false)
    manager.setBloomStrength(0.8)
    manager.setBloomRadius(0.2)
    manager.setBloomThreshold(0.85)
    manager.setToneMapping('none')
    manager.setToneMappingExposure(1)
    manager.setOutputColorSpace('srgb')

    expect(manager.state.antiAliasingStyle).toBe('refined')
    expect(manager.state.outputStyle).toBeNull()
    expect(manager.state.visualStyle).toBe('technical')
  })

  it('applies stable view modes for business-facing post-processing states', () => {
    const eventBus = new EventBus()
    const manager = new PostProcessingManager(
      eventBus,
      {
        instance: {
          getPixelRatio: () => 1,
          toneMapping: NoToneMapping,
          toneMappingExposure: 1,
          outputColorSpace: SRGBColorSpace,
        } as WebGLRenderer,
        render: vi.fn(),
      } as never,
      new Scene(),
      new PerspectiveCamera(),
      {
        findById: vi.fn(() => null),
      } as never,
      () => ({
        hoverEnabled: true,
        selectionEnabled: true,
        hoverColor: '#66ccff',
        selectionColor: '#ffaa22',
        hoveredObjectId: null,
        selectedObjectId: null,
      }),
      {
        createComposer: () => ({
          addPass: vi.fn(),
          render: vi.fn(),
          setSize: vi.fn(),
          setPixelRatio: vi.fn(),
          dispose: vi.fn(),
        }),
        createRenderPass: (scene, camera) => ({
          scene,
          camera,
        }),
        createOutlinePass: () => ({
          enabled: false,
          selectedObjects: [],
          visibleEdgeColor: new Color('#000000'),
          hiddenEdgeColor: new Color('#000000'),
          edgeStrength: 0,
        }),
        createBloomPass: () => ({
          enabled: false,
          strength: 0.8,
          radius: 0.2,
          threshold: 0.85,
        }),
        createFxaaPass: () => ({
          enabled: false,
          setSize: vi.fn(),
        }),
      }
    )

    manager.init()
    manager.applyViewMode('browse')

    expect(manager.state).toMatchObject({
      preset: null,
      viewMode: 'browse',
      visualStyle: null,
      semanticBase: {
        kind: 'view-mode',
        label: 'browse',
      },
      overrideKeys: [],
      qualityProfile: 'balanced',
      passOrder: 'outline-before-bloom',
      resolutionStrategy: 'auto-balanced',
      outlineStyle: 'soft',
      outlineScope: 'hover-only',
      outputStyle: 'neutral',
      antiAliasingStyle: 'balanced',
      outlineEnabled: true,
      bloomEnabled: false,
      fxaaEnabled: true,
    })

    manager.applyViewMode('inspect')

    expect(manager.state).toMatchObject({
      viewMode: 'inspect',
      semanticBase: {
        kind: 'view-mode',
        label: 'inspect',
      },
      overrideKeys: [],
      qualityProfile: 'quality',
      resolutionStrategy: 'auto-quality',
      outlineStyle: 'bold',
      outlineScope: 'selection-only',
      outputStyle: 'vivid',
      antiAliasingStyle: 'refined',
      toneMapping: 'linear',
      bloomEnabled: false,
    })

    manager.applyViewMode('present')

    expect(manager.state).toMatchObject({
      viewMode: 'present',
      semanticBase: {
        kind: 'view-mode',
        label: 'present',
      },
      overrideKeys: [],
      passOrder: 'bloom-before-outline',
      bloomStyle: 'dramatic',
      outlineStyle: 'balanced',
      outlineScope: 'all',
      outputStyle: 'filmic',
      antiAliasingStyle: 'refined',
      toneMapping: 'aces',
      bloomEnabled: true,
    })

    manager.setPassOrder('outline-before-bloom')

    expect(manager.state.viewMode).toBeNull()
    expect(manager.state.semanticBase).toEqual({
      kind: 'view-mode',
      label: 'present',
    })
    expect(manager.state.overrideKeys).toEqual(['pass-order'])
  })

  it('derives view mode labels again when the current combination matches a stable business view', () => {
    const eventBus = new EventBus()
    const manager = new PostProcessingManager(
      eventBus,
      {
        instance: {
          getPixelRatio: () => 1,
          toneMapping: NoToneMapping,
          toneMappingExposure: 1,
          outputColorSpace: SRGBColorSpace,
        } as WebGLRenderer,
        render: vi.fn(),
      } as never,
      new Scene(),
      new PerspectiveCamera(),
      {
        findById: vi.fn(() => null),
      } as never,
      () => ({
        hoverEnabled: true,
        selectionEnabled: true,
        hoverColor: '#66ccff',
        selectionColor: '#ffaa22',
        hoveredObjectId: null,
        selectedObjectId: null,
      }),
      {
        createComposer: () => ({
          addPass: vi.fn(),
          render: vi.fn(),
          setSize: vi.fn(),
          setPixelRatio: vi.fn(),
          dispose: vi.fn(),
        }),
        createRenderPass: (scene, camera) => ({
          scene,
          camera,
        }),
        createOutlinePass: () => ({
          enabled: false,
          selectedObjects: [],
          visibleEdgeColor: new Color('#000000'),
          hiddenEdgeColor: new Color('#000000'),
          edgeStrength: 0,
        }),
        createBloomPass: () => ({
          enabled: false,
          strength: 0.8,
          radius: 0.2,
          threshold: 0.85,
        }),
        createFxaaPass: () => ({
          enabled: false,
          setSize: vi.fn(),
        }),
      }
    )

    manager.init()
    manager.setEnabled(true)
    manager.applyQualityProfile('quality')
    manager.setPassOrder('outline-before-bloom')
    manager.applyOutlineStyle('bold')
    manager.setOutlineScope('selection-only')
    manager.setToneMapping('linear')
    manager.setToneMappingExposure(1.05)
    manager.setOutputColorSpace('srgb')
    manager.setOutlineEnabled(true)
    manager.setBloomEnabled(false)
    manager.setFxaaEnabled(true)

    expect(manager.state.viewMode).toBe('inspect')
    expect(manager.state.semanticBase).toEqual({
      kind: 'manual',
      label: null,
    })
    expect(manager.state.overrideKeys).toEqual([])
  })

  it('tracks semantic overrides and can restore the active base semantic', () => {
    const eventBus = new EventBus()
    const manager = new PostProcessingManager(
      eventBus,
      {
        instance: {
          getPixelRatio: () => 1,
          toneMapping: NoToneMapping,
          toneMappingExposure: 1,
          outputColorSpace: SRGBColorSpace,
        } as WebGLRenderer,
        render: vi.fn(),
      } as never,
      new Scene(),
      new PerspectiveCamera(),
      {
        findById: vi.fn(() => null),
      } as never,
      () => ({
        hoverEnabled: true,
        selectionEnabled: true,
        hoverColor: '#66ccff',
        selectionColor: '#ffaa22',
        hoveredObjectId: null,
        selectedObjectId: null,
      }),
      {
        createComposer: () => ({
          addPass: vi.fn(),
          render: vi.fn(),
          setSize: vi.fn(),
          setPixelRatio: vi.fn(),
          dispose: vi.fn(),
        }),
        createRenderPass: (scene, camera) => ({
          scene,
          camera,
        }),
        createOutlinePass: () => ({
          enabled: false,
          selectedObjects: [],
          visibleEdgeColor: new Color('#000000'),
          hiddenEdgeColor: new Color('#000000'),
          edgeStrength: 0,
        }),
        createBloomPass: () => ({
          enabled: false,
          strength: 0.8,
          radius: 0.2,
          threshold: 0.85,
        }),
        createFxaaPass: () => ({
          enabled: false,
          setSize: vi.fn(),
        }),
      }
    )

    manager.init()
    manager.applyViewMode('inspect')
    manager.applyOutputStyle('filmic')
    manager.setResolutionScale(0.9)

    expect(manager.state.viewMode).toBeNull()
    expect(manager.state.semanticBase).toEqual({
      kind: 'view-mode',
      label: 'inspect',
    })
    expect(manager.state.overrideKeys).toEqual(['output-style', 'resolution-scale'])
    expect(manager.state.outputStyle).toBe('filmic')
    expect(manager.state.resolutionStrategy).toBe('manual')

    manager.restoreBaseSemantic()

    expect(manager.state).toMatchObject({
      viewMode: 'inspect',
      semanticBase: {
        kind: 'view-mode',
        label: 'inspect',
      },
      overrideKeys: [],
      outputStyle: 'vivid',
      resolutionStrategy: 'auto-quality',
      resolutionScale: 1.25,
    })
  })

  it('clears override keys when runtime state returns to the semantic base', () => {
    const eventBus = new EventBus()
    const manager = new PostProcessingManager(
      eventBus,
      {
        instance: {
          getPixelRatio: () => 1,
          toneMapping: NoToneMapping,
          toneMappingExposure: 1,
          outputColorSpace: SRGBColorSpace,
        } as WebGLRenderer,
        render: vi.fn(),
      } as never,
      new Scene(),
      new PerspectiveCamera(),
      {
        findById: vi.fn(() => null),
      } as never,
      () => ({
        hoverEnabled: true,
        selectionEnabled: true,
        hoverColor: '#66ccff',
        selectionColor: '#ffaa22',
        hoveredObjectId: null,
        selectedObjectId: null,
      }),
      {
        createComposer: () => ({
          addPass: vi.fn(),
          render: vi.fn(),
          setSize: vi.fn(),
          setPixelRatio: vi.fn(),
          dispose: vi.fn(),
        }),
        createRenderPass: (scene, camera) => ({
          scene,
          camera,
        }),
        createOutlinePass: () => ({
          enabled: false,
          selectedObjects: [],
          visibleEdgeColor: new Color('#000000'),
          hiddenEdgeColor: new Color('#000000'),
          edgeStrength: 0,
        }),
        createBloomPass: () => ({
          enabled: false,
          strength: 0.8,
          radius: 0.2,
          threshold: 0.85,
        }),
        createFxaaPass: () => ({
          enabled: false,
          setSize: vi.fn(),
        }),
      }
    )

    manager.init()
    manager.applyViewMode('inspect')
    manager.setPassOrder('bloom-before-outline')

    expect(manager.state.viewMode).toBeNull()
    expect(manager.state.overrideKeys).toEqual(['pass-order'])

    manager.setPassOrder('outline-before-bloom')

    expect(manager.state.viewMode).toBe('inspect')
    expect(manager.state.overrideKeys).toEqual([])
  })

  it('applies stable anti-aliasing styles and falls back to custom after manual FXAA toggles', () => {
    const eventBus = new EventBus()
    const fxaaPass = {
      enabled: false,
      setSize: vi.fn(),
    }
    const manager = new PostProcessingManager(
      eventBus,
      {
        instance: {
          getPixelRatio: () => 1,
          toneMapping: NoToneMapping,
          toneMappingExposure: 1,
          outputColorSpace: SRGBColorSpace,
        } as WebGLRenderer,
        render: vi.fn(),
      } as never,
      new Scene(),
      new PerspectiveCamera(),
      {
        findById: vi.fn(() => null),
      } as never,
      () => ({
        hoverEnabled: true,
        selectionEnabled: true,
        hoverColor: '#66ccff',
        selectionColor: '#ffaa22',
        hoveredObjectId: null,
        selectedObjectId: null,
      }),
      {
        createComposer: () => ({
          addPass: vi.fn(),
          render: vi.fn(),
          setSize: vi.fn(),
          setPixelRatio: vi.fn(),
          dispose: vi.fn(),
        }),
        createRenderPass: (scene, camera) => ({
          scene,
          camera,
        }),
        createOutlinePass: () => ({
          enabled: false,
          selectedObjects: [],
          visibleEdgeColor: new Color('#000000'),
          hiddenEdgeColor: new Color('#000000'),
          edgeStrength: 0,
        }),
        createBloomPass: () => ({
          enabled: false,
          strength: 0.8,
          radius: 0.2,
          threshold: 0.85,
        }),
        createFxaaPass: () => fxaaPass,
      }
    )

    manager.init()
    manager.applyAntiAliasingStyle('disabled')

    expect(manager.state.antiAliasingStyle).toBe('disabled')
    expect(manager.state.fxaaEnabled).toBe(false)
    expect(fxaaPass.enabled).toBe(false)

    manager.applyAntiAliasingStyle('refined')

    expect(manager.state.antiAliasingStyle).toBe('refined')
    expect(manager.state.fxaaEnabled).toBe(true)
    expect(fxaaPass.enabled).toBe(true)

    manager.setFxaaEnabled(false)

    expect(manager.state.antiAliasingStyle).toBeNull()
    expect(manager.state.fxaaEnabled).toBe(false)

    manager.setFxaaEnabled(true)

    expect(manager.state.antiAliasingStyle).toBe('refined')
    expect(manager.state.fxaaEnabled).toBe(true)
  })

  it('applies stable outline styles and syncs outline pass strengths', () => {
    const eventBus = new EventBus()
    const hoverOutlinePass = {
      enabled: false,
      selectedObjects: [] as Object3D[],
      visibleEdgeColor: new Color('#000000'),
      hiddenEdgeColor: new Color('#000000'),
      edgeStrength: 0,
    }
    const selectionOutlinePass = {
      enabled: false,
      selectedObjects: [] as Object3D[],
      visibleEdgeColor: new Color('#000000'),
      hiddenEdgeColor: new Color('#000000'),
      edgeStrength: 0,
    }
    const manager = new PostProcessingManager(
      eventBus,
      {
        instance: {
          getPixelRatio: () => 1,
          toneMapping: NoToneMapping,
          toneMappingExposure: 1,
          outputColorSpace: SRGBColorSpace,
        } as WebGLRenderer,
        render: vi.fn(),
      } as never,
      new Scene(),
      new PerspectiveCamera(),
      {
        findById: vi.fn(() => null),
      } as never,
      () => ({
        hoverEnabled: true,
        selectionEnabled: true,
        hoverColor: '#66ccff',
        selectionColor: '#ffaa22',
        hoveredObjectId: null,
        selectedObjectId: null,
      }),
      {
        createComposer: () => ({
          addPass: vi.fn(),
          render: vi.fn(),
          setSize: vi.fn(),
          setPixelRatio: vi.fn(),
          dispose: vi.fn(),
        }),
        createRenderPass: (scene, camera) => ({
          scene,
          camera,
        }),
        createOutlinePass: (() => {
          let callCount = 0

          return () => {
            callCount += 1
            return callCount === 1 ? hoverOutlinePass : selectionOutlinePass
          }
        })(),
        createBloomPass: () => ({
          enabled: false,
          strength: 0.8,
          radius: 0.2,
          threshold: 0.85,
        }),
        createFxaaPass: () => ({
          enabled: false,
          setSize: vi.fn(),
        }),
      }
    )

    manager.init()
    manager.applyOutlineStyle('soft')

    expect(manager.state.outlineStyle).toBe('soft')
    expect(manager.state.outlineScope).toBe('all')
    expect(manager.state.outlineEnabled).toBe(true)
    expect(hoverOutlinePass.edgeStrength).toBe(2.5)
    expect(selectionOutlinePass.edgeStrength).toBe(4)

    manager.applyOutlineStyle('bold')

    expect(manager.state.outlineStyle).toBe('bold')
    expect(hoverOutlinePass.edgeStrength).toBe(6)
    expect(selectionOutlinePass.edgeStrength).toBe(8)
  })

  it('updates stable pass ordering between outline and bloom', () => {
    const eventBus = new EventBus()
    const hoverOutlinePass = {
      enabled: false,
      selectedObjects: [] as Object3D[],
      visibleEdgeColor: new Color('#000000'),
      hiddenEdgeColor: new Color('#000000'),
      edgeStrength: 0,
    }
    const selectionOutlinePass = {
      enabled: false,
      selectedObjects: [] as Object3D[],
      visibleEdgeColor: new Color('#000000'),
      hiddenEdgeColor: new Color('#000000'),
      edgeStrength: 0,
    }
    const bloomPass = {
      enabled: false,
      strength: 0.8,
      radius: 0.2,
      threshold: 0.85,
    }
    const fxaaPass = {
      enabled: false,
      setSize: vi.fn(),
    }
    const renderPass = {
      scene: new Scene(),
      camera: new PerspectiveCamera(),
    }
    const composer = {
      passes: [] as Array<Record<string, unknown>>,
      addPass(pass: Record<string, unknown>) {
        this.passes.push(pass)
      },
      render: vi.fn(),
      setSize: vi.fn(),
      setPixelRatio: vi.fn(),
      dispose: vi.fn(),
    }
    const manager = new PostProcessingManager(
      eventBus,
      {
        instance: {
          getPixelRatio: () => 1,
          toneMapping: NoToneMapping,
          toneMappingExposure: 1,
          outputColorSpace: SRGBColorSpace,
        } as WebGLRenderer,
        render: vi.fn(),
      } as never,
      new Scene(),
      new PerspectiveCamera(),
      {
        findById: vi.fn(() => null),
      } as never,
      () => ({
        hoverEnabled: true,
        selectionEnabled: true,
        hoverColor: '#66ccff',
        selectionColor: '#ffaa22',
        hoveredObjectId: null,
        selectedObjectId: null,
      }),
      {
        createComposer: () => composer,
        createRenderPass: () => renderPass,
        createOutlinePass: (() => {
          let callCount = 0

          return () => {
            callCount += 1
            return callCount === 1 ? hoverOutlinePass : selectionOutlinePass
          }
        })(),
        createBloomPass: () => bloomPass,
        createFxaaPass: () => fxaaPass,
      }
    )

    manager.init()
    manager.applyPreset('cinematic')

    expect(manager.state.passOrder).toBe('bloom-before-outline')
    expect(composer.passes).toEqual([
      renderPass,
      bloomPass,
      hoverOutlinePass,
      selectionOutlinePass,
      fxaaPass,
    ])

    manager.setPassOrder('outline-before-bloom')

    expect(manager.state.passOrder).toBe('outline-before-bloom')
    expect(composer.passes).toEqual([
      renderPass,
      hoverOutlinePass,
      selectionOutlinePass,
      bloomPass,
      fxaaPass,
    ])
  })

  it('supports stable outline scope semantics for hover and selection independently', () => {
    const eventBus = new EventBus()
    const hoveredObject = new Object3D()
    const selectedObject = new Object3D()
    const hoverOutlinePass = {
      enabled: false,
      selectedObjects: [] as Object3D[],
      visibleEdgeColor: new Color('#000000'),
      hiddenEdgeColor: new Color('#000000'),
      edgeStrength: 0,
    }
    const selectionOutlinePass = {
      enabled: false,
      selectedObjects: [] as Object3D[],
      visibleEdgeColor: new Color('#000000'),
      hiddenEdgeColor: new Color('#000000'),
      edgeStrength: 0,
    }
    const manager = new PostProcessingManager(
      eventBus,
      {
        instance: {
          getPixelRatio: () => 1,
          toneMapping: NoToneMapping,
          toneMappingExposure: 1,
          outputColorSpace: SRGBColorSpace,
        } as WebGLRenderer,
        render: vi.fn(),
      } as never,
      new Scene(),
      new PerspectiveCamera(),
      {
        findById: vi.fn((objectId: string) => {
          if (objectId === hoveredObject.uuid) {
            return hoveredObject
          }

          if (objectId === selectedObject.uuid) {
            return selectedObject
          }

          return null
        }),
      } as never,
      () => ({
        hoverEnabled: true,
        selectionEnabled: true,
        hoverColor: '#66ccff',
        selectionColor: '#ffaa22',
        hoveredObjectId: hoveredObject.uuid,
        selectedObjectId: selectedObject.uuid,
      }),
      {
        createComposer: () => ({
          addPass: vi.fn(),
          render: vi.fn(),
          setSize: vi.fn(),
          setPixelRatio: vi.fn(),
          dispose: vi.fn(),
        }),
        createRenderPass: (scene, camera) => ({
          scene,
          camera,
        }),
        createOutlinePass: (() => {
          let callCount = 0

          return () => {
            callCount += 1
            return callCount === 1 ? hoverOutlinePass : selectionOutlinePass
          }
        })(),
        createBloomPass: () => ({
          enabled: false,
          strength: 0.8,
          radius: 0.2,
          threshold: 0.85,
        }),
        createFxaaPass: () => ({
          enabled: false,
          setSize: vi.fn(),
        }),
      }
    )

    manager.init()
    manager.setEnabled(true)
    manager.setOutlineEnabled(true)
    manager.setOutlineScope('selection-only')
    manager.render()

    expect(manager.state.outlineScope).toBe('selection-only')
    expect(hoverOutlinePass.enabled).toBe(false)
    expect(selectionOutlinePass.enabled).toBe(true)
    expect(selectionOutlinePass.selectedObjects).toEqual([selectedObject])

    manager.setOutlineScope('hover-only')
    manager.render()

    expect(manager.state.outlineScope).toBe('hover-only')
    expect(hoverOutlinePass.enabled).toBe(true)
    expect(hoverOutlinePass.selectedObjects).toEqual([hoveredObject])
    expect(selectionOutlinePass.enabled).toBe(false)
  })

  it('degrades to raw renderer while still applying supported output controls on the webgpu backend', () => {
    const diagnosticsManager = createDiagnosticsManager()
    const eventBus = new EventBus(diagnosticsManager)
    const rawRender = vi.fn()
    const createComposer = vi.fn(() => ({
      addPass: vi.fn(),
      render: vi.fn(),
      setSize: vi.fn(),
      setPixelRatio: vi.fn(),
      dispose: vi.fn(),
    }))
    const rendererInstance = {
      getPixelRatio: () => 2,
      toneMapping: NoToneMapping,
      toneMappingExposure: 1,
      outputColorSpace: SRGBColorSpace,
    }
    const manager = new PostProcessingManager(
      eventBus,
      {
        backendKind: 'webgpu',
        nativeInstance: rendererInstance,
        render: rawRender,
      } as never,
      new Scene(),
      new PerspectiveCamera(),
      {
        findById: vi.fn(() => null),
      } as never,
      () => ({
        hoverEnabled: true,
        selectionEnabled: true,
        hoverColor: '#66ccff',
        selectionColor: '#ffaa22',
        hoveredObjectId: null,
        selectedObjectId: null,
      }),
      {
        diagnosticsRecorder: diagnosticsManager,
        createComposer,
        createRenderPass: (scene, camera) => ({
          scene,
          camera,
        }),
        createOutlinePass: () => ({
          enabled: false,
          selectedObjects: [],
          visibleEdgeColor: new Color('#000000'),
          hiddenEdgeColor: new Color('#000000'),
          edgeStrength: 0,
        }),
        createBloomPass: () => ({
          enabled: false,
          strength: 0.8,
          radius: 0.2,
          threshold: 0.85,
        }),
        createFxaaPass: () => ({
          enabled: false,
          setSize: vi.fn(),
        }),
      }
    )

    manager.init()
    eventBus.emit('resize', 1920, 1080)
    manager.setEnabled(true)
    manager.applyOutputStyle('filmic')
    manager.setResolutionStrategy('auto-performance')
    manager.render()

    const degradationSummary = diagnosticsManager.getSnapshot().recentDegradations.find(
      (record) =>
        record.target === 'postprocessing' &&
        record.kind === 'degraded' &&
        record.phase === 'init'
    )
    const runtimeDegradationSummary = diagnosticsManager
      .getSnapshot()
      .recentDegradations.find(
        (record) =>
          record.target === 'postprocessing' &&
          record.phase === 'runtime' &&
          record.context?.action === 'state-update'
      )

    expect(createComposer).not.toHaveBeenCalled()
    expect(manager.state.support).toMatchObject({
      activeBackend: 'webgpu',
      mode: 'degraded',
      reason:
        'PostProcessingManager currently supports only output controls and resolution state on the WebGPU backend; composer-based bloom, outline and FXAA passes remain disabled.',
    })
    expect(manager.state.enabled).toBe(true)
    expect(manager.state.outputStyle).toBe('filmic')
    expect(manager.state.toneMapping).toBe('aces')
    expect(manager.state.toneMappingExposure).toBe(1.1)
    expect(manager.state.outputColorSpace).toBe('srgb')
    expect(manager.state.resolutionStrategy).toBe('auto-performance')
    expect(manager.state.effectiveResolutionScale).toBeCloseTo(0.525)
    expect(rendererInstance.toneMapping).toBe(ACESFilmicToneMapping)
    expect(rendererInstance.toneMappingExposure).toBeCloseTo(1.1)
    expect(rendererInstance.outputColorSpace).toBe(SRGBColorSpace)
    expect(rawRender).toHaveBeenCalledTimes(1)
    expect(degradationSummary).toMatchObject({
      module: 'PostProcessingManager',
      target: 'postprocessing',
      kind: 'degraded',
      backend: 'webgpu',
    })
    expect(runtimeDegradationSummary).toBeUndefined()
  })

  it('records runtime degradation when webgpu semantic presets request composer-only capabilities', () => {
    const diagnosticsManager = createDiagnosticsManager()
    const eventBus = new EventBus(diagnosticsManager)
    const manager = new PostProcessingManager(
      eventBus,
      {
        backendKind: 'webgpu',
        nativeInstance: {
          getPixelRatio: () => 1,
          toneMapping: NoToneMapping,
          toneMappingExposure: 1,
          outputColorSpace: SRGBColorSpace,
        },
        render: vi.fn(),
      } as never,
      new Scene(),
      new PerspectiveCamera(),
      {
        findById: vi.fn(() => null),
      } as never,
      () => ({
        hoverEnabled: true,
        selectionEnabled: true,
        hoverColor: '#66ccff',
        selectionColor: '#ffaa22',
        hoveredObjectId: null,
        selectedObjectId: null,
      }),
      {
        diagnosticsRecorder: diagnosticsManager,
        createComposer: () => ({
          addPass: vi.fn(),
          render: vi.fn(),
          setSize: vi.fn(),
          setPixelRatio: vi.fn(),
          dispose: vi.fn(),
        }),
        createRenderPass: (scene, camera) => ({
          scene,
          camera,
        }),
        createOutlinePass: () => ({
          enabled: false,
          selectedObjects: [],
          visibleEdgeColor: new Color('#000000'),
          hiddenEdgeColor: new Color('#000000'),
          edgeStrength: 0,
        }),
        createBloomPass: () => ({
          enabled: false,
          strength: 0.8,
          radius: 0.2,
          threshold: 0.85,
        }),
        createFxaaPass: () => ({
          enabled: false,
          setSize: vi.fn(),
        }),
      }
    )

    manager.init()
    manager.applyPreset('cinematic')

    const runtimeDegradationSummary = diagnosticsManager
      .getSnapshot()
      .recentDegradations.find(
        (record) =>
          record.target === 'postprocessing' &&
          record.kind === 'degraded' &&
          record.phase === 'runtime' &&
          record.context?.action === 'semantic-base-update'
      )

    expect(manager.state.support).toMatchObject({
      activeBackend: 'webgpu',
      mode: 'degraded',
    })
    expect(manager.state.enabled).toBe(true)
    expect(manager.state.outputStyle).toBe('filmic')
    expect(manager.state.bloomStyle).toBeNull()
    expect(manager.state.outlineStyle).toBeNull()
    expect(manager.state.antiAliasingStyle).toBeNull()
    expect(manager.state.outlineEnabled).toBe(false)
    expect(manager.state.bloomEnabled).toBe(false)
    expect(manager.state.fxaaEnabled).toBe(false)
    expect(runtimeDegradationSummary).toMatchObject({
      module: 'PostProcessingManager',
      target: 'postprocessing',
      kind: 'degraded',
      phase: 'runtime',
      context: expect.objectContaining({
        action: 'semantic-base-update',
        limitedFields: expect.arrayContaining([
          'bloomStyle',
          'outlineStyle',
          'antiAliasingStyle',
          'outlineEnabled',
          'bloomEnabled',
          'fxaaEnabled',
        ]),
      }),
    })
  })

  it('keeps composer-only ordering and outline scope neutralized on the webgpu degraded path', () => {
    const diagnosticsManager = createDiagnosticsManager()
    const eventBus = new EventBus(diagnosticsManager)
    const manager = new PostProcessingManager(
      eventBus,
      {
        backendKind: 'webgpu',
        nativeInstance: {
          getPixelRatio: () => 1,
          toneMapping: NoToneMapping,
          toneMappingExposure: 1,
          outputColorSpace: SRGBColorSpace,
        },
        render: vi.fn(),
      } as never,
      new Scene(),
      new PerspectiveCamera(),
      {
        findById: vi.fn(() => null),
      } as never,
      () => ({
        hoverEnabled: true,
        selectionEnabled: true,
        hoverColor: '#66ccff',
        selectionColor: '#ffaa22',
        hoveredObjectId: null,
        selectedObjectId: null,
      }),
      {
        diagnosticsRecorder: diagnosticsManager,
        createComposer: () => ({
          addPass: vi.fn(),
          render: vi.fn(),
          setSize: vi.fn(),
          setPixelRatio: vi.fn(),
          dispose: vi.fn(),
        }),
        createRenderPass: (scene, camera) => ({
          scene,
          camera,
        }),
        createOutlinePass: () => ({
          enabled: false,
          selectedObjects: [],
          visibleEdgeColor: new Color('#000000'),
          hiddenEdgeColor: new Color('#000000'),
          edgeStrength: 0,
        }),
        createBloomPass: () => ({
          enabled: false,
          strength: 0.8,
          radius: 0.2,
          threshold: 0.85,
        }),
        createFxaaPass: () => ({
          enabled: false,
          setSize: vi.fn(),
        }),
      }
    )

    manager.init()
    manager.setEnabled(true)
    manager.setPassOrder('bloom-before-outline')
    manager.setOutlineScope('selection-only')

    const runtimeDegradations = diagnosticsManager
      .getSnapshot()
      .recentDegradations.filter(
        (record) => record.target === 'postprocessing' && record.phase === 'runtime'
      )

    expect(manager.state).toMatchObject({
      support: {
        activeBackend: 'webgpu',
        mode: 'degraded',
      },
      enabled: true,
      passOrder: 'outline-before-bloom',
      outlineScope: 'all',
      outlineEnabled: false,
      bloomEnabled: false,
      fxaaEnabled: false,
    })
    expect(runtimeDegradations).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          module: 'PostProcessingManager',
          target: 'postprocessing',
          kind: 'degraded',
          phase: 'runtime',
          context: expect.objectContaining({
            action: 'state-update',
            limitedFields: ['passOrder'],
          }),
        }),
        expect.objectContaining({
          module: 'PostProcessingManager',
          target: 'postprocessing',
          kind: 'degraded',
          phase: 'runtime',
          context: expect.objectContaining({
            action: 'state-update',
            limitedFields: ['outlineScope'],
          }),
        }),
      ])
    )
  })

  it('keeps post-processing neutral while the renderer backend is still unresolved', () => {
    const diagnosticsManager = createDiagnosticsManager()
    const eventBus = new EventBus(diagnosticsManager)
    const rawRender = vi.fn()
    const createComposer = vi.fn(() => ({
      addPass: vi.fn(),
      render: vi.fn(),
      setSize: vi.fn(),
      setPixelRatio: vi.fn(),
      dispose: vi.fn(),
    }))
    const manager = new PostProcessingManager(
      eventBus,
      {
        render: rawRender,
      } as never,
      new Scene(),
      new PerspectiveCamera(),
      {
        findById: vi.fn(() => null),
      } as never,
      () => ({
        hoverEnabled: true,
        selectionEnabled: true,
        hoverColor: '#66ccff',
        selectionColor: '#ffaa22',
        hoveredObjectId: null,
        selectedObjectId: null,
      }),
      {
        diagnosticsRecorder: diagnosticsManager,
        createComposer,
        createRenderPass: (scene, camera) => ({
          scene,
          camera,
        }),
        createOutlinePass: () => ({
          enabled: false,
          selectedObjects: [],
          visibleEdgeColor: new Color('#000000'),
          hiddenEdgeColor: new Color('#000000'),
          edgeStrength: 0,
        }),
        createBloomPass: () => ({
          enabled: false,
          strength: 0.8,
          radius: 0.2,
          threshold: 0.85,
        }),
        createFxaaPass: () => ({
          enabled: false,
          setSize: vi.fn(),
        }),
      }
    )

    manager.init()
    manager.applyPreset('cinematic')
    manager.render()

    const degradationSummary = diagnosticsManager.getSnapshot().recentDegradations.find(
      (record) =>
        record.target === 'postprocessing' &&
        record.kind === 'unsupported' &&
        record.phase === 'init'
    )
    const runtimeDegradationSummary = diagnosticsManager
      .getSnapshot()
      .recentDegradations.find(
        (record) =>
          record.target === 'postprocessing' &&
          record.kind === 'unsupported' &&
          record.phase === 'runtime' &&
          record.context?.action === 'semantic-base-update'
      )

    expect(createComposer).not.toHaveBeenCalled()
    expect(manager.state).toMatchObject({
      enabled: false,
      support: {
        activeBackend: 'unknown',
        mode: 'unsupported',
        reason:
          'PostProcessingManager is running before a renderer backend is fully resolved, so it falls back to the raw renderer.',
      },
      preset: null,
      viewMode: null,
      visualStyle: null,
      qualityProfile: null,
      passOrder: 'outline-before-bloom',
      resolutionStrategy: 'manual',
      resolutionScale: 1,
      effectiveResolutionScale: 1,
      bloomStyle: null,
      outlineStyle: null,
      outlineScope: 'all',
      outputStyle: null,
      antiAliasingStyle: null,
      toneMapping: 'none',
      toneMappingExposure: 1,
      outputColorSpace: 'srgb',
      outlineEnabled: false,
      bloomEnabled: false,
      fxaaEnabled: false,
      semanticBase: {
        kind: 'manual',
        label: null,
      },
      overrideKeys: [],
    })
    expect(rawRender).toHaveBeenCalledTimes(1)
    expect(degradationSummary).toMatchObject({
      module: 'PostProcessingManager',
      target: 'postprocessing',
      kind: 'unsupported',
      backend: 'unknown',
    })
    expect(runtimeDegradationSummary).toMatchObject({
      module: 'PostProcessingManager',
      target: 'postprocessing',
      kind: 'unsupported',
      phase: 'runtime',
      context: expect.objectContaining({
        action: 'semantic-base-update',
        limitedFields: expect.arrayContaining([
          'enabled',
          'visualStyle',
          'qualityProfile',
          'resolutionStrategy',
          'outputStyle',
          'toneMapping',
          'toneMappingExposure',
        ]),
      }),
    })
  })

  it('keeps post-processing disabled when the feature switch is off', () => {
    const diagnosticsManager = createDiagnosticsManager()
    const eventBus = new EventBus(diagnosticsManager)
    const rawRender = vi.fn()
    const createComposer = vi.fn(() => ({
      addPass: vi.fn(),
      render: vi.fn(),
      setSize: vi.fn(),
      setPixelRatio: vi.fn(),
      dispose: vi.fn(),
    }))
    const rendererInstance = {
      getPixelRatio: () => 1,
      toneMapping: NoToneMapping,
      toneMappingExposure: 1,
      outputColorSpace: SRGBColorSpace,
    } as WebGLRenderer
    const manager = new PostProcessingManager(
      eventBus,
      {
        instance: rendererInstance,
        render: rawRender,
      } as never,
      new Scene(),
      new PerspectiveCamera(),
      {
        findById: vi.fn(() => null),
      } as never,
      () => ({
        hoverEnabled: true,
        selectionEnabled: true,
        hoverColor: '#66ccff',
        selectionColor: '#ffaa22',
        hoveredObjectId: null,
        selectedObjectId: null,
      }),
      {
        featureEnabled: false,
        diagnosticsRecorder: diagnosticsManager,
        createComposer,
        createRenderPass: (scene, camera) => ({
          scene,
          camera,
        }),
        createOutlinePass: () => ({
          enabled: false,
          selectedObjects: [],
          visibleEdgeColor: new Color('#000000'),
          hiddenEdgeColor: new Color('#000000'),
          edgeStrength: 0,
        }),
        createBloomPass: () => ({
          enabled: false,
          strength: 0.8,
          radius: 0.2,
          threshold: 0.85,
        }),
        createFxaaPass: () => ({
          enabled: false,
          setSize: vi.fn(),
        }),
      }
    )
    manager.init()
    manager.applyPreset('cinematic')
    manager.setEnabled(true)
    manager.setBloomEnabled(true)
    manager.render()
    const degradationSummary = diagnosticsManager.getSnapshot().recentDegradations.find(
      (record) => record.target === 'postprocessing' && record.kind === 'feature-disabled'
    )
    const runtimeDegradationSummary = diagnosticsManager
      .getSnapshot()
      .recentDegradations.find(
        (record) =>
          record.target === 'postprocessing' &&
          record.kind === 'feature-disabled' &&
          record.phase === 'runtime' &&
          record.context?.action === 'semantic-base-update'
      )
    expect(createComposer).not.toHaveBeenCalled()
    expect(manager.state).toMatchObject({
      enabled: false,
      preset: null,
      support: {
        activeBackend: 'webgl',
        mode: 'unsupported',
        reason: 'PostProcessingManager is disabled by config.features.postprocessing.enabled.',
      },
    })
    expect(rendererInstance.toneMapping).toBe(NoToneMapping)
    expect(rendererInstance.toneMappingExposure).toBe(1)
    expect(rendererInstance.outputColorSpace).toBe(SRGBColorSpace)
    expect(rawRender).toHaveBeenCalledTimes(1)
    expect(degradationSummary).toMatchObject({
      module: 'PostProcessingManager',
      target: 'postprocessing',
      kind: 'feature-disabled',
      backend: 'webgl',
    })
    expect(runtimeDegradationSummary).toMatchObject({
      module: 'PostProcessingManager',
      target: 'postprocessing',
      kind: 'feature-disabled',
      phase: 'runtime',
      context: expect.objectContaining({
        action: 'semantic-base-update',
      }),
    })
  })
})
