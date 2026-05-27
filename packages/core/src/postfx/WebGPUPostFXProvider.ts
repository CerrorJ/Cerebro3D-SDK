import type {
  WebGPUPostFXEffectPipelineBindingSnapshot,
  WebGPUPostFXProvider as WebGPUPostFXProviderContract,
  WebGPUPostFXProviderApplyResult,
  WebGPUPostFXProviderEffectContext,
  WebGPUPostFXProviderPipelineContext,
} from './types'

export interface WebGPUPostFXProviderDevice {
  createShaderModule?(
    descriptor: WebGPUPostFXShaderModuleDescriptor
  ): WebGPUPostFXShaderModule
  createComputePipeline?(
    descriptor: WebGPUPostFXComputePipelineDescriptor
  ): WebGPUPostFXComputePipeline
  createRenderPipeline?(
    descriptor: WebGPUPostFXRenderPipelineDescriptor
  ): WebGPUPostFXRenderPipeline
  createCommandEncoder?(
    descriptor?: WebGPUPostFXCommandEncoderDescriptor
  ): WebGPUPostFXCommandEncoder
  pushErrorScope?(filter: WebGPUPostFXErrorScopeFilter): void
  popErrorScope?(): Promise<WebGPUPostFXGPUError | null>
  queue?: WebGPUPostFXQueue
}

export type WebGPUPostFXErrorScopeFilter = 'validation' | 'out-of-memory' | 'internal'

export interface WebGPUPostFXGPUError {
  message?: string
}

export interface WebGPUPostFXShaderModuleDescriptor {
  label?: string
  code: string
}

export interface WebGPUPostFXComputePipelineDescriptor {
  label?: string
  layout?: 'auto'
  compute: {
    module: WebGPUPostFXShaderModule
    entryPoint: string
  }
}

export interface WebGPUPostFXRenderPipelineDescriptor {
  label?: string
  layout?: 'auto'
  fragment?: {
    module: WebGPUPostFXShaderModule
    entryPoint: string
    targets: WebGPUPostFXColorTargetState[]
  }
  depthStencil?: WebGPUPostFXDepthStencilState
}

export interface WebGPUPostFXCommandEncoderDescriptor {
  label?: string
}

export interface WebGPUPostFXComputePassDescriptor {
  label?: string
}

export interface WebGPUPostFXRenderPassDescriptor {
  label?: string
  colorAttachments?: WebGPUPostFXRenderPassColorAttachment[]
  depthStencilAttachment?: WebGPUPostFXRenderPassDepthStencilAttachment
}

export interface WebGPUPostFXRenderPassColorAttachment {
  view: WebGPUPostFXTextureView
  loadOp: 'load' | 'clear'
  storeOp: 'store' | 'discard'
  clearValue?: unknown
}

export interface WebGPUPostFXRenderPassDepthStencilAttachment {
  view: WebGPUPostFXTextureView
  depthLoadOp?: 'load' | 'clear'
  depthStoreOp?: 'store' | 'discard'
  depthClearValue?: number
}

export interface WebGPUPostFXColorTargetState {
  format: string
  blend?: WebGPUPostFXBlendState
}

export interface WebGPUPostFXDepthStencilState {
  format: string
}

export interface WebGPUPostFXBlendState {
  mode: 'replace' | 'alpha' | 'additive'
}

export interface WebGPUPostFXShaderModule {}

export interface WebGPUPostFXComputePipeline {}

export interface WebGPUPostFXRenderPipeline {}

export interface WebGPUPostFXTextureView {}

export interface WebGPUPostFXCommandEncoder {
  beginComputePass?(
    descriptor?: WebGPUPostFXComputePassDescriptor
  ): WebGPUPostFXComputePassEncoder
  beginRenderPass(descriptor: WebGPUPostFXRenderPassDescriptor): WebGPUPostFXRenderPassEncoder
  finish(): WebGPUPostFXCommandBuffer
}

export interface WebGPUPostFXComputePassEncoder {
  setPipeline(pipeline: WebGPUPostFXComputePipeline): void
  dispatchWorkgroups(x: number, y?: number, z?: number): void
  end(): void
}

export interface WebGPUPostFXRenderPassEncoder {
  setPipeline(pipeline: WebGPUPostFXRenderPipeline): void
  draw(vertexCount: number, instanceCount?: number, firstVertex?: number, firstInstance?: number): void
  end(): void
}

export interface WebGPUPostFXCommandBuffer {}

