import { CerebroEngine, SDK_VERSION } from '../../src/index.ts'

const check = (condition, message) => { if (!condition) throw new Error(message) }
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const runtimeErrors = []
window.addEventListener('error', (event) => runtimeErrors.push(event.message))
window.addEventListener('unhandledrejection', (event) => runtimeErrors.push(String(event.reason)))
const align = (length) => Math.ceil(length / 4) * 4

async function checkerPNG() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 64
  const context = canvas.getContext('2d')
  check(context, 'Missing canvas2D encoder')
  for (let y = 0; y < 8; y += 1) for (let x = 0; x < 8; x += 1) {
    context.fillStyle = (x + y) % 2 ? '#db6b21' : '#266ac4'
    context.fillRect(x * 8, y * 8, 8, 8)
  }
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'))
  check(blob, 'PNG encoding failed')
  return new Uint8Array(await blob.arrayBuffer())
}

/** Original deterministic indexed/wavy grid, built directly as GLB 2.0 bytes. */
function buildGridGLB(side, image) {
  const vertexCount = side * side
  const triangleCount = (side - 1) * (side - 1) * 2
  const position = new Float32Array(vertexCount * 3)
  const normal = new Float32Array(vertexCount * 3)
  const uv = new Float32Array(vertexCount * 2)
  const indices = new Uint32Array(triangleCount * 3)
  for (let y = 0; y < side; y += 1) for (let x = 0; x < side; x += 1) {
    const i = y * side + x
    position[i * 3] = x / (side - 1) * 10 - 5
    position[i * 3 + 1] = y / (side - 1) * 10 - 5
    position[i * 3 + 2] = Math.sin(x / (side - 1) * Math.PI * 4) * Math.cos(y / (side - 1) * Math.PI * 4) * 0.15
    normal[i * 3 + 2] = 1
    uv[i * 2] = x / (side - 1)
    uv[i * 2 + 1] = y / (side - 1)
  }
  let cursor = 0
  for (let y = 0; y < side - 1; y += 1) for (let x = 0; x < side - 1; x += 1) {
    const a = y * side + x
    indices.set([a, a + 1, a + side + 1, a, a + side + 1, a + side], cursor)
    cursor += 6
  }
  const sections = [position, normal, uv, indices, image]
  const views = []
  let byteLength = 0
  for (const section of sections) {
    views.push({ buffer: 0, byteOffset: byteLength, byteLength: section.byteLength })
    byteLength += align(section.byteLength)
  }
  const binary = new Uint8Array(byteLength)
  sections.forEach((section, i) => binary.set(new Uint8Array(section.buffer, section.byteOffset, section.byteLength), views[i].byteOffset))
  const name = `SyntheticGrid${side}`
  const json = {
    asset: { version: '2.0', generator: 'Cerebro3D original synthetic stress fixture' },
    scene: 0, scenes: [{ nodes: [0] }], nodes: [{ name, mesh: 0 }],
    buffers: [{ byteLength }], bufferViews: views,
    accessors: [
      { bufferView: 0, componentType: 5126, count: vertexCount, type: 'VEC3', min: [-5, -5, -0.15], max: [5, 5, 0.15] },
      { bufferView: 1, componentType: 5126, count: vertexCount, type: 'VEC3' },
      { bufferView: 2, componentType: 5126, count: vertexCount, type: 'VEC2' },
      { bufferView: 3, componentType: 5125, count: indices.length, type: 'SCALAR' },
    ],
    images: [{ bufferView: 4, mimeType: 'image/png' }], textures: [{ source: 0, sampler: 0 }],
    samplers: [{ magFilter: 9729, minFilter: 9987, wrapS: 10497, wrapT: 10497 }],
    materials: [{ doubleSided: true, pbrMetallicRoughness: { baseColorTexture: { index: 0 }, metallicFactor: 0, roughnessFactor: 0.8 } }],
    meshes: [{ name, primitives: [{ attributes: { POSITION: 0, NORMAL: 1, TEXCOORD_0: 2 }, indices: 3, material: 0 }] }],
  }
  const jsonBytes = new TextEncoder().encode(JSON.stringify(json))
  const output = new Uint8Array(12 + 8 + align(jsonBytes.length) + 8 + binary.length)
  const header = new DataView(output.buffer)
  header.setUint32(0, 0x46546c67, true); header.setUint32(4, 2, true); header.setUint32(8, output.length, true)
  header.setUint32(12, align(jsonBytes.length), true); header.setUint32(16, 0x4e4f534a, true)
  output.fill(0x20, 20, 20 + align(jsonBytes.length)); output.set(jsonBytes, 20)
  const binaryStart = 20 + align(jsonBytes.length)
  header.setUint32(binaryStart, binary.length, true); header.setUint32(binaryStart + 4, 0x004e4942, true)
  output.set(binary, binaryStart + 8)
  return { bytes: output, name, vertexCount, triangleCount, indexCount: indices.length, textureBytes: image.length }
}

