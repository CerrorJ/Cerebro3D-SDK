import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { PhysicsManager } from '../src/physics/PhysicsManager'
import { DiagnosticsManager } from '../src/diagnostics/DiagnosticsManager'
import { Logger } from '../src/diagnostics/Logger'
import { PHYSICS_ERROR_CODES } from '../src/diagnostics/error-codes'
import type { PhysicsBackendDefinition, PhysicsBodyDefinition, PhysicsProviderStepResult, PhysicsWorldDefinition } from '../src/physics/types'

function deferred<T = void>() {
  let resolve!: (value: T | PromiseLike<T>) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no })
  return { promise, resolve, reject }
}

function setup(options: {
  backend?: Partial<PhysicsBackendDefinition>
  world?: Partial<PhysicsWorldDefinition>
  body?: Partial<PhysicsBodyDefinition>
} = {}) {
  const diagnostics = new DiagnosticsManager(new Logger('fatal'), {
    enabled: true, maxStoredErrors: 50, maxStoredEvents: 50, sdkVersion: 'test',
  })
  const object = { name: 'mesh', position: { x: 0, y: 0, z: 0 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } }
  const secondObject = { ...object, name: 'second mesh' }
  const manager = new PhysicsManager({ state: { backend: 'webgpu' } } as never, diagnostics, {
    objectResolver: { findById: (id: string) => id === 'second-mesh' ? secondObject : object, findByName: () => object } as never,
  })
  manager.registerBackend({ id: 'backend', kind: 'rigid-body', ...options.backend })
  manager.registerWorld({ id: 'world', backendBindings: [{ backendId: 'backend' }], ...options.world })
  manager.registerBody({ id: 'body', worldId: 'world', objectId: 'mesh', bodyType: 'dynamic', mass: 1, ...options.body })
  return { manager, diagnostics, object }
}

