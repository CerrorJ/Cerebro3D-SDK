import { CerebroEngine, SDK_VERSION } from '@cerebro3d/core'

const nextFrame = () => new Promise(resolve => requestAnimationFrame(resolve))
const frames = async (count = 3) => { for (let i = 0; i < count; i++) await nextFrame() }
const check = (condition, message) => { if (!condition) throw new Error(message) }
const flatten = roots => roots.flatMap(root => [root, ...flatten(root.children)])
const fixtureBase = new URLSearchParams(location.search).get('fixtures')
const results = []
const expectedFailures = []
let checkpointId = 0
async function checkpoint(name, stage, state) {
  document.querySelector('#result').textContent = JSON.stringify({ name, stage, ...state }, null, 2)
  await new Promise(resolve => {
    window.complexCheckpoint = { id: ++checkpointId, name, stage }
    window.advanceComplexCheckpoint = resolve
    document.querySelector('#next').onclick = resolve
  })
  window.advanceComplexCheckpoint = null
}
const host = document.querySelector('#viewer')
let engine
try {
  check(fixtureBase, 'Runner must supply a local pinned fixture directory')
  engine = await CerebroEngine.create(host, { renderer: { backend: 'webgl', pixelRatio: 1 }, diagnostics: { logLevel: 'error' } })
  engine.helpers.setGridVisible(false)
  engine.helpers.setAxesVisible(false)
  await engine.assets.loadModelFromURL(new URL('./models/triangle.glb', import.meta.url).href)
  await frames()
  engine.assets.clear()
  await frames()
  const baseline = { ...engine.performance.state.renderInfo }
  for (const name of ['CesiumMan', 'BoxAnimated', 'Avocado']) {
    const result = { name, passed: false, baseline }
    try {
      const started = performance.now()
      await engine.assets.loadModelFromURL(`${fixtureBase}/${name}.glb`, 'glb')
      await frames()
      result.loadAndFirstFramesMs = performance.now() - started
      check(engine.scene.summary.loadedModelCount === 1, 'GLB did not enter the public engine scene')
      const snapshot = engine.scene.serialize()
      const roots = flatten(snapshot.objects).filter(object => object.loadedModelRoot)
      const nodes = flatten(roots)
      const meshes = nodes.filter(object => object.geometry)
      const skinned = meshes.filter(mesh => mesh.type === 'SkinnedMesh')
      const bones = nodes.filter(object => object.type === 'Bone')
      result.geometry = { meshCount: meshes.length, skinnedMeshCount: skinned.length, boneCount: bones.length,
        totalIndices: meshes.reduce((sum, mesh) => sum + (mesh.geometry.indexCount ?? 0), 0),
        attributes: [...new Set(meshes.flatMap(mesh => mesh.geometry.attributeNames))],
        materialTypes: [...new Set(meshes.flatMap(mesh => mesh.materials.map(material => material.type)))],
      }
      result.inspectorTextureCount = engine.inspector.state.textureCount
      result.loadedRenderInfo = { ...engine.performance.state.renderInfo }
      check(meshes.length > 0 && result.geometry.totalIndices > 0, 'Real indexed geometry missing')
      check(result.loadedRenderInfo.triangles > 0, 'No model triangles submitted to the renderer')
      if (name === 'CesiumMan') {
        check(skinned.length > 0 && bones.length > 0, 'Skeletal model lost skins or bones')
        check(result.geometry.attributes.includes('skinIndex') && result.geometry.attributes.includes('skinWeight'), 'Skin attributes missing')
        check(result.inspectorTextureCount >= 1, 'Embedded character texture missing')
      }
      if (name === 'Avocado') {
        check(result.inspectorTextureCount >= 3, 'PBR texture channels missing')
        check(result.geometry.materialTypes.includes('MeshStandardMaterial'), 'PBR material missing')
      }
      const selectable = meshes.find(mesh => mesh.name)
      check(selectable && engine.selection.selectByName(selectable.name), 'Model mesh could not be selected through public API')
      result.selection = engine.selection.current
      if (name === 'Avocado') {
        const bounds = engine.scene.getBoundsByName(selectable.name)
        const scale = 0.8 / bounds.maxDim
        check(engine.transform.setScaleOnSelection([scale, scale, scale]), 'Public presentation transform failed')
        const scaledBounds = engine.scene.getBoundsByName(selectable.name)
        check(engine.transform.setPositionOnSelection(selectable.transform.position.map((value, index) => value + bounds.center[index] - scaledBounds.center[index])), 'Public presentation centering failed')
        result.presentation = { uniformScale: scale, reason: 'Normalize centimeter-sized source asset for readable PBR screenshots only' }
      }
      engine.selection.clear()
      await frames()
      await checkpoint(name, 'loaded', { geometry: result.geometry, textures: result.inspectorTextureCount, render: result.loadedRenderInfo })
      if (name !== 'Avocado') {
        check(engine.selection.selectByName(selectable.name), 'Animation mesh could not be reselected')
        const clips = engine.animation.listSelectionClips()
        check(clips.length > 0, 'Real GLB animation clips missing')
        result.clips = clips
        check(engine.animation.playSelectionClip(clips[0].name, { fadeInSeconds: 0, loop: 'repeat' }), 'Public animation playback failed')
        engine.selection.clear()
        const before = flatten(flatten(engine.scene.serialize().objects).filter(object => object.loadedModelRoot))
        const beforeMap = new Map(before.map(object => [object.id, JSON.stringify(object.transform)]))
        const frameBefore = engine.performance.state.renderedFrameCount
        const timeStarted = performance.now()
        const sampleMs = name === 'BoxAnimated' ? 1800 : 650
        while (performance.now() - timeStarted < sampleMs) await nextFrame()
        const after = flatten(flatten(engine.scene.serialize().objects).filter(object => object.loadedModelRoot))
        const changed = after.filter(object => beforeMap.get(object.id) !== JSON.stringify(object.transform))
        result.animation = {
          advancedFrames: engine.performance.state.renderedFrameCount - frameBefore,
          activeClips: engine.animation.state.activeClips, changedNodeCount: changed.length,
          changedBoneCount: changed.filter(object => object.type === 'Bone').length,
          changedNodeNames: changed.map(object => object.name),
        }
        check(result.animation.advancedFrames > 5 && result.animation.activeClips.some(clip => clip.timeSeconds > 0.1), 'Animation time/render loop did not advance')
        check(changed.length > 0, 'Animation did not change real scene-node transforms')
        if (name === 'CesiumMan') check(result.animation.changedBoneCount > 0, 'Skeleton bone transforms did not animate')
        if (name === 'BoxAnimated') check(changed.length >= 2, 'Box translation and delayed rotation channels did not both animate')
        await checkpoint(name, 'animated', result.animation)
      }
      const exported = JSON.parse(engine.exporters.exportSceneJson({ createdAt: 1 }).text)
      check(exported.summary.loadedModelCount === 1, 'Complex model scene export lost model root')
      engine.assets.clear()
      await frames()
      result.afterClear = { renderInfo: { ...engine.performance.state.renderInfo }, assetCache: engine.debug.state.assetCache,
        scene: engine.scene.summary, animation: engine.animation.state, inspectorTextureCount: engine.inspector.state.textureCount }
      check(result.afterClear.scene.loadedModelCount === 0, 'Clear retained loaded model')
      check(result.afterClear.assetCache.totalEntryCount === 0 && result.afterClear.assetCache.pendingEntryCount === 0, 'Clear retained cache handles')
      check(result.afterClear.animation.registeredObjectCount === 0 && result.afterClear.animation.activeActionCount === 0, 'Clear retained animation mixer/actions')
      check(result.afterClear.renderInfo.geometries === baseline.geometries && result.afterClear.renderInfo.textures === baseline.textures, 'GPU geometry/texture counters did not return to warmed baseline')
      check(result.afterClear.inspectorTextureCount === 0, 'Cleared model textures remain in scene inspector')
      const errors = engine.diagnostics.getSnapshot().recentErrors.filter(error => ['error', 'fatal'].includes(error.level) && error.recovered !== true)
      check(errors.length === 0, `SDK errors: ${errors.map(error => error.message).join('; ')}`)
      result.passed = true
    } catch (error) {
      result.error = error.message
      try { engine.assets.clear() } catch (cleanupError) { result.cleanupError = cleanupError.message }
    }
    results.push(result)
  }
  await engine.dispose()
  engine = null
  for (const probe of [
    { name: 'missing-model-404', url: `${fixtureBase}/missing-validation-model.glb`, extension: 'glb', code: 'C3D-ASSET-001' },
    { name: 'malformed-glb', url: 'data:application/octet-stream;base64,AAAA', extension: 'glb', code: 'C3D-ASSET-002' },
    { name: 'missing-draco-decoder', url: new URL('./models/triangle-draco.gltf', import.meta.url).href, extension: 'gltf', code: 'C3D-ASSET-001' },
  ]) {
    const result = { name: probe.name, passed: false }
    let probeEngine
    try {
      probeEngine = await CerebroEngine.create(host, { renderer: { backend: 'webgl', pixelRatio: 1 },
        dracoPath: '/missing-validation-draco/', diagnostics: { logLevel: 'fatal' } })
      let rejected
      let timer
      try {
        await Promise.race([
          probeEngine.assets.loadModelFromURL(probe.url, probe.extension),
          new Promise((_resolve, reject) => { timer = setTimeout(() => reject(new Error('Expected failure exceeded 5 seconds')), 5000) }),
        ])
      } catch (error) { rejected = error } finally { clearTimeout(timer) }
      result.actualCode = rejected?.payload?.code ?? null
      result.errorMessage = rejected?.message ?? null
      check(result.actualCode === probe.code, `Expected ${probe.code}, observed ${result.actualCode}: ${result.errorMessage}`)
      result.afterFailure = { scene: probeEngine.scene.summary, assetCache: probeEngine.debug.state.assetCache }
      check(result.afterFailure.scene.loadedModelCount === 0 && result.afterFailure.assetCache.totalEntryCount === 0 && result.afterFailure.assetCache.pendingEntryCount === 0, 'Failed request retained scene/cache handles')
      await probeEngine.assets.loadModelFromURL(new URL('./models/triangle.glb', import.meta.url).href)
      await frames()
      check(probeEngine.scene.summary.loadedModelCount === 1 && probeEngine.performance.state.renderedFrameCount > 0, 'Engine did not recover after asset failure')
      probeEngine.assets.clear()
      result.recoveryLoadedAndCleared = probeEngine.scene.summary.loadedModelCount === 0
      result.passed = result.recoveryLoadedAndCleared
    } catch (error) { result.error = error.message }
    finally { await probeEngine?.dispose() }
    expectedFailures.push(result)
  }
} catch (error) {
  results.push({ name: 'harness', passed: false, error: error.message })
} finally {
  await engine?.dispose()
  window.complexAssetsReport = { passed: results.length === 3 && results.every(result => result.passed) && expectedFailures.length === 3 && expectedFailures.every(result => result.passed), sdkVersion: SDK_VERSION,
    userAgent: navigator.userAgent, results, expectedFailures, canvasCountAfterDispose: host.querySelectorAll('canvas').length }
  document.querySelector('#result').textContent = JSON.stringify(window.complexAssetsReport, null, 2)
  document.title = window.complexAssetsReport.passed ? 'PASS complex assets' : 'FAIL complex assets'
}
