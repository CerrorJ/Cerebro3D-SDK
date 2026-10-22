import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, dirname, isAbsolute, join, relative, resolve } from 'node:path'
import { spawn } from 'node:child_process'
import { acquireWindowsSnapshotCli, runWindowsSnapshotCommand } from './windows-snapshot-cli.mjs'

const trackedChildren = new WeakMap()
const childCleanups = new WeakMap()
const verifiedBrowserSockets = new WeakMap()
const browserGracefulCallbacks = new WeakMap()

export async function cleanupOwnedProcessSteps(steps, primary = null) {
  const errors = []
  for (const step of steps) {
    try { await step() } catch (error) { errors.push(error) }
  }
  if (primary) {
    if (errors.length) {
      try { primary.cleanupErrors = [...(primary.cleanupErrors ?? []), ...errors] }
      catch {
        console.error('[owned-cleanup] Primary error is immutable; cleanup failures:',
          errors.map((error) => String(error?.message ?? error)))
      }
    }
    throw primary
  }
  if (errors.length === 1) throw errors[0]
  if (errors.length) throw new AggregateError(errors, 'Owned process cleanup failed.')
}

export async function launchPlaygroundServer(options, playgroundRoot) {
  const viteBin = resolve(playgroundRoot, 'node_modules/vite/bin/vite.js')
  if (!existsSync(viteBin)) throw new Error(`Unable to locate Vite CLI at ${viteBin}.`)
  const serverUrl = new URL(options.url)
  const host = serverUrl.hostname || '127.0.0.1'
  const port = serverUrl.port || (serverUrl.protocol === 'https:' ? '443' : '80')
  const lease = process.platform === 'win32' ? await acquireWindowsSnapshotCli() : null
  let child
  let state
  try {
    child = spawn(process.execPath, [viteBin, '--host', host, '--port', port, '--strictPort'], {
      cwd: playgroundRoot, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true,
    })
    state = createChildProcessState(child)
  } catch (error) { await cleanupOwnedProcessSteps([() => lease?.release()], error) }
  let cleanupPromise
  return { state, cleanup: () => cleanupPromise ??= cleanupOwnedProcessSteps([
    () => terminateChildProcess(child, state), () => lease?.release(),
  ]) }
}

export async function launchBrowser(options, config) {
  const browserPath = options.browser ?? findBrowserExecutable()
  if (!browserPath) throw new Error('Unable to locate Chrome or Edge. Pass --browser <path> or --debugging-url <url>.')
  const lease = process.platform === 'win32' ? await acquireWindowsSnapshotCli() : null
  let userDataDir
  let child
  let state
  let cdpReady = false
  const debuggingUrl = `http://127.0.0.1:${options.debugPort}`
  const steps = [
    () => cdpReady && quiesceOwnedBrowserPages(debuggingUrl, state, { rootPid: child.pid }),
    () => child && terminateChildProcess(child, state),
    () => userDataDir && removeBrowserProfile(userDataDir, config.tempPrefix),
    () => lease?.release(),
  ]
  try {
    userDataDir = await mkdtemp(join(tmpdir(), config.tempPrefix))
    const args = (config.createArgs ?? createBrowserLaunchArgs)(options, userDataDir)
    child = spawn(browserPath, args, { stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true })
    state = createChildProcessState(child)
    await waitForCdp(debuggingUrl, options.timeoutMs, state)
    cdpReady = true
    browserGracefulCallbacks.set(state, () => requestOwnedBrowserClose(state, child.pid))
  } catch (error) { await cleanupOwnedProcessSteps(steps, error) }
  let cleanupPromise
  return { debuggingUrl, state, cleanup: () => cleanupPromise ??= cleanupOwnedProcessSteps(steps) }
}

