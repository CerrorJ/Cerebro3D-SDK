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
import { EventBus } from '../src/events/EventBus'
import { PostProcessingManager } from '../src/postprocessing/PostProcessingManager'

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
    expect(manager.state.visualStyle).toBeNull()
    expect(manager.state.qualityProfile).toBe('balanced')
    expect(manager.state.passOrder).toBe('outline-before-bloom')
    expect(manager.state.resolutionStrategy).toBe('auto-balanced')
    expect(manager.state.resolutionScale).toBe(1)
    expect(manager.state.effectiveResolutionScale).toBe(1)
    expect(manager.state.bloomStyle).toBeNull()
    expect(manager.state.outlineStyle).toBe('balanced')
    expect(manager.state.outputStyle).toBe('vivid')
    expect(manager.state.antiAliasingStyle).toBeNull()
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
      visualStyle: 'cinematic',
      qualityProfile: 'quality',
      passOrder: 'bloom-before-outline',
      resolutionStrategy: 'auto-quality',
      resolutionScale: 1.25,
      effectiveResolutionScale: 1.25,
      bloomStyle: 'dramatic',
      outlineStyle: 'bold',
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
      visualStyle: null,
      qualityProfile: null,
      resolutionStrategy: 'manual',
      resolutionScale: 1.4,
      effectiveResolutionScale: 1.4,
      bloomStyle: null,
      outlineStyle: null,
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
      passOrder: 'outline-before-bloom',
      bloomStyle: null,
      outlineStyle: 'balanced',
      outputStyle: 'neutral',
      antiAliasingStyle: 'balanced',
      outlineEnabled: true,
      bloomEnabled: false,
      fxaaEnabled: true,
      toneMapping: 'none',
    })

    manager.applyBloomStyle('dramatic')

    expect(manager.state.visualStyle).toBeNull()
    expect(manager.state.bloomStyle).toBe('dramatic')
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
})
