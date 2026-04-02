import { Logger } from './Logger'
import type {
  CerebroErrorPayload,
  DiagnosticRecord,
  DiagnosticsSnapshot,
} from './types'

interface DiagnosticsManagerOptions {
  enabled: boolean
  maxStoredErrors: number
  maxStoredEvents: number
}

export class DiagnosticsManager {
  private readonly errors: CerebroErrorPayload[] = []
  private readonly events: DiagnosticRecord[] = []

  constructor(
    private readonly logger: Logger,
    private readonly options: DiagnosticsManagerOptions
  ) {}

  public recordEvent(record: Omit<DiagnosticRecord, 'timestamp'>): void {
    if (!this.options.enabled) {
      return
    }

    const nextRecord: DiagnosticRecord = {
      timestamp: Date.now(),
      ...record,
    }

    this.events.push(nextRecord)
    this.trimBuffer(this.events, this.options.maxStoredEvents)
    this.logger.log(nextRecord)
  }

  public recordError(error: Omit<CerebroErrorPayload, 'timestamp'>): void {
    if (!this.options.enabled) {
      return
    }

    const nextError: CerebroErrorPayload = {
      timestamp: Date.now(),
      ...error,
    }

    this.errors.push(nextError)
    this.trimBuffer(this.errors, this.options.maxStoredErrors)

    this.logger.log({
      timestamp: nextError.timestamp,
      level: nextError.level,
      module: nextError.module,
      event: nextError.action ?? 'error',
      message: nextError.message,
      code: nextError.code,
      phase: nextError.phase,
      context: nextError.context,
    })
  }

  public getSnapshot(): DiagnosticsSnapshot {
    return {
      backend: 'webgl',
      features: [],
      recentEvents: [...this.events],
      recentErrors: [...this.errors],
    }
  }

  private trimBuffer<T>(collection: T[], maxSize: number): void {
    if (collection.length <= maxSize) {
      return
    }

    collection.splice(0, collection.length - maxSize)
  }
}