export async function quiesceOwnedBrowserPages(debuggingUrl, state, { timeoutMs = 10_000, rootPid } = {}) {
  const started = Date.now()
  // Reserve one second for all page CDP connections to close concurrently.
  const deadline = started + Math.max(1, timeoutMs - 1_000)
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), Math.max(1, deadline - Date.now()))
  const pages = []
  let browserIdentityVerified = false
  let failure
  const remaining = () => {
    const ms = deadline - Date.now()
    if (ms <= 0) throw new Error('Owned browser page quiesce deadline exceeded.')
    return ms
  }
  const bounded = async (promise) => {
    let commandTimer
    try {
      return await Promise.race([promise, new Promise((_, reject) => {
        commandTimer = setTimeout(() => reject(new Error('Owned browser page quiesce deadline exceeded.')), remaining())
      })])
    } finally { clearTimeout(commandTimer) }
  }
  try {
    if (!state || state.exited || state.closed) throw new Error('Owned browser is no longer live; refusing stale debug-port access.')
    if (!Number.isSafeInteger(rootPid) || rootPid <= 0) throw new Error('Owned browser root PID is required before page access.')
    const endpoint = new URL(debuggingUrl)
    if (endpoint.protocol !== 'http:' || !['127.0.0.1', 'localhost', '[::1]'].includes(endpoint.hostname)) {
      throw new Error('Owned browser quiesce requires its loopback debug endpoint.')
    }
    const version = await fetch(new URL('/json/version', endpoint), { signal: controller.signal })
    if (!version.ok) throw new Error(`Owned browser identity listing failed: ${version.status}.`)
    const browserSocket = new URL((await version.json()).webSocketDebuggerUrl)
    if (browserSocket.protocol !== 'ws:' || browserSocket.hostname !== endpoint.hostname || browserSocket.port !== endpoint.port ||
      !/^\/devtools\/browser\/[^/]+$/.test(browserSocket.pathname)) {
      throw new Error('Refusing a browser identity socket outside the owned debug endpoint.')
    }
    let identityClient
    let identityFailure
    try {
      identityClient = await CdpClient.connect(browserSocket.toString(), remaining())
      const identity = await bounded(identityClient.send('SystemInfo.getProcessInfo'))
      if (!Array.isArray(identity.processInfo) || !identity.processInfo.some(({ type, id }) => type === 'browser' && id === rootPid)) {
        throw new Error('Debug endpoint browser PID did not match the owned child; refusing page access.')
      }
      browserIdentityVerified = true
      verifiedBrowserSockets.set(state, { rootPid, socketUrl: browserSocket.toString() })
    } catch (error) { identityFailure = error; throw error }
    finally { await cleanupOwnedProcessSteps([() => identityClient?.close()], identityFailure) }
    if (state.exited || state.closed) throw new Error('Owned browser exited before target listing.')
    const response = await fetch(new URL('/json/list', endpoint), { signal: controller.signal })
    if (!response.ok) throw new Error(`Owned browser target listing failed: ${response.status}.`)
    const targets = await response.json()
    if (!Array.isArray(targets)) throw new Error('Owned browser target listing was not an array.')
    const results = await Promise.allSettled(targets.filter((target) => target.type === 'page' && target.url !== 'about:blank')
      .map(async (target) => {
        const attempt = { targetId: target.id, previousUrl: target.url, navigated: false, loaded: false }
        pages.push(attempt)
        let client
        let primary
        try {
          if (state.exited || state.closed) throw new Error('Owned browser exited before page quiesce.')
          const socket = new URL(target.webSocketDebuggerUrl)
          if (socket.protocol !== 'ws:' || socket.hostname !== endpoint.hostname || socket.port !== endpoint.port ||
            socket.pathname !== `/devtools/page/${target.id}`) {
            throw new Error('Refusing a page target outside the owned browser debug endpoint.')
          }
          client = await CdpClient.connect(socket.toString(), remaining())
          await bounded(client.send('Page.enable'))
          if (state.exited || state.closed) throw new Error('Owned browser exited before page navigation.')
          const loaded = client.waitForEvent('Page.loadEventFired', remaining())
          await bounded(Promise.all([loaded, client.send('Page.navigate', { url: 'about:blank' }).then((result) => {
            if (result.errorText) throw new Error(`Owned page navigation failed: ${result.errorText}`)
            attempt.navigated = true
          })]))
          attempt.loaded = true
        } catch (error) { primary = error; attempt.error = error.message; throw error }
        finally { await cleanupOwnedProcessSteps([() => client?.close()], primary) }
      }))
    const errors = results.filter(({ status }) => status === 'rejected').map(({ reason }) => reason)
    if (errors.length) throw new AggregateError(errors, 'Owned browser page quiesce failed.', { cause: errors[0] })
  } catch (error) { failure = error; throw error }
  finally {
    clearTimeout(timer)
    if (state) state.quiesceEvidence = { ok: !failure, rootPid, browserIdentityVerified,
      elapsedMs: Date.now() - started, timeoutMs, pages, error: failure?.message ?? null }
    console.log(`[owned-browser-quiesce] ${JSON.stringify(state?.quiesceEvidence)}`)
  }
}

export async function requestOwnedBrowserClose(state, rootPid, { timeoutMs = 3_000 } = {}) {
  const started = Date.now()
  const attempt = { rootPid, identityVerified: false, requested: false, acknowledged: false, transportError: null }
  let client
  let timer
  try {
    const cached = verifiedBrowserSockets.get(state)
    if (!cached || cached.rootPid !== rootPid || state.exited || state.closed) {
      throw new Error('No live, verified owned browser instance is available for Browser.close.')
    }
    // This exact browser-instance websocket was PID-verified during quiesce.
    // Never rediscover another instance at a potentially reused debug port.
    client = await CdpClient.connect(cached.socketUrl, timeoutMs)
    attempt.identityVerified = true
    const remaining = Math.max(1, timeoutMs - (Date.now() - started))
    attempt.requested = true
    await Promise.race([client.send('Browser.close'), new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error('Owned Browser.close request deadline exceeded.')), remaining)
    })])
    attempt.acknowledged = true
  } catch (error) { attempt.transportError = String(error?.message ?? error) }
  finally { clearTimeout(timer); await client?.close() }
  attempt.elapsedMs = Date.now() - started
  return attempt
}

export async function attemptOwnedBrowserGracefulExit(child, state, request, { timeoutMs = 5_000 } = {}) {
  if (trackedChildren.get(child) !== state || state.exited || state.closed) {
    throw new Error('Owned browser is not live before graceful termination.')
  }
  let attempt
  try { attempt = await request() }
  catch (error) { attempt = { identityVerified: false, requested: false, transportError: String(error?.message ?? error) } }
  state.gracefulCloseAttempt = attempt
  if (attempt?.identityVerified && attempt.requested) await waitForProcessClose(child, state, timeoutMs)
  if (state.exited || state.closed) {
    return completedBrowserGracefulExit(child, state, attempt)
  }
  // Only the currently live tracked child may enter the taskkill fallback.
  if (!processExists(child.pid)) throw new Error('Owned browser disappeared before graceful fallback; refusing stale-PID termination.')
  return null
}

function completedBrowserGracefulExit(child, state, attempt) {
  if (!state.exited || !state.closed || !attempt?.identityVerified || !attempt.requested) {
    throw new Error('Owned browser exited without complete verified graceful exit and close evidence.')
  }
  if (state.exitCode !== 0 || state.signal) throw new Error('Owned browser graceful exit reported an abnormal exit code or signal.')
  return { kind: 'browser-graceful-close', rootPid: child.pid, identityVerified: true,
    exited: true, closed: true, exitCode: state.exitCode, signal: state.signal, attempt }
}

export async function openCdpPage(debuggingUrl, url) {
  const encodedUrl = encodeURIComponent(url)
  let response = await fetch(`${debuggingUrl}/json/new?${encodedUrl}`, { method: 'PUT' })

  if (!response.ok && response.status === 405) {
    response = await fetch(`${debuggingUrl}/json/new?${encodedUrl}`)
  }

  if (!response.ok) {
    throw new Error(`Unable to open CDP page: ${response.status} ${response.statusText}`)
  }

  const page = await response.json()

  if (!page.webSocketDebuggerUrl) {
    throw new Error('CDP did not return a page websocket URL.')
  }

  return page
}

export function parseBrowserJsonResult(value, label) {
  if (typeof value !== 'string') {
    throw new Error(`${label} bridge returned a non-string payload.`)
  }

  return JSON.parse(value)
}

