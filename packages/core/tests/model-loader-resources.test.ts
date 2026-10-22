import { readFileSync } from 'node:fs'
import { Worker } from 'node:worker_threads'
import { deflateRawSync } from 'node:zlib'
import ts from 'typescript'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AnimationClip, AnimationMixer, Box3, Mesh, Vector3 } from 'three'
import { CEREBRO_ANIMATION_CLIPS_KEY } from '../src/animation/types'
import { AssetCacheManager } from '../src/assets/AssetCacheManager'
import { ModelLoaderManager } from '../src/assets/ModelLoaderManager'
import { SafeThreeMFLoader } from '../src/assets/SafeThreeMFLoader'
import { validateThreeMFArchive } from '../src/assets/validateThreeMFArchive'
import { ConfigManager } from '../src/config/ConfigManager'
import { EngineContext } from '../src/core/EngineContext'
import { DiagnosticsManager } from '../src/diagnostics/DiagnosticsManager'
import { Logger } from '../src/diagnostics/Logger'
import { ASSET_ERROR_CODES } from '../src/diagnostics/error-codes'
import { EventBus } from '../src/events/EventBus'

function fixture(name: string): Uint8Array {
  return new Uint8Array(readFileSync(new URL(`fixtures/models/${name}`, import.meta.url)))
}

function buffer(bytes: Uint8Array): ArrayBuffer {
  return bytes.slice().buffer as ArrayBuffer
}

function createManager() {
  const diagnostics = new DiagnosticsManager(new Logger('error'), {
    enabled: true, maxStoredErrors: 20, maxStoredEvents: 20, sdkVersion: 'test-sdk',
  })
  const events = new EventBus(diagnostics)
  const cache = new AssetCacheManager()
  const manager = new ModelLoaderManager(new EngineContext(
    { innerHTML: '' } as HTMLElement, new ConfigManager(), events, diagnostics
  ), cache)
  return { manager, cache, diagnostics }
}

afterEach(() => vi.unstubAllGlobals())

describe('actual offline model resources', () => {
  // FileLoader emits ProgressEvent while streaming fetch bodies, even in Node.
  class TestProgressEvent extends Event {
    constructor(type: string, public readonly init: object) { super(type) }
  }

  it('remaps UUID animation targets to each clone without modifying its siblings', async () => {
    vi.stubGlobal('ProgressEvent', TestProgressEvent)
    const { manager } = createManager()
    const url = `data:application/octet-stream;base64,${Buffer.from(fixture('animated-unnamed.gltf')).toString('base64')}`
    const first = await manager.loadFromURL(url, 'gltf')
    const second = await manager.loadFromURL(url, 'gltf')
    const firstClip = (first.userData[CEREBRO_ANIMATION_CLIPS_KEY] as AnimationClip[])[0]!
    const secondClip = (second.userData[CEREBRO_ANIMATION_CLIPS_KEY] as AnimationClip[])[0]!
    expect(firstClip.tracks[0]!.name).toBe(`${first.children[0]!.uuid}.position`)
    expect(secondClip.tracks[0]!.name).toBe(`${second.children[0]!.uuid}.position`)
    expect(secondClip).not.toBe(firstClip)
    const mixer = new AnimationMixer(first)
    mixer.clipAction(firstClip).play()
    mixer.update(0.25)
    expect(first.children[0]!.position.x).toBeCloseTo(0.25)
    expect(second.children[0]!.position.x).toBe(0)
    expect(secondClip.tracks[0]!.name).toBe(`${second.children[0]!.uuid}.position`)
    mixer.stopAllAction()
    mixer.uncacheRoot(first)
    manager.releaseLoadedModel(first)
    manager.releaseLoadedModel(second)
    manager.dispose()
  })

  it.each(['gltf', 'glb', 'fbx', 'obj', 'stl', 'ply', 'vtk'])(
    'loads real %s bytes through the public manager, clones and releases resources',
    async (extension) => {
      vi.stubGlobal('ProgressEvent', TestProgressEvent)
      const { manager, cache, diagnostics } = createManager()
      const url = `data:application/octet-stream;base64,${Buffer.from(fixture(`triangle.${extension}`)).toString('base64')}`
      const model = await manager.loadFromURL(url, extension)
      const clone = await manager.loadFromURL(url, extension)
      const meshes: Mesh[] = []
      model.traverse((node) => { if (node instanceof Mesh) meshes.push(node) })
      expect(meshes).toHaveLength(1)
      expect(meshes[0]!.geometry.getAttribute('position').count).toBe(3)
      const size = new Box3().setFromObject(model).getSize(new Vector3())
      expect(size.toArray()).toEqual([1, 1, 0])
      expect(clone).not.toBe(model)
      expect(cache.getState().modelEntryCount).toBe(1)
      const dispose = vi.spyOn(meshes[0]!.geometry, 'dispose')
      manager.releaseLoadedModel(model)
      expect(dispose).not.toHaveBeenCalled()
      manager.releaseLoadedModel(clone)
      expect(dispose).toHaveBeenCalledOnce()
      expect(cache.getState().modelEntryCount).toBe(0)
      expect(diagnostics.getSnapshot().resources.failed).toBe(0)
      manager.dispose()
    }
  )
})

