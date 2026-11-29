import { Err, Ok, type Result } from "./result"
import { ORIGIN, type Candidate, type Model, type Origin } from "./model"
import { CHANGES } from "./sounds"

/**
 * A model as bytes. Every sequence of symbols is a canonical Huffman
 * stream: the alphabet's size, a 4-bit code length for each symbol, how
 * many symbols follow, and their codes, byte aligned.
 *
 * - `MAGIC`, then the version.
 * - The readings, sorted: how much each shares with the one before, and
 *   the kana that follow, a 0 ending each.
 * - The kanji, by code point: how far each is from the one before, 255
 *   escaping to a varint after the stream.
 * - Their candidates: how many each has less one, each one's reading and
 *   its origin.
 * - The lexicon, sorted: how many characters each word shares with the one
 *   before, how many follow, those characters as the place of a kanji plus
 *   one or 0 escaping to a varint code point after the stream, and the
 *   readings, a 0 ending each, and whether each is kept (1) or learnt (0).
 * - The weights: the bits of `emit` and `trans`, the score of a learnt and
 *   of a kept word's character and of each mask of changes as float32, and the levels of
 *   `emit` and `trans` (`levelsOf`).
 *
 * A kana is coded 1 to 0x5f for U+3041 to U+309F, and 0x60 for ー.
 */
export const MAGIC = "OLSR"

export const VERSION = 1

/** The code of a kana in a reading, or undefined for a character no reading has. */
export const kanaCode = (character: string): number | undefined => {
  const code = character.codePointAt(0) ?? 0
  return code >= 0x3041 && code <= 0x309f ? code - 0x3040 : character === "ー" ? 0x60 : undefined
}

const kanaOfCode = (code: number): string => (code === 0x60 ? "ー" : String.fromCharCode(0x3040 + code))

/** Where decoding has got to in the bytes, and whether it ran past their end. */
interface Cursor {
  readonly bytes: Uint8Array
  readonly view: DataView
  at: number
  overran: boolean
}

const byte = (cursor: Cursor): number => {
  const value = cursor.bytes[cursor.at]
  cursor.at += 1
  if (value === undefined) cursor.overran = true
  return value ?? 0
}

const varint = (cursor: Cursor): number => {
  const step = (value: number, shift: number): number => {
    const next = byte(cursor)
    const sum = value + (next & 0x7f) * 2 ** shift
    return next & 0x80 && !cursor.overran ? step(sum, shift + 7) : sum
  }
  return step(0, 0)
}

const float = (cursor: Cursor): number => {
  if (cursor.at + 4 > cursor.bytes.length) {
    cursor.overran = true
    return 0
  }
  const value = cursor.view.getFloat32(cursor.at, true)
  cursor.at += 4
  return value
}

/** A canonical Huffman stream's symbols. */
const huffman = (cursor: Cursor): Int32Array => {
  const size = varint(cursor)
  const packed = Array.from({ length: Math.ceil(size / 2) }, () => byte(cursor))
  const lengths = Uint8Array.from({ length: size }, (_, symbol) => ((packed[symbol >> 1] ?? 0) >> (symbol % 2 === 0 ? 0 : 4)) & 15)
  const counts = new Uint16Array(16)
  lengths.forEach((length) => {
    if (length > 0) counts[length] = (counts[length] ?? 0) + 1
  })
  const offsets = new Uint16Array(17)
  for (let length = 1; length < 16; length++) offsets[length + 1] = (offsets[length] ?? 0) + (counts[length] ?? 0)
  const sorted = new Int32Array(size)
  const next = Uint16Array.from(offsets)
  lengths.forEach((length, symbol) => {
    if (length === 0) return
    sorted[next[length] ?? 0] = symbol
    next[length] = (next[length] ?? 0) + 1
  })
  const total = cursor.overran ? 0 : varint(cursor)
  const symbols = new Int32Array(cursor.overran ? 0 : total)
  const bits = { value: 0, left: 0 }
  const bit = (): number => {
    if (bits.left === 0) {
      bits.value = byte(cursor)
      bits.left = 8
    }
    const value = bits.value & 1
    bits.value >>= 1
    bits.left -= 1
    return value
  }
  for (let index = 0; index < symbols.length && !cursor.overran; index++) {
    let code = 0
    let first = 0
    let start = 0
    for (let length = 1; length < 16; length++) {
      code |= bit()
      const count = counts[length] ?? 0
      if (code - first < count) {
        symbols[index] = sorted[start + code - first] ?? 0
        break
      }
      start += count
      first = (first + count) << 1
      code <<= 1
    }
  }
  return symbols
}

