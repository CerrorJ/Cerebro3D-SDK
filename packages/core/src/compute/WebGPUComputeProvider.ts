import type {
  ComputeProvider,
  ComputeProviderDispatchContext,
  ComputeProviderDispatchResult,
  ComputeProviderResourceContext,
  ComputeProviderRuntimeViewContext,
  ComputeTaskDispatchSnapshot,
  ComputeTaskResourceBindingSnapshot,
  ComputeTaskRuntimeBindingSnapshot,
  ComputeTextureExtent,
} from './types'

export interface WebGPUComputeProviderDevice {
  createBuffer(descriptor: WebGPUComputeBufferDescriptor): WebGPUComputeBuffer
  createTexture(descriptor: WebGPUComputeTextureDescriptor): WebGPUComputeTexture
  createShaderModule?(descriptor: WebGPUComputeShaderModuleDescriptor): WebGPUComputeShaderModule
  createPipelineLayout?(
    descriptor: WebGPUComputePipelineLayoutDescriptor
  ): WebGPUComputePipelineLayout
  createComputePipeline?(descriptor: WebGPUComputePipelineDescriptor): WebGPUComputePipeline
  createBindGroupLayout?(
    descriptor: WebGPUComputeBindGroupLayoutDescriptor
  ): WebGPUComputeBindGroupLayout
  createBindGroup?(descriptor: WebGPUComputeBindGroupDescriptor): WebGPUComputeBindGroup
  createCommandEncoder?(
    descriptor?: WebGPUComputeCommandEncoderDescriptor
  ): WebGPUComputeCommandEncoder
  queue?: WebGPUComputeQueue
}

export interface WebGPUComputeBufferDescriptor {
  label?: string
  size: number
  usage: number
}

export interface WebGPUComputeTextureDescriptor {
  label?: string
  size: ComputeTextureExtent
  format: string
  usage: number
}

export interface WebGPUComputeTextureViewDescriptor {
  label?: string
  format?: string
  dimension?: '1d' | '2d' | '2d-array' | '3d'
  baseMipLevel?: number
  mipLevelCount?: number
  baseArrayLayer?: number
  arrayLayerCount?: number
}

export interface WebGPUComputeShaderModuleDescriptor {
  label?: string
  code: string
}

export interface WebGPUComputePipelineDescriptor {
  label?: string
  layout?: WebGPUComputePipelineLayout | 'auto'
  compute: {
    module: WebGPUComputeShaderModule
    entryPoint: string
  }
}

export interface WebGPUComputePipelineLayoutDescriptor {
  label?: string
  bindGroupLayouts: WebGPUComputeBindGroupLayout[]
}

export interface WebGPUComputeBindGroupLayoutDescriptor {
  label?: string
  entries: WebGPUComputeBindGroupLayoutEntry[]
}

export interface WebGPUComputeBindGroupLayoutEntry {
  binding: number
  visibility: number
  buffer?: {
    type: 'storage' | 'read-only-storage'
  }
  storageTexture?: {
    access: 'read-only' | 'write-only' | 'read-write'
    format: string
  }
}

export interface WebGPUComputeBindGroupDescriptor {
  label?: string
  layout: WebGPUComputeBindGroupLayout
  entries: WebGPUComputeBindGroupEntry[]
}

export interface WebGPUComputeBindGroupEntry {
  binding: number
  resource: WebGPUComputeBindingResource
}

export interface WebGPUComputeCommandEncoderDescriptor {
  label?: string
}

export interface WebGPUComputePassDescriptor {
  label?: string
}

export type WebGPUComputeBindingResource =
  | WebGPUComputeBufferBinding
  | WebGPUComputeTexture
  | WebGPUComputeTextureView

export interface WebGPUComputeBufferBinding {
  buffer: WebGPUComputeBuffer
  offset?: number
  size?: number
}

export interface WebGPUComputeBuffer {
  destroy?(): void
}

export interface WebGPUComputeTexture {
  createView?(descriptor?: WebGPUComputeTextureViewDescriptor): WebGPUComputeTextureView
  destroy?(): void
}