export interface WebGPUPostFXQueue {
  submit(commandBuffers: WebGPUPostFXCommandBuffer[]): void
  onSubmittedWorkDone?(): Promise<void>
}

export interface WebGPUPostFXProviderPipelineRuntime {
  pipeline: WebGPUPostFXEffectPipelineBindingSnapshot
  shaderModule: WebGPUPostFXShaderModule | null
  computePipeline: WebGPUPostFXComputePipeline | null
  renderPipeline: WebGPUPostFXRenderPipeline | null
  createdPipeline: boolean
  reusedPipeline: boolean
  commandEncoder: WebGPUPostFXCommandEncoder | null
  computePass: WebGPUPostFXComputePassEncoder | null
  renderPass: WebGPUPostFXRenderPassEncoder | null
  commandBuffer: WebGPUPostFXCommandBuffer | null
  submittedWorkDone: Promise<void> | null
  gpuErrorScope: Promise<WebGPUPostFXGPUError | null> | null
  gpuError: WebGPUPostFXGPUError | null
  acquired: boolean
}

export interface WebGPUPostFXProviderEffectRuntime {
  pipelines: WebGPUPostFXProviderPipelineRuntime[]
}

export interface WebGPUPostFXProviderOptions {
  device: WebGPUPostFXProviderDevice | (() => WebGPUPostFXProviderDevice | null)
  defaultColorFormat?: string
  autoDispatch?: boolean
  autoRender?: boolean
  reusePipelines?: boolean
  awaitSubmittedWorkDone?: boolean
  errorScope?: WebGPUPostFXErrorScopeFilter | null
  awaitErrorScope?: boolean
  renderVertexCount?: number
  renderInstanceCount?: number
  renderPassDescriptor?(
    context: WebGPUPostFXProviderPipelineContext,
    runtime: WebGPUPostFXProviderPipelineRuntime
  ): WebGPUPostFXRenderPassDescriptor
  createPipeline?(
    context: WebGPUPostFXProviderPipelineContext,
    runtime: WebGPUPostFXProviderPipelineRuntime
  ): void | Promise<void>
  acquirePipeline?(
    context: WebGPUPostFXProviderPipelineContext,
    runtime: WebGPUPostFXProviderPipelineRuntime
  ): void | Promise<void>
  applyEffect?(
    context: WebGPUPostFXProviderEffectContext,
    runtime: WebGPUPostFXProviderEffectRuntime
  ): void | WebGPUPostFXProviderApplyResult | Promise<void | WebGPUPostFXProviderApplyResult>
  releasePipeline?(
    context: WebGPUPostFXProviderPipelineContext,
    runtime: WebGPUPostFXProviderPipelineRuntime
  ): void | Promise<void>
  disposePipeline?(
    context: WebGPUPostFXProviderPipelineContext,
    runtime: WebGPUPostFXProviderPipelineRuntime
  ): void | Promise<void>
}

interface WebGPUPostFXProviderEffectRuntimeEntry {
  pipelines: Map<string, WebGPUPostFXProviderPipelineRuntime>
}

interface WebGPUPostFXProviderPipelineCacheEntry {
  shaderModule: WebGPUPostFXShaderModule | null
  computePipeline: WebGPUPostFXComputePipeline | null
  renderPipeline: WebGPUPostFXRenderPipeline | null
}

