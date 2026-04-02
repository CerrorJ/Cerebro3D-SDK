import type { CerebroErrorPayload } from './types'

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

export function createCerebroErrorFromPayload(
  payload: CerebroErrorPayload
): CerebroError {
  const { timestamp: _timestamp, ...rest } = payload
  return new CerebroError(rest)
}