async function frames(engine, count = 3) {
  const target = engine.performance.state.renderedFrameCount + count
  const started = performance.now()
  while (engine.performance.state.renderedFrameCount < target) {
    check(engine.state === 'running', 'Engine stopped before requested frames')
    check(performance.now() - started < 15000, 'Frame progression timed out')
    await pause(20)
  }
}
function health(engine) {
  check(engine.state === 'running', 'Engine is not running')
  const errors = engine.diagnostics.getSnapshot().recentErrors.filter((error) => ['error', 'fatal'].includes(error.level) && !error.recovered)
  check(errors.length === 0, `Unrecovered SDK errors: ${errors.map((error) => error.message).join('; ')}`)
}
function memory(engine) {
  return { ...engine.performance.state.renderInfo, loadedModelCount: engine.scene.summary.loadedModelCount,
    heapBytes: performance.memory?.usedJSHeapSize ?? null }
}
function stats(values) {
  const sorted = [...values].sort((a, b) => a - b)
  return { count: values.length, min: sorted[0] ?? null, max: sorted.at(-1) ?? null,
    mean: values.length ? values.reduce((a, b) => a + b, 0) / values.length : null,
    p50: sorted[Math.floor((sorted.length - 1) * 0.5)] ?? null, p95: sorted[Math.floor((sorted.length - 1) * 0.95)] ?? null }
}
async function firstVisibleFrame(engine, triangles, load) {
  let unsubscribe = () => {}
  let timeout
  let loaded = false
  const started = performance.now()
  const visible = new Promise((resolve, reject) => {
    timeout = setTimeout(() => { unsubscribe(); reject(new Error('Large model did not reach an actual render frame')) }, 15000)
    unsubscribe = engine.events.on('afterRender', () => {
      if (!loaded || (engine.performance.state.renderInfo.triangles ?? 0) < triangles) return
      const loadToFrameMs = performance.now() - started
      unsubscribe(); clearTimeout(timeout)
      createImageBitmap(engine.render.canvas).then(async (bitmap) => {
        try {
          const canvas = document.createElement('canvas'); canvas.width = bitmap.width; canvas.height = bitmap.height
          const context = canvas.getContext('2d', { willReadFrequently: true })
          check(context, 'Missing readback canvas')
          context.drawImage(bitmap, 0, 0)
          const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data
          let colorfulPixels = 0
          for (let i = 0; i < pixels.length; i += 4) {
            if (Math.max(pixels[i], pixels[i + 1], pixels[i + 2]) - Math.min(pixels[i], pixels[i + 1], pixels[i + 2]) > 30 && pixels[i + 3] > 200) colorfulPixels++
          }
          check(colorfulPixels > 1000, 'Rendered model did not produce significant textured pixels')
          resolve({ loadToFirstRenderedFrameMs: loadToFrameMs, colorfulPixels, width: canvas.width, height: canvas.height })
        } finally { bitmap.close() }
      }).catch(reject)
    })
  })
  // Loading and frame observation race independently; consume an early frame
  // timeout even if an external load is still pending.
  void visible.catch(() => undefined)
  try {
    await load()
    const loadResolvedMs = performance.now() - started
    loaded = true
    return { ...await visible, loadResolvedMs }
  } finally { unsubscribe(); clearTimeout(timeout) }
}

