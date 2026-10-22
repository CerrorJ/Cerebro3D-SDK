import { spawnSync } from 'node:child_process'

export function runPnpm(args, cwd) {
  const cli = process.env.npm_execpath
  if (!cli || !/pnpm\.(c?js|mjs)$/.test(cli)) {
    throw new Error('Run this check with pnpm run so the pinned pnpm CLI is available.')
  }

  console.log(`\n> pnpm ${args.join(' ')}`)
  const result = spawnSync(process.execPath, [cli, ...args], {
    cwd,
    stdio: 'inherit',
    windowsHide: true,
  })
  if (result.error) throw result.error
  if (result.status !== 0) {
    throw new Error(`pnpm ${args.join(' ')} failed (${result.signal ?? result.status}).`)
  }
}

export function runNode(args, cwd) {
  const result = spawnSync(process.execPath, args, {
    cwd,
    stdio: 'inherit',
    windowsHide: true,
  })
  if (result.error) throw result.error
  if (result.status !== 0) throw new Error(`Node check failed (${result.signal ?? result.status}).`)
}