export async function waitForCdp(debuggingUrl, timeoutMs, browserState) {
  const startedAt = Date.now()

  while (Date.now() - startedAt < timeoutMs) {
    if (browserState?.exited) {
      throw new Error(formatExitedProcessError('Browser', browserState))
    }

    try {
      const response = await fetch(`${debuggingUrl}/json/version`)
      if (response.ok) return
    } catch {
      // 浏览器进程启动后 CDP 端口会稍晚可用，这里按超时窗口轮询而不是立即失败。
    }

    await wait(100)
  }

  throw new Error(`Timed out waiting for CDP at ${debuggingUrl}.`)
}

export async function waitForHttpOk(url, timeoutMs, serverState) {
  const startedAt = Date.now()

  while (Date.now() - startedAt < timeoutMs) {
    if (serverState?.exited) {
      throw new Error(formatExitedProcessError('Playground server', serverState))
    }

    try {
      const response = await fetch(url)
      if (response.ok) return
    } catch {
      // Vite 已创建进程不代表页面可访问，必须等 HTTP 层真正 ready 后再打开浏览器。
    }

    await wait(100)
  }

  throw new Error(`Timed out waiting for playground server at ${url}.`)
}

export class CdpClient {
  static async connect(webSocketUrl, timeoutMs = 15_000) {
    const socket = new WebSocket(webSocketUrl)
    const client = new CdpClient(socket)
    try {
      await new Promise((resolvePromise, rejectPromise) => {
        const finish = (error) => {
          clearTimeout(timer)
          socket.removeEventListener('open', opened)
          socket.removeEventListener('error', failed)
          socket.removeEventListener('close', failed)
          if (error) rejectPromise(error)
          else resolvePromise()
        }
        const opened = () => finish()
        const failed = () => finish(new Error('Unable to connect to CDP websocket.'))
        const timer = setTimeout(() => finish(new Error('CDP websocket connection timed out.')), Math.min(15_000, timeoutMs))
        socket.addEventListener('open', opened, { once: true })
        socket.addEventListener('error', failed, { once: true })
        socket.addEventListener('close', failed, { once: true })
      })
    } catch (error) {
      await client.close()
      throw error
    }
    socket.addEventListener('message', (event) => client.handleMessage(event.data))
    socket.addEventListener('close', () => client.rejectPending(new Error('CDP connection closed.')))
    socket.addEventListener('error', () => client.rejectPending(new Error('CDP connection failed.')))
    return client
  }

  constructor(socket) {
    this.socket = socket
    this.nextId = 1
    this.pending = new Map()
    this.eventWaiters = new Map()
    this.eventListeners = new Map()
  }

  send(method, params = {}) {
    const id = this.nextId++
    const payload = JSON.stringify({ id, method, params })

    return new Promise((resolvePromise, rejectPromise) => {
      const timeout = setTimeout(() => {
        this.pending.delete(id)
        rejectPromise(new Error(`Timed out waiting for CDP command ${method}.`))
      }, Math.max(30_000, Number(params.timeout) || 0) + 5_000)
      this.pending.set(id, {
        resolve: (value) => { clearTimeout(timeout); resolvePromise(value) },
        reject: (error) => { clearTimeout(timeout); rejectPromise(error) },
      })
      try { this.socket.send(payload) }
      catch (error) { this.pending.delete(id); clearTimeout(timeout); rejectPromise(error) }
    })
  }

  waitForEvent(method, timeoutMs) {
    return new Promise((resolvePromise, rejectPromise) => {
      const waiter = { resolve: resolvePromise, reject: rejectPromise }
      const waiters = this.eventWaiters.get(method) ?? []
      const timeout = setTimeout(() => {
        this.removeEventWaiter(method, waiter)
        rejectPromise(new Error(`Timed out waiting for CDP event ${method}.`))
      }, timeoutMs)

      waiter.resolve = (value) => {
        clearTimeout(timeout)
        resolvePromise(value)
      }
      waiter.reject = (error) => { clearTimeout(timeout); rejectPromise(error) }

      waiters.push(waiter)
      this.eventWaiters.set(method, waiters)
    })
  }

  close() {
    this.rejectPending(new Error('CDP client closed.'))
    this.eventListeners.clear()
    if (this.socket.readyState === WebSocket.CLOSED) return Promise.resolve()
    return new Promise((resolvePromise) => {
      const finish = () => {
        clearTimeout(timer)
        this.socket.removeEventListener('close', finish)
        resolvePromise()
      }
      const timer = setTimeout(finish, 1_000)
      this.socket.addEventListener('close', finish, { once: true })
      try { this.socket.close() } catch { finish() }
    })
  }

  on(method, listener) {
    const listeners = this.eventListeners.get(method) ?? new Set()
    listeners.add(listener)
    this.eventListeners.set(method, listeners)
    return () => { listeners.delete(listener); if (!listeners.size) this.eventListeners.delete(method) }
  }

  rejectPending(error) {
    for (const pending of this.pending.values()) pending.reject(error)
    this.pending.clear()
    for (const waiters of this.eventWaiters.values()) {
      for (const waiter of waiters) waiter.reject(error)
    }
    this.eventWaiters.clear()
  }

  handleMessage(raw) {
    const message = JSON.parse(raw)

    if (message.id) {
      const pending = this.pending.get(message.id)
      if (!pending) return
      this.pending.delete(message.id)
      if (message.error) {
        pending.reject(new Error(message.error.message))
        return
      }
      pending.resolve(message.result)
      return
    }

    if (message.method) {
      for (const listener of this.eventListeners.get(message.method) ?? []) listener(message.params)
      const waiters = this.eventWaiters.get(message.method)
      const waiter = waiters?.shift()
      if (waiters?.length === 0) this.eventWaiters.delete(message.method)
      waiter?.resolve(message.params)
    }
  }

  removeEventWaiter(method, waiter) {
    const waiters = this.eventWaiters.get(method)
    if (!waiters) return
    const nextWaiters = waiters.filter((item) => item !== waiter)
    if (nextWaiters.length === 0) this.eventWaiters.delete(method)
    else this.eventWaiters.set(method, nextWaiters)
  }
}

