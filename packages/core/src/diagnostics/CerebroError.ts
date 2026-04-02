import type { CerebroErrorPayload } from './types'

/**
 * SDK 标准错误对象。
 * 业务侧捕获后可以直接读取 `payload` 获取结构化诊断信息。
 */
export class CerebroError extends Error {
  public readonly payload: CerebroErrorPayload

  constructor(payload: Omit<CerebroErrorPayload, 'timestamp'>) {
    super(payload.message)
    this.name = 'CerebroError'
    this.payload = {
      timestamp: Date.now(),
      ...payload,
    }
  }
}

/**
 * 将任意异常归一为 SDK 错误载荷。
 * 如果传入的已经是 `CerebroError`，则复用其已有结构化信息。
 */
export function normalizeToCerebroErrorPayload(
  error: unknown,
  fallback: Omit<CerebroErrorPayload, 'timestamp'>
): CerebroErrorPayload {
  if (error instanceof CerebroError) {
    return error.payload
  }

  return {
    timestamp: Date.now(),
    ...fallback,
    cause: error,
  }
}

/**
 * 基于已有错误载荷重新创建 `CerebroError` 实例。
 */
export function createCerebroErrorFromPayload(
  payload: CerebroErrorPayload
): CerebroError {
  const { timestamp: _timestamp, ...rest } = payload
  return new CerebroError(rest)
}
