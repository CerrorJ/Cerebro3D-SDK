import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { once, EventEmitter } from 'node:events'
import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { acquireWindowsSnapshotCli } from './windows-snapshot-cli.mjs'
import { runWindowsSnapshotCliSelftests } from './selftest-windows-snapshot-cli.mjs'
import { PassThrough } from 'node:stream'
import {
  CdpClient, cleanupOwnedProcessSteps, collectWindowsProcessIdentities, createChildProcessState, parseProcessSnapshot, parseTaskkillTerminatedPids,
  launchBrowser, removeBrowserProfile, snapshotWindowsProcesses, terminateChildProcess, validateTaskkillResult, verifyWindowsCleanupEvidence,
  verifyWindowsCleanupWithWait,
  verifyOwnedBrowserInstance,
  requestOwnedBrowserClose, attemptOwnedBrowserGracefulExit,
} from './browser-smoke-utils.mjs'

const startedAt = Date.now()
let checks = 0
const cliSelftest = process.platform === 'win32' ? await runWindowsSnapshotCliSelftests() : null
checks += cliSelftest?.checks ?? 0
const immutableCleanupPrimary = Object.freeze(new Error('immutable cleanup primary'))
const cleanupAttempts = []
await assert.rejects(cleanupOwnedProcessSteps([
  () => { cleanupAttempts.push('first'); throw new Error('first cleanup failed') },
  () => { cleanupAttempts.push('second'); throw new Error('second cleanup failed') },
], immutableCleanupPrimary), (error) => error === immutableCleanupPrimary)
assert.deepEqual(cleanupAttempts, ['first', 'second'])
checks += 1

const originalFetch = globalThis.fetch
const originalCdpConnect = CdpClient.connect
const browserCommands = []
const closedInstances = []
const ownedEndpoint = 'http://127.0.0.1:19473'
const ownedRootPid = 123456
let browserReportedPid = ownedRootPid
let browserSocket = 'ws://127.0.0.1:19473/devtools/browser/owned-browser'
let simulateCloseDisconnect = false
let simulateIdentityHang = false
let versionRequests = 0
try {
  globalThis.fetch = async (url) => {
    assert.equal(String(url), `${ownedEndpoint}/json/version`, 'identity check must never list or navigate page targets')
    versionRequests += 1
    return { ok: true, json: async () => ({ webSocketDebuggerUrl: browserSocket }) }
  }
  CdpClient.connect = async (url) => ({
    send: async (method) => {
      browserCommands.push([url, method])
      assert.ok(['SystemInfo.getProcessInfo', 'Browser.close'].includes(method))
      if (method === 'SystemInfo.getProcessInfo') {
        if (simulateIdentityHang) return new Promise(() => {})
        return { processInfo: [{ type: 'browser', id: browserReportedPid }] }
      }
      if (simulateCloseDisconnect) throw new Error('transport disconnected during Browser.close')
      return {}
    },
    close: async () => { closedInstances.push(url) },
  })
  const state = { exited: false, closed: false }
  await verifyOwnedBrowserInstance(ownedEndpoint, state, { rootPid: ownedRootPid })
  assert.equal(state.browserIdentityEvidence.browserIdentityVerified, true)
  assert.equal(state.browserIdentityEvidence.browserInstance, '/devtools/browser/owned-browser')
  assert.equal(closedInstances.length, 1)
  browserSocket = 'ws://127.0.0.1:19473/devtools/browser/replacement-instance'
  const gracefulAttempt = await requestOwnedBrowserClose(state, ownedRootPid)
  assert.ok(gracefulAttempt.identityVerified && gracefulAttempt.requested && gracefulAttempt.acknowledged)
  assert.equal(versionRequests, 1, 'Browser.close must reuse the verified instance without rediscovery')
  assert.equal(gracefulAttempt.browserInstance, '/devtools/browser/owned-browser')
  browserSocket = 'ws://127.0.0.1:19473/devtools/browser/owned-browser'
  assert.equal((await requestOwnedBrowserClose(state, ownedRootPid + 1)).requested, false)
  simulateCloseDisconnect = true
  const disconnectAttempt = await requestOwnedBrowserClose(state, ownedRootPid)
  assert.ok(disconnectAttempt.identityVerified && disconnectAttempt.requested && !disconnectAttempt.acknowledged)
  assert.match(disconnectAttempt.transportError, /transport disconnected/)
  simulateCloseDisconnect = false
  const previousCloses = browserCommands.filter(([, method]) => method === 'Browser.close').length
  browserReportedPid += 1
  const remainingCleanup = []
  await assert.rejects(cleanupOwnedProcessSteps([
    () => verifyOwnedBrowserInstance(ownedEndpoint, state, { rootPid: ownedRootPid }),
    () => remainingCleanup.push('terminate'), () => remainingCleanup.push('profile'), () => remainingCleanup.push('lease'),
  ]), /PID did not match/)
  assert.deepEqual(remainingCleanup, ['terminate', 'profile', 'lease'])
  assert.equal((await requestOwnedBrowserClose(state, ownedRootPid)).requested, false)
  assert.equal(browserCommands.filter(([, method]) => method === 'Browser.close').length, previousCloses)
  browserReportedPid = ownedRootPid
  browserSocket = 'ws://127.0.0.1:19474/devtools/browser/another-instance'
  const previousCommands = browserCommands.length
  await assert.rejects(verifyOwnedBrowserInstance(ownedEndpoint, state, { rootPid: ownedRootPid }), /outside the owned debug endpoint/)
  assert.equal(browserCommands.length, previousCommands)
  await assert.rejects(verifyOwnedBrowserInstance('http://example.invalid:19473', state,
    { rootPid: ownedRootPid }), /loopback debug endpoint/)
  browserSocket = 'ws://127.0.0.1:19473/devtools/browser/owned-browser'
  simulateIdentityHang = true
  const deadlineStarted = Date.now()
  await assert.rejects(verifyOwnedBrowserInstance(ownedEndpoint, state, { timeoutMs: 1_100, rootPid: ownedRootPid }), /identity deadline/)
  assert.ok(Date.now() - deadlineStarted < 2_000)
  await assert.rejects(verifyOwnedBrowserInstance(ownedEndpoint, { exited: true }), /stale debug-port/)
  checks += 1
} finally { globalThis.fetch = originalFetch; CdpClient.connect = originalCdpConnect }

