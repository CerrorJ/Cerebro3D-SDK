import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DiagnosticsManager } from '../src/diagnostics/DiagnosticsManager'
import { Logger } from '../src/diagnostics/Logger'
import { WebGPUPostFXManager } from '../src/postfx/WebGPUPostFXManager'

function deferred() {
  let resolve!: () => void
  let reject!: (error: unknown) => void
  const promise = new Promise<void>((yes, no) => { resolve = yes; reject = no })
  return { promise, resolve, reject }
}
async function flush() { for (let i = 0; i < 60; i += 1) await Promise.resolve() }

function fixture(postProcessingCoordinator?: object) {
  const diagnostics = new DiagnosticsManager(new Logger('error'), {
    enabled: true, maxStoredErrors: 30, maxStoredEvents: 30, sdkVersion: 'postfx-lifecycle',
  })
  const manager = new WebGPUPostFXManager({ state: { backend: 'webgpu' } } as never, diagnostics,
    { postProcessingCoordinator: postProcessingCoordinator as never })
  const release = vi.fn()
  const provider = { createPipeline: vi.fn(), acquirePipeline: vi.fn(), applyEffect: vi.fn(),
    releasePipeline: vi.fn(), disposePipeline: vi.fn() }
  const disable = vi.fn()
  const acquire = vi.fn()
  const enable = vi.fn()
  manager.registerPipeline({ id: 'pipeline', kind: 'compute', acquire, release })
  manager.registerEffect({ id: 'effect', enable, disable, provider,
    pipelineBindings: [{ pipelineId: 'pipeline' }] })
  return { manager, diagnostics, provider, acquire, release, enable, disable }
}

