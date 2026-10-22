import { describe, expect, it, vi } from 'vitest'
import { LifecycleManager } from '../src/lifecycle/LifecycleManager'

describe('LifecycleManager resource ownership', () => {
  it('disposes runtime and constructor-owned managers without setup hooks in reverse order', async () => {
    const lifecycle = new LifecycleManager()
    const calls: string[] = []
    lifecycle.register('cache', { dispose: () => { calls.push('cache') } })
    lifecycle.register('loader', { dispose: () => { calls.push('loader') } })
    await lifecycle.runPhase('register')
    await lifecycle.runPhase('init')
    await lifecycle.runPhase('start')
    await lifecycle.runPhase('dispose')
    await lifecycle.runPhase('dispose')
    expect(calls).toEqual(['loader', 'cache'])
  })

  it('cleans the failed participant and constructor resources, skipping unreached setup hooks', async () => {
    const lifecycle = new LifecycleManager()
    const calls: string[] = []
    const untouched = vi.fn()
    lifecycle.register('cache', { dispose: () => { calls.push('cache') } })
    lifecycle.register('failing', {
      init: () => { throw new Error('init failed') },
      dispose: () => { calls.push('failing') },
    })
    lifecycle.register('not initialized', { init: () => undefined, dispose: untouched })
    await expect(lifecycle.runPhase('init')).rejects.toThrow('Lifecycle phase')
    await lifecycle.runPhase('dispose')
    expect(calls).toEqual(['failing', 'cache'])
    expect(untouched).not.toHaveBeenCalled()
  })

  it('continues cleanup after multiple disposal failures and reports every participant', async () => {
    const lifecycle = new LifecycleManager()
    const cleanup = vi.fn()
    lifecycle.register('last', { dispose: cleanup })
    lifecycle.register('fails A', { dispose: () => { throw new Error('A') } })
    lifecycle.register('fails B', { dispose: () => { throw new Error('B') } })
    await expect(lifecycle.runPhase('dispose')).rejects.toMatchObject({
      payload: { context: { participants: ['fails B', 'fails A'] } },
    })
    expect(cleanup).toHaveBeenCalledTimes(1)
  })
})
