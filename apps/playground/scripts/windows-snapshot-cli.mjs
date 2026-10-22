import { spawn } from 'node:child_process'
import { mkdtemp, realpath, rm, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, isAbsolute, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { performance } from 'node:perf_hooks'

const sourcePath = fileURLToPath(new URL('./windows-process-snapshot.cs', import.meta.url))
const maxOutputBytes = 2 * 1024 * 1024
let cachedEntry = null

function withCommandEvidence(error, result) {
  try { return Object.assign(error, { result }) } catch {
    return Object.assign(new Error('Snapshot command failed.', { cause: error }), { result })
  }
}

// A lease must remain held until every invocation of its executable has CLOSED.
// No on-disk/global cache: the last process-local lease removes the owned directory.
// Optional runner is a test seam; successful results must prove exited + closed.
export async function acquireWindowsSnapshotCli(runCommand = runWindowsSnapshotCommand) {
  if (process.platform !== 'win32' || !['x64', 'ia32'].includes(process.arch)) {
    throw new Error('Windows snapshot CLI requires Windows x64 or ia32.')
  }
  while (cachedEntry?.retirement) await cachedEntry.retirement
  if (!cachedEntry) {
    const entry = { refs: 0, diagnostics: [], directory: null, safeToDelete: true }
    cachedEntry = entry
    entry.ready = prepare(entry, runCommand)
  }
  const entry = cachedEntry
  entry.refs += 1
  try {
    await entry.ready
    if (!entry.safeToDelete) throw new Error('Snapshot CLI has an unverified running invocation.')
  } catch (error) {
    entry.refs -= 1
    if (!entry.refs && cachedEntry === entry) cachedEntry = null
    throw error
  }
  let releasePromise
  return {
    executablePath: entry.executablePath,
    diagnostics: entry.diagnostics.map(item => ({ ...item })),
    markUnclosedExecution() {
      entry.safeToDelete = false
    },
    release() {
      if (releasePromise) return releasePromise
      entry.refs -= 1
      if (entry.refs) return (releasePromise = Promise.resolve())
      entry.retirement = removeOwnedDirectory(entry)
      releasePromise = entry.retirement.then(() => {
        if (cachedEntry === entry) cachedEntry = null
      })
      return releasePromise
    },
  }
}

async function prepare(entry, runCommand) {
  const start = performance.now()
  const diagnose = (phase, extra = {}) => {
    const diagnostic = { phase, elapsedMs: Math.round(performance.now() - start), ...extra }
    entry.diagnostics.push(diagnostic)
    console.error('[snapshot-cli]', JSON.stringify(diagnostic))
  }
  try {
    const windowsRoot = process.env.SystemRoot ?? process.env.WINDIR
    if (!windowsRoot || !isAbsolute(windowsRoot)) throw new Error('Missing absolute Windows system root.')
    const compiler = join(windowsRoot, 'Microsoft.NET', process.arch === 'x64' ? 'Framework64' : 'Framework', 'v4.0.30319', 'csc.exe')
    if (!(await stat(compiler)).isFile() || !(await stat(sourcePath)).isFile()) {
      throw new Error('Windows snapshot compiler or source is not a regular file.')
    }
    entry.tempRoot = await realpath(tmpdir())
    entry.directory = await mkdtemp(join(entry.tempRoot, `cerebro3d-snapshot-${process.pid}-`))
    entry.directoryRealPath = await realpath(entry.directory)
    entry.executablePath = join(entry.directory, 'snapshot.exe')
    const execute = async (command, args, phase, timeoutMs) => {
      try {
        const result = await runCommand(command, args, { phase, timeoutMs, maxOutputBytes })
        if (result?.closed !== true || (result.pid && result.exited !== true)) entry.safeToDelete = false
        if (result?.code !== 0 || result.signal || result.exited !== true || result.closed !== true || result.truncated) {
          throw Object.assign(new Error(`Snapshot CLI ${phase} did not exit and close successfully.`), { result })
        }
        return result
      } catch (error) {
        const result = error?.result
        if (!result?.closed || (result.pid && !result.exited)) entry.safeToDelete = false
        throw error
      }
    }
    diagnose('compile-start', { ownerPid: process.pid })
    await execute(compiler, ['/nologo', '/noconfig', '/target:exe', `/platform:${process.arch === 'x64' ? 'x64' : 'x86'}`, '/optimize+', `/reference:${join(dirname(compiler), 'System.dll')}`, `/out:${entry.executablePath}`, sourcePath], 'compile', 60_000)
    if (!(await stat(entry.executablePath)).isFile()) throw new Error('Snapshot compiler did not produce an executable.')
    diagnose('compile-complete')
    diagnose('warmup-start')
    const warmup = await execute(entry.executablePath, [], 'warmup', 30_000)
    const rows = validateWarmup(warmup.stdout)
    diagnose('warmup-complete', { rows })
    return entry
  } catch (error) {
    diagnose('failed', { message: error.message })
    try { error.snapshotCliDiagnostics = entry.diagnostics.map(item => ({ ...item })) } catch { /* Preserve an immutable primary error. */ }
    try { await removeOwnedDirectory(entry) } catch (cleanupError) {
      throw new AggregateError([error, cleanupError], 'Snapshot CLI preparation and cleanup failed.', { cause: error })
    }
    throw error
  }
}

function validateWarmup(stdout) {
  if (typeof stdout !== 'string' || !stdout.trim()) throw new Error('Snapshot CLI warmup returned no process rows.')
  const seen = new Set()
  let ownerFound = false
  for (const line of stdout.trim().split(/\r?\n/u)) {
    const match = /^(\d+)\s+(\d+)\s+([1-9]\d*|-)$/u.exec(line)
    if (!match) throw new Error('Snapshot CLI warmup returned malformed identity rows.')
    const pid = Number(match[1]), parent = Number(match[2])
    if (!Number.isSafeInteger(pid) || !Number.isSafeInteger(parent) || seen.has(pid)) {
      throw new Error('Snapshot CLI warmup returned invalid or duplicate PIDs.')
    }
    seen.add(pid)
    if (match[3] !== '-' && BigInt(match[3]) > 18446744073709551615n) throw new Error('Snapshot FILETIME exceeds uint64.')
    if (pid === process.pid && match[3] !== '-') ownerFound = true
  }
  if (!ownerFound) throw new Error('Snapshot CLI warmup did not identify the current Node process.')
  return seen.size
}

async function removeOwnedDirectory(entry) {
  if (!entry.directory) return
  if (!entry.safeToDelete) throw new Error('Snapshot CLI child closure unverified; owned directory retained.')
  const within = relative(entry.tempRoot, entry.directoryRealPath)
  if (!within || within.startsWith('..') || isAbsolute(within) || await realpath(entry.directory) !== entry.directoryRealPath) {
    throw new Error('Refusing to remove an unverified snapshot CLI directory.')
  }
  await rm(entry.directory, { recursive: true })
  entry.directory = null
}

// Compiler and warmup have no descendant-producing command/shell. Never signal
// an old numeric PID: timeout uses this live owned ChildProcess only once.
export function runWindowsSnapshotCommand(command, args, { timeoutMs = 60_000, maxOutputBytes: outputLimit = maxOutputBytes, phase = 'snapshot', onStderr, onSpawn } = {}) {
  if (!isAbsolute(command) || !Array.isArray(args) || args.some(arg => typeof arg !== 'string')) {
    return Promise.reject(new Error('Snapshot commands require an absolute executable and string arguments.'))
  }
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0 || !Number.isSafeInteger(outputLimit) || outputLimit <= 0) {
    return Promise.reject(new Error('Snapshot command bounds must be positive.'))
  }
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] })
    let stdout = '', stderr = '', bytes = 0, failure, exited = false, closed = false, killed = false
    let closeTimer, killTimer
    const result = (code, signal) => ({ code, signal, stdout, stderr, exited, closed, pid: child.pid, truncated: bytes > outputLimit })
    const stop = error => {
      failure ??= error
      if (!killed && !exited) {
        killed = true
        try { child.kill('SIGKILL') } catch (killError) { failure = new AggregateError([failure, killError], 'Snapshot command stop failed.', { cause: failure }) }
      }
      killTimer ??= setTimeout(() => {
        child.stdout.destroy(); child.stderr.destroy()
        if (!closed) {
          child.unref()
          clearTimeout(deadline)
          clearTimeout(closeTimer)
          reject(withCommandEvidence(failure, result(null, null)))
        }
      }, 2000)
    }
    const capture = (stream, chunk) => {
      bytes += chunk.length
      if (bytes > outputLimit) { stop(new Error(`Snapshot CLI ${phase} output exceeded limit.`)); return }
      if (stream === 'stdout') stdout += chunk.toString(); else stderr += chunk.toString()
      if (stream === 'stderr' && onStderr) {
        try { onStderr(chunk.toString()) } catch (error) { stop(error) }
      }
    }
    child.stdout.on('data', chunk => capture('stdout', chunk))
    child.stderr.on('data', chunk => capture('stderr', chunk))
    child.on('error', error => { failure ??= error })
    child.once('exit', () => {
      exited = true
      closeTimer = setTimeout(() => stop(new Error(`Snapshot CLI ${phase} stdio did not close.`)), 2000)
    })
    const deadline = setTimeout(() => stop(new Error(`Snapshot CLI ${phase} deadline exceeded.`)), timeoutMs)
    child.once('close', (code, signal) => {
      closed = true
      clearTimeout(deadline); clearTimeout(closeTimer); clearTimeout(killTimer)
      const evidence = result(code, signal)
      if (failure || code !== 0 || signal || !exited) {
        reject(withCommandEvidence(failure ?? new Error(`Snapshot CLI ${phase} failed.`), evidence))
      } else resolve(evidence)
    })
    if (onSpawn) {
      try { onSpawn(child) } catch (error) { stop(error) }
    }
  })
}
