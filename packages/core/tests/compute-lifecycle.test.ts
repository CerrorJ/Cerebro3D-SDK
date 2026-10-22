import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ComputeManager } from '../src/compute/ComputeManager'
import { createWebGPUComputeProvider } from '../src/compute/WebGPUComputeProvider'
import { DiagnosticsManager } from '../src/diagnostics/DiagnosticsManager'
import { Logger } from '../src/diagnostics/Logger'

function deferred() {
  let resolve!: () => void
  let reject!: (error: unknown) => void
  const promise = new Promise<void>((yes, no) => { resolve = yes; reject = no })
  return { promise, resolve, reject }
}
async function flush() { for (let i = 0; i < 40; i += 1) await Promise.resolve() }
function fixture() {
  const diagnostics = new DiagnosticsManager(new Logger('error'), {
    enabled: true, maxStoredErrors: 30, maxStoredEvents: 30, sdkVersion: 'compute-lifecycle',
  })
  const manager = new ComputeManager({ state: { backend: 'webgpu' } } as never, diagnostics)
  const resources = ['a', 'b'].map((id) => {
    const resource = { id, kind: 'storage-buffer' as const, size: 16, acquire: vi.fn(), release: vi.fn() }
    manager.registerResource(resource)
    return resource
  })
  const provider = {
    createResource: vi.fn(), createRuntimeView: vi.fn(), dispatchTask: vi.fn(),
    disposeRuntimeView: vi.fn(), destroyResource: vi.fn(),
  }
  const coordinate = vi.fn()
  const decoordinate = vi.fn()
  const run = vi.fn()
  manager.registerTask({ id: 'task', provider, coordinate, decoordinate, run,
    resourceBindings: resources.map(({ id }) => ({ resourceId: id, access: 'read-write' })),
    runtimeBindings: resources.map(({ id }) => ({ id: `view-${id}`, kind: 'buffer-range', resourceId: id, byteLength: 16 })),
  })
  return { manager, diagnostics, resources, provider, coordinate, decoordinate, run }
}

