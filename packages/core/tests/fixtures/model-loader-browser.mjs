import { AmbientLight, Box3, BoxGeometry, Mesh, MeshStandardMaterial, PerspectiveCamera, Scene, Vector3, WebGLRenderer } from 'three'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { AssetCacheManager } from '../../src/assets/AssetCacheManager.ts'
import { ModelLoaderManager } from '../../src/assets/ModelLoaderManager.ts'
import { ConfigManager } from '../../src/config/ConfigManager.ts'
import { EngineContext } from '../../src/core/EngineContext.ts'
import { DiagnosticsManager } from '../../src/diagnostics/DiagnosticsManager.ts'
import { Logger } from '../../src/diagnostics/Logger.ts'
import { EventBus } from '../../src/events/EventBus.ts'

const results = []
const diagnostics = new DiagnosticsManager(new Logger('error'), {
  enabled: true, maxStoredErrors: 20, maxStoredEvents: 20, sdkVersion: 'offline-matrix',
})
const cache = new AssetCacheManager()
const renderer = new WebGLRenderer({ preserveDrawingBuffer: true })
renderer.setSize(64, 64)
document.body.appendChild(renderer.domElement)
const context = new EngineContext(document.body, new ConfigManager({
  dracoPath: '/node_modules/three/examples/jsm/libs/draco/gltf/',
  ktx2TranscoderPath: '/node_modules/three/examples/jsm/libs/basis/',
  meshoptDecoder: MeshoptDecoder,
}), new EventBus(diagnostics), diagnostics)
context.rendererManager = { nativeInstance: renderer }
const manager = new ModelLoaderManager(context, cache)
let parseSamples = []
for (const getter of ['getGLTFLoader', 'getFBXLoader', 'getOBJLoader', 'getSTLLoader', 'getPLYLoader', 'getColladaLoader', 'getThreeMFLoader', 'getVTKLoader']) {
  const loader = manager[getter]()
  const parse = loader.parse.bind(loader)
  loader.parse = (...args) => {
    const started = performance.now()
    let recorded = false
    const record = () => {
      if (!recorded) parseSamples.push(performance.now() - started)
      recorded = true
    }
    if (getter === 'getGLTFLoader') {
      const success = args[2]
      const failure = args[3]
      args[2] = (...values) => { record(); success(...values) }
      args[3] = (...values) => { record(); failure?.(...values) }
      try { return parse(...args) } catch (error) { record(); throw error }
    }
    try { return parse(...args) } finally { record() }
  }
}
const gpuMemory = () => ({ ...renderer.info.memory, programs: renderer.info.programs.length })
// Three.js lazily creates renderer-owned textures on the first material render.
// Compare every asset with that warmed baseline, rather than calling them leaks.
const warmScene = new Scene()
const warmMesh = new Mesh(new BoxGeometry(), new MeshStandardMaterial())
const warmCamera = new PerspectiveCamera(60, 1, 0.01, 10)
warmCamera.position.z = 3
warmScene.add(warmMesh)
renderer.render(warmScene, warmCamera)
warmScene.remove(warmMesh)
warmMesh.geometry.dispose()
warmMesh.material.dispose()
const initialGpuMemory = gpuMemory()
const gl = renderer.getContext()
const debugRenderer = gl.getExtension('WEBGL_debug_renderer_info')
const environment = {
  userAgent: navigator.userAgent, hardwareConcurrency: navigator.hardwareConcurrency,
  deviceMemoryGiB: navigator.deviceMemory ?? null, canvas: [64, 64],
  webglVersion: gl.getParameter(gl.VERSION),
  gpuRenderer: debugRenderer ? gl.getParameter(debugRenderer.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
  rendererMode: 'WebGLRenderer preserveDrawingBuffer, local Vite development modules',
}
try {
  for (const name of ['triangle.gltf', 'triangle.glb', 'triangle.fbx', 'triangle.obj', 'triangle.stl', 'triangle.ply', 'triangle.dae', 'triangle.3mf', 'triangle.vtk', 'triangle-draco.gltf', 'triangle-meshopt.gltf', 'triangle-ktx2.gltf']) {
    const extension = name.split('.').pop()
    const url = new URL(`./models/${name}`, import.meta.url).href
    try {
      parseSamples = []
      let started = performance.now()
      const first = await manager.loadFromURL(url)
      const firstLoadMs = performance.now() - started
      started = performance.now()
      const second = await manager.loadFromURL(url)
      const cachedCloneMs = performance.now() - started
      const meshes = []
      first.traverse(node => { if (node instanceof Mesh) meshes.push(node) })
      if (meshes.length !== 1 || meshes[0].geometry.getAttribute('position').count !== 3) throw new Error('Wrong triangle geometry')
      const bounds = new Box3().setFromObject(first).getSize(new Vector3()).toArray()
      // 3MF's millimeter units are deliberately preserved by upstream loader.
      if (Math.abs(bounds[0] - bounds[1]) > 1e-6 || bounds[0] <= 0 || bounds[2] !== 0) throw new Error(`Invalid bounds ${bounds}`)
      const texture = meshes[0].material.map
      if (name.includes('ktx2') && (!texture?.isCompressedTexture || !texture.mipmaps[0]?.data.length)) throw new Error('Basis texture was not transcoded')
      const scene = new Scene()
      scene.add(new AmbientLight(0xffffff, 3), first)
      const camera = new PerspectiveCamera(60, 1, 0.01, 10)
      camera.position.set(0.5, 0.5, 2)
      camera.lookAt(0.5, 0.5, 0)
      renderer.setClearColor(0x123456)
      started = performance.now()
      renderer.render(scene, camera)
      const renderSubmitMs = performance.now() - started
      const pixels = new Uint8Array(64 * 64 * 4)
      gl.readPixels(0, 0, 64, 64, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
      const renderAndReadbackMs = performance.now() - started
      const afterRenderGpuMemory = gpuMemory()
      let drawnPixels = 0
      for (let p = 0; p < pixels.length; p += 4) {
        if (pixels[p] !== 0x12 || pixels[p + 1] !== 0x34 || pixels[p + 2] !== 0x56) drawnPixels++
      }
      if (drawnPixels < 10) throw new Error('No visible triangle rendered')
      scene.remove(first)
      if (first === second || cache.getState().modelEntryCount !== 1) throw new Error('Cache clone contract failed')
      manager.releaseLoadedModel(first)
      if (cache.getState().modelEntryCount !== 1) throw new Error('Premature cache disposal')
      manager.releaseLoadedModel(second)
      if (cache.getState().modelEntryCount !== 0) throw new Error('Cache handle leaked')
      const afterReleaseGpuMemory = gpuMemory()
      if (afterReleaseGpuMemory.geometries !== initialGpuMemory.geometries || afterReleaseGpuMemory.textures !== initialGpuMemory.textures) throw new Error(`GPU geometry/texture counter leaked: ${JSON.stringify(afterReleaseGpuMemory)}`)
      const bytes = await (await fetch(url)).arrayBuffer()
      started = performance.now()
      const local = await manager.loadFromFile(new File([bytes], `triangle.${extension}`))
      const fileLoadMs = performance.now() - started
      let localMeshes = 0
      local.traverse(node => { if (node instanceof Mesh) localMeshes++ })
      if (localMeshes !== 1) throw new Error('File request did not produce a mesh')
      scene.add(local)
      renderer.render(scene, camera)
      scene.remove(local)
      const afterFileRenderGpuMemory = gpuMemory()
      local.traverse(node => {
        node.geometry?.dispose()
        const materials = Array.isArray(node.material) ? node.material : [node.material]
        materials.forEach(material => {
          if (material) for (const value of Object.values(material)) if (value?.isTexture) value.dispose()
          material?.dispose()
        })
      })
      const afterFileDisposalGpuMemory = gpuMemory()
      if (afterFileDisposalGpuMemory.geometries !== initialGpuMemory.geometries || afterFileDisposalGpuMemory.textures !== initialGpuMemory.textures) throw new Error('File model GPU resource leaked')
      results.push({ name, extension, status: 'passed', vertices: 3, bounds, drawnPixels, urlAndFile: true,
        bytes: bytes.byteLength, timing: { firstLoadMs, cachedCloneMs, parseMs: parseSamples[0], fileLoadMs, fileParseMs: parseSamples[1], renderSubmitMs, renderAndReadbackMs },
        afterRenderGpuMemory, afterReleaseGpuMemory, afterFileRenderGpuMemory, afterFileDisposalGpuMemory, afterReleaseCache: cache.getState(),
      })
    } catch (error) {
      results.push({ name, extension, status: 'failed', error: error.message, cause: error.payload?.cause?.message })
    }
  }
} finally {
  manager.dispose()
  cache.dispose()
  renderer.dispose()
  window.modelLoaderReport = { passed: results.every(result => result.status === 'passed'), environment, initialGpuMemory, results, resources: diagnostics.getSnapshot().resources }
  document.querySelector('#result').textContent = JSON.stringify(window.modelLoaderReport, null, 2)
  document.title = window.modelLoaderReport.passed ? 'PASS model matrix' : 'FAIL model matrix'
}