const parserRootPid = process.pid + 1
const parserChildPid = process.pid + 2
for (const output of [
  `SUCCESS: The process with PID ${parserChildPid} (child process of PID ${parserRootPid}) has been terminated.\nSUCCESS: The process with PID ${parserRootPid} (child process of PID ${process.pid}) has been terminated.`,
  `成功: 已终止 PID 为 ${parserChildPid} (属于 PID ${parserRootPid} 子进程)的进程。\n成功: 已终止 PID 为 ${parserRootPid} (属于 PID ${process.pid} 子进程)的进程。`,
  `���: PID �� ${parserChildPid} (PID ${parserRootPid}) ���\n���: PID �� ${parserRootPid} (PID ${process.pid}) ���`,
]) {
  assert.deepEqual(parseTaskkillTerminatedPids(output, parserRootPid), [parserChildPid, parserRootPid])
}
for (const output of ['', 'SUCCESS', `SUCCESS: PID ${parserChildPid} terminated.`, `SUCCESS: PID ${process.pid} terminated.`,
  `SUCCESS: PID -${parserRootPid} terminated.`, `SUCCESS: PID ${parserRootPid}.5 terminated.`]) {
  assert.throws(() => parseTaskkillTerminatedPids(output, parserRootPid), /Cannot verify|did not confirm/)
}
checks += 1

