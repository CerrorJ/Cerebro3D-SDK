import assert from 'node:assert/strict'
import { mkdtemp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, dirname, isAbsolute, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { runNode, runPnpm } from './release-utils.mjs'
import { runConsumerBrowser } from './run-consumer-browser.mjs'
import { sdkFingerprint, sha256 } from './release-evidence.mjs'

const flags = process.argv.slice(2)
const options = { browser: false, backend: 'webgl', cycles: 1, soakMs: 0, advanced: false, vue: true }
for (let index = 0; index < flags.length; index++) {
  const flag = flags[index]
  if (flag === '--') continue
  if (flag === '--browser') options.browser = true
  else if (flag === '--webgpu') { options.browser = true; options.backend = 'webgpu'; options.advanced = true }
  else if (flag === '--advanced') options.advanced = true
  else if (flag === '--no-vue') options.vue = false
  else if (flag === '--browser-path') options.browserPath = flags[++index]
  else if (flag === '--engine') {
    options.engine = flags[++index]
    if (!['firefox', 'webkit'].includes(options.engine)) throw new Error('Expected --engine firefox or webkit')
    options.browser = true
  }
  else if (flag === '--cycles' || flag === '--soak-ms' || flag === '--port' || flag === '--debug-port') {
    const value = Number(flags[++index])
    if (!Number.isSafeInteger(value) || value < (flag === '--cycles' ? 1 : 0)) throw new Error(`Invalid ${flag}`)
    const key = { '--cycles': 'cycles', '--soak-ms': 'soakMs', '--port': 'port', '--debug-port': 'debugPort' }[flag]
    options[key] = value
  } else throw new Error(`Unknown package check argument: ${flag}`)
}

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const coreRoot = join(root, 'packages/core')
const manifest = JSON.parse(await readFile(join(coreRoot, 'package.json'), 'utf8'))
const playgroundManifest = JSON.parse(await readFile(join(root, 'apps/playground/package.json'), 'utf8'))
const artifactRoot = join(root, 'artifacts/release')
const packDir = await mkdtemp(join(tmpdir(), 'cerebro3d-package-'))
const consumerRoot = join(packDir, 'consumer')
const sourceFingerprint = await sdkFingerprint()
const report = { ok: false, startedAt: new Date().toISOString(), version: manifest.version,
  sourceFingerprint, nodeVersion: process.version, platform: process.platform, options }
const reportName = options.soakMs > 0 ? 'package-soak-check.json' : 'package-check.json'
await mkdir(artifactRoot, { recursive: true })
await writeFile(join(artifactRoot, reportName), JSON.stringify(report, null, 2))

try {
  runPnpm(['pack', '--pack-destination', packDir], coreRoot)
  assert.equal(await sdkFingerprint(), sourceFingerprint, 'SDK source changed during packing; rerun against a settled revision')
  const tarballs = (await readdir(packDir)).filter((file) => file.endsWith('.tgz'))
  assert.equal(tarballs.length, 1, 'Expected exactly one tarball')
  const tarball = join(packDir, tarballs[0])
  report.tarballSha256 = sha256(await readFile(tarball))
  await mkdir(consumerRoot)
  await writeFile(join(consumerRoot, 'package.json'), JSON.stringify({
    private: true,
    type: 'module',
    dependencies: { '@cerebro3d/core': `file:${tarball.replaceAll('\\', '/')}`,
      ...(options.browser ? { three: manifest.dependencies.three } : {}),
    },
    devDependencies: {
      typescript: manifest.devDependencies.typescript,
      vite: manifest.devDependencies.vite,
      ...(options.browser ? { vue: playgroundManifest.dependencies.vue } : {}),
    },
  }, null, 2))
  runPnpm(['install', '--ignore-scripts', '--no-frozen-lockfile'], consumerRoot)

  const installedRoot = join(consumerRoot, 'node_modules/@cerebro3d/core')
  const installed = JSON.parse(await readFile(join(installedRoot, 'package.json'), 'utf8'))
  assert.equal(installed.version, manifest.version)
  for (const file of ['dist/index.js', 'dist/index.d.ts', 'README.md', 'LICENSE']) {
    assert.ok((await readFile(join(installedRoot, file))).length > 0, `Missing ${file}`)
  }
  const packageFiles = await listFiles(installedRoot)
  assert.ok(!packageFiles.some((file) => /^(src|tests|node_modules)\//.test(file)), 'Tarball leaked development files')
  assert.equal(installed.exports['.'].import, './dist/index.js')
  assert.equal(installed.exports['.'].types, './dist/index.d.ts')

  await writeFile(join(consumerRoot, 'index.html'), '<div id="viewer" style="width:640px;height:480px"></div><script type="module" src="/main.ts"></script>')
  await writeFile(join(consumerRoot, 'main.ts'), `
import {
  CerebroEngine, SDK_VERSION, CerebroError, SUPPORTED_MODEL_EXTENSIONS,
  createBasicPhysicsProvider, type EngineOptions, type SceneSerializationSnapshot,
} from '@cerebro3d/core'

const options: EngineOptions = { renderer: { backend: 'webgl' } }
export async function createViewer(container: HTMLElement) {
  const engine = await CerebroEngine.create(container, options)
  const snapshot: SceneSerializationSnapshot = engine.scene.serialize()
  await engine.dispose()
  return { snapshot, version: SDK_VERSION, extensions: SUPPORTED_MODEL_EXTENSIONS,
    provider: createBasicPhysicsProvider(), ErrorType: CerebroError }
}
Object.assign(globalThis, { createViewer })
// @ts-expect-error Internal managers must not be available as public subpaths.
import type { EngineKernel } from '@cerebro3d/core/src/core/EngineKernel'
`)
  await writeFile(join(consumerRoot, 'tsconfig.json'), JSON.stringify({
    compilerOptions: {
      target: 'ES2020', module: 'ESNext', moduleResolution: 'Bundler',
      strict: true, skipLibCheck: false, noEmit: true, lib: ['ES2020', 'DOM'],
    },
    include: ['main.ts'],
  }))
  runPnpm(['exec', 'tsc', '-p', 'tsconfig.json'], consumerRoot)
  if (options.browser) {
    for (const file of ['runtime-consumer.js', 'vue-runtime-consumer.js', 'gpu-postfx-consumer.js', 'three-tsl-consumer.js']) {
      await writeFile(join(consumerRoot, file), await readFile(join(root, 'scripts/fixtures', file)))
    }
    for (const [file, entry] of [['release.html', 'runtime-consumer.js'], ['vue-release.html', 'vue-runtime-consumer.js']]) {
      await writeFile(join(consumerRoot, file), `<div id="viewer" style="width:320px;height:240px"></div><script type="module" src="/${entry}"></script>`)
    }
    await writeFile(join(consumerRoot, 'vite.config.mjs'), `export default { build: { rolldownOptions: { input: ['index.html', 'release.html', 'vue-release.html'] } } }`)
  }
  runPnpm(['exec', 'vite', 'build'], consumerRoot)
  await writeFile(join(consumerRoot, 'runtime.mjs'), `
import assert from 'node:assert/strict'
import { CerebroEngine, SDK_VERSION, SUPPORTED_MODEL_EXTENSIONS, CerebroError, createBasicPhysicsProvider } from '@cerebro3d/core'
assert.equal(SDK_VERSION, ${JSON.stringify(manifest.version)})
assert.equal(typeof CerebroEngine.create, 'function')
assert.ok(SUPPORTED_MODEL_EXTENSIONS.includes('glb'))
assert.equal(typeof createBasicPhysicsProvider().createWorld, 'function')
assert.ok(new CerebroError({ code: 'PACKAGE_SMOKE', level: 'error', module: 'package-smoke', message: 'package smoke', phase: 'runtime' }) instanceof Error)
await assert.rejects(import('@cerebro3d/core/src/core/EngineKernel'), { code: 'ERR_PACKAGE_PATH_NOT_EXPORTED' })
`)
  runNode(['runtime.mjs'], consumerRoot)

  let browserReport = null
  if (options.browser) {
    const { browser: _browserEnabled, ...browserOptions } = options
    browserReport = await runConsumerBrowser(consumerRoot, artifactRoot, {
      ...browserOptions, browser: options.browserPath,
      sourceFingerprint, tarballSha256: report.tarballSha256,
      reportName: options.soakMs > 0 ? 'consumer-soak.json' : options.engine ? `consumer-${options.engine}.json` : options.backend === 'webgpu' ? 'consumer-webgpu.json' : options.browserPath ? 'consumer-edge.json' : 'consumer-browser.json',
    })
  }
  assert.equal(await sdkFingerprint(), sourceFingerprint, 'SDK source changed during consumer checks; rerun against a settled revision')

  await mkdir(artifactRoot, { recursive: true })
  await writeFile(join(artifactRoot, tarballs[0]), await readFile(tarball))
  Object.assign(report, {
    ok: true, checkedAt: new Date().toISOString(),
    checks: ['tarball-content', 'isolated-install', 'public-types', 'consumer-build', 'esm-import', 'internal-subpath-blocked'],
    tarball: tarballs[0],
    browser: browserReport,
  })
  console.log(`\nPackage check passed: ${join(artifactRoot, tarballs[0])}`)
} catch (error) {
  report.error = error.message
  throw error
} finally {
  report.finishedAt = new Date().toISOString()
  await writeFile(join(artifactRoot, reportName), JSON.stringify(report, null, 2))
  // Only remove the unique directory created by this check under the system temp root.
  const tempRelative = relative(resolve(tmpdir()), resolve(packDir))
  assert.ok(!isAbsolute(tempRelative) && !tempRelative.startsWith('..'))
  assert.ok(basename(packDir).startsWith('cerebro3d-package-'))
  await rm(packDir, { recursive: true, force: true, maxRetries: 3 })
}

async function listFiles(directory, prefix = '') {
  const files = []
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const name = `${prefix}${entry.name}`
    if (entry.isDirectory()) files.push(...await listFiles(join(directory, entry.name), `${name}/`))
    else files.push(name)
  }
  return files
}