export function createWebGPUPostFXProvider(
  options: WebGPUPostFXProviderOptions
): WebGPUPostFXProviderContract {
  const effects = new Map<string, WebGPUPostFXProviderEffectRuntimeEntry>()
  const pipelineCache = new Map<string, WebGPUPostFXProviderPipelineCacheEntry>()

  return {
    async createPipeline(context: WebGPUPostFXProviderPipelineContext): Promise<void> {
      const effectRuntime = getOrCreateEffectRuntime(effects, context)
      const runtime = createPipelineRuntime(context, options, pipelineCache)
      effectRuntime.pipelines.set(context.pipeline.pipelineId, runtime)
      await options.createPipeline?.(clonePipelineContext(context), runtime)
    },

    async acquirePipeline(context: WebGPUPostFXProviderPipelineContext): Promise<void> {
      const runtime = getPipelineRuntime(effects, context)
      runtime.acquired = true
      await options.acquirePipeline?.(clonePipelineContext(context), runtime)
    },

    async applyEffect(
      context: WebGPUPostFXProviderEffectContext
    ): Promise<WebGPUPostFXProviderApplyResult> {
      const runtime = getEffectRuntime(effects, context)
      await executeEffectCommands(context, runtime, options)
      const pipelines = [...runtime.pipelines.values()]
      const result = await options.applyEffect?.(cloneEffectContext(context), {
        pipelines,
      })

      return (
        result ?? {
          status:
            options.autoDispatch === true || options.autoRender === true
              ? 'applied'
              : 'deferred',
          label: context.effectLabel ?? context.effectId,
          metrics: {
            pipelineCount: pipelines.length,
            postProcessingBindingCount: context.postProcessingBindings.length,
            computePipelineCount: pipelines.filter(
              (pipeline) => pipeline.computePipeline !== null
            ).length,
            renderPipelineCount: pipelines.filter(
              (pipeline) => pipeline.renderPipeline !== null
            ).length,
            createdPipelineCount: pipelines.filter(
              (pipeline) => pipeline.createdPipeline
            ).length,
            reusedPipelineCount: pipelines.filter(
              (pipeline) => pipeline.reusedPipeline
            ).length,
            submittedCommandBufferCount: pipelines.filter(
              (pipeline) => pipeline.commandBuffer !== null
            ).length,
            gpuErrorCount: pipelines.filter((pipeline) => pipeline.gpuError !== null).length,
          },
          messages:
            options.autoDispatch === true || options.autoRender === true
              ? ['WebGPU post-FX provider commands were submitted.']
              : ['WebGPU post-FX provider runtime was prepared without auto command submission.'],
        }
      )
    },

    async releasePipeline(context: WebGPUPostFXProviderPipelineContext): Promise<void> {
      const runtime = getPipelineRuntime(effects, context)
      runtime.acquired = false
      await options.releasePipeline?.(clonePipelineContext(context), runtime)
    },

    async disposePipeline(context: WebGPUPostFXProviderPipelineContext): Promise<void> {
      const runtime = getPipelineRuntime(effects, context)
      await options.disposePipeline?.(clonePipelineContext(context), runtime)
      const effectRuntime = getEffectRuntime(effects, context)
      effectRuntime.pipelines.delete(context.pipeline.pipelineId)

      if (effectRuntime.pipelines.size === 0) {
        effects.delete(toEffectRuntimeKey(context))
      }
    },
  }
}

function createPipelineRuntime(
  context: WebGPUPostFXProviderPipelineContext,
  options: WebGPUPostFXProviderOptions,
  pipelineCache: Map<string, WebGPUPostFXProviderPipelineCacheEntry>
): WebGPUPostFXProviderPipelineRuntime {
  const descriptor = context.pipeline.providerDescriptor

  if (!descriptor?.shaderCode) {
    return {
      pipeline: clonePipelineBinding(context.pipeline),
      shaderModule: null,
      computePipeline: null,
      renderPipeline: null,
      commandEncoder: null,
      computePass: null,
      renderPass: null,
      createdPipeline: false,
      reusedPipeline: false,
      commandBuffer: null,
      submittedWorkDone: null,
      gpuErrorScope: null,
      gpuError: null,
      acquired: false,
    }
  }

  const device = resolveDevice(options)
  const reusableRuntime =
    options.reusePipelines === true
      ? pipelineCache.get(toPipelineCacheKey(context.pipeline)) ?? null
      : null

  if (reusableRuntime) {
    return {
      pipeline: clonePipelineBinding(context.pipeline),
      shaderModule: reusableRuntime.shaderModule,
      computePipeline: reusableRuntime.computePipeline,
      renderPipeline: reusableRuntime.renderPipeline,
      commandEncoder: null,
      computePass: null,
      renderPass: null,
      createdPipeline: false,
      reusedPipeline: true,
      commandBuffer: null,
      submittedWorkDone: null,
      gpuErrorScope: null,
      gpuError: null,
      acquired: false,
    }
  }

  if (!device.createShaderModule) {
    throw new Error(
      'WebGPUPostFXProvider requires createShaderModule for shader-backed provider descriptors.'
    )
  }

  const shaderModule = device.createShaderModule({
    label: descriptor.label ?? context.pipeline.pipelineLabel ?? undefined,
    code: descriptor.shaderCode,
  })
  const computePipeline =
    context.pipeline.pipelineKind === 'compute'
      ? createComputePipeline(context, shaderModule, device)
      : null
  const renderPipeline =
    context.pipeline.pipelineKind === 'render'
      ? createRenderPipeline(context, shaderModule, device, options)
      : null

  if (options.reusePipelines === true) {
    pipelineCache.set(toPipelineCacheKey(context.pipeline), {
      shaderModule,
      computePipeline,
      renderPipeline,
    })
  }

  return {
    pipeline: clonePipelineBinding(context.pipeline),
    shaderModule,
    computePipeline,
    renderPipeline,
    commandEncoder: null,
    computePass: null,
    renderPass: null,
    createdPipeline: computePipeline !== null || renderPipeline !== null,
    reusedPipeline: false,
    commandBuffer: null,
    submittedWorkDone: null,
    gpuErrorScope: null,
    gpuError: null,
    acquired: false,
  }
}

