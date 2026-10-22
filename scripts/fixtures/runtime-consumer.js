import {
  CerebroEngine, SDK_VERSION, createRapierPhysicsProvider, createWebGPUComputeProvider,
} from '@cerebro3d/core'
import { exercisePostFX } from './gpu-postfx-consumer.js'
import { exerciseThreeTSL } from './three-tsl-consumer.js'

const triangle = 'o ReleaseTriangle\nv 0 0 0\nv 1 0 0\nv 0 1 0\nf 1 2 3\n'
const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve))
function check(condition, message) {
  if (!condition) throw new Error(message)
}

export async function exerciseViewer(host, options = {}) {
  const backend = options.backend ?? 'webgl'
  const cycles = options.cycles ?? 1
  const soakMs = options.soakMs ?? 0
  const timings = []
  const memorySamples = []
  const providerSamples = []
  const sentinel = document.createElement('span')
  sentinel.textContent = 'Host-owned content'
  host.append(sentinel)
  const url = URL.createObjectURL(new Blob([triangle], { type: 'text/plain' }))
  const started = performance.now()
  let advanced = null
  try {
    for (let cycle = 0; cycle < cycles; cycle++) {
      const cycleStarted = performance.now()
      let engine
      try {
        engine = await CerebroEngine.create(host, {
          renderer: { backend, pixelRatio: 1 },
          diagnostics: { logLevel: 'error' },
        })
        check(engine.state === 'running', 'Engine did not start')
        check(engine.capabilities.state.backend === backend, 'Requested backend was not selected')
        await engine.assets.loadModelFromURL(url, 'obj')
        check(engine.scene.summary.loadedModelCount === 1, 'Model did not enter scene')
        check(engine.selection.selectByName('ReleaseTriangle'), 'Could not select real OBJ mesh')
        check(engine.materials.applyColorToSelection('#ff6600'), 'Material change failed')
        const measurement = engine.measurements.measureDistanceBetweenPoints([0, 0, 0], [1, 0, 0], { id: 'release-distance' })
        check(measurement.distance === 1, 'Distance result is incorrect')
        const exported = engine.exporters.exportSceneJson({ createdAt: 1 })
        check(JSON.parse(exported.text).summary.loadedModelCount === 1, 'Scene export lost model')
        await nextFrame()
        await nextFrame()
        check(engine.performance.state.renderedFrameCount > 0, 'No frame was rendered')
        assertHealthy(engine)
        host.style.width = `${320 + cycle % 2}px`
        engine.render.resize()
        check(engine.render.viewport.width >= 320, 'Viewport resize failed')
        if (options.advanced && cycle === 0) advanced = await exerciseRealProviders(engine)
        if (cycle === 0 && soakMs > 0) {
          const soakStarted = performance.now()
          let iterations = 0
          let previousFrames = engine.performance.state.renderedFrameCount
          let lastSampleAt = performance.now()
          let lastProviderAt = performance.now()
          while (performance.now() - soakStarted < soakMs) {
            if (options.advanced && performance.now() - lastProviderAt >= 60_000) {
              const providers = await exerciseRealProviders(engine)
              providerSamples.push({ elapsedMs: performance.now() - soakStarted, ...providers })
              lastProviderAt = performance.now()
            }
            engine.selection.selectByName('ReleaseTriangle')
            engine.materials.setWireframeOnSelection(iterations % 2 === 0)
            engine.scene.serialize()
            engine.measurements.clearAll()
            engine.measurements.measureDistanceBetweenPoints([0, 0, 0], [1, 0, 0])
            if (performance.now() - lastSampleAt >= 5_000) {
              assertHealthy(engine)
              check(engine.performance.state.renderedFrameCount > previousFrames, 'Render loop made no progress during soak')
              previousFrames = engine.performance.state.renderedFrameCount
              memorySamples.push({ elapsedMs: performance.now() - soakStarted, ...sampleResources(engine) })
              window.__CEREBRO3D_RELEASE_PROGRESS__ = { cycle: cycle + 1, cycles,
                soakElapsedMs: performance.now() - soakStarted, renderedFrameCount: previousFrames,
                samples: memorySamples.length, providerChecks: providerSamples.length }
              lastSampleAt = performance.now()
            }
            iterations++
            await new Promise((resolve) => setTimeout(resolve, 100))
          }
          memorySamples.push({ elapsedMs: performance.now() - soakStarted, ...sampleResources(engine) })
          assertHealthy(engine)
        }
        engine.assets.clear()
        check(engine.scene.summary.loadedModelCount === 0, 'Clear left loaded models')
      } finally {
        if (engine) {
          await Promise.all([engine.dispose(), engine.dispose()])
          check(engine.state === 'disposed', 'Dispose did not complete')
        }
      }
      check(host.contains(sentinel), 'SDK removed host-owned DOM')
      check(host.querySelectorAll('canvas').length === 0, 'Canvas leaked after disposal')
      timings.push(performance.now() - cycleStarted)
      if (cycle % 10 === 0) window.__CEREBRO3D_RELEASE_PROGRESS__ = { cycle: cycle + 1, cycles, elapsedMs: performance.now() - started }
    }
    // Consecutive resource counts are a deterministic leak signal; JS heap is recorded as an observation.
    if (memorySamples.length > 1) {
      const first = memorySamples[0]
      const last = memorySamples.at(-1)
      check(last.loadedModelCount === first.loadedModelCount, 'Model count grew during soak')
      check(last.measurementCount <= 1, 'Measurement state grew without bound')
      check(last.geometries <= first.geometries + 1, 'GPU geometry count grew during soak')
      check(last.textures <= first.textures + 1, 'GPU texture count grew during soak')
    }
    const archiveGuard = await verifyDistributedArchiveGuard(host, backend)
    return { ok: true, sdkVersion: SDK_VERSION, backend, cycles, soakMs, archiveGuard, elapsedMs: performance.now() - started,
      cycleDurationMs: { min: Math.min(...timings), max: Math.max(...timings), mean: timings.reduce((a, b) => a + b, 0) / timings.length },
      memorySamples, providerSamples, advanced, userAgent: navigator.userAgent }
  } finally {
    URL.revokeObjectURL(url)
    sentinel.remove()
  }
}

