import { Group } from 'three'
import { describe, expect, it } from 'vitest'
import { AnnotationManager } from '../src/annotation/AnnotationManager'

describe('AnnotationManager', () => {
  it('records stable css2d world label snapshots', () => {
    const manager = new AnnotationManager({
      findByName: () => null,
    } as never)

    const snapshot = manager.addWorldLabel('Origin', [0, 1, 2], {
      id: 'origin-label',
      label: 'Origin Label',
      className: 'pin-label',
      createdAt: 123,
    })

    expect(snapshot).toMatchObject({
      id: 'origin-label',
      layer: 'css2d',
      text: 'Origin',
      label: 'Origin Label',
      className: 'pin-label',
      visible: true,
      anchor: {
        kind: 'world',
        objectId: null,
        objectName: null,
        position: [0, 1, 2],
      },
      createdAt: 123,
      updatedAt: 123,
    })
    expect(manager.state).toMatchObject({
      count: 1,
      visibleCount: 1,
      annotations: [
        {
          id: 'origin-label',
          text: 'Origin',
        },
      ],
    })

    snapshot.anchor.position[0] = 99

    expect(manager.state.annotations[0]?.anchor.position).toEqual([0, 1, 2])
  })

  it('anchors object labels to object world positions and supports updates', () => {
    const root = new Group()
    root.position.set(10, 0, 0)
    const robot = new Group()
    robot.name = 'robot'
    robot.position.set(1, 2, 3)
    root.add(robot)

    const manager = new AnnotationManager({
      findByName: (name: string) => (name === 'robot' ? robot : null),
    } as never)

    const snapshot = manager.addObjectLabel('robot', 'Robot', {
      id: 'robot-label',
      visible: false,
      createdAt: 456,
    })

    expect(snapshot).toMatchObject({
      id: 'robot-label',
      text: 'Robot',
      visible: false,
      anchor: {
        kind: 'object',
        objectId: robot.uuid,
        objectName: 'robot',
        position: [11, 2, 3],
      },
      createdAt: 456,
      updatedAt: 456,
    })
    expect(manager.addObjectLabel('missing', 'Missing')).toBeNull()
    expect(manager.state.visibleCount).toBe(0)
    expect(manager.setVisible('robot-label', true)).toBe(true)
    expect(manager.setVisible('missing', true)).toBe(false)

    const updated = manager.updateAnnotation('robot-label', {
      text: 'Robot updated',
      label: 'Robot Label',
      className: 'selected',
      position: [3, 2, 1],
      updatedAt: 789,
    })

    expect(updated).toMatchObject({
      id: 'robot-label',
      text: 'Robot updated',
      label: 'Robot Label',
      className: 'selected',
      visible: true,
      anchor: {
        kind: 'world',
        objectId: null,
        objectName: null,
        position: [3, 2, 1],
      },
      updatedAt: 789,
    })
    expect(manager.updateAnnotation('missing', { text: 'noop' })).toBeNull()
    expect(manager.clearAnnotation('robot-label')).toBe(true)
    expect(manager.clearAnnotation('robot-label')).toBe(false)

    manager.addWorldLabel('A', [0, 0, 0])
    manager.addWorldLabel('B', [1, 0, 0])
    expect(manager.state.count).toBe(2)
    manager.clearAll()
    expect(manager.state).toEqual({
      count: 0,
      visibleCount: 0,
      annotations: [],
    })
  })
})