export interface WebGPUComputeTextureView {}

export interface WebGPUComputeShaderModule {}

export interface WebGPUComputePipelineLayout {}

export interface WebGPUComputePipeline {}

export interface WebGPUComputeBindGroupLayout {}

export interface WebGPUComputeBindGroup {}

export interface WebGPUComputeBindGroupRuntime {
  group: number
  layout: WebGPUComputeBindGroupLayout
  bindGroup: WebGPUComputeBindGroup
}

export interface WebGPUComputeCommandEncoder {
  beginComputePass(descriptor?: WebGPUComputePassDescriptor): WebGPUComputePassEncoder
  finish(): WebGPUComputeCommandBuffer
}

export interface WebGPUComputePassEncoder {
  setPipeline(pipeline: WebGPUComputePipeline): void
  setBindGroup(index: number, bindGroup: WebGPUComputeBindGroup): void
  dispatchWorkgroups(x: number, y?: number, z?: number): void
  end(): void
}

export interface WebGPUComputeCommandBuffer {}

export interface WebGPUComputeQueue {
  submit(commandBuffers: WebGPUComputeCommandBuffer[]): void
  onSubmittedWorkDone?(): Promise<void>
}

export interface WebGPUComputeProviderResourceRuntime {
  resource: ComputeTaskResourceBindingSnapshot
  handle: WebGPUComputeBuffer | WebGPUComputeTexture
}

export interface WebGPUComputeProviderRuntimeView {
  runtimeBinding: ComputeTaskRuntimeBindingSnapshot
  resource: WebGPUComputeProviderResourceRuntime
  textureView: WebGPUComputeTextureView | null
}

export interface WebGPUComputeProviderDispatchRuntimeContext {
  resources: WebGPUComputeProviderResourceRuntime[]
  runtimeViews: WebGPUComputeProviderRuntimeView[]
  dispatch: ComputeTaskDispatchSnapshot | null
  dispatches: ComputeTaskDispatchSnapshot[]
  shaderModule: WebGPUComputeShaderModule | null
  pipelineLayout: WebGPUComputePipelineLayout | null
  pipeline: WebGPUComputePipeline | null
  bindGroupLayout: WebGPUComputeBindGroupLayout | null
  bindGroup: WebGPUComputeBindGroup | null
  bindGroups: WebGPUComputeBindGroupRuntime[]
  dispatchRuntimes: WebGPUComputeProviderDispatchPipelineRuntime[]
  commandEncoder: WebGPUComputeCommandEncoder | null
  computePass: WebGPUComputePassEncoder | null
  commandBuffer: WebGPUComputeCommandBuffer | null
  commandBuffers: WebGPUComputeCommandBuffer[]
  submittedWorkDone: Promise<void> | null
}

export interface WebGPUComputeProviderDispatchPipelineRuntime {
  shaderModule: WebGPUComputeShaderModule | null
  pipelineLayout: WebGPUComputePipelineLayout | null
  pipeline: WebGPUComputePipeline | null
  bindGroupLayout: WebGPUComputeBindGroupLayout | null
  bindGroup: WebGPUComputeBindGroup | null
  bindGroups: WebGPUComputeBindGroupRuntime[]
}

export interface WebGPUComputeProviderOptions {
  device: WebGPUComputeProviderDevice | (() => WebGPUComputeProviderDevice | null)
  autoDispatch?: boolean
  awaitSubmittedWorkDone?: boolean
  storageBufferUsage?: number
  storageTextureUsage?: number
  dispatch?(
    context: ComputeProviderDispatchContext,
    runtime: WebGPUComputeProviderDispatchRuntimeContext
  ): void | ComputeProviderDispatchResult | Promise<void | ComputeProviderDispatchResult>
}

interface WebGPUComputeTaskRuntime {
  resources: Map<string, WebGPUComputeProviderResourceRuntime>
  runtimeViews: Map<string, WebGPUComputeProviderRuntimeView>
}

const DEFAULT_STORAGE_BUFFER_USAGE = 0x80
const DEFAULT_STORAGE_TEXTURE_USAGE = 0x08
const DEFAULT_COMPUTE_VISIBILITY = 0x04

