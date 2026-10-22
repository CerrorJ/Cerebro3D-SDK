import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { acquireWindowsSnapshotCli as acquire, runWindowsSnapshotCommand as run } from './windows-snapshot-cli.mjs'

export async function runWindowsSnapshotCliSelftests() {
  if (process.platform !== 'win32') return { ok: true, checks: 0, skipped: 'Windows native CLI only' }
  const checks = []
  const counts = { compile: 0, warmup: 0 }
  const counted = async (command, args, options) => {
    counts[options.phase]++
    return run(command, args, options)
  }
  const [a, b] = await Promise.all([acquire(counted), acquire(counted)])
  try {
    assert.equal(a.executablePath, b.executablePath)
    assert.deepEqual(counts, { compile: 1, warmup: 1 })
    await a.release()
    await a.release()
    assert(existsSync(b.executablePath))
    const closing = b.release()
    const nextAcquire = acquire()
    await closing
    const c = await nextAcquire
    try {
      assert.notEqual(c.executablePath, b.executablePath)
      assert(!existsSync(dirname(b.executablePath)))
      const captured = await run(c.executablePath, [])
      assert(captured.closed && captured.exited && captured.code === 0)
      assert.deepEqual(captured.stderr.trim().split(/\r?\n/u).map(line => JSON.parse(line).stage),
        ['native-body-start', 'native-capture-complete'])
    } finally { await Promise.all([c.release(), c.release()]) }
    assert(!existsSync(dirname(c.executablePath)))
  } finally { await Promise.all([a.release(), b.release()]) }
  checks.push('Shared compile/warmup; partial, idempotent and concurrent final release; acquire during retirement')

  let failedDirectory
  const compilerFailure = Object.assign(new Error('simulated compiler failure'), {
    result: { code: 9, signal: null, stdout: 'compiler fault', stderr: '', exited: true, closed: true },
  })
  const failingCompile = async (_command, args) => {
    failedDirectory = dirname(args.find(value => value.startsWith('/out:')).slice(5))
    throw compilerFailure
  }
  const failures = await Promise.allSettled([acquire(failingCompile), acquire(failingCompile)])
  assert(failures.every(value => value.status === 'rejected' && value.reason === compilerFailure))
  assert(!existsSync(failedDirectory))
  checks.push('Concurrent compiler failure preserves primary and removes the owned directory')

  for (const mode of ['malformed', 'missing-owner', 'duplicate', 'overflow']) {
    let temporaryDirectory
    await assert.rejects(acquire(async (command, args, options) => {
      if (options.phase === 'compile') {
        temporaryDirectory = dirname(args.find(value => value.startsWith('/out:')).slice(5))
        return run(command, args, options)
      }
      const outputs = {
        malformed: 'no rows', 'missing-owner': '0 0 -',
        duplicate: `${process.pid} 1 1\n${process.pid} 1 1`,
        overflow: `${process.pid} 1 18446744073709551616`,
      }
      return { code: 0, signal: null, stdout: outputs[mode], stderr: '', exited: true, closed: true }
    }))
    assert(!existsSync(temporaryDirectory))
  }
  checks.push('Invalid native warmup evidence rejects before a lease is returned and removes its directory')

  let timeoutPid
  await assert.rejects(run(process.execPath, ['-e', 'setInterval(()=>{},1000)'], {
    timeoutMs: 50, onSpawn: child => { timeoutPid = child.pid },
  }), error => {
    assert(error.result.exited && error.result.closed)
    assert.match(error.message, /deadline/u)
    return true
  })
  try { process.kill(timeoutPid, 0); assert.fail('Timed out child still alive') } catch (error) { assert.equal(error.code, 'ESRCH') }
  checks.push('Real timeout waits for actual owned-child exit and close')

  await assert.rejects(run(process.execPath, ['-e', "process.stdout.write('x'.repeat(1000000))"], {
    maxOutputBytes: 1024,
  }), error => {
    assert(error.result.closed && error.result.exited && error.result.truncated)
    assert(error.result.stdout.length <= 1024)
    return true
  })
  checks.push('Output overflow remains bounded, rejects and closes the child')

  const immutable = Object.freeze(new Error('immutable callback primary'))
  await assert.rejects(run(process.execPath, ['-e', "process.stderr.write('event');setInterval(()=>{},1000)"], {
    onStderr: () => { throw immutable },
  }), error => {
    assert(error.cause === immutable && error.result.exited && error.result.closed)
    return true
  })
  checks.push('Immutable callback primary remains cause with actual closure evidence')

  // Isolate this deliberately poisoned cache in its own process. All its CLI
  // invocations have closed: only the test may remove this simulated retained dir.
  const poisonedCacheCheck = `
    import assert from 'node:assert/strict';
    import { existsSync } from 'node:fs';
    import { realpath, rm } from 'node:fs/promises';
    import { dirname, relative, isAbsolute } from 'node:path';
    import { tmpdir } from 'node:os';
    import { acquireWindowsSnapshotCli } from ${JSON.stringify(new URL('./windows-snapshot-cli.mjs', import.meta.url).href)};
    const lease = await acquireWindowsSnapshotCli();
    const directory = dirname(lease.executablePath);
    const original = await realpath(directory);
    lease.markUnclosedExecution();
    await assert.rejects(lease.release(), /closure unverified/);
    assert(existsSync(directory));
    const within = relative(await realpath(tmpdir()), original);
    assert(within && !within.startsWith('..') && !isAbsolute(within));
    assert.equal(await realpath(directory), original);
    await rm(directory, { recursive: true });
  `
  const poisoned = await run(process.execPath, ['--input-type=module', '-e', poisonedCacheCheck])
  assert(poisoned.code === 0 && poisoned.exited && poisoned.closed)
  checks.push('Unclosed-invocation marker rejects final deletion and retains its owned directory')
  return { ok: true, checks: checks.length, cases: checks }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  console.log(JSON.stringify(await runWindowsSnapshotCliSelftests()))
}