/** A table of weights: its scale and zero, then dense levels or, `1` first, the gaps between levels that are not zero and those levels. */
const levels = (cursor: Cursor): Float32Array => {
  const scale = float(cursor)
  const zero = float(cursor)
  if (byte(cursor) === 0) return Float32Array.from(huffman(cursor), (level) => (level - zero) * scale)
  const weights = new Float32Array(cursor.overran ? 0 : varint(cursor))
  const gaps = huffman(cursor)
  const values = huffman(cursor)
  const place = { at: -1, gap: 0 }
  values.forEach((value) => {
    const skipped = { sum: 0 }
    while (gaps[place.gap] === 255) {
      skipped.sum += 255
      place.gap += 1
    }
    place.at += skipped.sum + (gaps[place.gap] ?? 0) + 1
    place.gap += 1
    if (place.at < weights.length) weights[place.at] = (value - zero) * scale
  })
  return weights
}

/** Running totals of counts, from 0: where each run of a sequence starts, and where the last ends. */
const startsOf = (counts: ArrayLike<number>): readonly number[] =>
  Array.from(counts).reduce<number[]>((starts, count) => {
    starts.push((starts[starts.length - 1] ?? 0) + count)
    return starts
  }, [0])

/** The strings of a stream of kana codes, each ended by a 0. */
const readingsOf = (codes: Int32Array, count: number): readonly string[] => {
  const ends = codes.reduce<number[]>((found, code, at) => {
    if (code === 0) found.push(at)
    return found
  }, [])
  return Array.from({ length: count }, (_, index) => Array.from(codes.subarray((ends[index - 1] ?? -1) + 1, ends[index] ?? codes.length), kanaOfCode).join(""))
}

/** Sequences each sharing a prefix with the one before: how much each shares, and what follows. */
const unfolded = <T>(shared: Int32Array, rest: (index: number) => readonly T[]): readonly (readonly T[])[] =>
  Array.from(shared).reduce<(readonly T[])[]>((all, share, index) => {
    all.push([...(all[index - 1] ?? []).slice(0, share), ...rest(index)])
    return all
  }, [])

const ORIGINS: readonly Origin[] = [ORIGIN.on, ORIGIN.kun, ORIGIN.other]

/** A model from its bytes, or what is wrong with them. */
export const decodeModel = (bytes: Uint8Array): Result<Model, string> => {
  const cursor: Cursor = { bytes, view: new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), at: 0, overran: false }
  const magic = String.fromCharCode(byte(cursor), byte(cursor), byte(cursor), byte(cursor))
  if (magic !== MAGIC) return Err(`not a reading model: it starts ${JSON.stringify(magic)}, not ${MAGIC}`)
  const version = byte(cursor)
  if (version !== VERSION) return Err(`a reading model of version ${String(version)}, not ${String(VERSION)}`)

  const shared = huffman(cursor)
  const tails = readingsOf(huffman(cursor), shared.length)
  const readings = unfolded(shared, (index) => [...(tails[index] ?? "")]).map((characters) => characters.join(""))

  const deltas = huffman(cursor)
  const codes = startsOf(Array.from(deltas, (delta) => (delta === 255 ? varint(cursor) : delta))).slice(1)

  const counts = huffman(cursor)
  const readingIds = huffman(cursor)
  const origins = huffman(cursor)
  const starts = startsOf(Array.from(counts, (count) => count + 1))
  const candidates = new Map(
    codes.map((code, index) => [
      code,
      Array.from({ length: (starts[index + 1] ?? 0) - (starts[index] ?? 0) }, (_, rank): Candidate => {
        const id = (starts[index] ?? 0) + rank
        return { id, reading: readings[readingIds[id] ?? 0] ?? "", origin: ORIGINS[origins[id] ?? 2] ?? ORIGIN.other, rank }
      }),
    ]),
  )

  const wordShared = huffman(cursor)
  const wordLengths = huffman(cursor)
  const wordCharacters = huffman(cursor)
  const escaped = Array.from({ length: wordCharacters.filter((character) => character === 0).length }, () => varint(cursor))
  const wordReadings = readingsOf(huffman(cursor), wordShared.length)
  const escapeOf = startsOf(Array.from(wordCharacters, (character) => (character === 0 ? 1 : 0)))
  const characterStarts = startsOf(wordLengths)
  const words = unfolded(wordShared, (index) =>
    Array.from({ length: wordLengths[index] ?? 0 }, (_, offset) => {
      const at = (characterStarts[index] ?? 0) + offset
      const character = wordCharacters[at] ?? 0
      return String.fromCodePoint(character === 0 ? (escaped[escapeOf[at] ?? 0] ?? 0) : (codes[character - 1] ?? 0))
    }),
  )
  const keptFlags = huffman(cursor)
  const lexicon = new Map(words.map((characters, index) => [characters.join(""), { reading: wordReadings[index] ?? "", kept: keptFlags[index] === 1 }] as const))

  const emitBits = byte(cursor)
  const transBits = byte(cursor)
  const word = float(cursor)
  const kept = float(cursor)
  const changes = Float32Array.from({ length: CHANGES }, () => float(cursor))
  const emit = levels(cursor)
  const trans = levels(cursor)

  if (cursor.overran) return Err(`a reading model cut short: ${String(bytes.length)} bytes`)
  return Ok({ candidates, lexicon, longestWord: words.reduce((longest, characters) => Math.max(longest, characters.length), 0), weights: { emitBits, emit, transBits, trans, changes, word, kept } })
}
