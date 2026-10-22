type Huffman = ReadonlyArray<ReadonlyMap<number, number>>

const LENGTH_BASE = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258]
const LENGTH_BITS = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0]
const DISTANCE_BASE = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577]
const DISTANCE_BITS = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13]

function invalid(reason: string): never {
  throw new Error(`Invalid 3MF archive: DEFLATE ${reason}`)
}

function huffman(lengths: readonly number[]): Huffman {
  const counts = new Array<number>(16).fill(0)
  for (const length of lengths) {
    if (length < 0 || length > 15) invalid('code length')
    counts[length]++
  }
  const codes = new Array<number>(16).fill(0)
  let next = 0
  let remaining = 1
  for (let length = 1; length <= 15; length++) {
    remaining = remaining * 2 - counts[length]!
    if (remaining < 0) invalid('oversubscribed Huffman tree')
    next = (next + (length === 1 ? 0 : counts[length - 1]!)) * 2
    codes[length] = next
  }
  const tree = Array.from({ length: 16 }, () => new Map<number, number>())
  lengths.forEach((length, symbol) => {
    if (!length) return
    const code = codes[length]!
    codes[length] = code + 1
    let reverse = 0
    for (let bit = 0; bit < length; bit++) reverse = (reverse << 1) | ((code >>> bit) & 1)
    tree[length]!.set(reverse, symbol)
  })
  return tree
}

const FIXED_LITERAL = huffman(Array.from({ length: 288 }, (_, i) => i < 144 ? 8 : i < 256 ? 9 : i < 280 ? 7 : 8))
const FIXED_DISTANCE = huffman(new Array<number>(32).fill(5))

/**
 * Count actual RFC1951 output without allocating it. Header declarations alone
 * cannot bound a ZIP bomb: fflate continues reading matches beyond its output
 * buffer. This scan rejects the first literal/match exceeding expectedBytes.
 */
export function validateDeflate(data: Uint8Array, expectedBytes: number): void {
  let bitPosition = 0
  let produced = 0
  const bits = (count: number): number => {
    if (bitPosition + count > data.length * 8) invalid('truncated stream')
    let value = 0
    for (let i = 0; i < count; i++, bitPosition++) {
      value |= ((data[bitPosition >>> 3]! >>> (bitPosition & 7)) & 1) << i
    }
    return value
  }
  const symbol = (tree: Huffman): number => {
    let code = 0
    for (let length = 1; length <= 15; length++) {
      code |= bits(1) << (length - 1)
      const decoded = tree[length]!.get(code)
      if (decoded !== undefined) return decoded
    }
    return invalid('invalid Huffman symbol')
  }
  const add = (count: number): void => {
    produced += count
    if (produced > expectedBytes) invalid('actual output exceeds declared size')
  }
  let final: number
  do {
    final = bits(1)
    const type = bits(2)
    if (type === 0) {
      bitPosition = Math.ceil(bitPosition / 8) * 8
      const length = bits(16)
      if ((length ^ bits(16)) !== 0xffff) invalid('invalid stored block length')
      add(length)
      if (bitPosition + length * 8 > data.length * 8) invalid('truncated stored block')
      bitPosition += length * 8
      continue
    }
    if (type === 3) invalid('reserved block type')
    let literal = FIXED_LITERAL
    let distance = FIXED_DISTANCE
    if (type === 2) {
      const literalCount = bits(5) + 257
      const distanceCount = bits(5) + 1
      const codeCount = bits(4) + 4
      if (literalCount > 286) invalid('invalid literal count')
      const codeLengths = new Array<number>(19).fill(0)
      const order = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15]
      for (let i = 0; i < codeCount; i++) codeLengths[order[i]!] = bits(3)
      const codeTree = huffman(codeLengths)
      const lengths: number[] = []
      while (lengths.length < literalCount + distanceCount) {
        const code = symbol(codeTree)
        if (code < 16) lengths.push(code)
        else {
          if (code === 16 && !lengths.length) invalid('missing repeated code length')
          const count = code === 16 ? bits(2) + 3 : code === 17 ? bits(3) + 3 : bits(7) + 11
          if (lengths.length + count > literalCount + distanceCount) invalid('code length overflow')
          const value = code === 16 ? lengths[lengths.length - 1]! : 0
          for (let i = 0; i < count; i++) lengths.push(value)
        }
      }
      if (!lengths[256]) invalid('missing end-of-block code')
      literal = huffman(lengths.slice(0, literalCount))
      distance = huffman(lengths.slice(literalCount))
    }
    while (true) {
      const code = symbol(literal)
      if (code < 256) add(1)
      else if (code === 256) break
      else {
        const index = code - 257
        if (index >= LENGTH_BASE.length) invalid('reserved length code')
        const length = LENGTH_BASE[index]! + bits(LENGTH_BITS[index]!)
        const distanceCode = symbol(distance)
        if (distanceCode >= DISTANCE_BASE.length) invalid('reserved distance code')
        const offset = DISTANCE_BASE[distanceCode]! + bits(DISTANCE_BITS[distanceCode]!)
        if (offset > produced) invalid('back-reference before start of output')
        add(length)
      }
    }
  } while (!final)
  if (produced !== expectedBytes) invalid('actual output differs from declared size')
  if (Math.ceil(bitPosition / 8) !== data.length) invalid('trailing compressed bytes')
}
