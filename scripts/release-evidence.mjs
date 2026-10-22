import { createHash } from 'node:crypto'
import { readFile, readdir } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
export function sha256(bytes) { return createHash('sha256').update(bytes).digest('hex') }

// Evidence binds to the SDK source/build contract; unrelated documentation and
// browser-tool updates do not invalidate the installed runtime under test.
export async function sdkFingerprint() {
  const core = join(root, 'packages/core')
  const files = ['package.json', 'tsconfig.json', 'tsconfig.build.json', 'vite.config.mjs']
  async function visit(directory, prefix) {
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      const name = `${prefix}/${entry.name}`
      if (entry.isDirectory()) await visit(join(directory, entry.name), name)
      else if (entry.name.endsWith('.ts')) files.push(name)
    }
  }
  await visit(join(core, 'src'), 'src')
  const hash = createHash('sha256')
  for (const file of ['pnpm-lock.yaml', 'pnpm-workspace.yaml', 'package.json']) {
    hash.update(file).update('\0').update((await readFile(join(root, file), 'utf8')).replaceAll('\r\n', '\n')).update('\0')
  }
  for (const file of files.sort()) {
    hash.update(file).update('\0').update((await readFile(join(core, file), 'utf8')).replaceAll('\r\n', '\n')).update('\0')
  }
  return hash.digest('hex')
}