describe('Physics lifecycle ownership', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.spyOn(console, 'warn').mockImplementation(() => {})
  })
  afterEach(() => vi.restoreAllMocks())

  it('continues every inverse operation when stop and cleanup hooks throw', async () => {
    const calls: string[] = []
    const fail = (name: string) => () => { calls.push(name); throw new Error(name) }
    const { manager } = setup({
      backend: { release: fail('release'), provider: { disposeBody: fail('body'), destroyWorld: fail('world') } },
      body: { decoordinate: fail('decoordinate') }, world: { stop: fail('stop') },
    })
    await manager.startWorld('world')
    await expect(manager.stopWorld('world')).rejects.toMatchObject({
      payload: { code: PHYSICS_ERROR_CODES.WORLD_STOP_FAILED, message: 'stop' },
    })
    expect(calls).toEqual(['stop', 'body', 'world', 'decoordinate', 'release'])
    expect(manager.state).toMatchObject({ activeWorldId: null, activeBindingCount: 0, activeRuntimeBindingCount: 0 })
    await manager.dispose()
    expect(calls).toHaveLength(5)
  })

  it('cleans partially allocated bodies and preserves the original start failure', async () => {
    const disposed: string[] = []
    const destroyed = vi.fn()
    const release = vi.fn(() => { throw new Error('cleanup failure') })
    const { manager } = setup({ backend: { release, provider: {
      createBody: ({ body }) => { if (body.bodyId === 'second') throw new Error('allocation failed') },
      disposeBody: ({ body }) => { disposed.push(body.bodyId) }, destroyWorld: destroyed,
    } } })
    manager.registerBody({ id: 'second', worldId: 'world', objectId: 'second-mesh', bodyType: 'static' })
    await expect(manager.startWorld('world')).rejects.toMatchObject({ payload: { cause: expect.objectContaining({ message: 'allocation failed' }) } })
    expect(disposed).toEqual(['second', 'body'])
    expect(destroyed).toHaveBeenCalledOnce()
    expect(release).toHaveBeenCalledOnce()
    expect(manager.state.activeBindingCount).toBe(0)
    await manager.dispose()
  })

  it.each(['acquire', 'coordinate', 'createWorld', 'createBody'] as const)('releases a late %s after dispose without activating', async (stage) => {
    const wait = deferred()
    const entered = deferred()
    const delayed = () => { entered.resolve(); return wait.promise }
    const release = vi.fn()
    const decoordinate = vi.fn()
    const destroyWorld = vi.fn()
    const disposeBody = vi.fn()
    const start = vi.fn()
    const createBody = vi.fn(stage === 'createBody' ? delayed : () => {})
    const { manager, diagnostics } = setup({
      backend: {
        acquire: stage === 'acquire' ? delayed : () => {}, release,
        provider: { createWorld: stage === 'createWorld' ? delayed : () => {}, createBody, disposeBody, destroyWorld },
      },
      body: { coordinate: stage === 'coordinate' ? delayed : () => {}, decoordinate }, world: { start },
    })
    const starting = manager.startWorld('world')
    const rejected = expect(starting).rejects.toThrow()
    await entered.promise
    await manager.dispose()
    expect(manager.state).toMatchObject({ registeredWorldCount: 0, registeredBodyCount: 0, registeredBackendCount: 0, activeBindingCount: 0 })
    expect(release).not.toHaveBeenCalled()
    wait.resolve()
    await rejected
    expect(release).toHaveBeenCalledOnce()
    expect(decoordinate).toHaveBeenCalledTimes(stage === 'acquire' ? 0 : 1)
    expect(destroyWorld).toHaveBeenCalledTimes(['createWorld', 'createBody'].includes(stage) ? 1 : 0)
    expect(disposeBody).toHaveBeenCalledTimes(stage === 'createBody' ? 1 : 0)
    expect(start).not.toHaveBeenCalled()
    expect(diagnostics.getSnapshot().recentEvents.some((event) => event.event === 'physicsWorldStarted')).toBe(false)
  })

  it('shares cleanup between simultaneous stop and dispose', async () => {
    const stopWait = deferred()
    const release = vi.fn()
    const destroyWorld = vi.fn()
    const { manager } = setup({ backend: { release, provider: { destroyWorld } }, world: { stop: () => stopWait.promise } })
    await manager.startWorld('world')
    const first = manager.stopWorld('world')
    const second = manager.stopWorld('world')
    const disposal = manager.dispose()
    stopWait.resolve()
    await Promise.all([first, second, disposal])
    expect(release).toHaveBeenCalledOnce()
    expect(destroyWorld).toHaveBeenCalledOnce()
    expect(manager.state.registeredWorldCount).toBe(0)
  })

  it.each(['acquire', 'coordinate'] as const)('rolls back a partially failed %s hook', async (stage) => {
    const release = vi.fn()
    const decoordinate = vi.fn()
    const fail = () => { throw new Error('partial allocation') }
    const { manager } = setup({
      backend: { acquire: stage === 'acquire' ? fail : () => {}, release },
      body: { coordinate: stage === 'coordinate' ? fail : () => {}, decoordinate },
    })
    await expect(manager.startWorld('world')).rejects.toMatchObject({ payload: { cause: expect.objectContaining({ message: 'partial allocation' }) } })
    expect(release).toHaveBeenCalledOnce()
    expect(decoordinate).toHaveBeenCalledTimes(stage === 'coordinate' ? 1 : 0)
    expect(manager.state.activeBindingCount).toBe(0)
    await manager.dispose()
  })

  it('closes the runtime before a pending stop hook and rejects same-turn steps', async () => {
    const wait = deferred<PhysicsProviderStepResult>()
    const entered = deferred()
    const stopWait = deferred()
    const { manager, object } = setup({
      backend: { provider: { step: () => { entered.resolve(); return wait.promise } } },
      world: { stop: () => stopWait.promise },
    })
    await manager.startWorld('world')
    const stepping = manager.stepWorld('world', 1 / 60)
    const outcome = stepping.then(() => null, (error: unknown) => error)
    await entered.promise
    const stopping = manager.stopWorld('world')
    await expect(manager.stepWorld('world', 1 / 60)).rejects.toThrow()
    wait.resolve({ bodyTransforms: [{ bodyId: 'body', transform: { position: [99, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] } }] })
    expect(await outcome).toBeInstanceOf(Error)
    expect(object.position.x).toBe(0)
    expect(manager.state.worlds[0]?.stepCount).toBe(0)
    stopWait.resolve()
    await stopping
    await manager.dispose()
  })

  it('ignores a late provider step result after disposal', async () => {
    const wait = deferred<PhysicsProviderStepResult>()
    const entered = deferred()
    const { manager, object } = setup({ backend: { provider: { step: () => { entered.resolve(); return wait.promise } } } })
    await manager.startWorld('world')
    const stepping = manager.stepWorld('world', 1 / 60)
    const rejected = expect(stepping).rejects.toThrow()
    await entered.promise
    await manager.dispose()
    wait.resolve({ bodyTransforms: [{ bodyId: 'body', transform: { position: [99, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] } }] })
    await rejected
    expect(object.position.x).toBe(0)
    expect(manager.state.activeWorldId).toBeNull()
  })

  it('rejects overlapping steps and non-finite deltas', async () => {
    const wait = deferred()
    const entered = deferred()
    const { manager } = setup({ world: { step: () => { entered.resolve(); return wait.promise } } })
    await manager.startWorld('world')
    await expect(manager.stepWorld('world', Infinity)).rejects.toMatchObject({ payload: { code: PHYSICS_ERROR_CODES.INVALID_STEP_DELTA } })
    const stepping = manager.stepWorld('world', 1 / 60)
    await entered.promise
    await expect(manager.stepWorld('world', 1 / 60)).rejects.toThrow()
    wait.resolve()
    await stepping
    expect(manager.state.worlds[0]?.stepCount).toBe(1)
    await manager.dispose()
    expect(manager.registerWorld({ id: 'new' })).toBe(false)
    expect(manager.registerBackend({ id: 'new', kind: 'rigid-body' })).toBe(false)
    await expect(manager.startWorld('new')).rejects.toThrow('disposed')
  })
})