const rootReceipt = `SUCCESS: The process with PID ${parserRootPid} (child process of PID ${process.pid}) has been terminated.\r\n`
// Exact English error syntax observed in native-ci-node24.log. A root success
// receipt is supplied separately, because the previous helper dropped stdout.
const raceError = `ERROR: The process with PID ${parserChildPid} (child process of PID ${parserRootPid}) could not be terminated.\r\nReason: There is no running instance of the task.\r\n`
const race = { code: 128, signal: null, stdout: rootReceipt, stderr: raceError, truncated: false }
assert.deepEqual(validateTaskkillResult(race, parserRootPid), [parserRootPid, parserChildPid])
assert.deepEqual(validateTaskkillResult({ ...race,
  stdout: `成功: 已终止 PID ${parserRootPid} (属于 PID ${process.pid} 子进程)的进程。\r\n`,
  stderr: `错误: 无法终止 PID ${parserChildPid} (属于 PID ${parserRootPid} 子进程)的进程。\r\n原因: 没有此任务的运行实例。\r\n`,
}, parserRootPid), [parserRootPid, parserChildPid])
assert.deepEqual(validateTaskkillResult({ ...race,
  stderr: `错误: 无法终止 PID 为 ${parserChildPid} (属于 PID 为 ${parserRootPid} 的子进程)的进程。\r\n原因: 没有此任务的运行实例。\r\n`,
}, parserRootPid), [parserRootPid, parserChildPid])
for (const change of [
  { code: null }, { truncated: true }, { signal: 'SIGTERM' }, { stdout: '' },
  { stdout: rootReceipt.replace('SUCCESS:', 'ERROR:') },
  { stderr: raceError.replace('Reason:', 'Unparseable:') },
  { stderr: raceError.split('\r\n')[0] }, { stderr: `${raceError}unexpected warning\n` },
  { stderr: raceError.replace(`PID ${parserChildPid}`, `PID ${parserRootPid}`) },
  { stderr: `原因: 没有此任务的运行实例。\n` },
]) assert.throws(() => validateTaskkillResult({ ...race, ...change }, parserRootPid))
assert.throws(() => validateTaskkillResult({ ...race, code: 0, stderr: '', stdout: `garbage PID ${parserRootPid} unknown\n` }, parserRootPid))
for (const code of [0, 1, 128, 255]) {
  assert.deepEqual(validateTaskkillResult({ ...race, code,
    stderr: raceError.replace('There is no running instance of the task.', 'Access is denied.'),
  }, parserRootPid), [parserRootPid, parserChildPid])
}
// Replay the actual 255 / "operation unsupported" receipt syntax captured in
// verified-exit-full-release.log; PIDs are remapped to avoid this test's PID.
assert.deepEqual(validateTaskkillResult({ ...race, code: 255,
  stdout: `成功: 已终止 PID ${parserRootPid} (属于 PID ${process.pid} 子进程)的进程。\r\n`,
  stderr: `错误: 无法终止 PID ${parserChildPid} (属于 PID ${parserRootPid} 子进程)的进程。\r\n原因: 操作不被支持。\r\r\n`,
}, parserRootPid), [parserRootPid, parserChildPid])
assert.throws(() => validateTaskkillResult({ ...race,
  stderr: raceError.replace(`child process of PID ${parserRootPid}`, `child process of PID ${parserChildPid}`),
}, parserRootPid), /cyclic|unowned/)
assert.throws(() => validateTaskkillResult(race, parserRootPid,
  [[parserChildPid, process.pid]]), /Conflicting/)
checks += 1

assert.deepEqual(parseProcessSnapshot('0 0 -\r\n123 0 134371399288731389\r\n456 123 134371399288731390\r\n'),
  [[0, 0, null], [123, 0, '134371399288731389'], [456, 123, '134371399288731390']])
for (const invalid of ['', 'garbage', '123 0 1\n123 4 2', '-1 0 1', '999999999999999999 0 1', '123 0 0', '123 0 18446744073709551616']) {
  assert.throws(() => parseProcessSnapshot(invalid))
}
if (process.platform === 'win32') {
  const liveDiagnostics = []
  const rows = await snapshotWindowsProcesses({ onDiagnostic: (chunk) => liveDiagnostics.push(chunk) })
  assert.ok(rows.some(([pid]) => pid === process.pid))
  assert.deepEqual(rows.snapshotDiagnostics, liveDiagnostics)
  const stages = liveDiagnostics.join('').trim().split(/\r?\n/).map((line) => JSON.parse(line))
  assert.deepEqual(stages.map(({ stage }) => stage), ['native-body-start', 'native-capture-complete'])
  assert.equal(stages[1].rows, rows.length)
  for (const item of stages) {
    assert.ok(item.cpuMs >= 0 && item.elapsedMs >= 0)
  }
  assert.ok(stages[1].elapsedMs >= stages[0].elapsedMs)
  assert.deepEqual(rows.cliDiagnostics.map(({ phase }) => phase),
    ['compile-start', 'compile-complete', 'warmup-start', 'warmup-complete'])
  const fallback = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass',
    '-File', fileURLToPath(new URL('./windows-process-snapshot.ps1', import.meta.url))], { encoding: 'utf8', windowsHide: true, timeout: 60_000 })
  assert.equal(fallback.status, 0)
  assert.ok(parseProcessSnapshot(fallback.stdout).some(([pid]) => pid === process.pid))
  assert.deepEqual(fallback.stderr.trim().split(/\r?\n/).map((line) => JSON.parse(line).stage),
    ['PS-body-start', 'Add-Type-complete', 'native-capture-complete'])
  const [lease1, lease2] = await Promise.all([acquireWindowsSnapshotCli(), acquireWindowsSnapshotCli()])
  const executablePath = lease1.executablePath
  const directory = dirname(executablePath)
  assert.equal(lease2.executablePath, executablePath)
  assert.ok(existsSync(executablePath))
  await lease1.release()
  await lease1.release()
  assert.ok(existsSync(executablePath))
  let argsCalled = false
  await assert.rejects(launchBrowser({ browser: 'must-not-spawn', debugPort: 1, timeoutMs: 1 }, {
    tempPrefix: 'cerebro3d-lease-selftest-', createArgs: () => {
      argsCalled = true
      assert.ok(existsSync(executablePath))
      assert.ok(lease2.diagnostics.some(({ phase }) => phase === 'warmup-complete'))
      throw new Error('intentional args failure after prewarm')
    },
  }), /intentional args failure after prewarm/)
  assert.ok(argsCalled && existsSync(executablePath))
  await lease2.release()
  await lease2.release()
  assert.equal(existsSync(directory), false)
  checks += 1
}
const timeRoot = '134371399288731389'
const identityTree = [[123, 1, timeRoot], [456, 123, '134371399288731388'],
  [789, 123, '134371399288731390'], [790, 456, '134371399288731391']]
