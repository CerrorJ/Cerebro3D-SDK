import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ConfigManager } from '../src/config/ConfigManager'
import { EngineContext } from '../src/core/EngineContext'
import { DiagnosticsManager } from '../src/diagnostics/DiagnosticsManager'
import { Logger } from '../src/diagnostics/Logger'
import { EventBus } from '../src/events/EventBus'
import { SelectionManager } from '../src/interaction/SelectionManager'

describe('SelectionManager', () => {
  beforeEach(() => {
    vi.spyOn(console, 'log').mockImplementation(() => undefined)
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('tracks current selection from objectClicked events and emits selectionChanged', () => {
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
    const manager = new SelectionManager(context)
    const selectionChanges: unknown[] = []
    const payload = {
      objectId: 'mesh-1',
      name: 'robot',
      type: 'Mesh',
      point: [1, 2, 3] as [number, number, number],
      distance: 4,
      clientX: 200,
      clientY: 240,
    }

    eventBus.on('selectionChanged', (selection) => {
      selectionChanges.push(selection)
    })

    manager.init()
    eventBus.emit('objectClicked', payload)

    expect(manager.current).toEqual(payload)
    expect(selectionChanges).toEqual([payload])
  })

  it('supports clear and emits null when selection is reset', () => {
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
    const manager = new SelectionManager(context)
    const selectionChanges: unknown[] = []
    const payload = {
      objectId: 'mesh-1',
      name: 'robot',
      type: 'Mesh',
      point: [1, 2, 3] as [number, number, number],
      distance: 4,
      clientX: 200,
      clientY: 240,
    }

    eventBus.on('selectionChanged', (selection) => {
      selectionChanges.push(selection)
    })

    manager.init()
    eventBus.emit('objectClicked', payload)
    manager.clear()

    expect(manager.current).toBeNull()
    expect(selectionChanges).toEqual([payload, null])
  })

  it('supports programmatic selection with the same stable snapshot contract', () => {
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
    const manager = new SelectionManager(context)
    const selectionChanges: unknown[] = []
    const payload = {
      objectId: 'mesh-1',
      name: 'robot',
      type: 'Mesh',
      point: [1, 2, 3] as [number, number, number],
      distance: 0,
      clientX: 0,
      clientY: 0,
    }

    eventBus.on('selectionChanged', (selection) => {
      selectionChanges.push(selection)
    })

    manager.select(payload)
    manager.select({
      ...payload,
      point: [9, 9, 9] as [number, number, number],
    })

    expect(manager.current).toEqual(payload)
    expect(selectionChanges).toEqual([payload])
  })

  it('does not emit redundant selectionChanged events when the same object stays selected', () => {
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
    const manager = new SelectionManager(context)
    const selectionChanges: unknown[] = []
    const payload = {
      objectId: 'mesh-1',
      name: 'robot',
      type: 'Mesh',
      point: [1, 2, 3] as [number, number, number],
      distance: 4,
      clientX: 200,
      clientY: 240,
    }

    eventBus.on('selectionChanged', (selection) => {
      selectionChanges.push(selection)
    })

    manager.init()
    eventBus.emit('objectClicked', payload)
    eventBus.emit('objectClicked', {
      ...payload,
      point: [9, 9, 9] as [number, number, number],
      clientX: 500,
      clientY: 600,
    })
    eventBus.emit('objectClicked', null)
    eventBus.emit('objectClicked', null)

    expect(selectionChanges).toEqual([payload, null])
    expect(manager.current).toBeNull()
  })
})
