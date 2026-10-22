import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once, EventEmitter } from 'node:events'
import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { PassThrough } from 'node:stream'
import {
  CdpClient, createChildProcessState, parseProcessSnapshot, parseTaskkillTerminatedPids,
  removeBrowserProfile, snapshotWindowsProcesses, terminateChildProcess, validateTaskkillResult, verifyWindowsCleanupEvidence,
} from './browser-smoke-utils.mjs'

const startedAt = Date.now()
let checks = 0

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

assert.deepEqual(parseProcessSnapshot('0 0\r\n123 0\r\n456 123\r\n'), [[0, 0], [123, 0], [456, 123]])
for (const invalid of ['', 'garbage', '123 0\n123 4', '-1 0', '999999999999999999 0']) {
  assert.throws(() => parseProcessSnapshot(invalid))
}
if (process.platform === 'win32') {
  const rows = await snapshotWindowsProcesses()
  assert.ok(rows.some(([pid]) => pid === process.pid))
}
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
  const exited = spawn(process.execPath, ['-e', ''], { stdio: 'ignore', windowsHide: true })
  await once(exited, 'close')
  const objectiveResult = { code: 255, signal: null, truncated: false,
    stdout: `SUCCESS: The process with PID ${exited.pid} (child process of PID ${process.pid}) has been terminated.\n`,
    stderr: `ERROR: The process with PID ${sentinel.pid} (child process of PID ${exited.pid}) could not be terminated.\nReason: The request is not supported.\n`,
  }
  assert.throws(() => verifyWindowsCleanupEvidence(exited.pid,
    [[exited.pid, process.pid], [sentinel.pid, exited.pid]], objectiveResult, []), /surviving PIDs/)
  assert.doesNotThrow(() => process.kill(sentinel.pid, 0))
  const rootOnly = { ...objectiveResult, stderr: '' }
  assert.throws(() => verifyWindowsCleanupEvidence(exited.pid,
    [[exited.pid, process.pid]], rootOnly, [[sentinel.pid, exited.pid]]), /post-snapshot/)
  assert.deepEqual(verifyWindowsCleanupEvidence(exited.pid,
    [[exited.pid, process.pid]], rootOnly, []), [exited.pid])
  // Toolhelp can retain exited process objects. A row is a candidate to query,
  // not proof of liveness; both known and newly discovered exited rows are safe.
  const exitedEvidence = {}
  assert.deepEqual(verifyWindowsCleanupEvidence(exited.pid,
    [[exited.pid, process.pid]], rootOnly, [[exited.pid, process.pid]], exitedEvidence), [exited.pid])
  assert.deepEqual(exitedEvidence.postSnapshotExitedRows, [[exited.pid, process.pid]])
  assert.deepEqual(exitedEvidence.postLiveRows, [])
  const anotherExited = spawn(process.execPath, ['-e', ''], { stdio: 'ignore', windowsHide: true })
  await once(anotherExited, 'close')
  const discoveredExited = {}
  assert.deepEqual(verifyWindowsCleanupEvidence(exited.pid,
    [[exited.pid, process.pid]], rootOnly, [[anotherExited.pid, exited.pid]], discoveredExited), [exited.pid])
  assert.deepEqual(discoveredExited.postSnapshotExitedRows, [[anotherExited.pid, exited.pid]])
  const liveEvidence = {}
  assert.throws(() => verifyWindowsCleanupEvidence(exited.pid,
    [[exited.pid, process.pid]], rootOnly, [[sentinel.pid, exited.pid]], liveEvidence), /live owned descendants/)
  assert.deepEqual(liveEvidence.postLiveRows, [[sentinel.pid, exited.pid]])
  const originalKill = process.kill
  const unknownEvidence = {}
  try {
    process.kill = (pid, signal) => {
      if (pid === exited.pid && signal === 0) throw Object.assign(new Error('query denied'), { code: 'EPERM' })
      return originalKill(pid, signal)
    }
    assert.throws(() => verifyWindowsCleanupEvidence(exited.pid,
      [[exited.pid, process.pid]], rootOnly, [[exited.pid, process.pid]], unknownEvidence), /could not determine PID liveness/)
  } finally { process.kill = originalKill }
  assert.equal(unknownEvidence.liveness[0].status, 'unknown')
  assert.equal(unknownEvidence.liveness[0].queryError.code, 'EPERM')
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
  actualOwnedTree: parentState.cleanupVerification }))
