import type { DiagnosticRecord, LogLevel } from './types'

const LOG_LEVEL_PRIORITY: Record<LogLevel, number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
  fatal: 50,
}

/**
 * 诊断日志输出适配器。
 * 目前直接桥接到控制台，后续也可以替换为平台日志通道。
 */
export class Logger {
  constructor(private readonly level: LogLevel) {}

  public log(record: DiagnosticRecord): void {
    // 先做级别裁剪，避免低优先级日志进入控制台污染排查视野。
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