function toPipelineCacheKey(pipeline: WebGPUPostFXEffectPipelineBindingSnapshot): string {
  const descriptor = pipeline.providerDescriptor

  return JSON.stringify({
    pipelineKind: pipeline.pipelineKind,
    stage: pipeline.stage,
    label: descriptor?.label ?? null,
    shaderCode: descriptor?.shaderCode ?? null,
    entryPoint: descriptor?.entryPoint ?? null,
    workgroups: descriptor?.workgroups ?? null,
    colorFormat: descriptor?.colorFormat ?? null,
    depthFormat: descriptor?.depthFormat ?? null,
    blendMode: descriptor?.blendMode ?? null,
  })
}

async function executeEffectCommands(
  context: WebGPUPostFXProviderEffectContext,
  runtime: WebGPUPostFXProviderEffectRuntimeEntry,
  options: WebGPUPostFXProviderOptions
): Promise<void> {
  if (options.autoDispatch !== true && options.autoRender !== true) {
    return
  }

  for (const pipelineRuntime of runtime.pipelines.values()) {
    if (
      options.autoDispatch === true &&
      pipelineRuntime.pipeline.pipelineKind === 'compute'
    ) {
      await executeComputeCommands(context, pipelineRuntime, options)
    }

    if (
      options.autoRender === true &&
      pipelineRuntime.pipeline.pipelineKind === 'render'
    ) {
      await executeRenderCommands(context, pipelineRuntime, options)
    }
  }
}

async function executeComputeCommands(
  context: WebGPUPostFXProviderEffectContext,
  runtime: WebGPUPostFXProviderPipelineRuntime,
  options: WebGPUPostFXProviderOptions
): Promise<void> {
  const descriptor = runtime.pipeline.providerDescriptor

  if (!runtime.computePipeline || !descriptor?.workgroups) {
    throw new Error(
      'WebGPUPostFXProvider requires a compute pipeline and workgroups before auto dispatch can run.'
    )
  }

  const device = resolveCommandDevice(options)
  beginGPUErrorScope(device, options)
  const commandEncoder = device.createCommandEncoder({
    label: descriptor.label ?? runtime.pipeline.pipelineLabel ?? context.effectId,
  })

  if (!commandEncoder.beginComputePass) {
    throw new Error('WebGPUPostFXProvider requires beginComputePass for auto dispatch.')
  }

  const computePass = commandEncoder.beginComputePass({
    label: descriptor.label ?? runtime.pipeline.pipelineLabel ?? context.effectId,
  })
  computePass.setPipeline(runtime.computePipeline)
  computePass.dispatchWorkgroups(...descriptor.workgroups)
  computePass.end()
  await submitCommandBuffer(device, commandEncoder, runtime, options)
  runtime.computePass = computePass

  if (options.awaitSubmittedWorkDone === true && runtime.submittedWorkDone) {
    await runtime.submittedWorkDone
  }
}

async function executeRenderCommands(
  context: WebGPUPostFXProviderEffectContext,
  runtime: WebGPUPostFXProviderPipelineRuntime,
  options: WebGPUPostFXProviderOptions
): Promise<void> {
  if (!runtime.renderPipeline) {
    throw new Error('WebGPUPostFXProvider requires a render pipeline before auto render can run.')
  }

  if (!options.renderPassDescriptor) {
    throw new Error('WebGPUPostFXProvider requires renderPassDescriptor for auto render.')
  }

  const device = resolveCommandDevice(options)
  beginGPUErrorScope(device, options)
  const commandEncoder = device.createCommandEncoder({
    label:
      runtime.pipeline.providerDescriptor?.label ??
      runtime.pipeline.pipelineLabel ??
      context.effectId,
  })
  const pipelineContext = toPipelineContextFromEffectContext(context, runtime.pipeline)
  const renderPass = commandEncoder.beginRenderPass(
    options.renderPassDescriptor(pipelineContext, runtime)
  )
  renderPass.setPipeline(runtime.renderPipeline)
  renderPass.draw(options.renderVertexCount ?? 3, options.renderInstanceCount ?? 1)
  renderPass.end()
  await submitCommandBuffer(device, commandEncoder, runtime, options)
  runtime.renderPass = renderPass

  if (options.awaitSubmittedWorkDone === true && runtime.submittedWorkDone) {
    await runtime.submittedWorkDone
  }
}

