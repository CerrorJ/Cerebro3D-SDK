import type {
  ComputeProvider,
  ComputeProviderDispatchContext,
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
  createComputePipeline?(descriptor: WebGPUComputePipelineDescriptor): WebGPUComputePipeline
  createBindGroupLayout?(
    descriptor: WebGPUComputeBindGroupLayoutDescriptor
  ): WebGPUComputeBindGroupLayout
  createBindGroup?(descriptor: WebGPUComputeBindGroupDescriptor): WebGPUComputeBindGroup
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

export interface WebGPUComputeShaderModuleDescriptor {
  label?: string
  code: string
}

export interface WebGPUComputePipelineDescriptor {
  label?: string
  compute: {
    module: WebGPUComputeShaderModule
    entryPoint: string
  }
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

export type WebGPUComputeBindingResource =
  | WebGPUComputeBufferBinding
  | WebGPUComputeTexture

export interface WebGPUComputeBufferBinding {
  buffer: WebGPUComputeBuffer
  offset?: number
  size?: number
}

export interface WebGPUComputeBuffer {
  destroy?(): void
}

export interface WebGPUComputeTexture {
  destroy?(): void
}

export interface WebGPUComputeShaderModule {}

export interface WebGPUComputePipeline {}

export interface WebGPUComputeBindGroupLayout {}

export interface WebGPUComputeBindGroup {}

export interface WebGPUComputeProviderResourceRuntime {
  resource: ComputeTaskResourceBindingSnapshot
  handle: WebGPUComputeBuffer | WebGPUComputeTexture
}

export interface WebGPUComputeProviderRuntimeView {
  runtimeBinding: ComputeTaskRuntimeBindingSnapshot
  resource: WebGPUComputeProviderResourceRuntime
}

export interface WebGPUComputeProviderDispatchRuntimeContext {
  resources: WebGPUComputeProviderResourceRuntime[]
  runtimeViews: WebGPUComputeProviderRuntimeView[]
  dispatch: ComputeTaskDispatchSnapshot | null
  shaderModule: WebGPUComputeShaderModule | null
  pipeline: WebGPUComputePipeline | null
  bindGroupLayout: WebGPUComputeBindGroupLayout | null
  bindGroup: WebGPUComputeBindGroup | null
}

export interface WebGPUComputeProviderOptions {
  device: WebGPUComputeProviderDevice | (() => WebGPUComputeProviderDevice | null)
  storageBufferUsage?: number
  storageTextureUsage?: number
  dispatch?(
    context: ComputeProviderDispatchContext,
    runtime: WebGPUComputeProviderDispatchRuntimeContext
  ): void | Promise<void>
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

    async dispatchTask(context: ComputeProviderDispatchContext): Promise<void> {
      const runtime = getTaskRuntime(tasks, context)

      if (!runtime) {
        throw new Error(
          `WebGPUComputeProvider task "${context.taskId}" attempt "${context.attempt}" has no provider runtime.`
        )
      }

      await options.dispatch?.(
        {
          ...context,
          dispatch: context.dispatch
            ? {
                ...context.dispatch,
                workgroups: [...context.dispatch.workgroups],
              }
            : null,
          resourceBindings: context.resourceBindings.map(cloneResource),
          runtimeBindings: context.runtimeBindings.map(cloneRuntimeBinding),
        },
        createDispatchRuntime(context, runtime, options)
      )
    },
  }
}

function createDispatchRuntime(
  context: ComputeProviderDispatchContext,
  runtime: WebGPUComputeTaskRuntime,
  options: WebGPUComputeProviderOptions
): WebGPUComputeProviderDispatchRuntimeContext {
  const pipelineRuntime = context.dispatch
    ? createPipelineRuntime(context.dispatch, runtime, options)
    : {
        shaderModule: null,
        pipeline: null,
        bindGroupLayout: null,
        bindGroup: null,
      }

  return {
    resources: [...runtime.resources.values()],
    runtimeViews: [...runtime.runtimeViews.values()],
    dispatch: context.dispatch
      ? {
          ...context.dispatch,
          workgroups: [...context.dispatch.workgroups],
        }
      : null,
    shaderModule: pipelineRuntime.shaderModule,
    pipeline: pipelineRuntime.pipeline,
    bindGroupLayout: pipelineRuntime.bindGroupLayout,
    bindGroup: pipelineRuntime.bindGroup,
  }
}

function createPipelineRuntime(
  dispatch: ComputeTaskDispatchSnapshot,
  runtime: WebGPUComputeTaskRuntime,
  options: WebGPUComputeProviderOptions
): {
  shaderModule: WebGPUComputeShaderModule
  pipeline: WebGPUComputePipeline
  bindGroupLayout: WebGPUComputeBindGroupLayout | null
  bindGroup: WebGPUComputeBindGroup | null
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
  const pipeline = device.createComputePipeline({
    label: dispatch.label ?? undefined,
    compute: {
      module: shaderModule,
      entryPoint: dispatch.entryPoint,
    },
  })
  const bindGroupRuntime =
    dispatch.bindings.length > 0
      ? createBindGroupRuntime(dispatch, runtime, device)
      : {
          bindGroupLayout: null,
          bindGroup: null,
        }

  return {
    shaderModule,
    pipeline,
    bindGroupLayout: bindGroupRuntime.bindGroupLayout,
    bindGroup: bindGroupRuntime.bindGroup,
  }
}

function createBindGroupRuntime(
  dispatch: ComputeTaskDispatchSnapshot,
  runtime: WebGPUComputeTaskRuntime,
  device: WebGPUComputeProviderDevice
): {
  bindGroupLayout: WebGPUComputeBindGroupLayout
  bindGroup: WebGPUComputeBindGroup
} {
  if (!device.createBindGroupLayout || !device.createBindGroup) {
    throw new Error(
      'WebGPUComputeProvider requires createBindGroupLayout and createBindGroup for dispatch binding metadata.'
    )
  }

  const entries = dispatch.bindings.map((binding) => {
    const runtimeView = runtime.runtimeViews.get(binding.runtimeBindingId)

    if (!runtimeView) {
      throw new Error(
        `WebGPUComputeProvider dispatch binding references an uncreated runtime view "${binding.runtimeBindingId}".`
      )
    }

    return toBindGroupLayoutEntry(binding, runtimeView)
  })
  const bindGroupLayout = device.createBindGroupLayout({
    label: dispatch.label ?? undefined,
    entries,
  })
  const bindGroup = device.createBindGroup({
    label: dispatch.label ?? undefined,
    layout: bindGroupLayout,
    entries: dispatch.bindings.map((binding) => {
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
    bindGroupLayout,
    bindGroup,
  }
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

  return runtimeView.resource.handle as WebGPUComputeTexture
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