export function createWebGPUComputeProvider(
  options: WebGPUComputeProviderOptions
): ComputeProvider {
  const tasks = new Map<string, WebGPUComputeTaskRuntime>()

  return {
    createResource(context: ComputeProviderResourceContext): void {
      const device = resolveDevice(options)
      const runtime = getOrCreateTaskRuntime(tasks, context)
      const resource = cloneResource(context.resource)
      const handle =
        resource.resourceKind === 'storage-buffer'
          ? device.createBuffer(toBufferDescriptor(resource, options))
          : device.createTexture(toTextureDescriptor(resource, options))

      runtime.resources.set(resource.resourceId, {
        resource,
        handle,
      })
    },

    destroyResource(context: ComputeProviderResourceContext): void {
      const runtime = getTaskRuntime(tasks, context)
      const resource = runtime?.resources.get(context.resource.resourceId)

      if (!runtime || !resource) {
        return
      }

      resource.handle.destroy?.()
      runtime.resources.delete(context.resource.resourceId)
      deleteTaskRuntimeIfEmpty(tasks, context, runtime)
    },

    createRuntimeView(context: ComputeProviderRuntimeViewContext): void {
      const runtime = getOrCreateTaskRuntime(tasks, context)
      const resource = runtime.resources.get(context.runtimeBinding.resourceId)

      if (!resource) {
        throw new Error(
          `WebGPUComputeProvider runtime view "${context.runtimeBinding.id}" references an uncreated resource "${context.runtimeBinding.resourceId}".`
        )
      }

      runtime.runtimeViews.set(context.runtimeBinding.id, {
        runtimeBinding: cloneRuntimeBinding(context.runtimeBinding),
        resource,
        textureView: createTextureView(context.runtimeBinding, resource),
      })
    },

    disposeRuntimeView(context: ComputeProviderRuntimeViewContext): void {
      const runtime = getTaskRuntime(tasks, context)

      if (!runtime) {
        return
      }

      runtime.runtimeViews.delete(context.runtimeBinding.id)
      deleteTaskRuntimeIfEmpty(tasks, context, runtime)
    },

    async dispatchTask(
      context: ComputeProviderDispatchContext
    ): Promise<ComputeProviderDispatchResult> {
      const runtime = getTaskRuntime(tasks, context)

      if (!runtime) {
        throw new Error(
          `WebGPUComputeProvider task "${context.taskId}" attempt "${context.attempt}" has no provider runtime.`
        )
      }

      const dispatchRuntime = createDispatchRuntime(context, runtime, options)

      if (options.autoDispatch === true) {
        await executeDispatchCommands(context, dispatchRuntime, options)
      }

      const customResult = await options.dispatch?.(
        {
          ...context,
          dispatch: context.dispatch
            ? {
                ...context.dispatch,
                workgroups: [...context.dispatch.workgroups],
              }
            : null,
          dispatches: context.dispatches.map((dispatch) => ({
            ...dispatch,
            workgroups: [...dispatch.workgroups],
            bindings: dispatch.bindings.map((binding) => ({ ...binding })),
          })),
          resourceBindings: context.resourceBindings.map(cloneResource),
          runtimeBindings: context.runtimeBindings.map(cloneRuntimeBinding),
        },
        dispatchRuntime
      )

      return (
        customResult ?? {
          status: options.autoDispatch === true ? 'completed' : 'deferred',
          label: context.dispatch?.label ?? 'webgpu-compute-dispatch',
          metrics: {
            resourceCount: dispatchRuntime.resources.length,
            runtimeBindingCount: dispatchRuntime.runtimeViews.length,
            dispatchCount: dispatchRuntime.dispatches.length,
            bindGroupCount: dispatchRuntime.bindGroups.length,
            workgroupCount: context.dispatch?.workgroups ?? null,
            submittedCommandBufferCount: dispatchRuntime.commandBuffers.length,
          },
          messages:
            options.autoDispatch === true
              ? ['WebGPU compute dispatch commands were encoded.']
              : ['WebGPU compute dispatch runtime was prepared without auto dispatch.'],
        }
      )
    },
  }
}

