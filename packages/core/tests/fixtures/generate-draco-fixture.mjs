// Uses the encoder already distributed by Three.js. No network or npm install.
import { readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname } from 'node:path'
import vm from 'node:vm'

const require = createRequire(import.meta.url)
const encoderPath = require.resolve('three/addons/libs/draco/gltf/draco_encoder.js')
const commonjs = { exports: {} }
const sandbox = {
  module: commonjs, exports: commonjs.exports, require, process, console,
  Buffer, __dirname: dirname(encoderPath), setTimeout, clearTimeout,
}
vm.runInNewContext(readFileSync(encoderPath, 'utf8'), sandbox, { filename: encoderPath })
// This older Emscripten module is itself thenable. Resolve a wrapper to avoid
// native Promise thenable assimilation recursively re-entering its .then().
const { module } = await new Promise(resolve => commonjs.exports({
  onModuleLoaded: initialized => resolve({ module: initialized }),
}))
const mesh = new module.Mesh()
const builder = new module.MeshBuilder()
const encoder = new module.Encoder()
const output = new module.DracoInt8Array()
try {
  const positions = new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0])
  const attribute = builder.AddFloatAttributeToMesh(mesh, module.POSITION, 3, 3, positions)
  builder.AddFacesToMesh(mesh, 1, new Uint32Array([0, 1, 2]))
  encoder.SetAttributeQuantization(module.POSITION, 14)
  const length = encoder.EncodeMeshToDracoBuffer(mesh, output)
  if (length <= 0) throw new Error('Draco encoder failed')
  const bytes = new Uint8Array(length)
  for (let i = 0; i < length; i++) bytes[i] = output.GetValue(i)
  const gltf = JSON.parse(readFileSync(new URL('./models/triangle.gltf', import.meta.url), 'utf8'))
  delete gltf.accessors[0].bufferView
  gltf.meshes[0].primitives[0].extensions = {
    KHR_draco_mesh_compression: { bufferView: 0, attributes: { POSITION: attribute } },
  }
  gltf.extensionsUsed = ['KHR_draco_mesh_compression']
  gltf.extensionsRequired = ['KHR_draco_mesh_compression']
  gltf.buffers = [{ byteLength: length, uri: `data:application/octet-stream;base64,${Buffer.from(bytes).toString('base64')}` }]
  gltf.bufferViews = [{ buffer: 0, byteLength: length }]
  writeFileSync(new URL('./models/triangle-draco.gltf', import.meta.url), JSON.stringify(gltf, null, 2) + '\n')
} finally {
  for (const item of [output, encoder, builder, mesh]) module.destroy(item)
}
