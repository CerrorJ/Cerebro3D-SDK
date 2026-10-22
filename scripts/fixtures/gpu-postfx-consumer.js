import { createWebGPUPostFXProvider } from '@cerebro3d/core'

function check(condition, message) {
  if (!condition) throw new Error(message)
}

const definitions = [
  { id: 'release-postfx-compute', kind: 'compute', stage: 'setup', providerDescriptor: {
    shaderCode: '@compute @workgroup_size(1) fn main() {}', entryPoint: 'main', workgroups: [1, 1, 1],
  } },
  { id: 'release-postfx-base', kind: 'render', stage: 'main', providerDescriptor: {
    shaderCode: '@fragment fn main() -> @location(0) vec4<f32> { return vec4<f32>(0.2, 0.4, 0.6, 1.0); }',
    entryPoint: 'main', colorFormat: 'rgba8unorm', blendMode: 'replace',
  } },
  { id: 'release-postfx-alpha', kind: 'render', stage: 'composite', providerDescriptor: {
    shaderCode: '@fragment fn main() -> @location(0) vec4<f32> { return vec4<f32>(0.0, 1.0, 0.0, 0.5); }',
    entryPoint: 'main', colorFormat: 'rgba8unorm', blendMode: 'alpha',
  } },
  { id: 'release-postfx-additive', kind: 'render', stage: 'composite', providerDescriptor: {
    shaderCode: '@fragment fn main() -> @location(0) vec4<f32> { return vec4<f32>(0.0, 0.0, 1.0, 0.25); }',
    entryPoint: 'main', colorFormat: 'rgba8unorm', depthFormat: 'depth24plus', blendMode: 'additive',
  } },
]

/** Uses a native GPUDevice: shader compilation, four submissions and pixel readback. */
export async function exercisePostFX(engine) {
  check(engine.capabilities.state.backend === 'webgpu', 'PostFX acceptance requires the real WebGPU backend')
  check(navigator.gpu, 'WebGPU unavailable')
  const adapter = await navigator.gpu.requestAdapter()
  check(adapter, 'PostFX acceptance could not acquire a WebGPU adapter')
  const device = await adapter.requestDevice()
  const errors = []
  device.addEventListener('uncapturederror', (event) => errors.push(event.error.message))
  const texture = device.createTexture({ size: [1, 1, 1], format: 'rgba8unorm', usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC })
  const depth = device.createTexture({ size: [1, 1, 1], format: 'depth24plus', usage: GPUTextureUsage.RENDER_ATTACHMENT })
  const readback = device.createBuffer({ size: 256, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ })
  const registered = []
  let effectRegistered = false
  const effectId = 'release-postfx-native'
  const provider = createWebGPUPostFXProvider({
    device, autoDispatch: true, autoRender: true, reusePipelines: true,
    awaitSubmittedWorkDone: true, errorScope: 'validation', awaitErrorScope: true,
    renderPassDescriptor(context) {
      return {
        colorAttachments: [{ view: texture.createView(), loadOp: context.pipeline.pipelineId === 'release-postfx-base' ? 'clear' : 'load', storeOp: 'store', clearValue: [0, 0, 0, 0] }],
        ...(context.pipeline.pipelineId === 'release-postfx-additive'
          ? { depthStencilAttachment: { view: depth.createView(), depthLoadOp: 'clear', depthStoreOp: 'store', depthClearValue: 1 } }
          : {}),
      }
    },
  })
  async function enableAndRead() {
    // Creation errors must also be observed, beyond the provider's command scopes.
    device.pushErrorScope('validation')
    try {
      await engine.webgpuPostfx.enableEffect(effectId)
      const encoder = device.createCommandEncoder()
      encoder.copyTextureToBuffer({ texture }, { buffer: readback, bytesPerRow: 256, rowsPerImage: 1 }, [1, 1, 1])
      device.queue.submit([encoder.finish()])
      await readback.mapAsync(GPUMapMode.READ)
      const pixel = Array.from(new Uint8Array(readback.getMappedRange().slice(0, 4)))
      readback.unmap()
      // RGBA8 rounding may differ by one unit after each blend pass.
      const expected = [26, 179, 140, 255]
      check(pixel.every((channel, index) => Math.abs(channel - expected[index]) <= 2), `PostFX pixel mismatch: ${JSON.stringify(pixel)}`)
      return pixel
    } finally {
      const validation = await device.popErrorScope()
      check(!validation, `PostFX GPU validation: ${validation?.message}`)
    }
  }
  try {
    for (const definition of definitions) {
      check(engine.webgpuPostfx.registerPipeline(definition), `PostFX pipeline registration failed: ${definition.id}`)
      registered.push(definition.id)
    }
    effectRegistered = engine.webgpuPostfx.registerEffect({
      id: effectId, provider, enable() {},
      pipelineBindings: definitions.map(({ id: pipelineId, stage }) => ({ pipelineId, stage })),
    })
    check(effectRegistered, 'PostFX effect registration failed')
    const firstPixel = await enableAndRead()
    const first = engine.webgpuPostfx.state.effects.find((effect) => effect.id === effectId)?.lastApplyResult
    check(first?.status === 'applied', 'Native PostFX effect did not apply')
    check(first.metrics.createdPipelineCount === 4, 'Native PostFX did not create four pipelines')
    check(first.metrics.submittedCommandBufferCount === 4, 'Native PostFX did not submit all four passes')
    await engine.webgpuPostfx.disableEffect(effectId)
    const secondPixel = await enableAndRead()
    const second = engine.webgpuPostfx.state.effects.find((effect) => effect.id === effectId)?.lastApplyResult
    check(second?.metrics.reusedPipelineCount === 4, 'Native PostFX pipelines were not reused')
    check(second.metrics.createdPipelineCount === 0, 'Native PostFX unexpectedly recreated cached pipelines')
    check(first.metrics.gpuErrorCount === 0 && second.metrics.gpuErrorCount === 0 && errors.length === 0, `Native PostFX errors: ${errors.join('; ')}`)
    check(JSON.stringify(firstPixel) === JSON.stringify(secondPixel), 'PostFX reuse changed pixel output')
    const info = adapter.info
    return {
      ok: true, scope: 'native-provider-offscreen-render-and-compute', firstPixel, reusedPixel: secondPixel,
      expectedPixel: [26, 179, 140, 255], tolerance: 2,
      firstMetrics: first.metrics, reusedMetrics: second.metrics,
      adapter: { vendor: info?.vendor, architecture: info?.architecture, device: info?.device, description: info?.description, isFallbackAdapter: info?.isFallbackAdapter ?? null },
    }
  } finally {
    try {
      if (effectRegistered) {
        await engine.webgpuPostfx.disableEffect(effectId)
        engine.webgpuPostfx.unregisterEffect(effectId)
      }
      for (const id of registered.reverse()) engine.webgpuPostfx.unregisterPipeline(id)
    } finally {
      readback.destroy()
      depth.destroy()
      texture.destroy()
      device.destroy()
    }
  }
}
