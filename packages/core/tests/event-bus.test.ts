import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ConfigManager } from '../src/config/ConfigManager'
import { EngineContext } from '../src/core/EngineContext'
import { DiagnosticsManager } from '../src/diagnostics/DiagnosticsManager'
import { EVENT_ERROR_CODES } from '../src/diagnostics/error-codes'
import { Logger } from '../src/diagnostics/Logger'
import { EventBus } from '../src/events/EventBus'

describe('EventBus diagnostics', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  beforeEach(() => {
    vi.spyOn(console, 'log').mockImplementation(() => undefined)
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
  })

  it('records listener failures without breaking subsequent listeners', () => {
    const diagnosticsManager = new DiagnosticsManager(new Logger('debug'), {
      enabled: true,
      maxStoredErrors: 10,
      maxStoredEvents: 10,
      sdkVersion: 'test-sdk',
    })
    const eventBus = new EventBus(diagnosticsManager)
    const context = new EngineContext(
      { innerHTML: '' } as HTMLElement,
      new ConfigManager(),
      eventBus,
      diagnosticsManager
    )
    const safeListener = vi.fn()
    const listenerError = new Error('listener boom')

    context.eventBus.on('resize', () => {
      throw listenerError
    })
    context.eventBus.on('resize', safeListener)

    context.eventBus.emit('resize', 800, 600)

    expect(safeListener).toHaveBeenCalledWith(800, 600)

    const snapshot = diagnosticsManager.getSnapshot()
    const lastError = snapshot.recentErrors[snapshot.recentErrors.length - 1]

    expect(lastError).toMatchObject({
      code: EVENT_ERROR_CODES.LISTENER_FAILED,
      level: 'error',
      module: 'EventBus',
      phase: 'runtime',
      action: 'emit',
      cause: listenerError,
      context: {
        event: 'resize',
        args: [800, 600],
      },
    })
    expect(lastError).not.toHaveProperty('recovered')
    expect(lastError).not.toHaveProperty('recoveredBy')
    expect(lastError).not.toHaveProperty('recoveryReason')
    expect(lastError).not.toHaveProperty('fallbackApplied')
    expect(lastError).not.toHaveProperty('fallbackTarget')
  })

  it('supports off and clear so removed listeners stop receiving events', () => {
    const diagnosticsManager = new DiagnosticsManager(new Logger('debug'), {
      enabled: true,
      maxStoredErrors: 10,
      maxStoredEvents: 10,
      sdkVersion: 'test-sdk',
    })
    const eventBus = new EventBus(diagnosticsManager)
    const firstListener = vi.fn()
    const secondListener = vi.fn()

    eventBus.on('resize', firstListener)
    eventBus.on('resize', secondListener)
    eventBus.off('resize', firstListener)
    eventBus.emit('resize', 640, 480)

    expect(firstListener).not.toHaveBeenCalled()
    expect(secondListener).toHaveBeenCalledWith(640, 480)

    eventBus.clear()
    eventBus.emit('resize', 1024, 768)

    expect(secondListener).toHaveBeenCalledTimes(1)
    expect(diagnosticsManager.getSnapshot().recentErrors).toHaveLength(0)
  })
})
