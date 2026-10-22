import { describe, expect, it, vi } from 'vitest'
import { createWebGPUComputeProvider, createWebGPUPostFXProvider } from '../src/index'
import type { WebGPUPostFXProviderPipelineContext, WebGPUPostFXRenderPipelineDescriptor, WebGPUPostFXShaderModuleDescriptor } from '../src/index'

// A browser's native device must satisfy the published provider contract.
function acceptsNativeDevice(device: GPUDevice) {
  return [createWebGPUPostFXProvider({ device }), createWebGPUComputeProvider({ device })]
}
void acceptsNativeDevice

function context(mode: 'replace' | 'alpha' | 'additive'): WebGPUPostFXProviderPipelineContext {
  const pipeline = {
    pipelineId: 'native-render', pipelineLabel: null, pipelineKind: 'render' as const,
    stage: 'composite' as const, alias: null,
    providerDescriptor: {
      label: null, shaderCode: '@fragment fn main() -> @location(0) vec4<f32> { return vec4<f32>(1.0); }',
      entryPoint: 'main', workgroups: null, colorFormat: 'rgba8unorm', depthFormat: 'depth24plus', blendMode: mode,
    },
  }
  return { backend: 'webgpu', effectId: 'native', effectLabel: null, enableCount: 1, pipeline, pipelineBindings: [pipeline], postProcessingBindings: [] }
}

describe('native WebGPU post-FX descriptor contract', () => {
  it.each(['replace', 'alpha', 'additive'] as const)('emits a complete native vertex/depth/%s descriptor', async (mode) => {
    const createShaderModule = vi.fn((_descriptor: WebGPUPostFXShaderModuleDescriptor) => ({}))
    const createRenderPipeline = vi.fn((_descriptor: WebGPUPostFXRenderPipelineDescriptor) => ({}))
    const provider = createWebGPUPostFXProvider({ device: { createShaderModule, createRenderPipeline } })
    await provider.createPipeline!(context(mode))
    const descriptor = createRenderPipeline.mock.calls[0]![0] as unknown as {
      vertex: { entryPoint: string },
      depthStencil: { depthWriteEnabled: boolean, depthCompare: string },
      fragment: { targets: { blend?: { color: { srcFactor: string, dstFactor: string }, alpha: { srcFactor: string } } }[] },
    }
    expect(descriptor.vertex.entryPoint).toBe('main')
    expect(createShaderModule.mock.calls[1]![0]).toMatchObject({ code: expect.stringContaining('@vertex fn main') })
    expect(descriptor.depthStencil).toEqual({ format: 'depth24plus', depthWriteEnabled: false, depthCompare: 'always' })
    const blend = descriptor.fragment.targets[0]!.blend
    if (mode === 'replace') expect(blend).toBeUndefined()
    else {
      expect(blend).not.toHaveProperty('mode')
      expect(blend?.color.srcFactor).toBe('src-alpha')
      expect(blend?.color.dstFactor).toBe(mode === 'alpha' ? 'one-minus-src-alpha' : 'one')
      expect(blend?.alpha.srcFactor).toBe('one')
    }
  })

  it('uses caller-supplied vertex WGSL and entry point', async () => {
    const createShaderModule = vi.fn((_descriptor: WebGPUPostFXShaderModuleDescriptor) => ({}))
    const createRenderPipeline = vi.fn((_descriptor: WebGPUPostFXRenderPipelineDescriptor) => ({}))
    const code = '@vertex fn custom_vertex() -> @builtin(position) vec4<f32> { return vec4<f32>(0.0); }'
    const provider = createWebGPUPostFXProvider({
      device: { createShaderModule, createRenderPipeline }, vertexShaderCode: code, vertexEntryPoint: 'custom_vertex',
    })
    await provider.createPipeline!(context('replace'))
    expect(createShaderModule).toHaveBeenLastCalledWith({ label: 'Cerebro3D PostFX vertex stage', code })
    expect(createRenderPipeline).toHaveBeenCalledWith(expect.objectContaining({ vertex: { module: {}, entryPoint: 'custom_vertex' } }))
  })

  it.each(['shader', 'pass', 'draw', 'submit'] as const)('pairs every GPU scope when %s throws and preserves the primary error', async (phase) => {
    const failure = new Error(`${phase} failed`)
    const pushErrorScope = vi.fn()
    const popErrorScope = vi.fn(async () => null)
    const provider = createWebGPUPostFXProvider({
      device: {
        createShaderModule() { if (phase === 'shader') throw failure; return {} },
        createRenderPipeline: () => ({}), pushErrorScope, popErrorScope,
        createCommandEncoder: () => ({
          beginRenderPass() {
            if (phase === 'pass') throw failure
            return { setPipeline() {}, draw() { if (phase === 'draw') throw failure }, end() {} }
          },
          finish: () => ({}),
        }),
        queue: { submit() { if (phase === 'submit') throw failure } },
      },
      autoRender: true, errorScope: 'validation', awaitErrorScope: true,
      renderPassDescriptor: () => ({ colorAttachments: [{ view: {}, loadOp: 'clear', storeOp: 'store' }] }),
    })
    const input = context('replace')
    if (phase === 'shader') {
      popErrorScope.mockRejectedValueOnce(new Error('scope cleanup failed'))
      await expect(provider.createPipeline!(input)).rejects.toBe(failure)
    } else {
      await provider.createPipeline!(input)
      popErrorScope.mockRejectedValueOnce(new Error('scope cleanup failed'))
      await expect(provider.applyEffect!(input)).rejects.toBe(failure)
    }
    expect(pushErrorScope).toHaveBeenCalledTimes(phase === 'shader' ? 1 : 2)
    expect(popErrorScope).toHaveBeenCalledTimes(phase === 'shader' ? 1 : 2)
  })

  it('releases a failed creation runtime and retries without reusing its invalid pipeline', async () => {
    const createRenderPipeline = vi.fn(() => ({}))
    const createPipeline = vi.fn(async (): Promise<void> => { throw new Error('creation callback failed') })
    const disposePipeline = vi.fn(async () => undefined)
    const provider = createWebGPUPostFXProvider({
      device: { createShaderModule: () => ({}), createRenderPipeline },
      reusePipelines: true, createPipeline, disposePipeline,
    })
    await expect(provider.createPipeline!(context('replace'))).rejects.toThrow('creation callback failed')
    expect(disposePipeline).toHaveBeenCalledOnce()
    createPipeline.mockResolvedValueOnce(undefined)
    await provider.createPipeline!(context('replace'))
    expect(createRenderPipeline).toHaveBeenCalledTimes(2)
  })

  it('deletes internal effect runtime even when the application dispose hook rejects', async () => {
    const failure = new Error('application dispose failed')
    const provider = createWebGPUPostFXProvider({
      device: { createShaderModule: () => ({}), createRenderPipeline: () => ({}) },
      disposePipeline: async () => { throw failure },
    })
    const input = context('replace')
    await provider.createPipeline!(input)
    await expect(provider.disposePipeline!(input)).rejects.toBe(failure)
    await expect(provider.acquirePipeline!(input)).rejects.toThrow('has no provider runtime')
    await expect(provider.createPipeline!(input)).resolves.toBeUndefined()
  })
})