async function verifyDistributedArchiveGuard(host, backend) {
  const engine = await CerebroEngine.create(host, { renderer: { backend, pixelRatio: 1 }, diagnostics: { logLevel: 'fatal' } })
  try {
    let rejected = null
    try { await engine.assets.loadModelFromURL('data:application/octet-stream;base64,AAAA', '3mf') }
    catch (error) { rejected = error.payload?.code }
    check(rejected === 'C3D-ASSET-002', `Distributed 3MF parse guard did not reject invalid archive: ${rejected}`)
    return { ok: true, code: rejected }
  } finally { await engine.dispose() }
}

function sampleResources(engine) {
  const info = engine.performance.state.renderInfo
  return { loadedModelCount: engine.scene.summary.loadedModelCount,
    measurementCount: engine.measurements.state.count,
    geometries: info?.geometries ?? 0, textures: info?.textures ?? 0,
    renderedFrameCount: engine.performance.state.renderedFrameCount,
    heapBytes: performance.memory?.usedJSHeapSize ?? null }
}

function assertHealthy(engine) {
  check(engine.state === 'running', 'Engine is not running')
  const errors = engine.diagnostics.getSnapshot().recentErrors.filter((error) =>
    ['error', 'fatal'].includes(error.level) && error.recovered !== true)
  check(errors.length === 0, `Unrecovered SDK errors: ${errors.map((error) => `${error.code}:${error.message}`).join('; ')}`)
}

