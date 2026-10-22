import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

export const defaultComplexAssetDirectory = new URL('../../../../artifacts/release/complex-assets-cache/', import.meta.url)
const sourceManifestURL = new URL('./complex-assets/manifest.json', import.meta.url)
const hash = bytes => createHash('sha256').update(bytes).digest('hex')

/** Bootstrap a clean checkout without committing third-party model binaries. */
export async function ensureComplexAssets({ directory = defaultComplexAssetDirectory } = {}) {
  const sourceManifestBytes = await readFile(sourceManifestURL)
  const manifest = JSON.parse(sourceManifestBytes)
  await mkdir(directory, { recursive: true })
  const downloadedFiles = []
  const settled = await Promise.allSettled(manifest.files.map(async file => {
    const destination = new URL(file.destination, directory)
    try {
      const cached = await readFile(destination)
      if (cached.length === file.bytes && hash(cached) === file.sha256) return
    } catch { /* A missing or invalid cache is fetched from its pinned URL. */ }
    const response = await fetch(file.url, { signal: AbortSignal.timeout(60_000) })
    if (!response.ok) throw new Error(`${response.status}: ${file.url}`)
    const bytes = new Uint8Array(await response.arrayBuffer())
    if (bytes.length !== file.bytes || hash(bytes) !== file.sha256) throw new Error(`Pinned SHA256 mismatch: ${file.url}`)
    await writeFile(destination, bytes)
    downloadedFiles.push(file.destination)
  }))
  const failures = settled.flatMap(result => result.status === 'rejected' ? [result.reason.message] : [])
  const result = { ...manifest, sourceManifestSha256: hash(sourceManifestBytes), verifiedAt: new Date().toISOString(), downloadedFiles, failures }
  await writeFile(new URL('manifest.json', directory), JSON.stringify(result, null, 2) + '\n')
  if (failures.length) throw Object.assign(new Error(`Complex fixture download/verification failed:\n${failures.join('\n')}`), { phase: 'fixture-download', failures })
  return result
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const manifest = await ensureComplexAssets()
  console.log(`Verified ${manifest.models.length} official models and ${manifest.files.length} files; downloaded ${manifest.downloadedFiles.length} pinned files.`)
}