function executeDispatchCommands(
  _context: ComputeProviderDispatchContext,
  runtime: WebGPUComputeProviderDispatchRuntimeContext,
  options: WebGPUComputeProviderOptions
): Promise<void> {
  if (runtime.dispatches.length === 0) {
    return Promise.resolve()
  }

  const device = resolveDevice(options)

  if (!device.createCommandEncoder || !device.queue) {
    throw new Error(
      'WebGPUComputeProvider requires createCommandEncoder and queue.submit for auto dispatch.'
    )
  }

  for (let index = 0; index < runtime.dispatches.length; index += 1) {
    const dispatch = runtime.dispatches[index]
    const pipelineRuntime = runtime.dispatchRuntimes[index]

    if (!dispatch || !pipelineRuntime?.pipeline) {
      throw new Error(
        'WebGPUComputeProvider requires a compute pipeline before auto dispatch can run.'
      )
    }

    const commandEncoder = device.createCommandEncoder({
      label: dispatch.label ?? undefined,
    })
    const computePass = commandEncoder.beginComputePass({
      label: dispatch.label ?? undefined,
    })

    computePass.setPipeline(pipelineRuntime.pipeline)

    for (const bindGroup of pipelineRuntime.bindGroups) {
      computePass.setBindGroup(bindGroup.group, bindGroup.bindGroup)
    }

    computePass.dispatchWorkgroups(...dispatch.workgroups)
    computePass.end()

    const commandBuffer = commandEncoder.finish()
    device.queue.submit([commandBuffer])
    runtime.commandEncoder = commandEncoder
    runtime.computePass = computePass
    runtime.commandBuffer = commandBuffer
    runtime.commandBuffers.push(commandBuffer)
  }

  if (device.queue.onSubmittedWorkDone) {
    runtime.submittedWorkDone = device.queue.onSubmittedWorkDone()
  }

  if (options.awaitSubmittedWorkDone === true && runtime.submittedWorkDone) {
    return runtime.submittedWorkDone
  }

  return Promise.resolve()
}

function createDispatchRuntime(
  context: ComputeProviderDispatchContext,
  runtime: WebGPUComputeTaskRuntime,
  options: WebGPUComputeProviderOptions
): WebGPUComputeProviderDispatchRuntimeContext {
  const dispatches = context.dispatches.map(cloneDispatch)
  const dispatchRuntimes = dispatches.map((dispatch) =>
    createPipelineRuntime(dispatch, runtime, options)
  )
  const primaryPipelineRuntime = dispatchRuntimes[0] ?? {
    shaderModule: null,
    pipelineLayout: null,
    pipeline: null,
    bindGroupLayout: null,
    bindGroup: null,
    bindGroups: [],
  }

  return {
    resources: [...runtime.resources.values()],
    runtimeViews: [...runtime.runtimeViews.values()],
    dispatch: context.dispatch ? cloneDispatch(context.dispatch) : null,
    dispatches,
    dispatchRuntimes,
    shaderModule: primaryPipelineRuntime.shaderModule,
    pipelineLayout: primaryPipelineRuntime.pipelineLayout,
    pipeline: primaryPipelineRuntime.pipeline,
    bindGroupLayout: primaryPipelineRuntime.bindGroupLayout,
    bindGroup: primaryPipelineRuntime.bindGroup,
    bindGroups: dispatchRuntimes.flatMap((dispatchRuntime) => dispatchRuntime.bindGroups),
    commandEncoder: null,
    computePass: null,
    commandBuffer: null,
    commandBuffers: [],
    submittedWorkDone: null,
  }
}

