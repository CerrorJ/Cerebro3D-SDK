import { Object3D, Scene } from 'three'
import { describe, expect, it, vi } from 'vitest'
import { TypedEventBus } from '../src/events/TypedEventBus'
import { GizmoManager } from '../src/gizmo/GizmoManager'
import type { EngineEventMap } from '../src/events/event-map'
import type { SelectionSnapshot } from '../src/interaction/types'

function createSelection(object: Object3D): SelectionSnapshot {
  return {
    objectId: object.uuid,
    name: object.name,
    type: object.type,
    point: [0, 0, 0],
    distance: 1,
    clientX: 100,
    clientY: 120,
  }
}

describe('GizmoManager', () => {
  it('auto-attaches to selection when enabled and manages orbit controls during drag', () => {
    const eventBus = new TypedEventBus<EngineEventMap>()
    const scene = {
      add: vi.fn(),
      remove: vi.fn(),
    } as unknown as Scene
    const object = new Object3D()
    object.name = 'robot'
    const helper = new Object3D()

    let currentSelection: SelectionSnapshot | null = createSelection(object)
    let draggingChangedListener: ((event: { value: boolean }) => void) | null = null
    let attachedObject: Object3D | null = null

    const orbitControls = { enabled: true }
    const manager = new GizmoManager(
      eventBus as never,
      {} as never,
      { domElement: {} as HTMLCanvasElement } as never,
      {
        isReady: true,
        orbitControls,
      } as never,
      {
        findById: vi.fn((objectId: string) => (objectId === object.uuid ? object : null)),
        findByName: vi.fn((name: string) => (name === object.name ? object : null)),
      } as never,
      scene,
      () => currentSelection,
      {
        createControls: () => ({
          enabled: false,
          visible: false,
          object: undefined,
          getHelper: () => helper,
          attach: (nextObject: Object3D) => {
            attachedObject = nextObject
          },
          detach: () => {
            attachedObject = null
          },
          setMode: vi.fn(),
          setSpace: vi.fn(),
          addEventListener: (_type, listener) => {
            draggingChangedListener = listener
          },
          removeEventListener: vi.fn(),
          dispose: vi.fn(),
        }),
      }
    )

    manager.init()
    expect(scene.add).toHaveBeenCalledWith(helper)
    manager.setEnabled(true)

    expect(attachedObject).toBe(object)
    expect(manager.state).toMatchObject({
      enabled: true,
      attachedObjectId: object.uuid,
      attachedObjectName: 'robot',
      dragging: false,
    })

    if (!draggingChangedListener) {
      throw new Error('draggingChangedListener was not registered')
    }

    const emitDraggingChanged = draggingChangedListener as (event: { value: boolean }) => void

    emitDraggingChanged({ value: true })
    expect(orbitControls.enabled).toBe(false)
    expect(manager.state.dragging).toBe(true)

    emitDraggingChanged({ value: false })
    expect(orbitControls.enabled).toBe(true)
    expect(manager.state.dragging).toBe(false)

    currentSelection = null
    eventBus.emit('selectionChanged', null)
    expect(attachedObject).toBeNull()
    expect(manager.state.attachedObjectId).toBeNull()
  })

  it('supports mode, space, manual attachment, detach, and dispose cleanup', () => {
    const eventBus = new TypedEventBus<EngineEventMap>()
    const scene = {
      add: vi.fn(),
      remove: vi.fn(),
    } as unknown as Scene
    const object = new Object3D()
    object.name = 'robot'
    const helper = new Object3D()

    const setMode = vi.fn()
    const setSpace = vi.fn()
    const detach = vi.fn()
    const removeEventListener = vi.fn()
    const dispose = vi.fn()
    const manager = new GizmoManager(
      eventBus as never,
      {} as never,
      { domElement: {} as HTMLCanvasElement } as never,
      {
        isReady: false,
      } as never,
      {
        findById: vi.fn(() => null),
        findByName: vi.fn((name: string) => (name === object.name ? object : null)),
      } as never,
      scene,
      () => null,
      {
        createControls: () => ({
          enabled: false,
          visible: false,
          object: undefined,
          getHelper: () => helper,
          attach: vi.fn(),
          detach,
          setMode,
          setSpace,
          addEventListener: vi.fn(),
          removeEventListener,
          dispose,
        }),
      }
    )

    manager.init()
    expect(scene.add).toHaveBeenCalledWith(helper)
    manager.setMode('scale')
    manager.setSpace('local')
    expect(manager.attachByName('robot')).toBe(false)

    manager.setEnabled(true)
    expect(manager.attachByName('robot')).toBe(true)
    expect(manager.state.mode).toBe('scale')
    expect(manager.state.space).toBe('local')
    expect(setMode).toHaveBeenCalledWith('scale')
    expect(setSpace).toHaveBeenCalledWith('local')

    manager.detach()
    expect(detach).toHaveBeenCalled()
    expect(manager.state.attachedObjectId).toBeNull()

    manager.dispose()
    expect(scene.remove).toHaveBeenCalledWith(helper)
    expect(removeEventListener).toHaveBeenCalled()
    expect(dispose).toHaveBeenCalled()
  })

  it('marks transform-controls helper as non-interactive and refuses to attach helper selections', () => {
    const eventBus = new TypedEventBus<EngineEventMap>()
    const scene = {
      add: vi.fn(),
      remove: vi.fn(),
    } as unknown as Scene
    const helper = new Object3D()
    const helperChild = new Object3D()
    helperChild.name = 'gizmo-axis'
    helper.add(helperChild)

    let attachedObject: Object3D | null = null
    const manager = new GizmoManager(
      eventBus as never,
      {} as never,
      { domElement: {} as HTMLCanvasElement } as never,
      {
        isReady: false,
      } as never,
      {
        findById: vi.fn((objectId: string) => (objectId === helperChild.uuid ? helperChild : null)),
        findByName: vi.fn((name: string) => (name === helperChild.name ? helperChild : null)),
      } as never,
      scene,
      () => createSelection(helperChild),
      {
        createControls: () => ({
          enabled: false,
          visible: false,
          object: undefined,
          getHelper: () => helper,
          attach: (nextObject: Object3D) => {
            attachedObject = nextObject
          },
          detach: () => {
            attachedObject = null
          },
          setMode: vi.fn(),
          setSpace: vi.fn(),
          addEventListener: vi.fn(),
          removeEventListener: vi.fn(),
          dispose: vi.fn(),
        }),
      }
    )

    manager.init()
    manager.setEnabled(true)

    expect(helper.userData.c3dIgnoreInteraction).toBe(true)
    expect(helperChild.userData.c3dIgnoreInteraction).toBe(true)
    expect(manager.state.attachedObjectId).toBeNull()
    expect(attachedObject).toBeNull()
    expect(manager.attachByName('gizmo-axis')).toBe(false)
  })
})
