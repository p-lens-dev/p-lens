import { scriptAt, type Node, type Text } from "./lattice"
import { ITERATION_MARK, SCRIPT } from "./script"

/** One step of the hash features are made of: FNV's offset, then each value mixed in by a multiply and a shift. */
const mix = (hash: number, value: number): number => {
  const multiplied = Math.imul(hash ^ value, 0x9e3779b1)
  return (multiplied ^ (multiplied >>> 15)) >>> 0
}

/** A feature: its group's number and the values it conjoins, hashed. */
const feature = (...values: readonly number[]): number => values.reduce(mix, 0x811c9dc5)

const codeAt = (text: Text, at: number): number => (at < 0 || at >= text.codes.length ? -1 : (text.codes[at] ?? -1))

const hiraganaAt = (text: Text, at: number): number => (scriptAt(text, at) === SCRIPT.hiragana ? (text.codes[at] ?? 0) : 0)

/**
 * What scores a node where it stands, as hashes. A word scores by its
 * length; a kanji's candidate by its origin, rank and sound changes beside
 * the kinds of character around it and the place in its run of kanji, by
 * the characters next to it, and by the kana that follows it. A character
 * read as it is scores nothing, every path having it.
 */
export const emitFeatures = (node: Node, text: Text): readonly number[] => {
  if (node.kind === "word") return [feature(1, Math.min(node.end - node.start, 6))]
  if (node.kind === "literal") return []
  const at = node.start
  const { id, origin, rank } = node.candidate
  const mask = node.mask
  const before = scriptAt(text, at - 1)
  const after = scriptAt(text, at + 1)
  const length = Math.min(text.runLength[at] ?? 0, 4)
  const place = text.runPlace[at] ?? 0
  const next = hiraganaAt(text, at + 1)
  return [
    feature(2, origin, mask, before, after),
    feature(3, origin, length, place),
    feature(4, mask, length, place),
    feature(5, id, before, after),
    feature(6, id, length, place),
    feature(7, id, mask),
    feature(12, rank, origin, mask),
    feature(13, rank, before, after, length),
    ...(text.codes[at] === ITERATION_MARK ? [feature(14, id, mask)] : []),
    feature(8, id, codeAt(text, at + 1)),
    feature(9, id, codeAt(text, at - 1)),
    ...(next === 0 ? [] : [feature(10, id, next, hiraganaAt(text, at + 2)), feature(11, origin, next, hiraganaAt(text, at + 2))]),
  ]
}

/** What scores one kanji's candidate after another's, as hashes: their origins, changes and the candidates themselves. */
export const transFeatures = (before: Node, after: Node, text: Text): readonly number[] => {
  if (before.kind !== "kanji" || after.kind !== "kanji") return []
  const one = before.candidate
  const other = after.candidate
  return [
    feature(20, one.origin, other.origin, after.mask, before.mask),
    feature(21, one.origin, other.origin, Math.min(text.runLength[after.start] ?? 0, 4)),
    feature(22, one.id, other.origin),
    feature(23, one.origin, other.id),
    feature(25, before.mask, one.origin, after.reading.charCodeAt(0)),
    feature(26, before.reading.charCodeAt(before.reading.length - 1), after.mask, other.origin),
    ...(text.codes[after.start] === ITERATION_MARK ? [feature(28, one.id === other.id ? 1 : 0, after.mask, one.origin)] : []),
    feature(24, one.id, other.id),
    feature(27, one.id, after.reading.charCodeAt(0)),
  ]
}