export function createBrowserLaunchArgs(options, userDataDir) {
  const args = [
    `--remote-debugging-port=${options.debugPort}`,
    `--user-data-dir=${userDataDir}`,
    '--no-first-run',
    '--no-default-browser-check',
  ]

  if (options.backend === 'webgpu') {
    args.push('--enable-unsafe-webgpu')
  } else {
    args.push('--disable-gpu')
  }

  if (!options.headed) {
    args.push('--headless=new')
  }

  args.push('about:blank')
  return args
}

export function resolveSmokeUrl(options, configureUrl = null) {
  const url = new URL(options.url)

  if (options.backend) {
    url.searchParams.set('backend', options.backend)
  }

  configureUrl?.(url)

  return url.toString()
}

export function readArgValue(args, index, flag) {
  const value = args[index]
  if (!value) throw new Error(`Missing value for ${flag}.`)
  return value
}

export function readBackend(value) {
  if (value !== 'auto' && value !== 'webgl' && value !== 'webgpu') {
    throw new Error('Expected --backend to be one of: auto, webgl, webgpu.')
  }
  return value
}

export function findBrowserExecutable() {
  const candidates = [
    process.env.CEREBRO3D_BROWSER,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ]

  return candidates.find((candidate) => candidate && existsSync(candidate)) ?? null
}

export function createChildProcessState(child) {
  const state = { exited: false, closed: false, exitCode: null, signal: null, stderr: '' }
  trackedChildren.set(child, state)
  // Drain both pipes: an unread Vite stdout can fill its OS pipe and block exit.
  child.stdout?.resume()
  child.stderr?.setEncoding('utf8')
  child.stderr?.on('data', (chunk) => {
    state.stderr = (state.stderr + chunk).slice(-64_000)
  })
  child.on('exit', (exitCode, signal) => {
    state.exited = true
    state.exitCode = exitCode
    state.signal = signal
  })
  child.on('error', (error) => {
    state.exited = true
    state.exitCode = -1
    state.stderr += error.message
  })
  child.on('close', () => { state.closed = true })
  return state
}

export function terminateChildProcess(child, state) {
  if (trackedChildren.get(child) !== state) return Promise.reject(new Error('Refusing to terminate an untracked child process.'))
  if (childCleanups.has(child)) return childCleanups.get(child)
  const cleanup = terminateOwnedProcessTree(child, state)
  childCleanups.set(child, cleanup)
  return cleanup
}

async function terminateOwnedProcessTree(child, state) {
  if (state.closed) {
    destroyChildStdio(child)
    if (child.pid !== undefined && !state.cleanupVerification) {
      throw new Error('Owned child closed before process-tree inventory; descendants cannot be verified safely.')
    }
    return
  }
  const pid = child.pid
  let ownedPids = []
  let failure
  let terminationOutput = null
  let windowsPreSnapshot = null
  let windowsPreIdentities = null
  let allowTrackedKill = true
  try {
    if (pid !== undefined) {
      if (!Number.isSafeInteger(pid) || pid <= 0 || pid === process.pid) throw new Error('Invalid owned child PID.')
      if (state.exited) throw new Error('Owned child exited before process-tree inventory; descendants cannot be verified safely.')
      if (process.platform === 'win32') {
        windowsPreSnapshot = await snapshotWindowsProcesses({ phase: 'pre', rootPid: pid })
        if (!windowsPreSnapshot.some(([entryPid]) => entryPid === pid)) {
          throw new Error('Owned root was missing from the native pre-termination snapshot.')
        }
        if (state.exited) throw new Error('Owned child exited before native tree termination; refusing stale-PID cleanup.')
        windowsPreIdentities = collectWindowsProcessIdentities(windowsPreSnapshot, new Map([
          [pid, requireCreationTime(windowsPreSnapshot.find(([entryPid]) => entryPid === pid))],
        ]))
        const gracefulRequest = browserGracefulCallbacks.get(state)
        if (gracefulRequest) {
          allowTrackedKill = false
          let graceful = await attemptOwnedBrowserGracefulExit(child, state, gracefulRequest)
          if (!graceful && (state.exited || state.closed)) graceful = completedBrowserGracefulExit(child, state, state.gracefulCloseAttempt)
          if (graceful) {
            state.gracefulTerminationResult = { ...graceful, rootCreated: windowsPreIdentities.get(pid) }
            ownedPids = [...windowsPreIdentities.keys()]
            console.log(`[owned-browser-graceful] ${JSON.stringify(state.gracefulTerminationResult)}`)
          } else {
            if (state.exited || state.closed || !processExists(pid)) throw new Error('Owned browser is no longer live before taskkill fallback.')
            allowTrackedKill = true
          }
        }
        if (!state.gracefulTerminationResult) {
          if (state.exited || state.closed) throw new Error('Owned root exited before taskkill; refusing stale-PID termination.')
          const result = await cleanupCommand('taskkill', ['/PID', String(pid), '/T', '/F'], { captureResult: true })
          state.terminationResult = result
          terminationOutput = result.stdout
          try {
            const reported = validateTaskkillResult(result, pid, windowsPreSnapshot)
            ownedPids = [...new Set([...windowsPreIdentities.keys(), ...reported])]
          }
          catch (error) {
            error.message += ` Native taskkill result: ${JSON.stringify(result)}`
            throw error
          }
        }
      } else {
        ownedPids = await snapshotProcessTree(pid)
        if (state.exited) throw new Error('Owned child exited during process-tree inventory; refusing stale-PID cleanup.')
        for (const ownedPid of [...ownedPids].reverse()) {
          try { process.kill(ownedPid, 'SIGTERM') } catch (error) { if (error.code !== 'ESRCH') throw error }
        }
      }
      // Windows liveness is checked after its post-snapshot has established
      // creation identity. A bare PID could now belong to another process.
      let survivors = process.platform === 'win32' ? [] : await waitForProcessesExit(ownedPids, 2_000)
      if (survivors.length && process.platform !== 'win32' && !state.exited) {
        for (const ownedPid of survivors) {
          try { process.kill(ownedPid, 'SIGKILL') } catch (error) { if (error.code !== 'ESRCH') throw error }
        }
        survivors = await waitForProcessesExit(survivors, 2_000)
      }
      if (survivors.length) throw new Error(`Owned process cleanup failed; surviving PIDs: ${survivors.join(', ')}.`)
      if (process.platform === 'win32') {
        state.nativeSnapshotEvidence = { boundary: 'native-pre-post-snapshot',
          preDiagnostics: windowsPreSnapshot.snapshotDiagnostics }
        await verifyWindowsCleanupWithWait(pid, windowsPreSnapshot,
          state.gracefulTerminationResult ?? state.terminationResult, state.nativeSnapshotEvidence)
      }
    }
  } catch (error) {
    failure = error
    // A failed inventory must not skip killing the known, still-owned child.
    if (allowTrackedKill && !state.exited && !state.closed) {
      try { child.kill('SIGKILL') } catch { /* Preserve the cleanup failure. */ }
    }
  } finally {
    // 'exit' does not imply inherited stdio has closed. Explicitly release only
    // this child's streams, then wait for the actual close event.
    destroyChildStdio(child)
  }
  await waitForProcessClose(child, state, 2_000)
  if (!state.closed) {
    child.unref?.()
    throw failure ?? new Error(`Owned process ${pid ?? 'spawn failure'} did not close after termination.`)
  }
  if (failure) throw failure
  if (pid !== undefined && !state.exited) throw new Error('Owned root closed without a confirmed process exit.')
  state.cleanupVerification = { rootPid: pid ?? null, ownedPids, closed: true,
    inventory: process.platform === 'win32' ? `toolhelp32-pre-post+${state.gracefulTerminationResult ? 'browser-graceful-close' : 'taskkill'}` : 'ps-parent-tree',
    snapshotEvidence: state.nativeSnapshotEvidence ?? null,
    terminationOutput, terminationResult: state.terminationResult ?? null,
    gracefulTerminationResult: state.gracefulTerminationResult ?? null, gracefulCloseAttempt: state.gracefulCloseAttempt ?? null,
    verifiedAt: new Date().toISOString() }
}