async function exerciseRealProviders(engine) {
  engine.physics.registerBackend({ id: 'release-rapier', kind: 'rigid-body', provider: createRapierPhysicsProvider() })
  engine.physics.registerWorld({ id: 'release-world', simulation: { gravity: [0, -9.81, 0], fixedTimeStepSeconds: 1 / 60 },
    backendBindings: [{ backendId: 'release-rapier', required: true }] })
  const object = engine.scene.serialize().objects.flatMap((root) => root.children).find((child) => child.name === 'ReleaseTriangle')
  check(object, 'Physics fixture mesh missing')
  engine.physics.registerBody({ id: 'release-body', worldId: 'release-world', objectId: object.id,
    objectName: 'ReleaseTriangle', bodyType: 'dynamic', mass: 1, shape: { kind: 'box', size: [1, 1, 1] } })
  await engine.physics.startWorld('release-world')
  for (let i = 0; i < 60; i++) await engine.physics.stepWorld('release-world', 1 / 60)
  const physics = engine.physics.state.worlds.find((world) => world.id === 'release-world')
  check(physics?.stepCount === 60, 'Rapier did not step')
  check(physics.recentStepMetrics, 'Rapier metrics missing')
  await engine.physics.stopWorld('release-world')
  check(engine.physics.unregisterBody('release-body'), 'Physics body cleanup failed')
  check(engine.physics.unregisterWorld('release-world'), 'Physics world cleanup failed')
  check(engine.physics.unregisterBackend('release-rapier'), 'Physics backend cleanup failed')
  const result = { physics: { ok: true, steps: physics.stepCount, metrics: physics.recentStepMetrics }, gpu: null }
  if (engine.capabilities.state.backend !== 'webgpu') return result
  check(navigator.gpu, 'WebGPU API unavailable')
  const adapter = await navigator.gpu.requestAdapter()
  check(adapter, 'No WebGPU adapter')
  const device = await adapter.requestDevice()
  let output = null
  const readback = device.createBuffer({ size: 16, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ })
  try {
    const provider = createWebGPUComputeProvider({ device, autoDispatch: true, awaitSubmittedWorkDone: true,
      errorScope: 'validation', awaitErrorScope: true, reusePipelines: true, reuseBindGroupLayouts: true,
      storageBufferUsage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC,
      dispatch: async (_context, runtime) => {
        const encoder = device.createCommandEncoder()
        encoder.copyBufferToBuffer(runtime.resources[0].handle, 0, readback, 0, 16)
        device.queue.submit([encoder.finish()])
        await readback.mapAsync(GPUMapMode.READ)
        output = Array.from(new Uint32Array(readback.getMappedRange().slice(0)))
        readback.unmap()
      },
    })
    engine.compute.registerResource({ id: 'release-buffer', kind: 'storage-buffer', size: 16 })
    engine.compute.registerTask({ id: 'release-compute', provider,
      resourceBindings: [{ resourceId: 'release-buffer', alias: 'data', access: 'read-write' }],
      runtimeBindings: [{ id: 'release-range', kind: 'buffer-range', resourceAlias: 'data', byteLength: 16 }],
      dispatch: { shaderCode: '@group(0) @binding(0) var<storage, read_write> data: array<u32>; @compute @workgroup_size(1) fn main(@builtin(global_invocation_id) id: vec3<u32>) { data[id.x] = (id.x + 1u) * (id.x + 1u); }',
        workgroups: [4, 1, 1], bindings: [{ binding: 0, runtimeBindingId: 'release-range' }] }, run() {} })
    try { await engine.compute.runTask('release-compute') }
    catch (error) { throw new Error(`${error.message}: ${error.payload?.cause?.message ?? JSON.stringify(error.payload)}`) }
    check(JSON.stringify(output) === '[1,4,9,16]', `GPU readback mismatch: ${JSON.stringify(output)}`)
    const first = engine.compute.state.tasks.find((task) => task.id === 'release-compute').lastDispatchResult
    await engine.compute.runTask('release-compute')
    const second = engine.compute.state.tasks.find((task) => task.id === 'release-compute').lastDispatchResult
    check(second.metrics.reusedPipelineCount > 0, 'Pipeline was not reused')
    check(first.metrics.gpuErrorCount === 0 && second.metrics.gpuErrorCount === 0, 'GPU validation error')
    const info = adapter.info
    result.gpu = { ok: true, output, adapter: { vendor: info?.vendor, architecture: info?.architecture,
      device: info?.device, description: info?.description, isFallbackAdapter: info?.isFallbackAdapter ?? null },
      firstMetrics: first.metrics, reusedMetrics: second.metrics }
    engine.compute.unregisterTask('release-compute')
    engine.compute.unregisterResource('release-buffer')
    result.postfx = await exercisePostFX(engine)
    result.tsl = await exerciseThreeTSL(engine)
  } finally {
    readback.destroy()
    device.destroy()
  }
  return result
}

window.__CEREBRO3D_RELEASE__ = {
  run: (options) => exerciseViewer(document.querySelector('#viewer'), options),
}
