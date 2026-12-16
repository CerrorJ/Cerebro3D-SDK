# Runtime providers: application examples

These examples use the package-root API and real browser devices. For package
installation and framework lifecycle, see the [migration guide](../zh/stable-migration-guide.md).
Install `three@^0.183.2` as a direct application dependency when using
`three/webgpu` or `three/tsl`. The current SDK remains an alpha; these examples
describe implemented behavior rather than certify every device.

## Engine and native GPU ownership

Use HTTPS or localhost. The provider device may be separate from the engine's
rendering device. Create one provider per native device; replace the provider
after device loss instead of returning a different device from its resolver.

```ts
import { CerebroEngine } from '@cerebro3d/core'

const host = document.querySelector<HTMLElement>('#viewer')!
const engine = await CerebroEngine.create(host, {
  renderer: { backend: 'webgpu' },
})
const adapter = await navigator.gpu?.requestAdapter()
if (!adapter) throw new Error('No WebGPU adapter is available')
const device = await adapter.requestDevice()

// Application-owned devices outlive provider teardown.
async function shutdown() {
  try { await engine.dispose() } finally { device.destroy() }
}
```

Check `engine.capabilities.state` rather than assuming the requested backend
exists. Handle rejected calls and `renderContextLost`/`renderLoopFailed`; a
terminal engine fault requires a new engine instance.

## Compute with actual GPU readback

The native device needs no type cast. The runtime buffer handle is an adapter
handle, so its cast below follows from having supplied a native device.
`run` is the task lifecycle callback; the provider performs the WGSL dispatch.

```ts
import { createWebGPUComputeProvider } from '@cerebro3d/core'
import type { CerebroEngine, NativeWebGPUDevice } from '@cerebro3d/core'

export async function squares(engine: CerebroEngine, device: NativeWebGPUDevice) {
  const readback = device.createBuffer({
    size: 16, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
  })
  let output: number[] = []
  const provider = createWebGPUComputeProvider({
    device, autoDispatch: true, awaitSubmittedWorkDone: true,
    errorScope: 'validation', awaitErrorScope: true,
    storageBufferUsage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC,
    async dispatch(_context, runtime) {
      const encoder = device.createCommandEncoder()
      const buffer = runtime.resources[0]!.handle as GPUBuffer
      encoder.copyBufferToBuffer(buffer, 0, readback, 0, 16)
      device.queue.submit([encoder.finish()])
      await readback.mapAsync(GPUMapMode.READ)
      try { output = Array.from(new Uint32Array(readback.getMappedRange().slice(0))) }
      finally { readback.unmap() }
    },
  })
  engine.compute.registerResource({ id: 'square-data', kind: 'storage-buffer', size: 16 })
  engine.compute.registerTask({
    id: 'squares', provider,
    resourceBindings: [{ resourceId: 'square-data', alias: 'data', access: 'read-write' }],
    runtimeBindings: [{ id: 'data-range', kind: 'buffer-range', resourceAlias: 'data', byteLength: 16 }],
    dispatch: {
      shaderCode: `
        @group(0) @binding(0) var<storage, read_write> data: array<u32>;
        @compute @workgroup_size(1)
        fn main(@builtin(global_invocation_id) id: vec3<u32>) {
          data[id.x] = (id.x + 1u) * (id.x + 1u);
        }`,
      workgroups: [4, 1, 1],
      bindings: [{ binding: 0, runtimeBindingId: 'data-range' }],
    },
    run() {},
  })
  try {
    await engine.compute.runTask('squares')
    return output // [1, 4, 9, 16]
  } finally {
    engine.compute.unregisterTask('squares')
    engine.compute.unregisterResource('square-data')
    readback.destroy()
  }
}
```

Workgroup counts must be positive uint32 values and fit the device's limits.
Registered resource metadata is not CPU buffer contents; use native uploads or
provider callbacks for input data. Pipeline/layout reuse is opt-in. Keep the
set of cached descriptors bounded when enabling reuse.