assert.deepEqual([...collectWindowsProcessIdentities(identityTree, new Map([[123, timeRoot]]))],
  [[123, timeRoot], [789, '134371399288731390']])
// A reused parent PID must not seed ownership of its unrelated new children.
assert.deepEqual([...collectWindowsProcessIdentities([[123, 1, '134371399288731400'], [456, 123, '134371399288731401']],
  new Map([[123, timeRoot]]))], [[123, timeRoot]])
checks += 1

class FakeSocket extends EventTarget {
  readyState = 1
  send() { throw new Error('synchronous transport failure') }
  close() { this.readyState = 3; this.dispatchEvent(new Event('close')) }
}
const client = new CdpClient(new FakeSocket())
await assert.rejects(client.send('test'), /synchronous transport failure/)
assert.equal(client.pending.size, 0)
const waiting = client.waitForEvent('test', 60_000).catch((error) => error)
client.on('test', () => {})
await client.close()
assert.match((await waiting).message, /closed/)
assert.equal(client.eventWaiters.size, 0)
assert.equal(client.eventListeners.size, 0)
checks += 1

function fakeChild(pid) {
  const child = new EventEmitter()
  child.pid = pid
  child.stdin = new PassThrough()
  child.stdout = new PassThrough()
  child.stderr = new PassThrough()
  child.killCalls = 0
  child.kill = () => { child.killCalls += 1; throw new Error('must not signal a stale PID') }
  return child
}

const failedSpawn = fakeChild(undefined)
const failedState = createChildProcessState(failedSpawn)
const cleanup = terminateChildProcess(failedSpawn, failedState)
assert.equal(terminateChildProcess(failedSpawn, failedState), cleanup)
setImmediate(() => failedSpawn.emit('close', -1))
await cleanup
assert.ok(failedState.closed && failedSpawn.stdin.destroyed && failedSpawn.stdout.destroyed && failedSpawn.stderr.destroyed)
await assert.rejects(terminateChildProcess(new EventEmitter(), failedState), /untracked/)
checks += 1