function destroyChildStdio(child) {
  child.stdin?.destroy()
  child.stdout?.destroy()
  child.stderr?.destroy()
}

async function snapshotProcessTree(pid) {
  const output = await cleanupCommand('ps', ['-eo', 'pid=,ppid='])
  const rows = output.trim().split(/\r?\n/).map((line) => line.trim().split(/\s+/).map(Number))
  const owned = new Set([pid])
  let changed = true
  while (changed) {
    changed = false
    for (const [childPid, parentPid] of rows) {
      if (Number.isSafeInteger(childPid) && childPid > 0 && owned.has(parentPid) && !owned.has(childPid)) {
        owned.add(childPid)
        changed = true
      }
    }
  }
  return [...owned]
}

export function parseTaskkillTerminatedPids(output, rootPid) {
  const pids = new Set()
  for (const line of output.split(/\r?\n/).map((value) => value.trim()).filter(Boolean)) {
    // English: "... PID 123 (child process of PID 456) ..."
    // Chinese: "... PID 为 123 (属于 PID 456 子进程)..."
    // OEM decoding may replace localized characters; ASCII PID and decimal
    // digits remain intact. Only the FIRST PID is the terminated process;
    // later PIDs identify its parent, which may be this runner itself.
    const match = /\bPID\b(?:[ \t]|[^\x00-\x7F])*(\d+)(?=[ \t(]|$)/i.exec(line)
    const pid = match ? Number(match[1]) : NaN
    if (!Number.isSafeInteger(pid) || pid <= 0 || pid === process.pid) {
      throw new Error(`Cannot verify native taskkill output: ${line}`)
    }
    pids.add(pid)
  }
  if (!pids.has(rootPid)) throw new Error('Native taskkill output did not confirm termination of the owned root PID.')
  return [...pids]
}

export async function snapshotWindowsProcesses({ phase = 'standalone', rootPid = null, onDiagnostic = () => {} } = {}) {
  if (process.platform !== 'win32') throw new Error('Toolhelp32 snapshots require Windows.')
  const started = Date.now()
  const timeoutMs = 60_000
  const diagnostics = []
  let lease
  let result
  let primary
  console.log(`[owned-snapshot] ${JSON.stringify({ phase, rootPid, event: 'start', timeoutMs })}`)
  try {
    lease = await acquireWindowsSnapshotCli()
    result = await runWindowsSnapshotCommand(lease.executablePath, [], {
      phase: `snapshot-${phase}`, timeoutMs, maxOutputBytes: 2 * 1024 * 1024,
      onSpawn: (snapshotChild) => console.log(`[owned-snapshot] ${JSON.stringify({ phase, rootPid, event: 'process-created', snapshotPid: snapshotChild.pid, elapsedMs: Date.now() - started })}`),
      onStderr: (chunk) => {
        const diagnostic = chunk.toString('utf8')
        diagnostics.push(diagnostic)
        console.error(`[owned-snapshot] ${JSON.stringify({ phase, rootPid, event: 'native-diagnostic', elapsedMs: Date.now() - started, diagnostic })}`)
        onDiagnostic(diagnostic)
      },
    })
    if (result.code !== 0 || result.signal || result.exited !== true || result.closed !== true || result.truncated) {
      throw Object.assign(new Error('Native snapshot executable did not exit and close successfully.'), { result })
    }
    const rows = parseProcessSnapshot(result.stdout)
    rows.snapshotDiagnostics = diagnostics
    rows.cliDiagnostics = lease.diagnostics
    console.log(`[owned-snapshot] ${JSON.stringify({ phase, rootPid, event: 'complete', elapsedMs: Date.now() - started, rows: rows.length })}`)
    return rows
  } catch (error) {
    primary = error
    result ??= error.result
    const message = `Native snapshot ${phase} root=${rootPid} elapsed=${Date.now() - started}ms timeout=${timeoutMs}ms: ${error?.message ?? error}`
    try { error.snapshotDiagnostics = diagnostics; error.message = message } catch { /* Preserve immutable primary identity. */ }
    console.error(`[owned-snapshot] ${JSON.stringify({ phase, rootPid, event: 'failed', elapsedMs: Date.now() - started, timeoutMs, diagnostics, error: message })}`)
    throw error
  } finally {
    // An unclosed executable still owns its lease. Fail closed and retain its
    // directory rather than remove code whose process closure is unverified.
    if (lease && (!result?.pid || (result.closed === true && result.exited === true))) {
      await cleanupOwnedProcessSteps([() => lease.release()], primary)
    } else if (lease) {
      lease.markUnclosedExecution()
      console.error(`[owned-snapshot] ${JSON.stringify({ phase, rootPid, event: 'lease-retained', snapshotPid: result?.pid,
        exited: result?.exited, closed: result?.closed, reason: 'Executable process closure is unverified.' })}`)
    }
  }
}

export function parseProcessSnapshot(output) {
  const rows = []
  const seen = new Set()
  for (const line of output.split(/\r?\n/).map((value) => value.trim()).filter(Boolean)) {
    const match = /^(\d+)\s+(\d+)\s+([1-9]\d*|-)$/.exec(line)
    const pid = Number(match?.[1])
    const parentPid = Number(match?.[2])
    if (!match || !Number.isSafeInteger(pid) || !Number.isSafeInteger(parentPid) || seen.has(pid)) {
      throw new Error(`Invalid native process snapshot row: ${line}`)
    }
    seen.add(pid)
    const created = match[3] === '-' ? null : match[3]
    if (created !== null && BigInt(created) > 18446744073709551615n) throw new Error('Native creation FILETIME was out of range.')
    rows.push([pid, parentPid, created])
  }
  if (!rows.length) throw new Error('Native process snapshot was empty.')
  return rows
}

export function collectDescendantPids(rows, seeds) {
  return [...collectWindowsProcessIdentities(rows, new Map(seeds.map((pid) => [pid,
    requireCreationTime(rows.find(([entryPid]) => entryPid === pid)),
  ]))).keys()]
}

function requireCreationTime(row) {
  if (!row || typeof row[2] !== 'string' || !/^[1-9]\d*$/.test(row[2])) {
    throw new Error(`Cannot verify owned process creation identity: ${JSON.stringify(row ?? null)}`)
  }
  return row[2]
}

export function collectWindowsProcessIdentities(rows, seeds) {
  const byPid = new Map(rows.map((row) => [row[0], row]))
  const owned = new Map(seeds)
  owned.ignoredExitedRows = []
  const ignoreExitedUnknown = (row, floor, visited = new Set()) => {
    if (visited.has(row[0])) return
    visited.add(row[0])
    if (processExists(row[0])) requireCreationTime([row[0], row[1], null])
    owned.ignoredExitedRows.push(row)
    // Do not lose a potentially live grandchild behind an exited row whose
    // creation time is unavailable. Only an entirely exited potential branch
    // may be ignored; unknown/live descendants remain fail-closed.
    for (const candidate of rows) {
      if (candidate[1] !== row[0] || (candidate[2] && BigInt(candidate[2]) < BigInt(floor))) continue
      ignoreExitedUnknown(candidate, floor, visited)
    }
  }
  let changed = true
  while (changed) {
    changed = false
    for (const row of rows) {
      const [pid, parentPid, created] = row
      if (pid <= 0 || !owned.has(parentPid)) continue
      // A seed denotes one immutable process identity. A new process reusing
      // that PID cannot replace the seed merely because an old PPID matches.
      if (owned.has(pid) && created !== null && owned.get(pid) !== created) continue
      const expectedParent = owned.get(parentPid)
      const currentParent = byPid.get(parentPid)
      // A reused parent PID does not make its new children descendants of the
      // old owned process. Missing rows retain the previously known identity.
      if (currentParent?.[2] && currentParent[2] !== expectedParent) continue
      if (created === null) { ignoreExitedUnknown(row, expectedParent); continue }
      const childTime = requireCreationTime(row)
      if (currentParent && currentParent[2] === null && processExists(parentPid)) requireCreationTime(currentParent)
      if (BigInt(childTime) < BigInt(expectedParent)) continue
      if (!owned.has(pid) || owned.get(pid) !== created) { owned.set(pid, created); changed = true }
    }
  }
  return owned
}

export function validateTaskkillResult(result, rootPid, preSnapshot = []) {
  if (result.truncated !== false || !Number.isSafeInteger(result.code) || result.code < 0 || result.signal) {
    throw new Error('Native taskkill failed or returned incomplete output.')
  }
  const lines = (text) => text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean)
  const parents = new Map(preSnapshot)
  const reported = new Set()
  let rootSucceeded = false
  const addReceipt = (line, success) => {
    const english = success
      ? /^SUCCESS:\s*The process(?: ".*?")? with PID (\d+)(?: \(child process of PID (\d+)\))? has been terminated\.$/i
      : /^ERROR:\s*The process(?: ".*?")? with PID (\d+)(?: \(child process of PID (\d+)\))? could not be terminated\.$/i
    const chinese = success
      ? /^成功[:：]\s*已终止\s+PID\s*(?:为\s*)?(\d+)(?:\s*\(属于\s+PID\s*(?:为\s*)?(\d+)\s*(?:的)?子进程\))?\s*的进程[。.]$/
      : /^错误[:：]\s*(?:无法|未能)终止\s+PID\s*(?:为\s*)?(\d+)(?:\s*\(属于\s+PID\s*(?:为\s*)?(\d+)\s*(?:的)?子进程\))?\s*的进程[。.]$/
    const match = english.exec(line) ?? chinese.exec(line)
    const pid = Number(match?.[1])
    const parentPid = match?.[2] === undefined ? null : Number(match[2])
    if (!match || !Number.isSafeInteger(pid) || pid <= 0 || pid === process.pid ||
      (parentPid !== null && (!Number.isSafeInteger(parentPid) || parentPid <= 0)) ||
      (pid !== rootPid && parentPid === null) || (pid === rootPid && !success)) {
      throw new Error(`Cannot verify native taskkill receipt: ${line}`)
    }
    if (parentPid !== null) {
      if (parents.has(pid) && parents.get(pid) !== parentPid) throw new Error('Conflicting native taskkill parent relationship.')
      parents.set(pid, parentPid)
    }
    reported.add(pid)
    if (pid === rootPid && success) rootSucceeded = true
  }
  for (const line of lines(result.stdout)) addReceipt(line, true)
  const errors = lines(result.stderr)
  if (errors.length % 2) throw new Error('Native taskkill error receipt was incomplete.')
  for (let index = 0; index < errors.length; index += 2) {
    addReceipt(errors[index], false)
    // Reasons are diagnostics, never a substitute for objective process exit.
    if (!/^(?:Reason|原因)[:：]\s*\S.*$/i.test(errors[index + 1])) {
      throw new Error('Native taskkill error receipt lacked a complete reason.')
    }
  }
  if (!rootSucceeded) throw new Error('Native taskkill output did not confirm successful termination of the owned root PID.')
  for (const pid of reported) {
    const visited = new Set()
    let current = pid
    while (current !== rootPid) {
      if (visited.has(current) || !parents.has(current)) throw new Error('Native taskkill receipt had an unowned or cyclic parent chain.')
      visited.add(current)
      current = parents.get(current)
      if (!current) throw new Error('Native taskkill receipt did not reach the owned root.')
    }
  }
  return [...reported]
}

