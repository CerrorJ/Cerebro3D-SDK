import { createApp, h, onMounted, onUnmounted, ref } from 'vue'
import { exerciseViewer } from './runtime-consumer.js'
import { CerebroEngine } from '@cerebro3d/core'

let currentApp = null
window.__CEREBRO3D_RELEASE__ = {
  async run(options) {
    const runs = []
    const cycles = options.cycles ?? 1
    for (let cycle = 0; cycle < cycles; cycle++) {
    let resolveRun
    let rejectRun
    const finished = new Promise((resolve, reject) => { resolveRun = resolve; rejectRun = reject })
    currentApp = createApp({
      setup() {
        const host = ref(null)
        let active = true
        onMounted(async () => {
          try {
            const result = await exerciseViewer(host.value, { ...options, cycles: 1,
              advanced: options.advanced && cycle === 0, soakMs: cycle === 0 ? options.soakMs : 0 })
            if (active) resolveRun(result)
          }
          catch (error) { rejectRun(error) }
        })
        onUnmounted(() => { active = false })
        return () => h('div', { ref: host, style: 'width:320px;height:240px' })
      },
    })
    currentApp.mount('#viewer')
    try { runs.push(await finished) }
    finally { currentApp.unmount(); currentApp = null }
    }
    // Exercise the integration's real asynchronous component-unmount path.
    let pending
    let disposedState = null
    const raceApp = createApp({
      setup() {
        const host = ref(null)
        let mounted = true
        let engine = null
        onMounted(() => {
          pending = CerebroEngine.create(host.value, { renderer: { backend: options.backend ?? 'webgl', pixelRatio: 1 }, diagnostics: { logLevel: 'error' } })
            .then(async (created) => {
              engine = created
              if (!mounted) { await created.dispose(); disposedState = created.state }
            })
        })
        onUnmounted(() => {
          mounted = false
          if (engine) pending = engine.dispose().then(() => { disposedState = engine.state })
        })
        return () => h('div', { ref: host, style: 'width:320px;height:240px' })
      },
    })
    raceApp.mount('#viewer')
    raceApp.unmount()
    await pending
    if (disposedState !== 'disposed') throw new Error('Vue unmount left a pending engine alive')
    return { ...runs[0], framework: 'vue', cycles, componentMounts: cycles + 1, componentUnmounts: cycles + 1,
      pendingCreateUnmount: disposedState,
      elapsedMs: runs.reduce((sum, run) => sum + run.elapsedMs, 0) }
  },
}
