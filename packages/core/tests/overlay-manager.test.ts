import { Group } from 'three'
import { describe, expect, it } from 'vitest'
import { OverlayManager } from '../src/overlay/OverlayManager'

describe('OverlayManager', () => {
  it('records css3d world and hud overlay snapshots', () => {
    const manager = new OverlayManager({
      findByName: () => null,
    } as never)

    const css3d = manager.addCss3DWorld('<button>Inspect</button>', [1, 2, 3], {
      id: 'css3d-world',
      label: 'Inspect Button',
      className: 'world-card',
      createdAt: 123,
    })
    const hud = manager.addHudItem('FPS: 60', [16, 24], {
      id: 'hud-fps',
      visible: false,
      createdAt: 456,
    })

    expect(css3d).toMatchObject({
      id: 'css3d-world',
      layer: 'css3d',
      content: '<button>Inspect</button>',
      label: 'Inspect Button',
      className: 'world-card',
      visible: true,
      anchor: {
        kind: 'world',
        objectId: null,
        objectName: null,
        position: [1, 2, 3],
      },
      createdAt: 123,
      updatedAt: 123,
    })
    expect(hud).toMatchObject({
      id: 'hud-fps',
      layer: 'hud',
      content: 'FPS: 60',
      visible: false,
      anchor: {
        kind: 'screen',
        position: [16, 24],
      },
    })
    expect(manager.state).toMatchObject({
      count: 2,
      visibleCount: 1,
      css3dCount: 1,
      hudCount: 1,
    })

    css3d.anchor.position[0] = 99

    expect(manager.state.overlays[0]?.anchor.position).toEqual([1, 2, 3])
  })

  it('anchors css3d overlays to objects and supports updates', () => {
    const root = new Group()
    root.position.set(10, 0, 0)
    const robot = new Group()
    robot.name = 'robot'
    robot.position.set(1, 2, 3)
    root.add(robot)

    const manager = new OverlayManager({
      findByName: (name: string) => (name === 'robot' ? robot : null),
    } as never)

    const snapshot = manager.addCss3DObject('robot', '<div>Robot</div>', {
      id: 'robot-panel',
      createdAt: 789,
    })

    expect(snapshot).toMatchObject({
      id: 'robot-panel',
      layer: 'css3d',
      anchor: {
        kind: 'object',
        objectId: robot.uuid,
        objectName: 'robot',
        position: [11, 2, 3],
      },
    })
    expect(manager.addCss3DObject('missing', 'Missing')).toBeNull()
    expect(manager.setVisible('robot-panel', false)).toBe(true)
    expect(manager.setVisible('missing', true)).toBe(false)

    const updated = manager.updateOverlay('robot-panel', {
      content: '<div>Robot updated</div>',
      label: 'Robot Panel',
      className: 'selected',
      position: [3, 2, 1],
      updatedAt: 999,
    })

    expect(updated).toMatchObject({
      id: 'robot-panel',
      content: '<div>Robot updated</div>',
      label: 'Robot Panel',
      className: 'selected',
      visible: false,
      anchor: {
        kind: 'world',
        objectId: null,
        objectName: null,
        position: [3, 2, 1],
      },
      updatedAt: 999,
    })
    expect(manager.updateOverlay('missing', { content: 'noop' })).toBeNull()
    expect(manager.clearOverlay('robot-panel')).toBe(true)
    expect(manager.clearOverlay('robot-panel')).toBe(false)

    manager.addHudItem('A', [0, 0])
    manager.addCss3DWorld('B', [0, 0, 0])
    expect(manager.state.count).toBe(2)
    manager.clearAll()
    expect(manager.state).toEqual({
      count: 0,
      visibleCount: 0,
      css3dCount: 0,
      hudCount: 0,
      overlays: [],
    })
  })
})