## Native PostFX render pass

This draws a fullscreen cyan pass into an application-owned canvas. Enabling an
effect submits its configured passes once; it does not install a continuous
scene-composition loop. The returned function releases the SDK registrations
and canvas configuration.

```ts
import { createWebGPUPostFXProvider } from '@cerebro3d/core'
import type { CerebroEngine, NativeWebGPUDevice } from '@cerebro3d/core'

export async function mountSolidPass(
  engine: CerebroEngine, device: NativeWebGPUDevice, canvas: HTMLCanvasElement,
) {
  const target = canvas.getContext('webgpu')
  if (!target) throw new Error('No WebGPU canvas context')
  const format = navigator.gpu.getPreferredCanvasFormat()
  target.configure({ device, format, alphaMode: 'opaque' })
  const provider = createWebGPUPostFXProvider({
    device, autoRender: true, awaitSubmittedWorkDone: true,
    errorScope: 'validation', awaitErrorScope: true,
    renderPassDescriptor: () => ({ colorAttachments: [{
      view: target.getCurrentTexture().createView(),
      loadOp: 'clear', storeOp: 'store', clearValue: [0, 0, 0, 1],
    }] }),
  })
  engine.webgpuPostfx.registerPipeline({
    id: 'cyan-pass', kind: 'render', stage: 'composite',
    providerDescriptor: {
      shaderCode: '@fragment fn main() -> @location(0) vec4<f32> { return vec4<f32>(0.0, 1.0, 1.0, 1.0); }',
      entryPoint: 'main', colorFormat: format, blendMode: 'replace',
    },
  })
  engine.webgpuPostfx.registerEffect({
    id: 'cyan', provider, pipelineBindings: [{ pipelineId: 'cyan-pass' }], enable() {},
  })
  const cleanup = async () => {
    try { await engine.webgpuPostfx.disableEffect('cyan') }
    finally {
      engine.webgpuPostfx.unregisterEffect('cyan')
      engine.webgpuPostfx.unregisterPipeline('cyan-pass')
      target.unconfigure()
    }
  }
  try { await engine.webgpuPostfx.enableEffect('cyan') }
  catch (error) { await cleanup(); throw error }
  return cleanup
}
```

The default vertex shader supplies a fullscreen triangle and UV at location 0.
Use `vertexShaderCode`/`vertexEntryPoint` for another vertex stage. Native alpha
and additive blending are supported. Bind groups, texture sampling and
integration with the engine's scene color target require application-provided
command encoding, such as `applyEffect`; the automatic pass path does not
create that resource graph. See the [four-pass pixel-readback fixture](../../scripts/fixtures/gpu-postfx-consumer.js).

## Real Three TSL materials

Load a model containing `Part` before calling this function. Return a fresh
material per binding and activation. The provider owns templates and the SDK
owns their renderable clones; the application owns textures and external
uniform resources.

```ts
import { createThreeTSLProvider } from '@cerebro3d/core'
import type { CerebroEngine } from '@cerebro3d/core'
import { MeshBasicNodeMaterial } from 'three/webgpu'
import { color, float, mix } from 'three/tsl'

export async function mountPurpleSurface(engine: CerebroEngine) {
  const provider = createThreeTSLProvider({
    createMaterial() {
      const material = new MeshBasicNodeMaterial()
      material.colorNode = mix(color('#ff0000'), color('#0000ff'), float(0.5))
      return material
    },
  })
  engine.tsl.registerGraph({
    id: 'purple', provider, materialBindings: [{ objectName: 'Part' }], activate() {},
  })
  try { await engine.tsl.activateGraph('purple') }
  catch (error) { engine.tsl.unregisterGraph('purple'); throw error }
  return async () => {
    try { await engine.tsl.deactivateGraph('purple') }
    finally { engine.tsl.unregisterGraph('purple') }
  }
}
```

