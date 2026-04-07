import { BoxGeometry, Mesh, MeshStandardMaterial } from 'three'
import { describe, expect, it } from 'vitest'
import { ConfigManager } from '../src/config/ConfigManager'
import { EngineContext } from '../src/core/EngineContext'
import { DiagnosticsManager } from '../src/diagnostics/DiagnosticsManager'
import { Logger } from '../src/diagnostics/Logger'
import { EventBus } from '../src/events/EventBus'
import { HighlightManager } from '../src/highlight/HighlightManager'
import { MaterialManager } from '../src/materials/MaterialManager'
import { ObjectManager } from '../src/scene/ObjectManager'
import { SceneManager } from '../src/scene/SceneManager'

function createHarness() {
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
  const sceneManager = new SceneManager()
  const objectManager = new ObjectManager(sceneManager)
  const materialManager = new MaterialManager(objectManager)
  const highlightManager = new HighlightManager(context, materialManager)

  return {
    context,
    objectManager,
    materialManager,
    highlightManager,
  }
}

describe('HighlightManager', () => {
  it('applies hover and selection highlights through dedicated material scopes', () => {
    const { context, objectManager, highlightManager } = createHarness()
    const mesh = new Mesh(
      new BoxGeometry(),
      new MeshStandardMaterial({
        color: '#223344',
      })
    )
    mesh.name = 'robot'

    objectManager.add(mesh)
    highlightManager.init()

    context.eventBus.emit('objectHovered', {
      objectId: mesh.uuid,
      name: 'robot',
      type: 'Mesh',
      point: [0, 0, 0],
      distance: 1,
      clientX: 10,
      clientY: 20,
    })

    expect((mesh.material as MeshStandardMaterial).color.getHexString()).toBe('7fd0ff')
    expect(highlightManager.state).toMatchObject({
      hoveredObjectId: mesh.uuid,
      hoverEnabled: true,
    })

    context.eventBus.emit('selectionChanged', {
      objectId: mesh.uuid,
      name: 'robot',
      type: 'Mesh',
      point: [0, 0, 0],
      distance: 1,
      clientX: 10,
      clientY: 20,
    })

    expect((mesh.material as MeshStandardMaterial).color.getHexString()).toBe('ffb84d')
    expect(highlightManager.state).toMatchObject({
      selectedObjectId: mesh.uuid,
      selectionEnabled: true,
    })

    highlightManager.dispose()
    objectManager.disposeObject(mesh)
  })

  it('clears transient highlight layers while preserving manual material overrides', () => {
    const { context, objectManager, materialManager, highlightManager } = createHarness()
    const mesh = new Mesh(
      new BoxGeometry(),
      new MeshStandardMaterial({
        color: '#223344',
      })
    )
    mesh.name = 'robot'

    objectManager.add(mesh)
    highlightManager.init()
    materialManager.applyColorByName('robot', '#335577')

    context.eventBus.emit('objectHovered', {
      objectId: mesh.uuid,
      name: 'robot',
      type: 'Mesh',
      point: [0, 0, 0],
      distance: 1,
      clientX: 10,
      clientY: 20,
    })

    expect((mesh.material as MeshStandardMaterial).color.getHexString()).toBe('7fd0ff')

    highlightManager.setHoverEnabled(false)

    expect((mesh.material as MeshStandardMaterial).color.getHexString()).toBe('335577')

    context.eventBus.emit('selectionChanged', {
      objectId: mesh.uuid,
      name: 'robot',
      type: 'Mesh',
      point: [0, 0, 0],
      distance: 1,
      clientX: 10,
      clientY: 20,
    })
    highlightManager.setSelectionColor('#ffaa22')

    expect((mesh.material as MeshStandardMaterial).color.getHexString()).toBe('ffaa22')

    highlightManager.clear()

    expect((mesh.material as MeshStandardMaterial).color.getHexString()).toBe('335577')
    expect(highlightManager.state).toMatchObject({
      hoveredObjectId: null,
      selectedObjectId: null,
    })

    highlightManager.dispose()
    objectManager.disposeObject(mesh)
  })
})
