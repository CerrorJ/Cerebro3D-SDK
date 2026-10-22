import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, dirname, isAbsolute, join, relative, resolve } from 'node:path'
import { spawn } from 'node:child_process'

export async function launchPlaygroundServer(options, playgroundRoot) {
  const viteBin = resolve(playgroundRoot, 'node_modules/vite/bin/vite.js')

  if (!existsSync(viteBin)) {
    throw new Error(`Unable to locate Vite CLI at ${viteBin}.`)
  }

  const serverUrl = new URL(options.url)
  const host = serverUrl.hostname || '127.0.0.1'
  const port = serverUrl.port || (serverUrl.protocol === 'https:' ? '443' : '80')
  const child = spawn(process.execPath, [viteBin, '--host', host, '--port', port, '--strictPort'], {
    cwd: playgroundRoot,
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
  })
  const state = createChildProcessState(child)

  return {
    state,
    cleanup: async () => {
      await terminateChildProcess(child, state)
    },
  }
}

export async function launchBrowser(options, config) {
  const browserPath = options.browser ?? findBrowserExecutable()

  if (!browserPath) {
    throw new Error('Unable to locate Chrome or Edge. Pass --browser <path> or --debugging-url <url>.')
  }

  const userDataDir = await mkdtemp(join(tmpdir(), config.tempPrefix))
  const debuggingUrl = `http://127.0.0.1:${options.debugPort}`
  const args = (config.createArgs ?? createBrowserLaunchArgs)(options, userDataDir)

  const child = spawn(browserPath, args, {
    stdio: ['ignore', 'ignore', 'pipe'],
    windowsHide: true,
  })
  const state = createChildProcessState(child)

  try {
    await waitForCdp(debuggingUrl, options.timeoutMs, state)
  } catch (error) {
    await terminateChildProcess(child, state)
    await removeBrowserProfile(userDataDir, config.tempPrefix)
    throw error
  }

  return {
    debuggingUrl,
    state,
    cleanup: async () => {
      await terminateChildProcess(child, state)
      await removeBrowserProfile(userDataDir, config.tempPrefix)
    },
  }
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
  static async connect(webSocketUrl) {
    const socket = new WebSocket(webSocketUrl)
    const client = new CdpClient(socket)
    await new Promise((resolvePromise, rejectPromise) => {
      socket.addEventListener('open', resolvePromise, { once: true })
      socket.addEventListener('error', rejectPromise, { once: true })
    })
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
      this.socket.send(payload)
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
    this.socket.close()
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
  const state = { exited: false, exitCode: null, signal: null, stderr: '' }
  child.stderr?.setEncoding('utf8')
  child.stderr?.on('data', (chunk) => {
    state.stderr += chunk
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
  return state
}

export async function terminateChildProcess(child, state) {
  if (!child.killed && !state.exited) {
    child.kill()
  }

  await Promise.race([waitForChildExit(child, state), wait(2_000)])
  child.unref?.()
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

async function removeBrowserProfile(directory, prefix) {
  const tempRelative = relative(resolve(tmpdir()), resolve(directory))
  if (isAbsolute(tempRelative) || tempRelative.startsWith('..') || !basename(directory).startsWith(prefix)) {
    throw new Error('Refusing to remove a browser profile outside the managed temporary directory.')
  }
  await rm(directory, { recursive: true, force: true, maxRetries: 3 })
}