function createPipelineRuntime(
  dispatch: ComputeTaskDispatchSnapshot,
  runtime: WebGPUComputeTaskRuntime,
  options: WebGPUComputeProviderOptions
): {
  shaderModule: WebGPUComputeShaderModule
  pipelineLayout: WebGPUComputePipelineLayout | null
  pipeline: WebGPUComputePipeline
  bindGroupLayout: WebGPUComputeBindGroupLayout | null
  bindGroup: WebGPUComputeBindGroup | null
  bindGroups: WebGPUComputeBindGroupRuntime[]
} {
  const device = resolveDevice(options)

  if (!device.createShaderModule || !device.createComputePipeline) {
    throw new Error(
      'WebGPUComputeProvider requires createShaderModule and createComputePipeline for shader dispatch metadata.'
    )
  }

  const shaderModule = device.createShaderModule({
    label: dispatch.label ?? undefined,
    code: dispatch.shaderCode,
  })
  const bindGroupRuntime =
    dispatch.bindings.length > 0
      ? createBindGroupRuntime(dispatch, runtime, device)
      : {
          bindGroupLayout: null,
          bindGroup: null,
          bindGroups: [],
        }
  const pipelineLayout = createPipelineLayout(dispatch, bindGroupRuntime.bindGroups, device)
  const pipelineDescriptor: WebGPUComputePipelineDescriptor = {
    label: dispatch.label ?? undefined,
    compute: {
      module: shaderModule,
      entryPoint: dispatch.entryPoint,
    },
  }

  if (pipelineLayout) {
    pipelineDescriptor.layout = pipelineLayout
  }

  const pipeline = device.createComputePipeline(pipelineDescriptor)

  return {
    shaderModule,
    pipelineLayout,
    pipeline,
    bindGroupLayout: bindGroupRuntime.bindGroupLayout,
    bindGroup: bindGroupRuntime.bindGroup,
    bindGroups: bindGroupRuntime.bindGroups,
  }
}

function createBindGroupRuntime(
  dispatch: ComputeTaskDispatchSnapshot,
  runtime: WebGPUComputeTaskRuntime,
  device: WebGPUComputeProviderDevice
): {
  bindGroupLayout: WebGPUComputeBindGroupLayout
  bindGroup: WebGPUComputeBindGroup
  bindGroups: WebGPUComputeBindGroupRuntime[]
} {
  if (!device.createBindGroupLayout || !device.createBindGroup) {
    throw new Error(
      'WebGPUComputeProvider requires createBindGroupLayout and createBindGroup for dispatch binding metadata.'
    )
  }

  const createBindGroupLayout = device.createBindGroupLayout
  const createBindGroup = device.createBindGroup
  const bindGroups = Array.from(groupDispatchBindings(dispatch.bindings).entries()).map(
    ([group, bindings]) => {
      const entries = bindings.map((binding) => {
        const runtimeView = runtime.runtimeViews.get(binding.runtimeBindingId)

        if (!runtimeView) {
          throw new Error(
            `WebGPUComputeProvider dispatch binding references an uncreated runtime view "${binding.runtimeBindingId}".`
          )
        }

        return toBindGroupLayoutEntry(binding, runtimeView)
      })
      const label = toBindGroupLabel(dispatch, group)
      const bindGroupLayout = createBindGroupLayout({
        label,
        entries,
      })
      const bindGroup = createBindGroup({
        label,
        layout: bindGroupLayout,
        entries: bindings.map((binding) => {
          const runtimeView = runtime.runtimeViews.get(binding.runtimeBindingId)

          if (!runtimeView) {
            throw new Error(
              `WebGPUComputeProvider dispatch binding references an uncreated runtime view "${binding.runtimeBindingId}".`
            )
          }

          return {
            binding: binding.binding,
            resource: toBindGroupEntryResource(runtimeView),
          }
        }),
      })

      return {
        group,
        layout: bindGroupLayout,
        bindGroup,
      }
    }
  )
  const primaryBindGroup = bindGroups.find((bindGroup) => bindGroup.group === 0) ?? bindGroups[0]

  if (!primaryBindGroup) {
    throw new Error(
      'WebGPUComputeProvider requires at least one dispatch binding to create bind groups.'
    )
  }

  return {
    bindGroupLayout: primaryBindGroup.layout,
    bindGroup: primaryBindGroup.bindGroup,
    bindGroups,
  }
}

