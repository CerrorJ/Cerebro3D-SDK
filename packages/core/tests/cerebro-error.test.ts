import { describe, expect, it } from 'vitest'
import {
  CerebroError,
  createCerebroErrorFromPayload,
  normalizeToCerebroErrorPayload,
} from '../src/diagnostics/CerebroError'
import { CORE_ERROR_CODES } from '../src/diagnostics/error-codes'

describe('CerebroError helpers', () => {
  it('reuses structured payload when the error is already a CerebroError', () => {
    const error = new CerebroError({
      code: CORE_ERROR_CODES.ENGINE_INVALID_STATE,
      level: 'error',
      message: 'Engine is not ready.',
      module: 'CerebroError.test',
      phase: 'runtime',
      action: 'test',
    })

    const normalized = normalizeToCerebroErrorPayload(error, {
      code: CORE_ERROR_CODES.ENGINE_INIT_FAILED,
      level: 'fatal',
      message: 'fallback',
      module: 'fallback',
    })

    expect(normalized).toBe(error.payload)
  })

  it('normalizes unknown errors with fallback metadata and preserves cause', () => {
    const cause = new Error('boom')

    const normalized = normalizeToCerebroErrorPayload(cause, {
      code: CORE_ERROR_CODES.ENGINE_INIT_FAILED,
      level: 'fatal',
      message: 'Failed to initialize engine kernel.',
      module: 'EngineKernel',
      phase: 'init',
      action: 'initialize',
    })

    expect(normalized).toMatchObject({
      code: CORE_ERROR_CODES.ENGINE_INIT_FAILED,
      level: 'fatal',
      message: 'Failed to initialize engine kernel.',
      module: 'EngineKernel',
      phase: 'init',
      action: 'initialize',
      cause,
    })
    expect(typeof normalized.timestamp).toBe('number')
  })

  it('recreates CerebroError instances from an existing payload shape', () => {
    const error = createCerebroErrorFromPayload({
      timestamp: 123,
      code: CORE_ERROR_CODES.ENGINE_ALREADY_DISPOSED,
      level: 'warn',
      message: 'Engine kernel has already been disposed.',
      module: 'EngineKernel',
      phase: 'dispose',
      action: 'dispose',
    })

    expect(error).toBeInstanceOf(CerebroError)
    expect(error.message).toBe('Engine kernel has already been disposed.')
    expect(error.payload).toMatchObject({
      code: CORE_ERROR_CODES.ENGINE_ALREADY_DISPOSED,
      level: 'warn',
      module: 'EngineKernel',
      phase: 'dispose',
      action: 'dispose',
    })
  })
})
