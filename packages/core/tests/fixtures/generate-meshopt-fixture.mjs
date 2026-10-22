// Optional regeneration: pass a local meshoptimizer v0.25 meshopt_encoder.js.
// The resulting asset is project-owned; the encoder is not needed at test time.
import { readFileSync, writeFileSync } from 'node:fs'
import vm from 'node:vm'

if (!process.argv[2]) throw new Error('Pass the local meshopt_encoder.js filename')
const commonjs = { exports: {} }
vm.runInNewContext(readFileSync(process.argv[2], 'utf8'), {
  module: commonjs, exports: commonjs.exports, WebAssembly, Uint8Array, console,
})
const encoder = commonjs.exports
await encoder.ready
const gltf = JSON.parse(readFileSync(new URL('./models/triangle.gltf', import.meta.url), 'utf8'))
const positions = Buffer.from(gltf.buffers[0].uri.split(',')[1], 'base64')
const bytes = encoder.encodeGltfBuffer(positions, 3, 12, 'ATTRIBUTES')
gltf.extensionsRequired = ['EXT_meshopt_compression']
gltf.extensionsUsed = ['EXT_meshopt_compression']
gltf.buffers = [
  { byteLength: bytes.length, uri: `data:application/octet-stream;base64,${Buffer.from(bytes).toString('base64')}` },
  { byteLength: positions.length, extensions: { EXT_meshopt_compression: { fallback: true } } },
]
gltf.bufferViews = [{ buffer: 1, byteLength: positions.length, byteStride: 12, extensions: {
  EXT_meshopt_compression: { buffer: 0, byteLength: bytes.length, byteStride: 12, count: 3, mode: 'ATTRIBUTES', filter: 'NONE' },
} }]
writeFileSync(new URL('./models/triangle-meshopt.gltf', import.meta.url), JSON.stringify(gltf, null, 2) + '\n')
