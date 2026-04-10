import { Object3D } from 'three'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ConfigManager } from '../src/config/ConfigManager'
import { EngineContext } from '../src/core/EngineContext'
import { DiagnosticsManager } from '../src/diagnostics/DiagnosticsManager'
import { Logger } from '../src/diagnostics/Logger'
import { EventBus } from '../src/events/EventBus'
import { InteractionManager } from '../src/interaction/InteractionManager'

function createDomElementStub() {
  const listeners = new Map<string, EventListener>()

  return {
    listeners,
    addEventListener: vi.fn((event: string, listener: EventListener) => {
      listeners.set(event, listener)
    }),
    removeEventListener: vi.fn((event: string) => {
      listeners.delete(event)
    }),
    getBoundingClientRect: vi.fn(() => ({
      left: 0,
      top: 0,
      width: 800,
      height: 600,
    })),
  }
}

describe('InteractionManager', () => {
  beforeEach(() => {
    vi.spyOn(console, 'log').mockImplementation(() => undefined)
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('emits hover, click, and double-click events through the typed event bus', () => {
    const diagnosticsManager = new DiagnosticsManager(new Logger('debug'), {
      enabled: true,
      maxStoredErrors: 10,
      maxStoredEvents: 10,
      sdkVersion: 'test-sdk',
    })
    const eventBus = new EventBus(diagnosticsManager)
    const context = new EngineContext(
      { innerHTML: '' } as HTMLElement,
      new ConfigManager(),
      eventBus,
      diagnosticsManager
    )
    const domElement = createDomElementStub()
    const manager = new InteractionManager(
      context,
      {
        activeCamera: {} as never,
      } as never,
      {
        domElement,
      } as never,
      {
        traverse: vi.fn(),
      } as never
    )
    const hoverPayloads: unknown[] = []
    const clickPayloads: unknown[] = []
    const doubleClickPayloads: unknown[] = []
    const hit = {
      objectId: 'mesh-1',
      name: 'robot',
      type: 'Mesh',
      point: [1, 2, 3],
      distance: 4,
      clientX: 300,
      clientY: 240,
    }

    ;(manager as unknown as {
      pickAtClientPosition: (clientX: number, clientY: number) => unknown
    }).pickAtClientPosition = vi
      .fn()
      .mockReturnValueOnce(hit)
      .mockReturnValueOnce(hit)
      .mockReturnValueOnce(hit)
      .mockReturnValueOnce(null)

    eventBus.on('objectHovered', (payload) => {
      hoverPayloads.push(payload)
    })
    eventBus.on('objectClicked', (payload) => {
      clickPayloads.push(payload)
    })
    eventBus.on('objectDoubleClicked', (payload) => {
      doubleClickPayloads.push(payload)
    })

    manager.init()
    domElement.listeners.get('pointermove')?.({
      clientX: 300,
      clientY: 240,
    } as PointerEvent)
    domElement.listeners.get('pointermove')?.({
      clientX: 300,
      clientY: 240,
    } as PointerEvent)
    domElement.listeners.get('click')?.({
      clientX: 300,
      clientY: 240,
    } as MouseEvent)
    domElement.listeners.get('dblclick')?.({
      clientX: 300,
      clientY: 240,
    } as MouseEvent)

    expect(hoverPayloads).toEqual([hit])
    expect(clickPayloads).toEqual([hit])
    expect(doubleClickPayloads).toEqual([null])
  })

  it('clears hover state and unregisters DOM listeners on dispose', () => {
    const diagnosticsManager = new DiagnosticsManager(new Logger('debug'), {
      enabled: true,
      maxStoredErrors: 10,
      maxStoredEvents: 10,
      sdkVersion: 'test-sdk',
    })
    const eventBus = new EventBus(diagnosticsManager)
    const context = new EngineContext(
      { innerHTML: '' } as HTMLElement,
      new ConfigManager(),
      eventBus,
      diagnosticsManager
    )
    const domElement = createDomElementStub()
    const manager = new InteractionManager(
      context,
      {
        activeCamera: {} as never,
      } as never,
      {
        domElement,
      } as never,
      {
        traverse: vi.fn(),
      } as never
    )
    const hoverPayloads: unknown[] = []
    const hit = {
      objectId: 'mesh-1',
      name: 'robot',
      type: 'Mesh',
      point: [1, 2, 3],
      distance: 4,
      clientX: 300,
      clientY: 240,
    }

    ;(manager as unknown as {
      pickAtClientPosition: (clientX: number, clientY: number) => unknown
    }).pickAtClientPosition = vi.fn().mockReturnValue(hit)

    eventBus.on('objectHovered', (payload) => {
      hoverPayloads.push(payload)
    })

    manager.init()
    domElement.listeners.get('pointermove')?.({
      clientX: 300,
      clientY: 240,
    } as PointerEvent)
    manager.dispose()

    expect(domElement.addEventListener).toHaveBeenCalledTimes(4)
    expect(domElement.removeEventListener).toHaveBeenCalledTimes(4)
    expect(hoverPayloads).toEqual([hit, null])
    expect(domElement.listeners.size).toBe(0)
  })

  it('clears hover state when the pointer leaves the canvas', () => {
    const diagnosticsManager = new DiagnosticsManager(new Logger('debug'), {
      enabled: true,
      maxStoredErrors: 10,
      maxStoredEvents: 10,
      sdkVersion: 'test-sdk',
    })
    const eventBus = new EventBus(diagnosticsManager)
    const context = new EngineContext(
      { innerHTML: '' } as HTMLElement,
      new ConfigManager(),
      eventBus,
      diagnosticsManager
    )
    const domElement = createDomElementStub()
    const manager = new InteractionManager(
      context,
      {
        activeCamera: {} as never,
      } as never,
      {
        domElement,
      } as never,
      {
        traverse: vi.fn(),
      } as never
    )
    const hoverPayloads: unknown[] = []
    const hit = {
      objectId: 'mesh-1',
      name: 'robot',
      type: 'Mesh',
      point: [1, 2, 3],
      distance: 4,
      clientX: 300,
      clientY: 240,
    }

    ;(manager as unknown as {
      pickAtClientPosition: (clientX: number, clientY: number) => unknown
    }).pickAtClientPosition = vi.fn().mockReturnValue(hit)

    eventBus.on('objectHovered', (payload) => {
      hoverPayloads.push(payload)
    })

    manager.init()
    domElement.listeners.get('pointermove')?.({
      clientX: 300,
      clientY: 240,
    } as PointerEvent)
    domElement.listeners.get('pointerleave')?.({} as PointerEvent)

    expect(hoverPayloads).toEqual([hit, null])
  })

  it('filters helper descendants and resolves hits to the nearest stable interactive target', () => {
    const diagnosticsManager = new DiagnosticsManager(new Logger('debug'), {
      enabled: true,
      maxStoredErrors: 10,
      maxStoredEvents: 10,
      sdkVersion: 'test-sdk',
    })
    const eventBus = new EventBus(diagnosticsManager)
    const context = new EngineContext(
      { innerHTML: '' } as HTMLElement,
      new ConfigManager(),
      eventBus,
      diagnosticsManager
    )
    const domElement = createDomElementStub()
    const manager = new InteractionManager(
      context,
      {
        activeCamera: {} as never,
      } as never,
      {
        domElement,
      } as never,
      {
        traverse: vi.fn(),
      } as never
    )
    const sceneRoot = new Object3D() as Object3D & { type: string }
    sceneRoot.type = 'Scene'
    const modelRoot = new Object3D() as Object3D & { type: string }
    modelRoot.name = 'robot-root'
    modelRoot.type = 'Group'
    sceneRoot.add(modelRoot)
    const mesh = new Object3D() as Object3D & { type: string }
    mesh.type = 'Mesh'
    modelRoot.add(mesh)
    const helper = new Object3D() as Object3D & { type: string }
    helper.type = 'AxesHelper'
    sceneRoot.add(helper)
    const helperChild = new Object3D() as Object3D & { type: string }
    helperChild.type = 'LineSegments'
    helper.add(helperChild)

    const pickableMesh = (manager as unknown as {
      isPickableObject: (object: Object3D) => boolean
    }).isPickableObject(mesh)
    const pickableHelperChild = (manager as unknown as {
      isPickableObject: (object: Object3D) => boolean
    }).isPickableObject(helperChild)
    const hitSnapshot = (manager as unknown as {
      toInteractionHitSnapshot: (
        hit: {
          object: Object3D
          point: { x: number; y: number; z: number }
          distance: number
        },
        clientX: number,
        clientY: number
      ) => unknown
    }).toInteractionHitSnapshot(
      {
        object: mesh,
        point: { x: 1, y: 2, z: 3 },
        distance: 4,
      },
      100,
      120
    )

    expect(pickableMesh).toBe(true)
    expect(pickableHelperChild).toBe(false)
    expect(hitSnapshot).toMatchObject({
      objectId: modelRoot.uuid,
      name: 'robot-root',
      type: 'Group',
      point: [1, 2, 3],
      distance: 4,
      clientX: 100,
      clientY: 120,
    })
  })

  it('reuses cached pickable objects until the scene graph changes', () => {
    const diagnosticsManager = new DiagnosticsManager(new Logger('debug'), {
      enabled: true,
      maxStoredErrors: 10,
      maxStoredEvents: 10,
      sdkVersion: 'test-sdk',
    })
    const eventBus = new EventBus(diagnosticsManager)
    const context = new EngineContext(
      { innerHTML: '' } as HTMLElement,
      new ConfigManager(),
      eventBus,
      diagnosticsManager
    )
    const domElement = createDomElementStub()
    const sceneRoot = new Object3D() as Object3D & {
      type: string
      raycast?: () => void
    }
    sceneRoot.type = 'Scene'
    const mesh = new Object3D() as Object3D & {
      type: string
      raycast: () => void
    }
    mesh.type = 'Mesh'
    mesh.raycast = vi.fn()
    sceneRoot.add(mesh)
    const traverse = vi.fn((callback: (object: Object3D) => void) => {
      callback(sceneRoot)
      callback(mesh)
    })
    const manager = new InteractionManager(
      context,
      {
        activeCamera: {} as never,
      } as never,
      {
        domElement,
      } as never,
      {
        traverse,
        findById: vi.fn(() => null),
      } as never
    )

    manager.init()

    const collectPickableObjects = (manager as unknown as {
      collectPickableObjects: () => Object3D[]
    }).collectPickableObjects.bind(manager)

    expect(collectPickableObjects()).toEqual([mesh])
    expect(collectPickableObjects()).toEqual([mesh])
    expect(traverse).toHaveBeenCalledTimes(1)

    eventBus.emit('sceneGraphChanged')

    expect(collectPickableObjects()).toEqual([mesh])
    expect(traverse).toHaveBeenCalledTimes(2)
  })
})
