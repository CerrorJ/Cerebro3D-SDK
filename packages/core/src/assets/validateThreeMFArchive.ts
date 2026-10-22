import { validateDeflate } from './validateDeflate'

/** Limits apply before Three.js allocates or decompresses archive entries. */
export const THREE_MF_ARCHIVE_LIMITS = Object.freeze({
  compressedBytes: 64 * 1024 * 1024,
  expandedBytes: 256 * 1024 * 1024,
  entries: 4096,
})

/**
 * Validate the exact ZIP32 directory consumed by Three.js' bundled fflate.
 * ZIP64 is deliberately rejected: older Three.js releases contain an unbounded
 * ZIP64 extra-field search. Do not remove this check after a dependency override;
 * consumers can resolve a different supported Three.js version.
 */
export function validateThreeMFArchive(data: ArrayBuffer): void {
  const bytes = new Uint8Array(data)
  const view = new DataView(data)
  const fail = (reason: string): never => {
    throw new Error(`Invalid 3MF archive: ${reason}`)
  }
  const range = (start: number, size: number, end = bytes.length): void => {
    if (start < 0 || size < 0 || start + size > end) fail('truncated ZIP structure')
  }
  const extra = (start: number, size: number): void => {
    const end = start + size
    range(start, size)
    for (let offset = start; offset < end;) {
      range(offset, 4, end)
      if (view.getUint16(offset, true) === 1) fail('ZIP64 is not supported')
      const length = view.getUint16(offset + 2, true)
      range(offset + 4, length, end)
      offset += 4 + length
    }
  }

  if (bytes.length < 22) fail('missing ZIP directory')
  if (bytes.length > THREE_MF_ARCHIVE_LIMITS.compressedBytes) fail('compressed size limit exceeded')

  // Match fflate's backward scan exactly. Reject trailing bytes instead of
  // searching past a forged EOCD that the downstream parser would select.
  let eocd = bytes.length - 22
  const earliest = Math.max(0, bytes.length - 65558)
  while (eocd >= earliest && view.getUint32(eocd, true) !== 0x06054b50) eocd--
  if (eocd < earliest) fail('missing ZIP directory')
  if (eocd + 22 + view.getUint16(eocd + 20, true) !== bytes.length) fail('invalid ZIP comment length')
  if (view.getUint16(eocd + 4, true) || view.getUint16(eocd + 6, true)) fail('multi-disk ZIP is not supported')
  const count = view.getUint16(eocd + 8, true)
  const directorySize = view.getUint32(eocd + 12, true)
  const directoryStart = view.getUint32(eocd + 16, true)
  if (count === 0xffff || directorySize === 0xffffffff || directoryStart === 0xffffffff) fail('ZIP64 is not supported')
  if (!count || count > THREE_MF_ARCHIVE_LIMITS.entries) fail('entry count limit exceeded')
  if (view.getUint16(eocd + 10, true) !== count) fail('inconsistent entry count')
  if (eocd >= 20 && view.getUint32(eocd - 20, true) === 0x07064b50) fail('ZIP64 is not supported')
  if (directoryStart + directorySize !== eocd) fail('invalid directory bounds')

  let cursor = directoryStart
  let expandedBytes = 0
  const names = new Set<string>()
  for (let i = 0; i < count; i++) {
    range(cursor, 46, eocd)
    if (view.getUint32(cursor, true) !== 0x02014b50) fail('invalid directory entry')
    const flags = view.getUint16(cursor + 8, true)
    const method = view.getUint16(cursor + 10, true)
    const compressed = view.getUint32(cursor + 20, true)
    const expanded = view.getUint32(cursor + 24, true)
    const nameLength = view.getUint16(cursor + 28, true)
    const extraLength = view.getUint16(cursor + 30, true)
    const commentLength = view.getUint16(cursor + 32, true)
    const local = view.getUint32(cursor + 42, true)
    if ([compressed, expanded, local].includes(0xffffffff)) fail('ZIP64 is not supported')
    if (view.getUint16(cursor + 34, true)) fail('multi-disk ZIP is not supported')
    if (flags & 0x41) fail('encrypted ZIP is not supported')
    if (method !== 0 && method !== 8) fail('unsupported ZIP compression')
    if (method === 0 && compressed !== expanded) fail('inconsistent stored entry size')
    expandedBytes += expanded
    if (expandedBytes > THREE_MF_ARCHIVE_LIMITS.expandedBytes) fail('expanded size limit exceeded')
    range(cursor + 46, nameLength + extraLength + commentLength, eocd)
    extra(cursor + 46 + nameLength, extraLength)
    const name = new TextDecoder().decode(bytes.subarray(cursor + 46, cursor + 46 + nameLength))
    if (!name || names.has(name) || name === '__proto__' || name === 'constructor' || name === 'prototype') fail('invalid or duplicate entry name')
    names.add(name)

    range(local, 30, directoryStart)
    if (view.getUint32(local, true) !== 0x04034b50) fail('invalid local entry')
    if (view.getUint16(local + 6, true) !== flags || view.getUint16(local + 8, true) !== method) fail('inconsistent local entry')
    const localNameLength = view.getUint16(local + 26, true)
    const localExtraLength = view.getUint16(local + 28, true)
    range(local + 30, localNameLength + localExtraLength + compressed, directoryStart)
    if (localNameLength !== nameLength) fail('inconsistent entry name')
    for (let n = 0; n < nameLength; n++) {
      if (bytes[local + 30 + n] !== bytes[cursor + 46 + n]) fail('inconsistent entry name')
    }
    extra(local + 30 + localNameLength, localExtraLength)
    if (method === 8) {
      const start = local + 30 + localNameLength + localExtraLength
      validateDeflate(bytes.subarray(start, start + compressed), expanded)
    }
    cursor += 46 + nameLength + extraLength + commentLength
  }
  if (cursor !== eocd) fail('inconsistent directory size')
}