export function verifyWindowsCleanupEvidence(rootPid, preSnapshot, result, postSnapshot, evidence = {}, postDiscovered = new Map()) {
  const preRoot = preSnapshot.find(([pid]) => pid === rootPid)
  const rootTime = requireCreationTime(preRoot)
  const preOwned = collectWindowsProcessIdentities(preSnapshot, new Map([[rootPid, rootTime]]))
  const graceful = result?.kind === 'browser-graceful-close'
  if (graceful && (result.rootPid !== rootPid || result.rootCreated !== rootTime || result.identityVerified !== true ||
    result.exited !== true || result.closed !== true || result.exitCode !== 0 || result.signal !== null ||
    result.attempt?.identityVerified !== true || result.attempt?.requested !== true)) {
    throw new Error('Native cleanup lacked complete verified graceful browser exit evidence.')
  }
  const reported = graceful ? [] : validateTaskkillResult(result, rootPid, preSnapshot)
  const known = new Map(preOwned)
  for (const [pid, created] of postDiscovered) if (!known.has(pid)) known.set(pid, created)
  const preByPid = new Map(preSnapshot.map((row) => [row[0], row]))
  const postByPid = new Map(postSnapshot.map((row) => [row[0], row]))
  const reportedUnownedRows = []
  for (const pid of reported) {
    if (known.has(pid)) continue
    const row = preByPid.get(pid)
    if (row) {
      // A receipt's PPID does not override independent creation identity.
      if (row[2] === null && preOwned.ignoredExitedRows.some(([ignoredPid]) => ignoredPid === pid)) known.set(pid, null)
      else { requireCreationTime(row); reportedUnownedRows.push(row) }
    } else known.set(pid, null)
  }
  const postOwned = collectWindowsProcessIdentities(postSnapshot,
    new Map([...known].filter(([, created]) => created !== null)))
  const postRows = postSnapshot.filter(([pid, , created]) => created !== null && postOwned.get(pid) === created)
  const liveness = []
  const query = (pid, expectedCreated, row, origin) => {
    const observedCreated = row?.[2] ?? null
    const entry = { pid, origin, expectedCreated, observedCreated }
    if (expectedCreated && observedCreated && expectedCreated !== observedCreated) {
      return { ...entry, status: 'reused' }
    }
    try {
      if (!processExists(pid)) return { ...entry, status: 'exited' }
      // No pre identity (or no matching post identity) cannot establish that a
      // live numeric PID still denotes the previously owned process.
      return { ...entry, status: expectedCreated && observedCreated === expectedCreated ? 'live' : 'unknown',
        ...(!expectedCreated || observedCreated !== expectedCreated ? { queryError: { code: 'IDENTITY_UNVERIFIED', message: 'Live PID lacks a matching creation identity.' } } : {}) }
    } catch (error) {
      return { ...entry, status: 'unknown', queryError: { code: error.code ?? null, message: error.message } }
    }
  }
  for (const [pid, created] of known) liveness.push({ ...query(pid, created, postByPid.get(pid), 'known'),
    identitySource: preOwned.has(pid) ? 'pre' : postDiscovered.has(pid) ? 'post-discovered' : 'reported' })
  for (const row of postRows) {
    const [pid, , created] = row
    if (known.get(pid) !== created) liveness.push(query(pid, created, row, 'post'))
  }
  const postStatus = (row) => liveness.find((entry) => entry.pid === row[0] && entry.expectedCreated === row[2])?.status
  Object.assign(evidence, {
    preRoot, terminationMethod: graceful ? 'browser-graceful-close' : 'taskkill',
    knownPids: [...known.keys()], knownIdentities: [...known], postDiscoveredIdentities: [...postDiscovered],
    preOwnedRows: preSnapshot.filter(([pid]) => preOwned.has(pid)), postOwnedRows: postRows,
    preIgnoredExitedRows: preOwned.ignoredExitedRows, postIgnoredExitedRows: postOwned.ignoredExitedRows,
    reportedUnownedRows, liveness,
    reusedRows: liveness.filter((entry) => entry.status === 'reused'),
    postSnapshotExitedRows: postRows.filter((row) => postStatus(row) === 'exited'),
    postLiveRows: postRows.filter((row) => postStatus(row) === 'live'),
    postUnknownRows: postRows.filter((row) => postStatus(row) === 'unknown'),
  })
  const fail = (message) => {
    const error = new Error(`${message} Owned cleanup evidence: ${JSON.stringify(evidence)}`)
    error.cleanupEvidence = evidence
    throw error
  }
  if (reportedUnownedRows.length) fail('Native receipts referenced independently unowned process identities.')
  if (liveness.some((entry) => entry.status === 'unknown')) fail('Owned process cleanup could not determine PID liveness or identity.')
  const survivors = liveness.filter((entry) => entry.origin === 'known' && entry.status === 'live')
  if (survivors.length) fail(`Owned process cleanup failed; surviving PIDs: ${survivors.map((entry) => entry.pid).join(', ')}.`)
  if (evidence.postLiveRows.length) fail(`Native post-snapshot retained live owned descendants: ${evidence.postLiveRows.map(([pid]) => pid).join(', ')}.`)
  return [...known.keys()]
}