window.__CEREBRO3D_LARGE_SCENE__ = {
  async run() {
    check(navigator.gpu, 'Native WebGPU is unavailable')
    const adapter = await navigator.gpu.requestAdapter()
    check(adapter, 'Could not obtain browser default WebGPU adapter')
    const info = adapter.info
    check(info?.isFallbackAdapter === false, 'This baseline requires a non-fallback WebGPU adapter')
    const host = document.querySelector('#viewer')
    const sentinel = document.querySelector('#sentinel')
    const image = await checkerPNG()
    const grid = buildGridGLB(320, image)
    const warmup = buildGridGLB(2, image)
    const urls = [warmup, grid].map(({ bytes }) => URL.createObjectURL(new Blob([bytes], { type: 'model/gltf-binary' })))
    let engine
    const off = []
    try {
      engine = await CerebroEngine.create(host, { renderer: { backend: 'webgpu', pixelRatio: 1, antialias: false }, diagnostics: { logLevel: 'error' } })
      const canvasContext = engine.render.canvas.getContext('webgpu')
      check(engine.capabilities.state.backend === 'webgpu' && canvasContext && typeof canvasContext.getCurrentTexture === 'function',
        'Expected an actual GPUCanvasContext; renderer fallback cannot certify a native WebGPU baseline')
      engine.helpers.setGridVisible(false); engine.helpers.setAxesVisible(false)
      await engine.assets.loadModelFromURL(urls[0], 'glb')
      await frames(engine, 5)
      engine.assets.clear()
      await frames(engine, 5)
      const baseline = memory(engine)
      check(Number.isSafeInteger(baseline.geometries) && Number.isSafeInteger(baseline.textures), 'Renderer did not expose resource counts for this baseline')
      const firstFrame = await firstVisibleFrame(engine, grid.triangleCount, () => engine.assets.loadModelFromURL(urls[1], 'glb'))
      health(engine)
      const loaded = memory(engine)
      check(loaded.loadedModelCount === 1, 'Synthetic model was not integrated')
      check(loaded.geometries > baseline.geometries && loaded.textures > baseline.textures, 'Model geometry/texture allocation was not observed')
      const intervals = []
      const submissions = []
      let lastFrame = null
      let before = 0
      off.push(engine.events.on('beforeRender', () => { before = performance.now() }))
      off.push(engine.events.on('afterRender', () => {
        const now = performance.now()
        if (lastFrame !== null) intervals.push(now - lastFrame)
        submissions.push(now - before)
        lastFrame = now
      }))
      const start = performance.now()
      const startFrames = engine.performance.state.renderedFrameCount
      const samples = []
      let sampledAt = start
      let previousFrames = startFrames
      while (performance.now() - start < 10000) {
        await pause(100)
        health(engine)
        if (performance.now() - sampledAt >= 1000) {
          const renderedFrameCount = engine.performance.state.renderedFrameCount
          check(renderedFrameCount > previousFrames, 'Frame progression stalled during fixed-viewport baseline')
          samples.push({ elapsedMs: performance.now() - start, renderedFrameCount, ...memory(engine) })
          previousFrames = renderedFrameCount; sampledAt = performance.now()
        }
      }
      const durationMs = performance.now() - start
      const renderedFrames = engine.performance.state.renderedFrameCount - startFrames
      check(lastFrame !== null && performance.now() - lastFrame < 1500, 'Frame progression stalled at the end of the measurement')
      if (engine.performance.state.renderedFrameCount > previousFrames) {
        samples.push({ elapsedMs: durationMs, renderedFrameCount: engine.performance.state.renderedFrameCount, ...memory(engine) })
      }
      off.splice(0).forEach((unsubscribe) => unsubscribe())
      const beforeClear = memory(engine)
      engine.assets.clear()
      await frames(engine, 5)
      const afterClear = memory(engine)
      check(afterClear.loadedModelCount === 0, 'Clear retained model ownership')
      check(afterClear.geometries === baseline.geometries, 'Geometry resources did not return to warmed baseline')
      check(afterClear.textures === baseline.textures, 'Texture resources did not return to warmed baseline')
      health(engine)
      await engine.dispose()
      check(engine.state === 'disposed' && host.querySelectorAll('canvas').length === 0 && host.contains(sentinel), 'Dispose failed DOM/ownership restoration')
      check(runtimeErrors.length === 0, `Unhandled browser errors: ${runtimeErrors.join('; ')}`)
      const sha = await crypto.subtle.digest('SHA-256', grid.bytes)
      return { ok: true, sdkVersion: SDK_VERSION, scope: 'source-native-webgpu-original-synthetic-glb-baseline',
        userAgent: navigator.userAgent, presentationContext: 'GPUCanvasContext',
        adapterProbe: { vendor: info.vendor, architecture: info.architecture, device: info.device, description: info.description, isFallbackAdapter: info.isFallbackAdapter },
        viewport: { width: 640, height: 480, pixelRatio: 1, antialias: false },
        model: { name: grid.name, bytes: grid.bytes.length, sha256: [...new Uint8Array(sha)].map((value) => value.toString(16).padStart(2, '0')).join(''),
          vertices: grid.vertexCount, triangles: grid.triangleCount, indices: grid.indexCount, textureCount: 1, textureWidth: 64, textureHeight: 64, texturePNGBytes: grid.textureBytes,
          geometryCompression: 'none', drawables: 1, construction: 'Original 320x320 indexed grid with deterministic wave displacement and own checker PNG' },
        warmup: { description: '2x2 textured grid rendered then cleared to warm shared renderer allocations', baseline },
        firstFrame, loaded, measurement: { durationMs, renderedFrames, observedFramesPerSecond: renderedFrames / (durationMs / 1000),
          frameIntervalsMs: stats(intervals), cpuRenderSubmissionMs: stats(submissions), gpuElapsedMs: null, samples },
        resources: { beforeClear, afterClear, restored: true, afterDispose: { state: engine.state, canvases: host.querySelectorAll('canvas').length,
          hostDOMPreserved: host.contains(sentinel), diagnosticScene: engine.diagnostics.getSnapshot().scene } }, runtimeErrors }
    } finally {
      off.forEach((unsubscribe) => unsubscribe())
      try { await engine?.dispose() } finally { urls.forEach((url) => URL.revokeObjectURL(url)) }
    }
  },
}
