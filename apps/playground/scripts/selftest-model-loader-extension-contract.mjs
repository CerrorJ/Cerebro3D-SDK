#!/usr/bin/env node

import { readFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  readModelExtension as readProviderModelExtension,
  SUPPORTED_MODEL_EXTENSIONS as PROVIDER_MODEL_EXTENSIONS,
} from './run-phase-f-provider-browser-smoke.mjs'
import {
  readModelExtension as readPhysicsModelExtension,
  SUPPORTED_MODEL_EXTENSIONS as PHYSICS_MODEL_EXTENSIONS,
} from './run-phase-g-physics-hardening-browser-smoke.mjs'
import {
  readModelExtension as readTSLModelExtension,
  SUPPORTED_MODEL_EXTENSIONS as TSL_MODEL_EXTENSIONS,
} from './run-phase-g-tsl-hardening-browser-smoke.mjs'

const scriptDir = dirname(fileURLToPath(import.meta.url))
const playgroundRoot = resolve(scriptDir, '..')
const expectedExtensions = ['gltf', 'glb', 'fbx', 'obj', 'stl', 'ply', 'dae', '3mf', 'vtk']
const manifestPaths = [
  'smoke/phase-f-provider-smoke.manifest.json',
  'smoke/phase-g-tsl-hardening-smoke.manifest.json',
  'smoke/phase-g-physics-hardening-smoke.manifest.json',
]

assertArrayEqual(
  PROVIDER_MODEL_EXTENSIONS,
  expectedExtensions,
  'Expected provider smoke runner to expose the full alpha loader extension set.'
)
assertArrayEqual(
  TSL_MODEL_EXTENSIONS,
  expectedExtensions,
  'Expected TSL hardening runner to expose the full alpha loader extension set.'
)
assertArrayEqual(
  PHYSICS_MODEL_EXTENSIONS,
  expectedExtensions,
  'Expected physics hardening runner to expose the full alpha loader extension set.'
)

for (const extension of expectedExtensions) {
  assertEqual(
    readProviderModelExtension(extension.toUpperCase()),
    extension,
    `Expected provider runner to normalize ${extension}.`
  )
  assertEqual(
    readTSLModelExtension(extension.toUpperCase()),
    extension,
    `Expected TSL runner to normalize ${extension}.`
  )
  assertEqual(
    readPhysicsModelExtension(extension.toUpperCase()),
    extension,
    `Expected physics runner to normalize ${extension}.`
  )
}

assertThrows(
  () => readProviderModelExtension('zip'),
  'Expected --load-model-extension to be one of: gltf, glb, fbx, obj, stl, ply, dae, 3mf, vtk.',
  'Expected provider runner to reject unsupported extensions.'
)
assertThrows(
  () => readTSLModelExtension('zip'),
  'Expected --load-model-extension to be one of: gltf, glb, fbx, obj, stl, ply, dae, 3mf, vtk.',
  'Expected TSL runner to reject unsupported extensions.'
)
assertThrows(
  () => readPhysicsModelExtension('zip'),
  'Expected --load-model-extension to be one of: gltf, glb, fbx, obj, stl, ply, dae, 3mf, vtk.',
  'Expected physics runner to reject unsupported extensions.'
)

for (const manifestPath of manifestPaths) {
  const manifest = await readJson(resolve(playgroundRoot, manifestPath))

  assertArrayEqual(
    manifest.supportedModelExtensions,
    expectedExtensions,
    `Expected ${manifestPath} to declare the full alpha loader extension set.`
  )
}

console.log('Model loader extension contract selftest passed.')

async function readJson(path) {
  return JSON.parse(await readFile(path, 'utf8'))
}

function assertEqual(actual, expected, message) {
  if (actual !== expected) {
    fail(message, expected, actual)
  }
}

function assertArrayEqual(actual, expected, message) {
  if (!Array.isArray(actual) || actual.join(',') !== expected.join(',')) {
    fail(message, expected, actual)
  }
}

function assertThrows(callback, expectedMessage, message) {
  try {
    callback()
  } catch (error) {
    const actualMessage = error instanceof Error ? error.message : String(error)

    if (actualMessage === expectedMessage) {
      return
    }

    fail(message, expectedMessage, actualMessage)
  }

  fail(message, expectedMessage, 'no error thrown')
}

function fail(message, expected, actual) {
  console.error(message)
  console.error(`Expected: ${JSON.stringify(expected)}`)
  console.error(`Actual: ${JSON.stringify(actual)}`)
  process.exit(1)
}
