import { CerebroEngine, SDK_VERSION } from '../../src/index.ts'

const host = document.querySelector('#viewer')
const sentinel = document.querySelector('#sentinel')
const runtimeErrors = []
window.addEventListener('error', (event) => runtimeErrors.push(event.message))
window.addEventListener('unhandledrejection', (event) => runtimeErrors.push(String(event.reason)))
const check = (condition, message) => { if (!condition) throw new Error(message) }
const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve))
async function until(predicate, description) {
  const started = performance.now()
  while (!predicate()) {
    check(performance.now() - started < 5000, `Timed out: ${description}`)
    await new Promise((resolve) => setTimeout(resolve, 10))
  }
}

window.__CEREBRO3D_LIFECYCLE__ = {
  async run({ cycles = 5 } = {}) {
    const started = performance.now()
    const results = []
    let rendererInfo = null
    for (let cycle = 0; cycle < cycles; cycle += 1) {
      let engine
      let intentionalLossEvents = 0
      try {
        engine = await CerebroEngine.create(host, { renderer: { backend: 'webgl', pixelRatio: 1 }, diagnostics: { logLevel: 'error' } })
        await nextFrame()
        check(engine.performance.state.renderedFrameCount > 0, 'Initial frame missing')
        const canvas = engine.render.canvas
        const gl = canvas.getContext('webgl2')
        check(gl, 'Expected native WebGL2 context')
        const debug = gl.getExtension('WEBGL_debug_renderer_info')
        rendererInfo ??= debug ? gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)
        const extension = gl.getExtension('WEBGL_lose_context')
        check(extension, 'WEBGL_lose_context is unavailable; this regression cannot be certified')
        let unexpectedLoss = 0
        engine.events.on('renderContextLost', () => { unexpectedLoss += 1 })
        extension.loseContext()
        await until(() => engine.state !== 'running', 'context loss must stop the engine')
        await engine.dispose()
        check(engine.state === 'disposed', 'Context-lost engine did not finish disposal')
        check(unexpectedLoss === 1, 'Unexpected loss event must be emitted exactly once')
        check(engine.diagnostics.getSnapshot().recentErrors.some((error) => error.action === 'contextLost'), 'Context loss diagnostic missing')
        check(host.contains(sentinel), 'Context cleanup removed host-owned DOM')
        check(host.querySelectorAll('canvas').length === 0, 'Context cleanup leaked a canvas')

        engine = await CerebroEngine.create(host, { renderer: { backend: 'webgl', pixelRatio: 1 }, diagnostics: { logLevel: 'error' } })
        engine.events.on('renderContextLost', () => { intentionalLossEvents += 1 })
        await nextFrame()
        check(engine.performance.state.renderedFrameCount > 0, 'Remounted engine did not render')
        await engine.dispose()
        await new Promise((resolve) => setTimeout(resolve, 20))
        check(intentionalLossEvents === 0, 'Normal cleanup falsely reported unexpected context loss')
        check(host.contains(sentinel) && host.querySelectorAll('canvas').length === 0, 'Remount cleanup failed')
        results.push({ cycle: cycle + 1, contextLossEvents: unexpectedLoss, intentionalLossEvents, disposed: true, remountRendered: true })
      } finally {
        await engine?.dispose()
      }
    }

    // Inject at the native GL boundary so the actual RAF/render/error path runs.
    let engine
    let renderFailure = null
    try {
      engine = await CerebroEngine.create(host, { renderer: { backend: 'webgl', pixelRatio: 1 }, diagnostics: { logLevel: 'error' } })
      await nextFrame()
      const gl = engine.render.canvas.getContext('webgl2')
      check(gl, 'Render-failure regression needs a WebGL2 context')
      engine.events.on('renderLoopFailed', (payload) => { renderFailure = payload })
      const clear = gl.clear
      gl.clear = function () {
        gl.clear = clear
        throw new Error('Lifecycle fixture injected GL frame failure')
      }
      await until(() => engine.state !== 'running', 'native render error must stop the engine')
      await engine.dispose()
      check(renderFailure?.message.includes('injected GL frame failure'), 'Actual RAF failure event missing')
      check(engine.state === 'disposed', 'Render failure left an engine running')
      check(engine.diagnostics.getSnapshot().recentErrors.some((error) => error.action === 'renderFrame'), 'Original render failure diagnostic missing')
      check(host.contains(sentinel) && host.querySelectorAll('canvas').length === 0, 'Render-failure cleanup failed')
    } finally {
      await engine?.dispose()
    }
    check(runtimeErrors.length === 0, `Unhandled browser errors: ${runtimeErrors.join('; ')}`)
    return { ok: true, sdkVersion: SDK_VERSION, scope: 'source-browser-native-webgl-loss-extension-and-injected-frame-failure',
      userAgent: navigator.userAgent, rendererInfo, cycles, results, renderFailure, runtimeErrors,
      elapsedMs: performance.now() - started }
  },
}
