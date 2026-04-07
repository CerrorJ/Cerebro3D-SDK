import { describe, expect, it, vi } from 'vitest'
import { AssetCacheManager } from '../src/assets/AssetCacheManager'

describe('AssetCacheManager', () => {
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
    })
  })
})