// A live new process stands in for a reused old PID. A completed/exited child
// object must not inventory or signal the process which now has that number.
const sentinel = spawn(process.execPath, ['-e', 'console.log("ready"); setInterval(() => {}, 1000)'], {
  stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true,
})
const sentinelState = createChildProcessState(sentinel)
try {
  await once(sentinel.stdout, 'data')
  if (process.platform === 'win32') {
    const newerRoot = spawn(process.execPath, ['-e', 'console.log("ready"); setInterval(() => {}, 1000)'], {
      stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true,
    })
    const newerState = createChildProcessState(newerRoot)
    try {
      await once(newerRoot.stdout, 'data')
      const nativeRows = await snapshotWindowsProcesses({ phase: 'identity-sentinel', rootPid: newerRoot.pid })
      const rootRow = nativeRows.find(([pid]) => pid === newerRoot.pid)
      const sentinelRow = nativeRows.find(([pid]) => pid === sentinel.pid)
      assert.ok(BigInt(sentinelRow[2]) < BigInt(rootRow[2]))
      const stalePpidRows = [rootRow, [sentinel.pid, newerRoot.pid, sentinelRow[2]]]
      assert.deepEqual([...collectWindowsProcessIdentities(stalePpidRows,
        new Map([[newerRoot.pid, rootRow[2]]])).keys()], [newerRoot.pid])
      await terminateChildProcess(newerRoot, newerState)
      assert.ok(!newerState.cleanupVerification.ownedPids.includes(sentinel.pid))
      assert.doesNotThrow(() => process.kill(sentinel.pid, 0))
    } finally { await terminateChildProcess(newerRoot, newerState) }
  }
  const exited = spawn(process.execPath, ['-e', ''], { stdio: 'ignore', windowsHide: true })
  await once(exited, 'close')
  const objectiveResult = { code: 255, signal: null, truncated: false,
    stdout: `SUCCESS: The process with PID ${exited.pid} (child process of PID ${process.pid}) has been terminated.\n`,
    stderr: `ERROR: The process with PID ${sentinel.pid} (child process of PID ${exited.pid}) could not be terminated.\nReason: The request is not supported.\n`,
  }
  assert.throws(() => verifyWindowsCleanupEvidence(exited.pid,
    [[exited.pid, process.pid, '100'], [sentinel.pid, exited.pid, '200']], objectiveResult,
    [[sentinel.pid, exited.pid, '200']]), /surviving PIDs/)
  assert.doesNotThrow(() => process.kill(sentinel.pid, 0))
  const rootOnly = { ...objectiveResult, stderr: '' }
  const verifiedRequest = { identityVerified: true, requested: true, acknowledged: false, transportError: 'expected self-disconnect' }
  const gracefullyExited = fakeChild(exited.pid)
  const gracefullyExitedState = createChildProcessState(gracefullyExited)
  const gracefulResult = await attemptOwnedBrowserGracefulExit(gracefullyExited, gracefullyExitedState, async () => {
    gracefullyExited.emit('exit', 0, null); gracefullyExited.emit('close', 0)
    return verifiedRequest
  }, { timeoutMs: 20 })
  const gracefulEvidence = { ...gracefulResult, rootCreated: '100' }
  assert.deepEqual(verifyWindowsCleanupEvidence(exited.pid, [[exited.pid, process.pid, '100']], gracefulEvidence, []), [exited.pid])
  assert.equal(gracefullyExited.killCalls, 0)
  const delayedClose = fakeChild(exited.pid)
  const delayedCloseState = createChildProcessState(delayedClose)
  const beforeDelayedClose = process.kill
  try {
    process.kill = (pid, signal) => {
      if (pid === exited.pid && signal === 0) {
        setImmediate(() => {
          delayedClose.emit('exit', 0, null)
          delayedClose.emit('close', 0)
        })
        throw Object.assign(new Error('already exited in the OS'), { code: 'ESRCH' })
      }
      return beforeDelayedClose(pid, signal)
    }
    const result = await attemptOwnedBrowserGracefulExit(delayedClose, delayedCloseState,
      async () => verifiedRequest, { timeoutMs: 20 })
    assert.equal(result.kind, 'browser-graceful-close')
    assert.equal(delayedClose.killCalls, 0)
  } finally { process.kill = beforeDelayedClose }
  for (const patch of [{ closed: false }, { identityVerified: false }, { rootCreated: '101' }, { exitCode: 1 }, { signal: 'SIGTERM' }]) {
    assert.throws(() => verifyWindowsCleanupEvidence(exited.pid, [[exited.pid, process.pid, '100']], { ...gracefulEvidence, ...patch }, []), /graceful browser exit evidence/)
  }
  assert.throws(() => verifyWindowsCleanupEvidence(exited.pid,
    [[exited.pid, process.pid, '100'], [sentinel.pid, exited.pid, '200']], gracefulEvidence,
    [[sentinel.pid, exited.pid, '200']]), /surviving PIDs/)
  const acknowledgedAlive = fakeChild(sentinel.pid)
  const acknowledgedAliveState = createChildProcessState(acknowledgedAlive)
  assert.equal(await attemptOwnedBrowserGracefulExit(acknowledgedAlive, acknowledgedAliveState,
    async () => ({ ...verifiedRequest, acknowledged: true }), { timeoutMs: 20 }), null)
  assert.equal(acknowledgedAlive.killCalls, 0)
  for (const mode of ['exit-only', 'wrong-identity', 'abnormal-exit']) {
    const model = fakeChild(exited.pid)
    const modelState = createChildProcessState(model)
    await assert.rejects(attemptOwnedBrowserGracefulExit(model, modelState, async () => {
      model.emit('exit', mode === 'abnormal-exit' ? 1 : 0, null)
      if (mode !== 'exit-only') model.emit('close', 0)
      return { ...verifiedRequest, identityVerified: mode !== 'wrong-identity' }
    }, { timeoutMs: 20 }), /complete verified graceful|abnormal exit/)
    assert.equal(model.killCalls, 0)
  }
  checks += 1
  const settlingChild = spawn(process.execPath, ['-e', 'console.log("ready"); setTimeout(() => {}, 2500)'], {
    stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true,
  })
  const settlingClosed = once(settlingChild, 'close')
  await once(settlingChild.stdout, 'data')
  const settlingEvidence = {}
  await verifyWindowsCleanupWithWait(exited.pid, [[exited.pid, process.pid, '100']], rootOnly, settlingEvidence,
    async () => [[settlingChild.pid, exited.pid, '200']])
  await settlingClosed
  assert.ok(settlingEvidence.readOnlyWaitSamples.length > 0)
  assert.ok(settlingEvidence.readOnlyWaitSamples.some(({ elapsedMs }) => elapsedMs >= 2_000))
  assert.ok(settlingEvidence.liveness.some(({ pid, status, identitySource }) =>
    pid === settlingChild.pid && status === 'exited' && identitySource === 'post-discovered'))
  // A subsequent snapshot omitting a discovered live PID must not forget its
  // identity. Missing creation evidence is unknown, so it rejects immediately.
  let omissionReads = 0
  const omittedEvidence = {}
  await assert.rejects(verifyWindowsCleanupWithWait(exited.pid, [[exited.pid, process.pid, '100']], rootOnly, omittedEvidence,
    async () => ++omissionReads === 1 ? [[sentinel.pid, exited.pid, '200']] : []), /could not determine PID liveness or identity/)
  assert.equal(omissionReads, 2)
  assert.ok(omittedEvidence.liveness.some(({ pid, status, identitySource }) =>
    pid === sentinel.pid && status === 'unknown' && identitySource === 'post-discovered'))
  let reuseReads = 0
  const discoveredReuse = {}
  await verifyWindowsCleanupWithWait(exited.pid, [[exited.pid, process.pid, '100']], rootOnly, discoveredReuse,
    async () => ++reuseReads === 1 ? [[sentinel.pid, exited.pid, '200']] :
      [[sentinel.pid, exited.pid, '300'], [process.pid, sentinel.pid, '400']])
  assert.ok(discoveredReuse.reusedRows.some(({ pid, identitySource }) =>
    pid === sentinel.pid && identitySource === 'post-discovered'))
  assert.ok(!discoveredReuse.knownPids.includes(process.pid))
  checks += 1
  // An old process can retain a PPID that has since been reused by this newer
  // root. Its earlier FILETIME proves that it is unrelated, despite being live.
  const olderSentinel = [[exited.pid, process.pid, '200'], [sentinel.pid, exited.pid, '100']]
  assert.deepEqual([...collectWindowsProcessIdentities(olderSentinel, new Map([[exited.pid, '200']]))],
    [[exited.pid, '200']])
  assert.deepEqual(verifyWindowsCleanupEvidence(exited.pid, olderSentinel, rootOnly,
    [[sentinel.pid, exited.pid, '100']]), [exited.pid])
  assert.doesNotThrow(() => process.kill(sentinel.pid, 0))
  // The numeric PID is live, but the old owned identity is gone. It must never
  // be queried as the old process or used to seed its unrelated new children.
  const reusedEvidence = {}
  assert.deepEqual(verifyWindowsCleanupEvidence(exited.pid,
    [[exited.pid, process.pid, '100'], [sentinel.pid, exited.pid, '200']], rootOnly,
    [[sentinel.pid, exited.pid, '300']], reusedEvidence), [exited.pid, sentinel.pid])
  assert.equal(reusedEvidence.reusedRows[0].pid, sentinel.pid)
  assert.equal(reusedEvidence.reusedRows[0].status, 'reused')
  const identityOriginalKill = process.kill
  try {
    process.kill = (pid, signal) => {
      if (pid === sentinel.pid) throw new Error('reused PID must not be queried or signalled')
      return identityOriginalKill(pid, signal)
    }
    assert.deepEqual(verifyWindowsCleanupEvidence(exited.pid,
      [[exited.pid, process.pid, '100'], [sentinel.pid, exited.pid, '200']], rootOnly,
      [[sentinel.pid, exited.pid, '300']]), [exited.pid, sentinel.pid])
  } finally { process.kill = identityOriginalKill }
  // Unreadable creation time is safe only when liveness proves the entire
  // potential branch has exited. A live/unknown child or grandchild rejects.
  assert.throws(() => collectWindowsProcessIdentities([[exited.pid, process.pid, '100'],
    [sentinel.pid, exited.pid, null]], new Map([[exited.pid, '100']])), /creation identity/)
  assert.throws(() => verifyWindowsCleanupEvidence(exited.pid,
    [[exited.pid, process.pid, '100']], objectiveResult, []), /could not determine PID liveness or identity/)
  checks += 1
  assert.throws(() => verifyWindowsCleanupEvidence(exited.pid,
    [[exited.pid, process.pid, '100']], rootOnly, [[sentinel.pid, exited.pid, '200']]), /post-snapshot/)
  assert.deepEqual(verifyWindowsCleanupEvidence(exited.pid,
    [[exited.pid, process.pid, '100']], rootOnly, []), [exited.pid])
  // Toolhelp can retain exited process objects. A row is a candidate to query,
  // not proof of liveness; both known and newly discovered exited rows are safe.
  const exitedEvidence = {}
  assert.deepEqual(verifyWindowsCleanupEvidence(exited.pid,
    [[exited.pid, process.pid, '100']], rootOnly, [[exited.pid, process.pid, '100']], exitedEvidence), [exited.pid])
  assert.deepEqual(exitedEvidence.postSnapshotExitedRows, [[exited.pid, process.pid, '100']])
  assert.deepEqual(exitedEvidence.postLiveRows, [])
  const anotherExited = spawn(process.execPath, ['-e', ''], { stdio: 'ignore', windowsHide: true })
  await once(anotherExited, 'close')
  const ghostRows = [[exited.pid, process.pid, '100'], [anotherExited.pid, exited.pid, null]]
  const ghostTree = collectWindowsProcessIdentities(ghostRows, new Map([[exited.pid, '100']]))
  assert.deepEqual([...ghostTree], [[exited.pid, '100']])
  assert.deepEqual(ghostTree.ignoredExitedRows, [[anotherExited.pid, exited.pid, null]])
  assert.deepEqual(verifyWindowsCleanupEvidence(exited.pid, ghostRows,
    { ...rootOnly, stderr: `ERROR: The process with PID ${anotherExited.pid} (child process of PID ${exited.pid}) could not be terminated.\nReason: The request is not supported.\n` },
    [[anotherExited.pid, exited.pid, null]]), [exited.pid, anotherExited.pid])
  assert.throws(() => collectWindowsProcessIdentities([...ghostRows,
    [sentinel.pid, anotherExited.pid, '200']], new Map([[exited.pid, '100']])), /creation identity/)
  const discoveredExited = {}
  assert.deepEqual(verifyWindowsCleanupEvidence(exited.pid,
    [[exited.pid, process.pid, '100']], rootOnly, [[anotherExited.pid, exited.pid, '200']], discoveredExited), [exited.pid])
  assert.deepEqual(discoveredExited.postSnapshotExitedRows, [[anotherExited.pid, exited.pid, '200']])
  const liveEvidence = {}
  assert.throws(() => verifyWindowsCleanupEvidence(exited.pid,
    [[exited.pid, process.pid, '100']], rootOnly, [[sentinel.pid, exited.pid, '200']], liveEvidence), /live owned descendants/)
  assert.deepEqual(liveEvidence.postLiveRows, [[sentinel.pid, exited.pid, '200']])
  const originalKill = process.kill
  const unknownEvidence = {}
  try {
    process.kill = (pid, signal) => {
      if (pid === exited.pid && signal === 0) throw Object.assign(new Error('query denied'), { code: 'EPERM' })
      return originalKill(pid, signal)
    }
    assert.throws(() => verifyWindowsCleanupEvidence(exited.pid,
      [[exited.pid, process.pid, '100']], rootOnly, [[exited.pid, process.pid, '100']], unknownEvidence), /could not determine PID liveness/)
  } finally { process.kill = originalKill }
  assert.equal(unknownEvidence.liveness[0].status, 'unknown')
  assert.equal(unknownEvidence.liveness[0].queryError.code, 'EPERM')
  const retryEvidence = {}
  let livenessReads = 0
  try {
    process.kill = (pid, signal) => {
      if (pid === exited.pid && signal === 0 && ++livenessReads === 1) {
        throw Object.assign(new Error('liveness temporarily unavailable'), { code: 'EPERM' })
      }
      return originalKill(pid, signal)
    }
    await verifyWindowsCleanupWithWait(exited.pid, [[exited.pid, process.pid, '100']], rootOnly,
      retryEvidence, async () => [])
  } finally { process.kill = originalKill }
  assert.equal(livenessReads, 2)
  assert.equal(retryEvidence.readOnlyWaitSamples[0].liveness[0].status, 'unknown')
  assert.equal(retryEvidence.liveness[0].status, 'exited')
  checks += 1
  for (const closed of [true, false]) {
    const stale = fakeChild(sentinel.pid)
    const staleState = createChildProcessState(stale)
    staleState.exited = true
    staleState.closed = closed
    const operation = terminateChildProcess(stale, staleState)
    if (closed) await assert.rejects(operation, /closed before process-tree inventory/)
    else {
      setImmediate(() => stale.emit('close', 0))
      await assert.rejects(operation, /exited before process-tree inventory/)
    }
    assert.equal(stale.killCalls, 0)
    assert.doesNotThrow(() => process.kill(sentinel.pid, 0))
    assert.ok(stale.stdout.destroyed && stale.stderr.destroyed)
  }
  checks += 1
} finally {
  await terminateChildProcess(sentinel, sentinelState)
}

