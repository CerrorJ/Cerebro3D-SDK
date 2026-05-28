import { Group } from 'three'
import { describe, expect, it } from 'vitest'
import { MeasurementManager } from '../src/measurement/MeasurementManager'

describe('MeasurementManager', () => {
  it('records stable distance snapshots between world points', () => {
    const manager = new MeasurementManager({
      findByName: () => null,
    } as never)

    const snapshot = manager.measureDistanceBetweenPoints(
      [0, 0, 0],
      [3, 4, 0],
      {
        id: 'diag',
        label: 'Diagonal',
        createdAt: 123,
      }
    )

    expect(snapshot).toMatchObject({
      id: 'diag',
      kind: 'distance',
      label: 'Diagonal',
      distance: 5,
      unit: 'world',
      createdAt: 123,
      from: {
        objectId: null,
        objectName: null,
        position: [0, 0, 0],
      },
      to: {
        objectId: null,
        objectName: null,
        position: [3, 4, 0],
      },
    })
    expect(manager.state).toMatchObject({
      count: 1,
      measurements: [
        {
          id: 'diag',
          distance: 5,
        },
      ],
    })

    snapshot.from.position[0] = 99

    const [storedSnapshot] = manager.state.measurements
    expect(storedSnapshot?.kind).toBe('distance')
    expect(storedSnapshot?.kind === 'distance' ? storedSnapshot.from.position : null)
      .toEqual([0, 0, 0])
  })

  it('measures object world positions and supports clearing snapshots', () => {
    const root = new Group()
    root.position.set(10, 0, 0)
    const start = new Group()
    start.name = 'start'
    start.position.set(1, 2, 3)
    const end = new Group()
    end.name = 'end'
    end.position.set(4, 6, 3)
    root.add(start, end)

    const objects = new Map([
      ['start', start],
      ['end', end],
    ])
    const manager = new MeasurementManager({
      findByName: (name: string) => objects.get(name) ?? null,
    } as never)

    const snapshot = manager.measureDistanceBetweenObjects('start', 'end', {
      id: 'object-distance',
      createdAt: 456,
    })

    expect(snapshot).toMatchObject({
      id: 'object-distance',
      distance: 5,
      from: {
        objectId: start.uuid,
        objectName: 'start',
        position: [11, 2, 3],
      },
      to: {
        objectId: end.uuid,
        objectName: 'end',
        position: [14, 6, 3],
      },
    })
    expect(manager.measureDistanceBetweenObjects('start', 'missing')).toBeNull()
    expect(manager.clearMeasurement('object-distance')).toBe(true)
    expect(manager.clearMeasurement('object-distance')).toBe(false)

    manager.measureDistanceBetweenPoints([0, 0, 0], [0, 1, 0])
    manager.measureDistanceBetweenPoints([0, 0, 0], [0, 2, 0])
    expect(manager.state.count).toBe(2)
    manager.clearAll()
    expect(manager.state).toEqual({
      count: 0,
      measurements: [],
    })
  })

  it('measures angles and triangle areas between world points', () => {
    const manager = new MeasurementManager({
      findByName: () => null,
    } as never)

    const angle = manager.measureAngleBetweenPoints(
      [1, 0, 0],
      [0, 0, 0],
      [0, 1, 0],
      {
        id: 'right-angle',
        label: 'Right angle',
        createdAt: 789,
      }
    )
    const area = manager.measureTriangleAreaBetweenPoints(
      [0, 0, 0],
      [4, 0, 0],
      [0, 3, 0],
      {
        id: 'triangle-area',
        label: 'Triangle area',
        createdAt: 790,
      }
    )

    expect(angle).toMatchObject({
      id: 'right-angle',
      kind: 'angle',
      label: 'Right angle',
      angleRadians: Math.PI / 2,
      angleDegrees: 90,
      unit: 'degree',
      createdAt: 789,
      from: {
        position: [1, 0, 0],
      },
      vertex: {
        position: [0, 0, 0],
      },
      to: {
        position: [0, 1, 0],
      },
    })
    expect(area).toMatchObject({
      id: 'triangle-area',
      kind: 'area',
      label: 'Triangle area',
      area: 6,
      unit: 'world-square',
      createdAt: 790,
      points: [
        {
          position: [0, 0, 0],
        },
        {
          position: [4, 0, 0],
        },
        {
          position: [0, 3, 0],
        },
      ],
    })

    angle.from.position[0] = 99
    area.points[0].position[0] = 99

    expect(manager.state.measurements).toMatchObject([
      {
        id: 'right-angle',
        from: {
          position: [1, 0, 0],
        },
      },
      {
        id: 'triangle-area',
        points: [
          {
            position: [0, 0, 0],
          },
          {
            position: [4, 0, 0],
          },
          {
            position: [0, 3, 0],
          },
        ],
      },
    ])
  })
})
