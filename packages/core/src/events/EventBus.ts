import type { DiagnosticsManager } from '../diagnostics/DiagnosticsManager'
import { EVENT_ERROR_CODES } from '../diagnostics/error-codes'
import type { EngineEventMap } from './event-map'
import { TypedEventBus } from './TypedEventBus'

/**
 * Core 默认事件总线。
 * 在类型化事件能力之上，补充监听器异常的诊断记录。
 */
export class EventBus extends TypedEventBus<EngineEventMap> {
  constructor(diagnosticsManager?: DiagnosticsManager) {
    super(({ event, error, args }) => {
      diagnosticsManager?.recordError({
        code: EVENT_ERROR_CODES.LISTENER_FAILED,
        level: 'error',
        message: `Event listener failed while handling "${event}".`,
        module: 'EventBus',
        phase: 'runtime',
        action: 'emit',
        cause: error,
        context: {
          event,
          args,
        },
      })
    })
  }
}