export async function verifyWindowsCleanupWithWait(rootPid, preSnapshot, result, evidence = {},
  readSnapshot = () => snapshotWindowsProcesses({ phase: 'post', rootPid })) {
  const started = Date.now()
  const deadline = started + 10_000
  const samples = []
  const discovered = new Map()
  while (true) {
    const postSnapshot = await readSnapshot()
    evidence.postDiagnostics = postSnapshot.snapshotDiagnostics
    evidence.readOnlyWaitSamples = samples
    try { return verifyWindowsCleanupEvidence(rootPid, preSnapshot, result, postSnapshot, evidence, discovered) }
    catch (error) {
      const verified = error.cleanupEvidence
      // Only complete, independently identified live processes get an exit
      // grace period. Unknown identity/liveness or malformed evidence fails
      // immediately. This loop never signals any process or retries taskkill.
      const canWait = verified && !verified.reportedUnownedRows.length &&
        !verified.liveness.some(({ status }) => status === 'unknown') &&
        verified.liveness.some(({ status }) => status === 'live') && Date.now() < deadline
      if (!canWait) throw error
      for (const [pid, , created] of verified.postOwnedRows) {
        if (!discovered.has(pid) && !verified.knownPids.includes(pid)) discovered.set(pid, created)
      }
      samples.push({ elapsedMs: Date.now() - started, postOwnedRows: verified.postOwnedRows,
        liveness: verified.liveness, diagnostics: postSnapshot.snapshotDiagnostics })
      await wait(Math.min(50, Math.max(0, deadline - Date.now())))
    }
  }
}

