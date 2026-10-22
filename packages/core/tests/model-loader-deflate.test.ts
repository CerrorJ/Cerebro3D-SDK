import { constants, deflateRawSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { validateDeflate } from '../src/assets/validateDeflate'

describe('bounded actual DEFLATE output validation', () => {
  const inputs = [
    Buffer.alloc(0), Buffer.from('a'), Buffer.from('A triangle resource'.repeat(1000)),
    Buffer.alloc(1024 * 1024, 0),
    Buffer.from(Array.from({ length: 4096 }, (_, i) => (i * 37 + (i >>> 4)) & 255)),
  ]
  for (const [name, options] of [
    ['stored', { level: 0 }], ['fixed', { strategy: constants.Z_FIXED }], ['dynamic', { level: 9 }],
  ] as const) {
    it.each(inputs.map((input, i) => ({ input, i })))(`accepts ${name} stream $i`, ({ input }) => {
      const compressed = deflateRawSync(input, options)
      expect(() => validateDeflate(compressed, input.length)).not.toThrow()
    })
  }

  it('rejects a 16 MiB bomb whose metadata declares only one output byte', () => {
    const compressed = deflateRawSync(Buffer.alloc(16 * 1024 * 1024, 0))
    expect(compressed.length).toBeLessThan(17000)
    expect(() => validateDeflate(compressed, 1)).toThrow('actual output exceeds declared size')
  })

  it('rejects forged expanded size, truncation, reserved blocks and trailing input', () => {
    const compressed = deflateRawSync(Buffer.from('triangle'))
    expect(() => validateDeflate(compressed, 9)).toThrow('actual output differs')
    expect(() => validateDeflate(compressed.subarray(0, compressed.length - 1), 8)).toThrow('truncated')
    expect(() => validateDeflate(new Uint8Array([7]), 0)).toThrow('reserved block')
    expect(() => validateDeflate(Buffer.concat([compressed, Buffer.from([0])]), 8)).toThrow('trailing')
  })

  it('agrees with native zlib for deterministic mixed binary inputs', () => {
    let seed = 0x12345678
    for (let i = 0; i < 100; i++) {
      const bytes = Buffer.alloc(i * 53)
      for (let j = 0; j < bytes.length; j++) {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
        bytes[j] = i % 3 === 0 ? seed & 3 : seed >>> 24
      }
      const compressed = deflateRawSync(bytes, { level: i % 10 })
      expect(() => validateDeflate(compressed, bytes.length)).not.toThrow()
    }
  })
})
