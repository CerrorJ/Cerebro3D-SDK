const port = Number(process.argv[2] ?? 9241)
if (!Number.isSafeInteger(port) || port < 1 || port > 65535) throw new Error('Expected a local CDP port')
const pages = await fetch(`http://127.0.0.1:${port}/json/list`, { signal: AbortSignal.timeout(5000) }).then((response) => response.json())
const page = pages.find((entry) => /^http:\/\/127\.0\.0\.1:\d+\/(?:vue-)?release\.html/.test(entry.url))
if (!page?.webSocketDebuggerUrl) throw new Error('No active package consumer page')
const socket = new WebSocket(page.webSocketDebuggerUrl)
try {
  const result = await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('Progress query timed out')), 5000)
    socket.addEventListener('open', () => socket.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate',
      params: { expression: 'window.__CEREBRO3D_RELEASE_PROGRESS__ ?? null', returnByValue: true } })))
    socket.addEventListener('error', () => { clearTimeout(timeout); reject(new Error('Progress connection failed')) })
    socket.addEventListener('message', ({ data }) => {
      const message = JSON.parse(data)
      if (message.id !== 1) return
      clearTimeout(timeout)
      if (message.error) reject(new Error(message.error.message))
      else resolve(message.result?.result?.value)
    })
  })
  console.log(JSON.stringify({ checkedAt: new Date().toISOString(), url: page.url, progress: result }))
} finally { socket.close() }