describe('PostFX cleanup ownership and disposal', () => {
  beforeEach(() => { vi.spyOn(console, 'error').mockImplementation(() => undefined) })
  afterEach(() => vi.restoreAllMocks())

  it('preserves the last detached apply result after disable for observability', async () => {
    const f = fixture()
    f.provider.applyEffect.mockReturnValue({ status: 'applied', metrics: { pipelineCount: 1 } })
    await f.manager.enableEffect('effect')
    const result = f.manager.state.effects[0]?.lastApplyResult
    expect(result?.status).toBe('applied')
    await f.manager.disableEffect('effect')
    expect(f.manager.state.effects[0]?.lastApplyResult).toEqual(result)
    expect(f.manager.state.activeBindingCount).toBe(0)
    expect(f.manager.state.effects[0]?.boundPipelineCount).toBe(0)
    await f.manager.dispose()
  })

  it('continues provider and pipeline cleanup when the disable hook throws', async () => {
    const f = fixture()
    await f.manager.enableEffect('effect')
    f.disable.mockImplementationOnce(() => { throw new Error('disable failure') })
    await expect(f.manager.disableEffect('effect')).rejects.toThrow()
    expect(f.provider.releasePipeline).toHaveBeenCalledTimes(1)
    expect(f.provider.disposePipeline).toHaveBeenCalledTimes(1)
    expect(f.release).toHaveBeenCalledTimes(1)
    expect(f.manager.state.activeBindingCount).toBe(0)
  })

  it('disposes the other effects even when the first disable hook throws', async () => {
    const f = fixture()
    const secondDisable = vi.fn()
    f.manager.registerEffect({ id: 'second', enable: vi.fn(), disable: secondDisable })
    await f.manager.enableEffect('effect')
    await f.manager.enableEffect('second')
    f.disable.mockImplementationOnce(() => { throw new Error('disable failure') })
    await expect(f.manager.dispose()).rejects.toThrow()
    expect(secondDisable).toHaveBeenCalledTimes(1)
    expect(f.manager.state).toMatchObject({ registeredEffectCount: 0, registeredPipelineCount: 0, activeBindingCount: 0 })
  })

  it('attempts every resource and every cleanup stage and preserves enable failure', async () => {
    const f = fixture()
    f.manager.unregisterEffect('effect')
    const secondRelease = vi.fn(() => { throw new Error('pipeline release') })
    f.manager.registerPipeline({ id: 'second', kind: 'render', release: secondRelease })
    const failure = new Error('original apply failure')
    f.provider.applyEffect.mockImplementationOnce(() => { throw failure })
    f.disable.mockImplementationOnce(() => { throw new Error('disable') })
    f.provider.releasePipeline.mockImplementationOnce(() => { throw new Error('provider release') })
    f.provider.disposePipeline.mockImplementationOnce(() => { throw new Error('provider dispose') })
    f.manager.registerEffect({ id: 'effect', enable: f.enable, disable: f.disable, provider: f.provider,
      pipelineBindings: [{ pipelineId: 'pipeline' }, { pipelineId: 'second' }] })
    await expect(f.manager.enableEffect('effect')).rejects.toMatchObject({
      payload: { cause: failure, context: { cleanupErrors: expect.any(Array) } },
    })
    expect(f.provider.releasePipeline).toHaveBeenCalledTimes(2)
    expect(f.provider.disposePipeline).toHaveBeenCalledTimes(2)
    expect(f.release).toHaveBeenCalledTimes(1)
    expect(secondRelease).toHaveBeenCalledTimes(1)
    expect(f.manager.state.activeBindingCount).toBe(0)
    expect(f.manager.state.effects[0]!.lastErrorMessage).toBe('original apply failure')
    await f.manager.enableEffect('effect')
    expect(f.manager.state.enabledEffectCount).toBe(1)
  })

  it('shares disable/dispose cleanup and blocks re-enable or unregister until cleanup completes', async () => {
    const f = fixture()
    await f.manager.enableEffect('effect')
    const pending = deferred()
    f.disable.mockImplementationOnce(() => pending.promise)
    const first = f.manager.disableEffect('effect')
    const second = f.manager.disableEffect('effect')
    expect(second).toBe(first)
    expect(f.manager.unregisterEffect('effect')).toBe(false)
    expect(f.manager.unregisterPipeline('pipeline')).toBe(false)
    await expect(f.manager.enableEffect('effect')).rejects.toThrow()
    const disposal = f.manager.dispose()
    expect(f.manager.dispose()).toBe(disposal)
    pending.resolve()
    await Promise.all([first, second, disposal])
    expect(f.disable).toHaveBeenCalledTimes(1)
    expect(f.provider.releasePipeline).toHaveBeenCalledTimes(1)
    expect(f.provider.disposePipeline).toHaveBeenCalledTimes(1)
    expect(f.release).toHaveBeenCalledTimes(1)
    expect(await f.manager.disableEffect('effect')).toBe(false)
  })

  it('becomes terminal synchronously and cleans even when disposal is called by an acquire hook', async () => {
    const f = fixture()
    f.acquire.mockImplementationOnce(() => { void f.manager.dispose() })
    await expect(f.manager.enableEffect('effect')).rejects.toMatchObject({ payload: { context: { cancelled: true } } })
    await f.manager.dispose()
    await flush()
    expect(f.manager.registerPipeline({ id: 'new', kind: 'compute' })).toBe(false)
    expect(f.manager.registerEffect({ id: 'new', enable: vi.fn() })).toBe(false)
    await expect(f.manager.enableEffect('effect')).rejects.toMatchObject({ payload: { context: { disposed: true } } })
    expect(f.release).toHaveBeenCalledTimes(1)
    expect(f.provider.createPipeline).not.toHaveBeenCalled()
    expect(f.enable).not.toHaveBeenCalled()
    expect(f.manager.state).toMatchObject({ registeredEffectCount: 0, registeredPipelineCount: 0, activeBindingCount: 0 })
  })

  for (const stage of ['acquire', 'create', 'provider-acquire', 'enable', 'apply'] as const) {
    for (const rejects of [false, true]) {
      it(`rolls back late ${stage} ${rejects ? 'rejection' : 'completion'} after synchronous disposal`, async () => {
        const f = fixture()
        const pending = deferred()
        const hook = stage === 'acquire' ? f.acquire : stage === 'create' ? f.provider.createPipeline
          : stage === 'provider-acquire' ? f.provider.acquirePipeline : stage === 'enable' ? f.enable : f.provider.applyEffect
        hook.mockImplementationOnce(() => pending.promise)
        const enabling = f.manager.enableEffect('effect')
        const result = expect(enabling).rejects.toMatchObject({ payload: { context: { cancelled: true } } })
        await flush()
        expect(hook).toHaveBeenCalledTimes(1)
        await f.manager.dispose()
        await result
        expect(f.release).not.toHaveBeenCalled()
        expect(f.provider.disposePipeline).not.toHaveBeenCalled()
        expect(f.manager.state).toMatchObject({ registeredEffectCount: 0, activeBindingCount: 0 })
        if (rejects) pending.reject(new Error('late rejection'))
        else pending.resolve()
        await flush()
        expect(f.release).toHaveBeenCalledTimes(1)
        expect(f.provider.disposePipeline).toHaveBeenCalledTimes(stage === 'acquire' ? 0 : 1)
        expect(f.provider.releasePipeline).toHaveBeenCalledTimes(stage === 'acquire' || stage === 'create' ? 0 : 1)
        expect(f.disable).toHaveBeenCalledTimes(stage === 'enable' || stage === 'apply' ? 1 : 0)
        if (stage !== 'apply') expect(f.provider.applyEffect).not.toHaveBeenCalled()
        expect(f.manager.state).toMatchObject({ registeredEffectCount: 0, activeBindingCount: 0, enabledEffectCount: 0 })
      })
    }
  }

  it('records cleanup failure from late rollback without an unhandled rejection', async () => {
    const f = fixture()
    const pending = deferred()
    f.provider.createPipeline.mockImplementationOnce(() => pending.promise)
    f.provider.disposePipeline.mockImplementationOnce(() => { throw new Error('late cleanup failed') })
    const enabling = f.manager.enableEffect('effect')
    const result = expect(enabling).rejects.toMatchObject({ payload: { context: { cancelled: true } } })
    await flush()
    await f.manager.dispose()
    await result
    pending.resolve()
    await flush()
    expect(f.release).toHaveBeenCalledTimes(1)
    expect(f.diagnostics.getSnapshot().recentErrors).toEqual(expect.arrayContaining([
      expect.objectContaining({ action: 'cleanup', context: { cleanupErrors: expect.any(Array) } }),
    ]))
  })

  for (const stage of ['acquire', 'create', 'provider-acquire'] as const) {
    it(`releases confirmed first-pipeline resources while second ${stage} remains pending`, async () => {
      const f = fixture()
      f.manager.unregisterEffect('effect')
      const pending = deferred()
      const secondRelease = vi.fn()
      f.manager.registerPipeline({ id: 'second', kind: 'compute', release: secondRelease,
        acquire: stage === 'acquire' ? () => pending.promise : undefined })
      const hook = stage === 'create' ? f.provider.createPipeline : f.provider.acquirePipeline
      if (stage !== 'acquire') hook.mockImplementation((context) => context.pipeline.pipelineId === 'second' ? pending.promise : undefined)
      f.manager.registerEffect({ id: 'effect', enable: f.enable, disable: f.disable, provider: f.provider,
        pipelineBindings: [{ pipelineId: 'pipeline' }, { pipelineId: 'second' }] })
      const enabling = f.manager.enableEffect('effect')
      const result = expect(enabling).rejects.toMatchObject({ payload: { context: { cancelled: true } } })
      await flush()
      await f.manager.dispose()
      await result
      expect(f.release).toHaveBeenCalledTimes(1)
      expect(secondRelease).not.toHaveBeenCalled()
      const firstProviderCount = stage === 'acquire' ? 0 : 1
      expect(f.provider.releasePipeline).toHaveBeenCalledTimes(firstProviderCount)
      expect(f.provider.disposePipeline).toHaveBeenCalledTimes(firstProviderCount)
      pending.resolve()
      await flush()
      expect(f.release).toHaveBeenCalledTimes(1)
      expect(secondRelease).toHaveBeenCalledTimes(1)
      expect(f.provider.disposePipeline).toHaveBeenCalledTimes(stage === 'acquire' ? 0 : 2)
      expect(f.provider.releasePipeline).toHaveBeenCalledTimes(stage === 'provider-acquire' ? 2 : firstProviderCount)
      expect(f.enable).not.toHaveBeenCalled()
    })
  }

  it('restores other post-processing bindings and releases claims when a restoration setter throws', async () => {
    const pp = {
      state: { enabled: false, toneMappingExposure: 1 },
      setEnabled: vi.fn((value: boolean) => { pp.state.enabled = value }),
      setToneMappingExposure: vi.fn((value: number) => { pp.state.toneMappingExposure = value }),
    }
    const f = fixture(pp)
    f.manager.unregisterEffect('effect')
    f.manager.registerEffect({ id: 'effect', enable: f.enable, disable: f.disable, provider: f.provider,
      pipelineBindings: [{ pipelineId: 'pipeline' }], postProcessingBindings: [
        { id: 'enabled', kind: 'enabled', value: true },
        { id: 'exposure', kind: 'tone-mapping-exposure', value: 2 },
      ] })
    await f.manager.enableEffect('effect')
    pp.setToneMappingExposure.mockImplementationOnce(() => { throw new Error('restore exposure') })
    await expect(f.manager.disableEffect('effect')).rejects.toMatchObject({ payload: { context: { cleanupErrors: expect.any(Array) } } })
    expect(pp.state.enabled).toBe(false)
    expect(f.release).toHaveBeenCalledTimes(1)
    expect(f.manager.state).toMatchObject({ activeBindingCount: 0, activePostProcessingBindingCount: 0 })
    f.manager.registerEffect({ id: 'next', enable: vi.fn(), postProcessingBindings: [
      { id: 'enabled', kind: 'enabled', value: true },
    ] })
    await f.manager.enableEffect('next')
    expect(f.manager.state.enabledEffectCount).toBe(1)
  })

  it('rolls back a partially applied coordination setter and preserves its error', async () => {
    const failure = new Error('partial setter')
    const pp = {
      state: { enabled: false },
      setEnabled: vi.fn((value: boolean) => { pp.state.enabled = value }),
    }
    const f = fixture(pp)
    pp.setEnabled.mockImplementationOnce((value) => { pp.state.enabled = value; throw failure })
    f.manager.unregisterEffect('effect')
    f.manager.registerEffect({ id: 'effect', enable: f.enable, pipelineBindings: [{ pipelineId: 'pipeline' }],
      postProcessingBindings: [{ id: 'enabled', kind: 'enabled', value: true }] })
    await expect(f.manager.enableEffect('effect')).rejects.toMatchObject({ payload: { cause: failure } })
    expect(pp.state.enabled).toBe(false)
    expect(f.release).toHaveBeenCalledTimes(1)
    expect(f.manager.state.activePostProcessingBindingCount).toBe(0)
  })
})