// This actual grandchild inherits the parent's pipes. Cleanup must kill the
// owned tree and observe close, not merely exit/unref its parent.
const nested = `const { spawn } = require('node:child_process');
spawn(process.execPath, ['-e', 'console.log(process.pid); setInterval(() => {}, 1000)'],
  { stdio: ['ignore', 'inherit', 'inherit'], windowsHide: true });
setInterval(() => {}, 1000);`
const parent = spawn(process.execPath, ['-e', nested], {
  stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true,
})
const parentState = createChildProcessState(parent)
let grandchildPid
try {
  grandchildPid = Number((await once(parent.stdout, 'data'))[0].toString().trim())
  assert.ok(Number.isSafeInteger(grandchildPid) && grandchildPid > 0)
  await terminateChildProcess(parent, parentState)
  assert.equal(parentState.closed, true)
  assert.ok(parentState.cleanupVerification.ownedPids.includes(grandchildPid))
  for (const pid of parentState.cleanupVerification.ownedPids) {
    assert.throws(() => process.kill(pid, 0), (error) => error.code === 'ESRCH')
  }
  await terminateChildProcess(parent, parentState)
  checks += 1
} finally {
  await terminateChildProcess(parent, parentState)
}

// A natural 'close' can coexist with a detached descendant whose stdio is
// ignored. Do not call this verified cleanup or use the parent's stale PID.
const detachedParent = spawn(process.execPath, ['-e', `
const { spawn } = require('node:child_process');
const child = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'],
  { detached: true, stdio: 'ignore', windowsHide: true });
child.unref(); console.log(child.pid);`], {
  stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true,
})
const detachedState = createChildProcessState(detachedParent)
const detachedClosed = once(detachedParent, 'close')
let detachedPid
try {
  detachedPid = Number((await once(detachedParent.stdout, 'data'))[0].toString().trim())
  assert.ok(Number.isSafeInteger(detachedPid) && detachedPid > 0 && detachedPid !== process.pid)
  await detachedClosed
  assert.equal(detachedState.closed, true)
  assert.doesNotThrow(() => process.kill(detachedPid, 0))
  await assert.rejects(terminateChildProcess(detachedParent, detachedState), /closed before process-tree inventory/)
  assert.equal(detachedState.cleanupVerification, undefined)
  assert.doesNotThrow(() => process.kill(detachedPid, 0))
  checks += 1
} finally {
  // This PID came directly from the child just created by this regression;
  // production cleanup intentionally refuses to reconstruct this ownership.
  if (Number.isSafeInteger(detachedPid) && detachedPid > 0 && detachedPid !== process.pid) {
    if (process.platform === 'win32') {
      const killer = spawn('taskkill', ['/PID', String(detachedPid), '/T', '/F'], { stdio: 'ignore', windowsHide: true })
      await once(killer, 'close')
    } else {
      try { process.kill(detachedPid, 'SIGKILL') } catch (error) { if (error.code !== 'ESRCH') throw error }
    }
    assert.throws(() => process.kill(detachedPid, 0), (error) => error.code === 'ESRCH')
  }
}

await assert.rejects(removeBrowserProfile(tmpdir(), ''), /Refusing/)
await assert.rejects(removeBrowserProfile(process.cwd(), 'Cerebro'), /Refusing/)
const profile = await mkdtemp(join(tmpdir(), 'cerebro3d-cleanup-selftest-'))
await removeBrowserProfile(profile, 'cerebro3d-cleanup-selftest-')
checks += 1

const missingClose = fakeChild(undefined)
let unrefs = 0
missingClose.unref = () => { unrefs += 1 }
await assert.rejects(terminateChildProcess(missingClose, createChildProcessState(missingClose)), /did not close/)
assert.equal(unrefs, 1)
assert.ok(missingClose.stdout.destroyed && missingClose.stderr.destroyed)
checks += 1

console.log(JSON.stringify({ ok: true, checks, nodeVersion: process.version, elapsedMs: Date.now() - startedAt,
  cliSelftest, actualOwnedTree: parentState.cleanupVerification }))