describe('3MF archive safety', () => {
  it.each(['triangle.3mf', 'triangle-stored.3mf'])('accepts valid ZIP32 archive %s', (name) => {
    expect(() => validateThreeMFArchive(buffer(fixture(name)))).not.toThrow()
  })

  it('guards Three.js parse before any XML parsing or decompression occurs', () => {
    expect(() => new SafeThreeMFLoader().parse(new ArrayBuffer(0))).toThrow('Invalid 3MF archive')
  })

  it('rejects a ZIP bomb even when both directory and local headers understate output', () => {
    const compressed = deflateRawSync(Buffer.alloc(16 * 1024 * 1024, 0))
    const name = new TextEncoder().encode('3D/3dmodel.model')
    const central = 30 + name.length + compressed.length
    const eocd = central + 46 + name.length
    const bytes = new Uint8Array(eocd + 22)
    const view = new DataView(bytes.buffer)
    view.setUint32(0, 0x04034b50, true)
    view.setUint16(8, 8, true)
    view.setUint32(18, compressed.length, true)
    view.setUint32(22, 1, true)
    view.setUint16(26, name.length, true)
    bytes.set(name, 30)
    bytes.set(compressed, 30 + name.length)
    view.setUint32(central, 0x02014b50, true)
    view.setUint16(central + 10, 8, true)
    view.setUint32(central + 20, compressed.length, true)
    view.setUint32(central + 24, 1, true)
    view.setUint16(central + 28, name.length, true)
    bytes.set(name, central + 46)
    view.setUint32(eocd, 0x06054b50, true)
    view.setUint16(eocd + 8, 1, true)
    view.setUint16(eocd + 10, 1, true)
    view.setUint32(eocd + 12, 46 + name.length, true)
    view.setUint32(eocd + 16, central, true)
    expect(() => new SafeThreeMFLoader().parse(bytes.buffer)).toThrow('actual output exceeds declared size')
  })

  it.each([
    ['directory sentinel', (view: DataView, eocd: number) => view.setUint32(eocd + 16, 0xffffffff, true)],
    ['entry count sentinel', (view: DataView, eocd: number) => view.setUint16(eocd + 8, 0xffff, true)],
    ['entry sentinel', (view: DataView, eocd: number) => view.setUint32(view.getUint32(eocd + 16, true) + 20, 0xffffffff, true)],
    ['expanded size budget', (view: DataView, eocd: number) => view.setUint32(view.getUint32(eocd + 16, true) + 24, 0x40000000, true)],
    ['encryption', (view: DataView, eocd: number) => view.setUint16(view.getUint32(eocd + 16, true) + 8, 1, true)],
    ['invalid local offset', (view: DataView, eocd: number) => view.setUint32(view.getUint32(eocd + 16, true) + 42, 0xffffff00, true)],
  ] as const)('rejects %s', (_label, mutate) => {
    const bytes = fixture('triangle.3mf')
    const data = buffer(bytes)
    mutate(new DataView(data), data.byteLength - 22)
    expect(() => validateThreeMFArchive(data)).toThrow('Invalid 3MF archive')
  })

  it('returns a normalized parse error for a hostile URL request', async () => {
    vi.stubGlobal('ProgressEvent', class extends Event {})
    const { manager, cache } = createManager()
    await expect(manager.loadFromURL('data:application/octet-stream;base64,AAAA', '3mf')).rejects.toMatchObject({
      payload: { action: 'parseModel', code: ASSET_ERROR_CODES.PARSE_FAILED },
    })
    expect(cache.getState().pendingEntryCount).toBe(0)
    manager.dispose()
  })

  it('reports real FBX parser errors as parse failures rather than matching its Loader name', async () => {
    vi.stubGlobal('ProgressEvent', class extends Event {})
    const { manager } = createManager()
    await expect(manager.loadFromURL('data:application/octet-stream;base64,AAAA', 'fbx')).rejects.toMatchObject({
      payload: { action: 'parseModel', code: ASSET_ERROR_CODES.PARSE_FAILED },
    })
    manager.dispose()
  })

  it('rejects malformed ZIP64 in an isolated worker within a hard deadline', async () => {
    const source = readFileSync(new URL('../src/assets/validateThreeMFArchive.ts', import.meta.url), 'utf8')
    const deflateSource = readFileSync(new URL('../src/assets/validateDeflate.ts', import.meta.url), 'utf8')
    const deflateJS = ts.transpileModule(deflateSource, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 } }).outputText
    const deflateURL = `data:text/javascript;base64,${Buffer.from(deflateJS).toString('base64')}`
    const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 } }).outputText.replace("'./validateDeflate'", JSON.stringify(deflateURL))
    const moduleURL = `data:text/javascript;base64,${Buffer.from(js).toString('base64')}`
    const original = fixture('triangle.3mf')
    // A valid ZIP64 EOCD activates fflate's ZIP64 branch; the first entry has
    // compressed-size sentinel but lacks extra field 0x0001 (the loop trigger).
    const eocd = original.length - 22
    const bytes = new Uint8Array(original.length + 76)
    bytes.set(original.subarray(0, eocd))
    bytes.set(original.subarray(eocd), eocd + 76)
    const view = new DataView(bytes.buffer)
    const central = view.getUint32(eocd + 76 + 16, true)
    view.setUint32(central + 20, 0xffffffff, true)
    view.setUint32(eocd, 0x06064b50, true)
    view.setUint32(eocd + 4, 44, true)
    view.setUint32(eocd + 32, 3, true)
    view.setUint32(eocd + 48, central, true)
    view.setUint32(eocd + 56, 0x07064b50, true)
    view.setUint32(eocd + 64, eocd, true)
    view.setUint16(eocd + 76 + 8, 0xffff, true)
    const worker = new Worker(`
      const { parentPort, workerData } = require('node:worker_threads');
      (async () => {
        const { validateThreeMFArchive } = await import(workerData.moduleURL);
        try { validateThreeMFArchive(new Uint8Array(workerData.bytes).buffer); parentPort.postMessage('accepted'); }
        catch (error) { parentPort.postMessage(error.message); }
      })().catch(error => { throw error; });
    `, { eval: true, workerData: { moduleURL, bytes: [...bytes] } })
    try {
      const result = await new Promise<string>((resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error('3MF validation exceeded 2000 ms')), 2000)
        worker.once('message', (message) => { clearTimeout(timeout); resolve(message) })
        worker.once('error', (error) => { clearTimeout(timeout); reject(error) })
      })
      expect(result).toMatch(/Invalid 3MF archive: ZIP64/)
    } finally {
      await worker.terminate()
    }
  })
})
