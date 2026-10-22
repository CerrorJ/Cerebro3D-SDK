import { BoxGeometry, Mesh, MeshStandardMaterial, Texture } from 'three'
import { MeshBasicNodeMaterial } from 'three/webgpu'
import { color, float, mix } from 'three/tsl'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createThreeTSLProvider } from '../src/index'
import { DiagnosticsManager } from '../src/diagnostics/DiagnosticsManager'
import { Logger } from '../src/diagnostics/Logger'
import { MaterialManager } from '../src/materials/MaterialManager'
import { ObjectManager } from '../src/scene/ObjectManager'
import { SceneManager } from '../src/scene/SceneManager'
import { TSLManager } from '../src/tsl/TSLManager'
import type { TSLProvider } from '../src/tsl/types'

const cleanups: (() => Promise<void>)[] = []
afterEach(async () => {
  for (const cleanup of cleanups.splice(0)) await cleanup()
})

function harness() {
  const scene = new SceneManager()
  const objects = new ObjectManager(scene)
  const materials = new MaterialManager(objects)
  const manager = new TSLManager({ state: { backend: 'webgpu' } } as never,
    new DiagnosticsManager(new Logger('fatal'), { enabled: true, maxStoredErrors: 10, maxStoredEvents: 20, sdkVersion: 'test' }),
    { objectResolver: objects, materialManager: materials })
  const meshes = ['first', 'second'].map((name) => {
    const mesh = new Mesh(new BoxGeometry(), new MeshStandardMaterial({ color: '#123456' }))
    mesh.name = name
    objects.add(mesh)
    return mesh
  })
  cleanups.push(async () => {
    if (manager.state.registeredGraphCount) await manager.dispose()
    materials.dispose()
    meshes.forEach((mesh) => objects.disposeObject(mesh))
  })
  return { manager, materials, meshes }
}

function nodeMaterial() {
  const material = new MeshBasicNodeMaterial()
  material.colorNode = mix(color('#ff0000'), color('#0000ff'), float(0.5))
  return material
}

function deferred() {
  let resolve!: () => void
  const promise = new Promise<void>((done) => { resolve = done })
  return { promise, resolve }
}