function createPipelineLayout(
  dispatch: ComputeTaskDispatchSnapshot,
  bindGroups: WebGPUComputeBindGroupRuntime[],
  device: WebGPUComputeProviderDevice
): WebGPUComputePipelineLayout | null {
  if (bindGroups.length === 0 || !device.createPipelineLayout) {
    return null
  }

  return device.createPipelineLayout({
    label: dispatch.label ?? undefined,
    bindGroupLayouts: bindGroups.map((bindGroup) => bindGroup.layout),
  })
}

function groupDispatchBindings(
  bindings: ComputeTaskDispatchSnapshot['bindings']
): Map<number, ComputeTaskDispatchSnapshot['bindings']> {
  const groups = new Map<number, ComputeTaskDispatchSnapshot['bindings']>()

  for (const binding of bindings) {
    const group = binding.group
    const groupBindings = groups.get(group) ?? []

    groupBindings.push(binding)
    groups.set(group, groupBindings)
  }

  return new Map([...groups.entries()].sort(([left], [right]) => left - right))
}

function toBindGroupLabel(dispatch: ComputeTaskDispatchSnapshot, group: number): string | undefined {
  if (dispatch.label === null) {
    return undefined
  }

  return group === 0 ? dispatch.label : `${dispatch.label}:group-${group}`
}

function toBindGroupLayoutEntry(
  binding: ComputeTaskDispatchSnapshot['bindings'][number],
  runtimeView: WebGPUComputeProviderRuntimeView
): WebGPUComputeBindGroupLayoutEntry {
  const visibility = binding.visibility ?? DEFAULT_COMPUTE_VISIBILITY

  if (runtimeView.runtimeBinding.kind === 'buffer-range') {
    return {
      binding: binding.binding,
      visibility,
      buffer: {
        type: runtimeView.runtimeBinding.access === 'read' ? 'read-only-storage' : 'storage',
      },
    }
  }

  return {
    binding: binding.binding,
    visibility,
    storageTexture: {
      access: toStorageTextureAccess(runtimeView.runtimeBinding.access),
      format: runtimeView.runtimeBinding.format ?? 'rgba8unorm',
    },
  }
}

function toBindGroupEntryResource(
  runtimeView: WebGPUComputeProviderRuntimeView
): WebGPUComputeBindingResource {
  if (runtimeView.runtimeBinding.kind === 'buffer-range') {
    return {
      buffer: runtimeView.resource.handle as WebGPUComputeBuffer,
      offset: runtimeView.runtimeBinding.byteOffset ?? undefined,
      size: runtimeView.runtimeBinding.byteLength ?? undefined,
    }
  }

  return runtimeView.textureView ?? (runtimeView.resource.handle as WebGPUComputeTexture)
}

function createTextureView(
  runtimeBinding: ComputeTaskRuntimeBindingSnapshot,
  resource: WebGPUComputeProviderResourceRuntime
): WebGPUComputeTextureView | null {
  if (runtimeBinding.kind !== 'texture-region') {
    return null
  }

  const texture = resource.handle as WebGPUComputeTexture

  if (!texture.createView) {
    return null
  }

  return texture.createView(toTextureViewDescriptor(runtimeBinding))
}

function toTextureViewDescriptor(
  runtimeBinding: ComputeTaskRuntimeBindingSnapshot
): WebGPUComputeTextureViewDescriptor {
  return {
    label: runtimeBinding.id,
    format: runtimeBinding.format ?? undefined,
    dimension: toTextureViewDimension(runtimeBinding),
    baseMipLevel: 0,
    mipLevelCount: 1,
    baseArrayLayer: runtimeBinding.origin?.[2] ?? 0,
    arrayLayerCount: runtimeBinding.size?.[2] ?? 1,
  }
}

function toTextureViewDimension(
  runtimeBinding: ComputeTaskRuntimeBindingSnapshot
): WebGPUComputeTextureViewDescriptor['dimension'] {
  const depthOrArrayLayers =
    runtimeBinding.textureExtent?.[2] ?? runtimeBinding.size?.[2] ?? 1

  return depthOrArrayLayers > 1 ? '2d-array' : '2d'
}

