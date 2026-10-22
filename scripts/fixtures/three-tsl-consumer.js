import { createThreeTSLProvider } from '@cerebro3d/core'
import { DoubleSide, MeshBasicNodeMaterial } from 'three/webgpu'
import { color, float, mix } from 'three/tsl'

function check(condition, message) {
  if (!condition) throw new Error(message)
}

async function waitForFrames(engine) {
  const target = engine.performance.state.renderedFrameCount + 3
  const started = performance.now()
  while (engine.performance.state.renderedFrameCount < target) {
    check(engine.state === 'running', 'Engine failed while compiling/rendering a real TSL material')
    check(performance.now() - started < 5000, 'TSL material did not produce rendered frames')
    await new Promise((resolve) => setTimeout(resolve, 25))
  }
}

async function sampleCanvas(engine) {
  await waitForFrames(engine)
  // WebGPU's presentation buffer is cleared after compositing. Capture in the
  // rendering task, before that clear, rather than after a timer callback.
  const bitmap = await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => { unsubscribe(); reject(new Error('TSL capture frame timed out')) }, 5000)
    const unsubscribe = engine.events.on('afterRender', () => {
      unsubscribe()
      clearTimeout(timeout)
      createImageBitmap(engine.render.canvas).then(resolve, reject)
    })
  })
  try {
    const canvas = document.createElement('canvas')
    canvas.width = bitmap.width
    canvas.height = bitmap.height
    const context = canvas.getContext('2d', { willReadFrequently: true })
    check(context, 'Could not create pixel sampling surface')
    context.drawImage(bitmap, 0, 0)
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data
    let magentaPixels = 0
    let sample = null
    for (let index = 0; index < pixels.length; index += 4) {
      if (pixels[index] > 140 && pixels[index + 1] < 60 && pixels[index + 2] > 140 && pixels[index + 3] > 200) {
        magentaPixels++
        sample ??= Array.from(pixels.slice(index, index + 4))
      }
    }
    return { width: canvas.width, height: canvas.height, magentaPixels, sample }
  } finally { bitmap.close() }
}

function findObject(snapshot, name) {
  const pending = [...snapshot.objects]
  while (pending.length) {
    const object = pending.shift()
    if (object.name === name) return object
    pending.push(...object.children)
  }
  return null
}

/** A real Three TSL expression is compiled by the SDK renderer and sampled. */
export async function exerciseThreeTSL(engine) {
  check(engine.capabilities.state.backend === 'webgpu', 'Three TSL acceptance requires the real WebGPU backend')
  engine.selection.clear()
  engine.highlight.clear()
  engine.highlight.setHoverEnabled(false)
  engine.highlight.setSelectionEnabled(false)
  engine.materials.clearByName('ReleaseTriangle')
  engine.transform.resetByName('ReleaseTriangle')
  engine.helpers.setGridVisible(false)
  engine.helpers.setAxesVisible(false)
  engine.postprocessing.setEnabled(false)
  engine.environment.setBackgroundColor('#000000')
  const object = findObject(engine.scene.serialize(), 'ReleaseTriangle')
  check(object?.materials.length, 'Three TSL fixture mesh missing')
  const originalIds = object.materials.map((material) => material.id)
  const baseline = await sampleCanvas(engine)
  let templateCount = 0
  let templateDisposals = 0
  const provider = createThreeTSLProvider({
    createMaterial() {
      const material = new MeshBasicNodeMaterial({ side: DoubleSide })
      // This expression is evaluated on the GPU, rather than as a CPU color.
      material.colorNode = mix(color('#ff0000'), color('#0000ff'), float(0.5))
      material.toneMapped = false
      material.addEventListener('dispose', () => { templateDisposals++ })
      templateCount++
      return material
    },
  })
  const graphId = 'release-three-tsl'
  check(engine.tsl.registerGraph({ id: graphId, provider,
    materialBindings: [{ objectId: object.id }],
    nodes: [{ id: 'red', kind: 'input' }, { id: 'blue', kind: 'input' }, { id: 'mix', kind: 'operator' }, { id: 'surface', kind: 'material' }],
    activate() {},
  }), 'Three TSL graph registration failed')
  try {
    await engine.tsl.activateGraph(graphId)
    const active = findObject(engine.scene.serialize(), 'ReleaseTriangle')
    check(active.materials.every((material) => material.type === 'MeshBasicNodeMaterial'), 'SDK did not apply a native NodeMaterial')
    const rendered = await sampleCanvas(engine)
    check(rendered.magentaPixels > baseline.magentaPixels + 10, `Three TSL shader did not alter rendered pixels: ${JSON.stringify({ baseline, rendered })}`)
    const activation = engine.tsl.state.graphs.find((graph) => graph.id === graphId)?.lastActivationResult
    check(activation?.status === 'applied' && activation.metrics.appliedObjectCount === 1, 'Three TSL application metrics missing')
    await engine.tsl.deactivateGraph(graphId)
    const restored = findObject(engine.scene.serialize(), 'ReleaseTriangle')
    check(JSON.stringify(restored.materials.map((material) => material.id)) === JSON.stringify(originalIds), 'Three TSL did not restore original material identities')
    const restoredPixels = await sampleCanvas(engine)
    check(restoredPixels.magentaPixels <= baseline.magentaPixels + 5, 'Three TSL shader remained after deactivation')
    check(templateCount === 1 && templateDisposals === 1, 'Three TSL provider leaked a material template')
    check(provider.getSnapshot().materialTemplateCount === 0, 'Three TSL provider retained material templates')
    return { ok: true, scope: 'three-tsl-factory-real-sdk-renderer', expression: 'mix(red, blue, 0.5)', baseline, rendered, restored: restoredPixels,
      templateCount, templateDisposals, activation, ownNodeDslImplemented: false }
  } finally {
    await engine.tsl.deactivateGraph(graphId)
    engine.tsl.unregisterGraph(graphId)
  }
}