function resolveCommandDevice(
  options: WebGPUPostFXProviderOptions
): WebGPUPostFXProviderDevice & {
  createCommandEncoder: NonNullable<WebGPUPostFXProviderDevice['createCommandEncoder']>
  queue: WebGPUPostFXQueue
} {
  const device = resolveDevice(options)

  if (!device.createCommandEncoder || !device.queue) {
    throw new Error(
      'WebGPUPostFXProvider requires createCommandEncoder and queue.submit for command submission.'
    )
  }

  return device as WebGPUPostFXProviderDevice & {
    createCommandEncoder: NonNullable<WebGPUPostFXProviderDevice['createCommandEncoder']>
    queue: WebGPUPostFXQueue
  }
}

function beginGPUErrorScope(
  device: WebGPUPostFXProviderDevice,
  options: WebGPUPostFXProviderOptions
): void {
  if (!options.errorScope) {
    return
  }

  if (!device.pushErrorScope || !device.popErrorScope) {
    throw new Error(
      'WebGPUPostFXProvider requires pushErrorScope and popErrorScope when errorScope is enabled.'
    )
  }

  device.pushErrorScope(options.errorScope)
}

function popGPUErrorScope(
  device: WebGPUPostFXProviderDevice,
  runtime: WebGPUPostFXProviderPipelineRuntime,
  options: WebGPUPostFXProviderOptions
): Promise<WebGPUPostFXGPUError | null> | null {
  if (!options.errorScope) {
    return null
  }

  if (!device.popErrorScope) {
    throw new Error(
      'WebGPUPostFXProvider requires popErrorScope when errorScope is enabled.'
    )
  }

  return device.popErrorScope().then(
    (error) => {
      runtime.gpuError = error
      return error
    },
    (error: WebGPUPostFXGPUError) => {
      runtime.gpuError = error
      return error
    }
  )
}

async function submitCommandBuffer(
  device: WebGPUPostFXProviderDevice & {
    createCommandEncoder: NonNullable<WebGPUPostFXProviderDevice['createCommandEncoder']>
    queue: WebGPUPostFXQueue
  },
  commandEncoder: WebGPUPostFXCommandEncoder,
  runtime: WebGPUPostFXProviderPipelineRuntime,
  options: WebGPUPostFXProviderOptions
): Promise<void> {
  const commandBuffer = commandEncoder.finish()
  device.queue.submit([commandBuffer])
  runtime.commandEncoder = commandEncoder
  runtime.commandBuffer = commandBuffer
  runtime.submittedWorkDone = device.queue.onSubmittedWorkDone?.() ?? null
  runtime.gpuErrorScope = popGPUErrorScope(device, runtime, options)

  if (options.awaitErrorScope === true && runtime.gpuErrorScope) {
    const gpuError = await runtime.gpuErrorScope

    if (gpuError) {
      throw new Error(
        `WebGPUPostFXProvider GPU ${options.errorScope ?? 'validation'} error: ${gpuError.message ?? String(gpuError)}`
      )
    }
  }
}

function createComputePipeline(
  context: WebGPUPostFXProviderPipelineContext,
  shaderModule: WebGPUPostFXShaderModule,
  device: WebGPUPostFXProviderDevice
): WebGPUPostFXComputePipeline {
  const descriptor = context.pipeline.providerDescriptor

  if (!descriptor?.entryPoint || !device.createComputePipeline) {
    throw new Error(
      'WebGPUPostFXProvider requires createComputePipeline and entryPoint for compute pipeline descriptors.'
    )
  }

  return device.createComputePipeline({
    label: descriptor.label ?? context.pipeline.pipelineLabel ?? undefined,
    layout: 'auto',
    compute: {
      module: shaderModule,
      entryPoint: descriptor.entryPoint,
    },
  })
}

