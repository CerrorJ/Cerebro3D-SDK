import { Color, Object3D, PerspectiveCamera, Scene, WebGLRenderer } from 'three'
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
    const manager = new PostProcessingManager(
      eventBus,
      {
        instance: {
          getPixelRatio: () => 2,
        } as WebGLRenderer,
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
        createComposer: () => ({
          addPass: vi.fn(),
          render: composerRender,
          setSize: composerSetSize,
          setPixelRatio: composerSetPixelRatio,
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
        createBloomPass: () => bloomPass,
        createFxaaPass: () => fxaaPass,
      }
    )

    manager.init()
    manager.render()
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
})