function toStorageTextureAccess(
  access: ComputeTaskRuntimeBindingSnapshot['access']
): 'read-only' | 'write-only' | 'read-write' {
  if (access === 'read') {
    return 'read-only'
  }

  if (access === 'write') {
    return 'write-only'
  }

  return 'read-write'
}

function resolveDevice(options: WebGPUComputeProviderOptions): WebGPUComputeProviderDevice {
  const device = typeof options.device === 'function' ? options.device() : options.device

  if (!device) {
    throw new Error('WebGPUComputeProvider requires an available GPUDevice.')
  }

  return device
}

function toBufferDescriptor(
  resource: ComputeTaskResourceBindingSnapshot,
  options: WebGPUComputeProviderOptions
): WebGPUComputeBufferDescriptor {
  if (resource.size === null || resource.size <= 0) {
    throw new Error(
      `WebGPUComputeProvider storage-buffer resource "${resource.resourceId}" requires positive size metadata.`
    )
  }

  return {
    label: resource.resourceLabel ?? resource.resourceId,
    size: resource.size,
    usage: options.storageBufferUsage ?? DEFAULT_STORAGE_BUFFER_USAGE,
  }
}

function toTextureDescriptor(
  resource: ComputeTaskResourceBindingSnapshot,
  options: WebGPUComputeProviderOptions
): WebGPUComputeTextureDescriptor {
  if (!resource.format) {
    throw new Error(
      `WebGPUComputeProvider storage-texture resource "${resource.resourceId}" requires format metadata.`
    )
  }

  if (!resource.textureExtent) {
    throw new Error(
      `WebGPUComputeProvider storage-texture resource "${resource.resourceId}" requires textureExtent metadata.`
    )
  }

  return {
    label: resource.resourceLabel ?? resource.resourceId,
    size: [...resource.textureExtent],
    format: resource.format,
    usage: options.storageTextureUsage ?? DEFAULT_STORAGE_TEXTURE_USAGE,
  }
}

function getOrCreateTaskRuntime(
  tasks: Map<string, WebGPUComputeTaskRuntime>,
  context: { taskId: string; attempt: number }
): WebGPUComputeTaskRuntime {
  const key = toTaskRuntimeKey(context)
  const runtime =
    tasks.get(key) ??
    ({
      resources: new Map(),
      runtimeViews: new Map(),
    } satisfies WebGPUComputeTaskRuntime)

  tasks.set(key, runtime)
  return runtime
}

function getTaskRuntime(
  tasks: Map<string, WebGPUComputeTaskRuntime>,
  context: { taskId: string; attempt: number }
): WebGPUComputeTaskRuntime | null {
  return tasks.get(toTaskRuntimeKey(context)) ?? null
}

function deleteTaskRuntimeIfEmpty(
  tasks: Map<string, WebGPUComputeTaskRuntime>,
  context: { taskId: string; attempt: number },
  runtime: WebGPUComputeTaskRuntime
): void {
  if (runtime.resources.size === 0 && runtime.runtimeViews.size === 0) {
    tasks.delete(toTaskRuntimeKey(context))
  }
}

function toTaskRuntimeKey(context: { taskId: string; attempt: number }): string {
  return `${context.taskId}:${context.attempt}`
}

function cloneResource(
  resource: ComputeTaskResourceBindingSnapshot
): ComputeTaskResourceBindingSnapshot {
  return {
    ...resource,
    textureExtent: resource.textureExtent ? [...resource.textureExtent] : null,
  }
}

function cloneDispatch(dispatch: ComputeTaskDispatchSnapshot): ComputeTaskDispatchSnapshot {
  return {
    ...dispatch,
    workgroups: [...dispatch.workgroups],
    bindings: dispatch.bindings.map((binding) => ({ ...binding })),
  }
}

function cloneRuntimeBinding(
  binding: ComputeTaskRuntimeBindingSnapshot
): ComputeTaskRuntimeBindingSnapshot {
  return {
    ...binding,
    origin: binding.origin ? [...binding.origin] : null,
    size: binding.size ? [...binding.size] : null,
    textureExtent: binding.textureExtent ? [...binding.textureExtent] : null,
  }
}