function createRenderPipeline(
  context: WebGPUPostFXProviderPipelineContext,
  shaderModule: WebGPUPostFXShaderModule,
  device: WebGPUPostFXProviderDevice,
  options: WebGPUPostFXProviderOptions
): WebGPUPostFXRenderPipeline {
  const descriptor = context.pipeline.providerDescriptor

  if (!descriptor?.entryPoint || !device.createRenderPipeline) {
    throw new Error(
      'WebGPUPostFXProvider requires createRenderPipeline and entryPoint for render pipeline descriptors.'
    )
  }

  const pipelineDescriptor: WebGPUPostFXRenderPipelineDescriptor = {
    label: descriptor.label ?? context.pipeline.pipelineLabel ?? undefined,
    layout: 'auto',
    fragment: {
      module: shaderModule,
      entryPoint: descriptor.entryPoint,
      targets: [
        {
          format: descriptor.colorFormat ?? options.defaultColorFormat ?? 'rgba8unorm',
          blend: descriptor.blendMode ? { mode: descriptor.blendMode } : undefined,
        },
      ],
    },
  }

  if (descriptor.depthFormat) {
    pipelineDescriptor.depthStencil = {
      format: descriptor.depthFormat,
    }
  }

  return device.createRenderPipeline(pipelineDescriptor)
}

function resolveDevice(options: WebGPUPostFXProviderOptions): WebGPUPostFXProviderDevice {
  const device = typeof options.device === 'function' ? options.device() : options.device

  if (!device) {
    throw new Error('WebGPUPostFXProvider requires an available WebGPU device.')
  }

  return device
}

function getOrCreateEffectRuntime(
  effects: Map<string, WebGPUPostFXProviderEffectRuntimeEntry>,
  context: { effectId: string; enableCount: number }
): WebGPUPostFXProviderEffectRuntimeEntry {
  const key = toEffectRuntimeKey(context)
  const runtime =
    effects.get(key) ??
    ({
      pipelines: new Map(),
    } satisfies WebGPUPostFXProviderEffectRuntimeEntry)

  effects.set(key, runtime)
  return runtime
}

function getEffectRuntime(
  effects: Map<string, WebGPUPostFXProviderEffectRuntimeEntry>,
  context: { effectId: string; enableCount: number }
): WebGPUPostFXProviderEffectRuntimeEntry {
  const runtime = effects.get(toEffectRuntimeKey(context))

  if (!runtime) {
    throw new Error(
      `WebGPUPostFXProvider effect "${context.effectId}" enable "${context.enableCount}" has no provider runtime.`
    )
  }

  return runtime
}

function getPipelineRuntime(
  effects: Map<string, WebGPUPostFXProviderEffectRuntimeEntry>,
  context: WebGPUPostFXProviderPipelineContext
): WebGPUPostFXProviderPipelineRuntime {
  const runtime = getEffectRuntime(effects, context).pipelines.get(context.pipeline.pipelineId)

  if (!runtime) {
    throw new Error(
      `WebGPUPostFXProvider pipeline "${context.pipeline.pipelineId}" has no provider runtime.`
    )
  }

  return runtime
}

function toEffectRuntimeKey(context: { effectId: string; enableCount: number }): string {
  return `${context.effectId}:${context.enableCount}`
}

function cloneEffectContext(
  context: WebGPUPostFXProviderEffectContext
): WebGPUPostFXProviderEffectContext {
  return {
    ...context,
    pipelineBindings: context.pipelineBindings.map(clonePipelineBinding),
    postProcessingBindings: context.postProcessingBindings.map((binding) => ({
      ...binding,
    })),
  }
}

function clonePipelineContext(
  context: WebGPUPostFXProviderPipelineContext
): WebGPUPostFXProviderPipelineContext {
  return {
    ...cloneEffectContext(context),
    pipeline: clonePipelineBinding(context.pipeline),
  }
}

function toPipelineContextFromEffectContext(
  context: WebGPUPostFXProviderEffectContext,
  pipeline: WebGPUPostFXEffectPipelineBindingSnapshot
): WebGPUPostFXProviderPipelineContext {
  return {
    ...context,
    pipelineBindings: context.pipelineBindings.map(clonePipelineBinding),
    postProcessingBindings: context.postProcessingBindings.map((binding) => ({
      ...binding,
    })),
    pipeline: clonePipelineBinding(pipeline),
  }
}

function clonePipelineBinding(
  pipeline: WebGPUPostFXEffectPipelineBindingSnapshot
): WebGPUPostFXEffectPipelineBindingSnapshot {
  return {
    ...pipeline,
    providerDescriptor: pipeline.providerDescriptor
      ? {
          ...pipeline.providerDescriptor,
          workgroups: pipeline.providerDescriptor.workgroups
            ? [...pipeline.providerDescriptor.workgroups]
            : null,
        }
      : null,
  }
}