Actual shader compilation happens when the active WebGPU renderer renders the
material. Factory activation alone is not proof of GPU compilation. Graph
metadata is not a JSON expression compiler; use Three's TSL nodes directly.
Deactivation restores original materials. Manual/highlight color scopes take
priority over conventional `colorNode` output on clones. When sampling a
WebGPU canvas, capture immediately inside `afterRender`, before its
presentation buffer is cleared; the [real TSL fixture](../../scripts/fixtures/three-tsl-consumer.js)
shows the complete pixel check.

## WebXR session lifecycle

Run on HTTPS/localhost with an XR-capable browser and a connected compatible
device. Start an immersive session from a real click and handle permission
denial. Create the engine with `renderer.backend: 'webgl'`. The SDK attaches
the native session to Three's WebXR manager, which creates an XR projection
layer or compatible WebGL layer and supplies per-eye cameras. XR animation
frames render the SDK scene and advance the same time/events pipeline.
Screen-space postprocessing is bypassed during XR and diagnosed. Normal RAF
and viewport sizing resume after native session end. The WebGPU backend
explicitly rejects native XR scene rendering before requesting permission.

```ts
import { createWebXRRuntimeProvider } from '@cerebro3d/core'
import type { CerebroEngine } from '@cerebro3d/core'

export function installXRControls(
  engine: CerebroEngine, enter: HTMLButtonElement, exit: HTMLButtonElement,
) {
  const provider = createWebXRRuntimeProvider({
    xr: () => navigator.xr ?? null,
    renderLoopProbe: { timeoutMs: 1000 },
  })
  engine.xr.registerCapability({ id: 'local-space', kind: 'reference-space' })
  engine.xr.registerSession({
    id: 'headset', mode: 'immersive-vr', provider, start() {},
    capabilityBindings: [{ capabilityId: 'local-space', required: true }],
    runtimeBindings: [{ id: 'space', kind: 'reference-space', capabilityId: 'local-space', referenceSpaceType: 'local' }],
  })
  const start = () => { void engine.xr.startSession('headset').catch(console.error) }
  const stop = () => { void engine.xr.stopSession('headset').catch(console.error) }
  enter.addEventListener('click', start)
  exit.addEventListener('click', stop)
  return () => {
    enter.removeEventListener('click', start)
    exit.removeEventListener('click', stop)
  }
}
```

The returned function detaches the buttons. On view teardown, also await
`engine.dispose()`; it closes active sessions and invalidates pending permission
requests. A native session
arriving late is ended instead of becoming active. Stop/cleanup hooks can fail;
remaining cleanup still runs, and callers must handle the rejection.
Startup waits at most five seconds for a scene frame with viewer cameras.
`lastStartResult.metrics.renderFrameCount` is a first-frame count and
`renderedViewCount` is that frame's camera count, not a continuous-session
stability measurement. Cancelling unresolved Three renderer setup or a failed
native cleanup terminates the engine through `renderLoopFailed`; recreate it.
Three's native setup has no cancellation API. The distributed SDK isolates its
session-end callback during pending setup and catches cleanup faults; no local
dependency patch is required by consumers. Physical headset validation is
still required.

From the repository root, after attaching an actual headset:

```powershell
pnpm build:core
pnpm -C apps/playground run smoke:xr-hardening-browser --serve --headed --backend webgl --xr-runtime webxr --user-activation click --require-real-device-coverage --timeout-ms 120000 --output ../../artifacts/release/xr-device.report.json --summary-output ../../artifacts/release/xr-device.summary.json
```

Approve the browser's device permission prompt. A missing device, denied
permission or absent XR frame must fail this check. It must not be replaced
with the basic runtime provider. The generated device report still needs the
current release source fingerprint when imported into release evidence; see
[RELEASE_NOTES.md](../../RELEASE_NOTES.md) for current hardware coverage boundaries.

The software acceptance commands are `pnpm check:api`, `pnpm check:package
--webgpu` and `pnpm check:release --full`. They exercise actual native Compute,
PostFX and TSL where available. They do not certify untested GPUs or headset
rendering.