describe('Compute cleanup ownership and disposal', () => {
  beforeEach(() => { vi.spyOn(console, 'error').mockImplementation(() => undefined) })
  afterEach(() => vi.restoreAllMocks())

  it('continues every cleanup stage after view, resource, coordination and release hooks throw', async () => {
    const f = fixture()
    f.provider.disposeRuntimeView.mockImplementationOnce(() => { throw new Error('view') })
    f.provider.destroyResource.mockImplementationOnce(() => { throw new Error('native resource') })
    f.decoordinate.mockImplementationOnce(() => { throw new Error('decoordinate') })
    f.resources[1]!.release.mockImplementationOnce(() => { throw new Error('release') })
    await expect(f.manager.runTask('task')).rejects.toMatchObject({
      payload: { cause: expect.arrayContaining([expect.any(Error)]), context: { cleanupErrors: expect.any(Array) } },
    })
    expect(f.provider.disposeRuntimeView).toHaveBeenCalledTimes(2)
    expect(f.provider.destroyResource).toHaveBeenCalledTimes(2)
    expect(f.decoordinate).toHaveBeenCalledTimes(1)
    expect(f.resources[0]!.release).toHaveBeenCalledTimes(1)
    expect(f.resources[1]!.release).toHaveBeenCalledTimes(1)
    expect(f.manager.state).toMatchObject({ runningTaskCount: 0, activeBindingCount: 0, activeRuntimeBindingCount: 0 })
    expect(f.manager.state.tasks[0]!.status).toBe('failed')
    await f.manager.runTask('task')
    expect(f.manager.state.tasks[0]!.status).toBe('completed')
  })

  it('preserves a primary task failure while reporting secondary cleanup failures', async () => {
    const f = fixture()
    const primary = new Error('primary run failed')
    f.run.mockImplementation(() => { throw primary })
    f.provider.disposeRuntimeView.mockImplementation(() => { throw new Error('view cleanup') })
    f.decoordinate.mockImplementation(() => { throw new Error('decoordinate cleanup') })
    await expect(f.manager.runTask('task')).rejects.toMatchObject({
      payload: { cause: primary, context: { cleanupErrors: expect.any(Array) } },
    })
    expect(f.provider.destroyResource).toHaveBeenCalledTimes(2)
    expect(f.manager.state.activeBindingCount).toBe(0)
  })

  it.each(['acquire', 'coordinate', 'resource', 'view'] as const)(
    'rolls back partial allocation when the %s hook allocates and then rejects', async (stage) => {
      const f = fixture()
      let owned = false
      const acquire = () => { owned = true; throw new Error('allocation failed after side effect') }
      const release = () => { owned = false }
      if (stage === 'acquire') {
        f.resources[0]!.acquire.mockImplementation(acquire)
        f.resources[0]!.release.mockImplementation(release)
      } else if (stage === 'coordinate') {
        f.coordinate.mockImplementation(acquire)
        f.decoordinate.mockImplementation(release)
      } else if (stage === 'resource') {
        f.provider.createResource.mockImplementation(acquire)
        f.provider.destroyResource.mockImplementation(release)
      } else {
        f.provider.createRuntimeView.mockImplementation(acquire)
        f.provider.disposeRuntimeView.mockImplementation(release)
      }
      await expect(f.manager.runTask('task')).rejects.toThrow()
      expect(owned).toBe(false)
      expect(f.run).not.toHaveBeenCalled()
      expect(f.manager.state.activeBindingCount).toBe(0)
    }
  )

  it('retains a provider rollback obligation when disposal wins the setup await continuation', async () => {
    const f = fixture()
    let disposal: Promise<void> | null = null
    f.provider.createResource.mockImplementationOnce(() => {
      queueMicrotask(() => { disposal = f.manager.dispose() })
    })
    const result = f.manager.runTask('task').catch((error) => error)
    await flush()
    await disposal
    expect((await result).payload.context.cancelled).toBe(true)
    expect(f.provider.createResource).toHaveBeenCalledTimes(1)
    expect(f.provider.destroyResource).toHaveBeenCalledTimes(1)
    expect(f.provider.dispatchTask).not.toHaveBeenCalled()
    expect(f.resources[0]!.release).toHaveBeenCalledTimes(1)
  })

  it.each(['run', 'dispatch'] as const)('disposes confirmed resources without waiting for an external %s promise', async (stage) => {
    const f = fixture()
    const waiting = deferred()
    const entered = deferred()
    const hook = stage === 'run' ? f.run : f.provider.dispatchTask
    hook.mockImplementation(() => { entered.resolve(); return waiting.promise })
    const result = f.manager.runTask('task').catch((error) => error)
    await entered.promise
    await Promise.all([f.manager.dispose(), f.manager.dispose()])
    expect((await result).payload.context.cancelled).toBe(true)
    expect(f.provider.disposeRuntimeView).toHaveBeenCalledTimes(2)
    expect(f.provider.destroyResource).toHaveBeenCalledTimes(2)
    expect(f.resources[0]!.release).toHaveBeenCalledTimes(1)
    expect(f.manager.state).toMatchObject({ registeredTaskCount: 0, registeredResourceCount: 0, runningTaskCount: 0, activeBindingCount: 0 })
    expect(f.manager.registerResource({ id: 'late', kind: 'storage-buffer' })).toBe(false)
    expect(f.manager.registerTask({ id: 'late', run() {} })).toBe(false)
    await expect(f.manager.runTask('task')).rejects.toThrow('disposed')
    waiting.reject(new Error('late external rejection'))
    await flush()
    expect(f.provider.destroyResource).toHaveBeenCalledTimes(2)
    if (stage === 'dispatch') expect(f.run).not.toHaveBeenCalled()
  })

  it.each(['acquire', 'coordinate', 'resource', 'view'] as const)(
    'retains late cleanup ownership during a pending %s hook', async (stage) => {
      const f = fixture()
      const waiting = deferred()
      const entered = deferred()
      const hook = { acquire: f.resources[0]!.acquire, coordinate: f.coordinate,
        resource: f.provider.createResource, view: f.provider.createRuntimeView }[stage]
      hook.mockImplementationOnce(() => { entered.resolve(); return waiting.promise })
      const result = f.manager.runTask('task').catch((error) => error)
      await entered.promise
      await f.manager.dispose()
      expect((await result).payload.context.cancelled).toBe(true)
      // Pending external setup may still depend on acquired resources.
      expect(f.resources[0]!.release).not.toHaveBeenCalled()
      expect(f.provider.destroyResource).not.toHaveBeenCalled()
      waiting.resolve()
      await flush()
      expect(f.resources[0]!.release).toHaveBeenCalledTimes(1)
      expect(f.resources[1]!.release).toHaveBeenCalledTimes(stage === 'acquire' ? 0 : 1)
      expect(f.provider.destroyResource).toHaveBeenCalledTimes(stage === 'resource' ? 1 : stage === 'view' ? 2 : 0)
      expect(f.provider.disposeRuntimeView).toHaveBeenCalledTimes(stage === 'view' ? 1 : 0)
      expect(f.provider.dispatchTask).not.toHaveBeenCalled()
      expect(f.run).not.toHaveBeenCalled()
      expect(f.manager.state.registeredTaskCount).toBe(0)
    }
  )

  it('drains earlier acquisitions if a later pending acquire rejects after disposal', async () => {
    const f = fixture()
    const waiting = deferred()
    const entered = deferred()
    f.resources[1]!.acquire.mockImplementationOnce(() => { entered.resolve(); return waiting.promise })
    const result = f.manager.runTask('task').catch((error) => error)
    await entered.promise
    await f.manager.dispose()
    expect((await result).payload.context.cancelled).toBe(true)
    waiting.reject(new Error('acquire rejected late'))
    await flush()
    expect(f.resources[0]!.release).toHaveBeenCalledTimes(1)
    expect(f.resources[1]!.release).toHaveBeenCalledTimes(1)
    expect(f.provider.createResource).not.toHaveBeenCalled()
  })

  it('reports late cleanup failures in diagnostics after dispose has already resolved', async () => {
    const f = fixture()
    const waiting = deferred()
    const entered = deferred()
    f.provider.createResource.mockImplementationOnce(() => { entered.resolve(); return waiting.promise })
    f.provider.destroyResource.mockImplementation(() => { throw new Error('late native cleanup failed') })
    const result = f.manager.runTask('task').catch((error) => error)
    await entered.promise
    await f.manager.dispose()
    await result
    waiting.resolve()
    await flush()
    expect(f.diagnostics.getSnapshot().recentErrors).toEqual(expect.arrayContaining([
      expect.objectContaining({ action: 'cleanup', message: expect.stringContaining('Late cleanup') }),
    ]))
    expect(f.resources[0]!.release).toHaveBeenCalledTimes(1)
  })

  it('continues cleaning other active tasks if one task provider destruction fails', async () => {
    const f = fixture()
    const entered = deferred()
    const enteredOther = deferred()
    const waiting = deferred()
    f.run.mockImplementation(() => { entered.resolve(); return waiting.promise })
    const release = vi.fn()
    const destroy = vi.fn()
    f.manager.registerResource({ id: 'other', kind: 'storage-buffer', size: 16, release })
    f.manager.registerTask({ id: 'other', provider: { destroyResource: destroy },
      resourceBindings: [{ resourceId: 'other' }], run: () => { enteredOther.resolve(); return waiting.promise } })
    const first = f.manager.runTask('task').catch((error) => error)
    const second = f.manager.runTask('other').catch((error) => error)
    await Promise.all([entered.promise, enteredOther.promise])
    f.provider.destroyResource.mockImplementation(() => { throw new Error('destroy failed') })
    await expect(f.manager.dispose()).rejects.toThrow('resource cleanup failed')
    expect(destroy).toHaveBeenCalledTimes(1)
    expect(release).toHaveBeenCalledTimes(1)
    await Promise.all([first, second])
    waiting.resolve()
    await flush()
    expect(destroy).toHaveBeenCalledTimes(1)
  })

  it('detaches provider runtime ownership even if a native-like buffer destroy throws', async () => {
    const f = fixture()
    const destroy = vi.fn(() => { throw new Error('native destroy failed') })
    const provider = createWebGPUComputeProvider({ device: { createBuffer: () => ({ destroy }), createTexture: vi.fn() } })
    f.manager.unregisterTask('task')
    f.manager.registerTask({ id: 'task', provider, resourceBindings: [{ resourceId: 'a' }], run() {} })
    await expect(f.manager.runTask('task')).rejects.toThrow('cleanup failed')
    // A repeated disposal context cannot rediscover an already detached handle.
    provider.destroyResource?.({ backend: 'webgpu', taskId: 'task', attempt: 1,
      resource: f.manager.state.tasks[0]!.boundResources[0]! })
    expect(destroy).toHaveBeenCalledTimes(1)
  })
})