describe('Three TSL material factory provider', () => {
  it.each(['coordinate', 'compile', 'override', 'activate', 'apply'] as const)('rolls back late %s without reactivating a disposed graph', async (stage) => {
    const { manager, meshes: [mesh] } = harness()
    const original = mesh!.material
    const entered = deferred()
    const waiting = deferred()
    const delay = () => { entered.resolve(); return waiting.promise }
    const disposeGraph = vi.fn()
    const deactivate = vi.fn()
    const activate = vi.fn(stage === 'activate' ? delay : () => {})
    const apply = vi.fn(stage === 'apply' ? delay : () => {})
    const provider: TSLProvider = { disposeGraph, applyGraphToObject: apply,
      compileGraph: stage === 'compile' ? delay : () => {},
      createMaterialOverride: stage === 'override' ? delay : () => {},
    }
    manager.registerGraph({ id: 'late-stage', provider, activate, deactivate,
      coordinate: stage === 'coordinate' ? delay : () => {},
      materialBindings: [{ objectId: mesh!.uuid, color: '#ff0000' }],
    })
    const outcome = manager.activateGraph('late-stage').then(() => null, (error: unknown) => error)
    await entered.promise
    await manager.dispose()
    expect(manager.state).toMatchObject({ registeredGraphCount: 0, activeGraphCount: 0, totalBoundObjectCount: 0 })
    expect(mesh!.material).toBe(original)
    expect(manager.registerGraph({ id: 'after-dispose', activate() {} })).toBe(false)
    waiting.resolve()
    expect(await outcome).toMatchObject({ payload: { code: 'C3D-TSL-001' } })
    expect(mesh!.material).toBe(original)
    // Dispose releases already acquired provider state immediately; the late
    // continuation repeats the inverse for any allocation that arrived later.
    expect(disposeGraph).toHaveBeenCalledTimes(2)
    expect(activate).toHaveBeenCalledTimes(['activate', 'apply'].includes(stage) ? 1 : 0)
    expect(apply).toHaveBeenCalledTimes(stage === 'apply' ? 1 : 0)
    expect(deactivate).toHaveBeenCalledTimes(['activate', 'apply'].includes(stage) ? 1 : 0)
    await expect(manager.activateGraph('late-stage')).rejects.toThrow('disposed')
  })

  it('shares deactivation cleanup with concurrent disposal', async () => {
    const { manager, meshes: [mesh] } = harness()
    const waiting = deferred()
    const deactivate = vi.fn(() => waiting.promise)
    const provider = createThreeTSLProvider({ createMaterial: nodeMaterial })
    const dispose = vi.spyOn(provider, 'disposeGraph')
    manager.registerGraph({ id: 'stop-once', provider, materialBindings: [{ objectId: mesh!.uuid }], activate() {}, deactivate })
    await manager.activateGraph('stop-once')
    const first = manager.deactivateGraph('stop-once')
    const second = manager.deactivateGraph('stop-once')
    const disposal = manager.dispose()
    waiting.resolve()
    await Promise.all([first, second, disposal])
    expect(deactivate).toHaveBeenCalledOnce()
    expect(dispose).toHaveBeenCalledOnce()
    expect(provider.getSnapshot().materialTemplateCount).toBe(0)
    expect(manager.state.registeredGraphCount).toBe(0)
  })

  it('releases completed templates while another binding factory is pending', async () => {
    const { manager, meshes } = harness()
    const originals = meshes.map((mesh) => mesh.material)
    const templates = meshes.map(nodeMaterial)
    const disposed = templates.map((material) => vi.spyOn(material, 'dispose'))
    const entered = deferred()
    const waiting = deferred()
    const provider = createThreeTSLProvider({ createMaterial: ({ materialBindingIndex }) => {
      if (materialBindingIndex === 0) return templates[0]!
      entered.resolve()
      return waiting.promise.then(() => templates[1]!)
    } })
    manager.registerGraph({ id: 'partial', provider, materialBindings: meshes.map((mesh) => ({ objectId: mesh.uuid })), activate() {} })
    const outcome = manager.activateGraph('partial').then(() => null, (error: unknown) => error)
    await entered.promise
    expect(provider.getSnapshot().materialTemplateCount).toBe(1)
    await manager.dispose()
    expect(provider.getSnapshot()).toEqual({ activeGraphCount: 0, materialTemplateCount: 0 })
    expect(meshes.map((mesh) => mesh.material)).toEqual(originals)
    expect(disposed[0]).toHaveBeenCalledOnce()
    expect(disposed[1]).not.toHaveBeenCalled()
    waiting.resolve()
    expect(await outcome).toBeInstanceOf(Error)
    expect(disposed[0]).toHaveBeenCalledOnce()
    expect(disposed[1]).toHaveBeenCalledOnce()
    expect(provider.getSnapshot().materialTemplateCount).toBe(0)
  })
  it('applies real node-material clones and preserves manual/highlight priority, textures and restoration', async () => {
    const { manager, materials, meshes: [mesh] } = harness()
    const original = mesh!.material
    const template = nodeMaterial()
    const map = new Texture()
    template.map = map
    const templateDispose = vi.spyOn(template, 'dispose')
    const provider = createThreeTSLProvider({ createMaterial: () => template })
    manager.registerGraph({ id: 'native', provider, materialBindings: [{ objectId: mesh!.uuid }], activate() {} })
    await manager.activateGraph('native')
    const applied = mesh!.material as unknown as MeshBasicNodeMaterial
    const appliedDispose = vi.spyOn(applied, 'dispose')
    expect(applied.isNodeMaterial).toBe(true)
    expect(applied).not.toBe(template)
    expect(applied.colorNode).toBe(template.colorNode)
    expect(applied.map).toBe(map)
    expect(provider.getSnapshot()).toEqual({ activeGraphCount: 1, materialTemplateCount: 1 })
    expect(manager.state.graphs[0]!.lastActivationResult).toMatchObject({ status: 'applied', metrics: { appliedObjectCount: 1 } })
    materials.applyColorById(mesh!.uuid, '#00ff00')
    expect(appliedDispose).toHaveBeenCalledOnce()
    expect((mesh!.material as unknown as MeshBasicNodeMaterial).colorNode).toBeNull()
    expect((mesh!.material as MeshStandardMaterial).color.getHexString()).toBe('00ff00')
    materials.applyScopedColorById('highlight:selection', mesh!.uuid, '#ffff00')
    expect((mesh!.material as MeshStandardMaterial).color.getHexString()).toBe('ffff00')
    materials.clearScopedById('highlight:selection', mesh!.uuid)
    materials.clearById(mesh!.uuid)
    expect((mesh!.material as unknown as MeshBasicNodeMaterial).colorNode).toBe(template.colorNode)
    expect((mesh!.material as unknown as MeshBasicNodeMaterial).map).toBe(map)
    await manager.deactivateGraph('native')
    expect(mesh!.material).toBe(original)
    expect(templateDispose).toHaveBeenCalledOnce()
    expect(provider.getSnapshot()).toEqual({ activeGraphCount: 0, materialTemplateCount: 0 })
    map.dispose()
  })

  it('rolls back every material and releases templates when a later factory fails, then permits retry', async () => {
    const { manager, meshes } = harness()
    const originals = meshes.map((mesh) => mesh.material)
    const templates: MeshBasicNodeMaterial[] = []
    let shouldFail = true
    const provider = createThreeTSLProvider({ createMaterial(context) {
      if (shouldFail && context.materialBindingIndex === 1) throw new Error('factory failed')
      const material = nodeMaterial()
      vi.spyOn(material, 'dispose')
      templates.push(material)
      return material
    } })
    manager.registerGraph({ id: 'rollback', provider, materialBindings: meshes.map((mesh) => ({ objectId: mesh.uuid })), activate() {} })
    await expect(manager.activateGraph('rollback')).rejects.toMatchObject({ payload: { cause: { message: 'factory failed' } } })
    meshes.forEach((mesh, index) => expect(mesh.material).toBe(originals[index]))
    expect(templates[0]!.dispose).toHaveBeenCalledOnce()
    expect(provider.getSnapshot().materialTemplateCount).toBe(0)
    shouldFail = false
    await manager.activateGraph('rollback')
    expect(meshes.every((mesh) => (mesh.material as unknown as MeshBasicNodeMaterial).isNodeMaterial)).toBe(true)
    await manager.deactivateGraph('rollback')
    templates.forEach((material) => expect(material.dispose).toHaveBeenCalledOnce())
  })

  it('rejects shared template ownership across two bindings and restores the first binding', async () => {
    const { manager, meshes } = harness()
    const original = meshes[0]!.material
    const template = nodeMaterial()
    const disposed = vi.spyOn(template, 'dispose')
    const provider = createThreeTSLProvider({ createMaterial: () => template })
    manager.registerGraph({ id: 'shared', provider, materialBindings: meshes.map((mesh) => ({ objectId: mesh.uuid })), activate() {} })
    await expect(manager.activateGraph('shared')).rejects.toMatchObject({ payload: { cause: { message: expect.stringContaining('already owned') } } })
    expect(meshes[0]!.material).toBe(original)
    expect(disposed).toHaveBeenCalledOnce()
    expect(provider.getSnapshot().materialTemplateCount).toBe(0)
  })

  it('does not apply a late asynchronous material after manager disposal', async () => {
    const { manager, meshes: [mesh] } = harness()
    const original = mesh!.material
    const template = nodeMaterial()
    const disposed = vi.spyOn(template, 'dispose')
    let resolve!: (material: MeshBasicNodeMaterial) => void
    let started!: () => void
    const entered = new Promise<void>((done) => { started = done })
    const provider = createThreeTSLProvider({ createMaterial: () => {
      started()
      return new Promise((done) => { resolve = done })
    } })
    manager.registerGraph({ id: 'late', provider, materialBindings: [{ objectId: mesh!.uuid }], activate() {} })
    const activation = manager.activateGraph('late')
    await entered
    await manager.dispose()
    resolve(template)
    await expect(activation).rejects.toMatchObject({ payload: { cause: { message: expect.stringContaining('disposed during material creation') } } })
    expect(mesh!.material).toBe(original)
    expect(disposed).toHaveBeenCalledOnce()
    expect(provider.getSnapshot().materialTemplateCount).toBe(0)
  })

  it('retains original texture channels while adding and clearing unrelated color scopes', () => {
    const { materials, meshes: [mesh] } = harness()
    const map = new Texture()
    const normalMap = new Texture()
    mesh!.material.map = map
    mesh!.material.normalMap = normalMap
    materials.applyColorById(mesh!.uuid, '#ffffff')
    expect(mesh!.material.map).toBe(map)
    expect(mesh!.material.normalMap).toBe(normalMap)
    materials.setScopedWireframeById('highlight:hover', mesh!.uuid, true)
    materials.clearById(mesh!.uuid)
    expect(mesh!.material.map).toBe(map)
    expect(mesh!.material.normalMap).toBe(normalMap)
  })

  it.each(['deactivate', 'decoordinate'] as const)('releases node materials and ownership even when %s throws', async (hook) => {
    const { manager, meshes } = harness()
    const original = meshes[0]!.material
    const failure = new Error(`${hook} failed`)
    const template = nodeMaterial()
    const disposed = vi.spyOn(template, 'dispose')
    const provider = createThreeTSLProvider({ createMaterial: () => template })
    manager.registerGraph({ id: 'faulty', provider, materialBindings: [{ objectId: meshes[0]!.uuid }],
      runtimeBindings: [{ id: 'driver', objectId: meshes[1]!.uuid }], activate() {},
      [hook]() { throw failure },
    })
    await manager.activateGraph('faulty')
    await expect(manager.deactivateGraph('faulty')).rejects.toBe(failure)
    expect(meshes[0]!.material).toBe(original)
    expect(disposed).toHaveBeenCalledOnce()
    expect(provider.getSnapshot().materialTemplateCount).toBe(0)
    expect(manager.state.activeGraphCount).toBe(0)
    manager.registerGraph({ id: 'next', provider: createThreeTSLProvider({ createMaterial: nodeMaterial }),
      materialBindings: [{ objectId: meshes[0]!.uuid }], runtimeBindings: [{ id: 'driver', objectId: meshes[1]!.uuid }], activate() {},
    })
    await expect(manager.activateGraph('next')).resolves.toBeUndefined()
  })

  it('disposes every active graph after the first deactivate failure', async () => {
    const { manager, meshes } = harness()
    const originals = meshes.map((mesh) => mesh.material)
    const failure = new Error('first deactivate failed')
    const templates = meshes.map(nodeMaterial)
    const disposed = templates.map((template) => vi.spyOn(template, 'dispose'))
    const providers = templates.map((template) => createThreeTSLProvider({ createMaterial: () => template }))
    for (let index = 0; index < meshes.length; index++) {
      const id = `graph-${index}`
      manager.registerGraph({ id, provider: providers[index]!, materialBindings: [{ objectId: meshes[index]!.uuid }],
        activate() {}, deactivate() { if (index === 0) throw failure },
      })
      await manager.activateGraph(id)
    }
    await expect(manager.dispose()).rejects.toBe(failure)
    meshes.forEach((mesh, index) => expect(mesh.material).toBe(originals[index]))
    disposed.forEach((spy) => expect(spy).toHaveBeenCalledOnce())
    expect(manager.state.registeredGraphCount).toBe(0)
    expect(providers.every((provider) => provider.getSnapshot().materialTemplateCount === 0)).toBe(true)
  })

  it('preserves an activation failure when rollback decoordinate also fails and releases all claims', async () => {
    const { manager, meshes } = harness()
    const failure = new Error('material factory failed')
    manager.registerGraph({ id: 'failed-start', provider: createThreeTSLProvider({ createMaterial() { throw failure } }),
      materialBindings: [{ objectId: meshes[0]!.uuid }], runtimeBindings: [{ id: 'driver', objectId: meshes[1]!.uuid }],
      activate() {}, decoordinate() { throw new Error('rollback failed') },
    })
    await expect(manager.activateGraph('failed-start')).rejects.toMatchObject({ payload: { cause: failure } })
    expect(manager.state.graphs[0]!.status).toBe('failed')
    manager.registerGraph({ id: 'retry', provider: createThreeTSLProvider({ createMaterial: nodeMaterial }),
      materialBindings: [{ objectId: meshes[0]!.uuid }], runtimeBindings: [{ id: 'driver', objectId: meshes[1]!.uuid }], activate() {},
    })
    await expect(manager.activateGraph('retry')).resolves.toBeUndefined()
  })

  it('restores all material records even if an override dispose listener throws', () => {
    const { materials, meshes } = harness()
    const originals = meshes.map((mesh) => mesh.material)
    meshes.forEach((mesh) => materials.applyColorById(mesh.uuid, '#ffffff'))
    const failure = new Error('material dispose failed')
    vi.spyOn(meshes[0]!.material, 'dispose').mockImplementation(() => { throw failure })
    expect(() => materials.clearAllScopes()).toThrow(failure)
    meshes.forEach((mesh, index) => expect(mesh.material).toBe(originals[index]))
    expect(materials.state.activeOverrideCount).toBe(0)
    expect(materials.applyColorById(meshes[0]!.uuid, '#00ff00')).toBe(true)
  })
})
