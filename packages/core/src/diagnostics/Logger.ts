import type { DiagnosticRecord, LogLevel } from './types'

const LOG_LEVEL_PRIORITY: Record<LogLevel, number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
  fatal: 50,
}

export class Logger {
  constructor(private readonly level: LogLevel) {}

  public log(record: DiagnosticRecord): void {
    if (LOG_LEVEL_PRIORITY[record.level] < LOG_LEVEL_PRIORITY[this.level]) {
      return
    }

    const payload = {
      code: record.code,
      phase: record.phase,
      context: record.context,
    }

    const message = `[${record.module}] ${record.message}`

    if (record.level === 'debug' || record.level === 'info') {
      console.log(message, payload)
      return
    }

    if (record.level === 'warn') {
      console.warn(message, payload)
      return
    }

    console.error(message, payload)
  }
}
