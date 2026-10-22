import { describe, expect, it, vi } from 'vitest'
import { AssetCacheManager } from '../src/assets/AssetCacheManager'

describe('AssetCacheManager', () => {
  it('detaches released entries before a disposer acquires the same URL', async () => {
    const cache = new AssetCacheManager()
    const replacement = {}
    let reentrant!: Promise<object>
    await cache.acquire('model', '/same.glb', async () => ({}), () => {
      reentrant = cache.acquire('model', '/same.glb', async () => replacement)
    })
    cache.release('model', '/same.glb')
    await expect(reentrant).resolves.toBe(replacement)
    expect(cache.getState().modelEntryCount).toBe(1)
    cache.clear()
  })

  it('clears all original entries despite disposer errors and keeps reentrant acquisitions', async () => {
    const cache = new AssetCacheManager()
    const laterDispose = vi.fn()
    const replacement = {}
    let reentrant!: Promise<object>
    await cache.acquire('model', '/a.glb', async () => ({}), () => {
      reentrant = cache.acquire('model', '/a.glb', async () => replacement)
      throw new Error('bad disposer')
    })
    await cache.acquire('model', '/b.glb', async () => ({}), laterDispose)
    expect(() => cache.clear()).toThrow('Failed to dispose 1 cached resource')
    expect(laterDispose).toHaveBeenCalledOnce()
    await expect(reentrant).resolves.toBe(replacement)
    expect(cache.getState().modelEntryCount).toBe(1)
    cache.clear()
    expect(laterDispose).toHaveBeenCalledOnce()
    expect(cache.getState().modelEntryCount).toBe(0)
  })

  it('does not remove a newer request when a cleared pending request resolves', async () => {
    const cache = new AssetCacheManager()
    let resolveOld!: (value: object) => void
    const oldResource = {}
    const oldDisposer = vi.fn()
    const currentDisposer = vi.fn()
    const old = cache.acquire('model', '/same.glb', () => new Promise(resolve => { resolveOld = resolve }), oldDisposer)
    await Promise.resolve()
    cache.clear()
    const currentResource = {}
    await cache.acquire('model', '/same.glb', async () => currentResource, currentDisposer)
    resolveOld(oldResource)
    await old
    expect(oldDisposer).toHaveBeenCalledExactlyOnceWith(oldResource)
    expect(cache.getState().modelEntryCount).toBe(1)
    const unexpectedLoader = vi.fn()
    await expect(cache.acquire('model', '/same.glb', unexpectedLoader)).resolves.toBe(currentResource)
    expect(unexpectedLoader).not.toHaveBeenCalled()
    cache.release('model', '/same.glb')
    cache.release('model', '/same.glb')
    expect(currentDisposer).toHaveBeenCalledExactlyOnceWith(currentResource)
  })

  it('does not remove or mark a newer request failed when a cleared request rejects', async () => {
    const cache = new AssetCacheManager()
    let rejectOld!: (error: Error) => void
    const old = cache.acquire('model', '/same.glb', () => new Promise((_resolve, reject) => { rejectOld = reject }))
    const oldFailure = expect(old).rejects.toThrow('stale failure')
    await Promise.resolve()
    cache.clear()
    await cache.acquire('model', '/same.glb', async () => ({}))
    rejectOld(new Error('stale failure'))
    await oldFailure
    expect(cache.getState()).toMatchObject({ modelEntryCount: 1, failedModelEntryCount: 0 })
    cache.clear()
  })

  it('does not clear a newer failure when a cleared request succeeds late', async () => {
    const cache = new AssetCacheManager()
    let resolveOld!: (value: object) => void
    const old = cache.acquire('model', '/same.glb', () => new Promise(resolve => { resolveOld = resolve }))
    await Promise.resolve()
    cache.clear()
    await expect(cache.acquire('model', '/same.glb', async () => { throw new Error('new failure') })).rejects.toThrow('new failure')
    resolveOld({})
    await old
    expect(cache.getFailureState('model', '/same.glb')).toMatchObject({ failureCount: 1 })
    cache.clear()
  })

  it('reuses the same pending loader promise for the same url and kind', async () => {
    const cacheManager = new AssetCacheManager()
    const loader = vi.fn(async () => ({ url: '/textures/checker.png' }))

    const firstPromise = cacheManager.acquire('texture', '/textures/checker.png', loader)
    const secondPromise = cacheManager.acquire('texture', '/textures/checker.png', loader)

    await expect(firstPromise).resolves.toEqual({ url: '/textures/checker.png' })
    await expect(secondPromise).resolves.toEqual({ url: '/textures/checker.png' })

    expect(loader).toHaveBeenCalledTimes(1)
    expect(cacheManager.getState()).toEqual({
      totalEntryCount: 1,
      textureEntryCount: 1,
      modelEntryCount: 0,
      environmentEntryCount: 0,
      pendingEntryCount: 0,
      failedEntryCount: 0,
      failedTextureEntryCount: 0,
      failedModelEntryCount: 0,
      failedEnvironmentEntryCount: 0,
    })
  })

  it('disposes a cached resource only after the last reference is released', async () => {
    const cacheManager = new AssetCacheManager()
    const resource = { url: '/textures/checker.png' }
    const disposer = vi.fn()

    await cacheManager.acquire(
      'texture',
      '/textures/checker.png',
      async () => resource,
      disposer
    )
    await cacheManager.acquire(
      'texture',
      '/textures/checker.png',
      async () => resource,
      disposer
    )

    cacheManager.release('texture', '/textures/checker.png')
    expect(disposer).not.toHaveBeenCalled()
    expect(cacheManager.getState().textureEntryCount).toBe(1)

    cacheManager.release('texture', '/textures/checker.png')
    expect(disposer).toHaveBeenCalledWith(resource)
    expect(cacheManager.getState()).toEqual({
      totalEntryCount: 0,
      textureEntryCount: 0,
      modelEntryCount: 0,
      environmentEntryCount: 0,
      pendingEntryCount: 0,
      failedEntryCount: 0,
      failedTextureEntryCount: 0,
      failedModelEntryCount: 0,
      failedEnvironmentEntryCount: 0,
    })
  })

  it('tracks failed resources and clears failure state after a successful retry', async () => {
    const cacheManager = new AssetCacheManager()
    const failingLoader = vi.fn(async () => {
      throw new Error('network failed')
    })

    await expect(
      cacheManager.acquire('environment', '/env/studio.hdr', failingLoader)
    ).rejects.toThrow('network failed')

    expect(cacheManager.getState()).toEqual({
      totalEntryCount: 0,
      textureEntryCount: 0,
      modelEntryCount: 0,
      environmentEntryCount: 0,
      pendingEntryCount: 0,
      failedEntryCount: 1,
      failedTextureEntryCount: 0,
      failedModelEntryCount: 0,
      failedEnvironmentEntryCount: 1,
    })
    expect(cacheManager.getFailureState('environment', '/env/studio.hdr')).toMatchObject({
      kind: 'environment',
      url: '/env/studio.hdr',
      failureCount: 1,
    })

    await expect(
      cacheManager.acquire('environment', '/env/studio.hdr', async () => ({
        url: '/env/studio.hdr',
      }))
    ).resolves.toEqual({
      url: '/env/studio.hdr',
    })

    expect(cacheManager.getFailureState('environment', '/env/studio.hdr')).toBeNull()
    expect(cacheManager.getState().failedEntryCount).toBe(0)
  })
})