function processExists(pid) {
  try { process.kill(pid, 0); return true }
  catch (error) { if (error.code === 'ESRCH') return false; throw error }
}

async function waitForProcessesExit(pids, timeoutMs) {
  const deadline = Date.now() + timeoutMs
  let survivors = pids.filter(processExists)
  while (survivors.length && Date.now() < deadline) {
    await wait(50)
    survivors = survivors.filter(processExists)
  }
  return survivors
}

function waitForProcessClose(child, state, timeoutMs) {
  if (state.closed) return Promise.resolve()
  return new Promise((resolvePromise) => {
    const finish = () => { clearTimeout(timer); child.off('close', finish); resolvePromise() }
    const timer = setTimeout(finish, timeoutMs)
    child.once('close', finish)
  })
}

function cleanupCommand(command, args, { captureResult = false, timeoutMs = 10_000, onSpawn = () => {} } = {}) {
  return new Promise((resolvePromise, rejectPromise) => {
    const child = spawn(command, args, { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true })
    child.once('spawn', () => onSpawn(child.pid))
    const output = []
    const errorOutput = []
    let outputBytes = 0
    let errorBytes = 0
    let outputTruncated = false
    const timer = setTimeout(() => {
      child.kill('SIGKILL')
      child.stdout.destroy()
      child.stderr.destroy()
      rejectPromise(new Error(`Cleanup command ${command} timed out.`))
    }, timeoutMs)
    child.stdout.on('data', (chunk) => {
      outputBytes += chunk.length
      if (outputBytes > 1_000_000) outputTruncated = true
      else output.push(chunk)
    })
    child.stderr.on('data', (chunk) => {
      errorBytes += chunk.length
      if (errorBytes > 1_000_000) outputTruncated = true
      else errorOutput.push(chunk)
    })
    child.on('error', (error) => { clearTimeout(timer); rejectPromise(error) })
    child.on('close', (code, signal) => {
      clearTimeout(timer)
      const decode = (chunks) => {
        const bytes = Buffer.concat(chunks)
        try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes) }
        catch { return new TextDecoder('gbk').decode(bytes) }
      }
      const result = { code, signal, stdout: decode(output), stderr: decode(errorOutput),
        stdoutBase64: Buffer.concat(output).toString('base64'), stderrBase64: Buffer.concat(errorOutput).toString('base64'),
        truncated: outputTruncated }
      if (captureResult) resolvePromise(result)
      else if (code === 0 && !outputTruncated) resolvePromise(result.stdout)
      else if (outputTruncated) rejectPromise(new Error(`Cleanup command ${command} output exceeded the verification limit.`))
      else rejectPromise(new Error(`Cleanup command ${command} exited ${code}: ${result.stderr}`))
    })
  })
}

export function waitForChildExit(child, state) {
  if (state.exited) {
    return Promise.resolve()
  }

  return new Promise((resolvePromise) => {
    child.once('exit', resolvePromise)
  })
}

export function formatExitedProcessError(label, state) {
  return `${label} exited early with code ${state.exitCode ?? 'null'} signal ${state.signal ?? 'null'}${state.stderr ? `: ${state.stderr}` : ''}`
}

export async function writeJsonArtifact(outputPath, payload) {
  await mkdir(dirname(outputPath), { recursive: true })
  await writeFile(outputPath, `${JSON.stringify(payload, null, 2)}\n`, 'utf8')
}

export function formatRuntimeException(exceptionDetails) {
  return (
    exceptionDetails.exception?.description ||
    exceptionDetails.text ||
    'Runtime.evaluate failed in the browser.'
  )
}

export function wait(ms) {
  return new Promise((resolvePromise) => setTimeout(resolvePromise, ms))
}

export async function removeBrowserProfile(directory, prefix) {
  const tempRelative = relative(resolve(tmpdir()), resolve(directory))
  if (!prefix || !tempRelative || isAbsolute(tempRelative) || tempRelative.startsWith('..') || !basename(directory).startsWith(prefix)) {
    throw new Error('Refusing to remove a browser profile outside the managed temporary directory.')
  }
  await rm(directory, { recursive: true, force: true, maxRetries: 3 })
}
