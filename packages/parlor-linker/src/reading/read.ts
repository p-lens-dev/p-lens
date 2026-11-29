import { emitFeatures, transFeatures } from "./features"
import { latticeOf, textOf, type Node, type Text } from "./lattice"
import type { Model, Weights } from "./model"
import { mayFollow } from "./sounds"

/** What reads a text: its reading in hiragana, what it cannot read left as it is. */
export type Read = (text: string) => string

/** The weights of a set of hashed features, each hash folded into a table of `2 ** bits` rows. */
export const summed = (table: Float32Array, bits: number, features: readonly number[]): number =>
  bits === 0 ? 0 : features.reduce((sum, hash) => sum + (table[hash & ((1 << bits) - 1)] ?? 0), 0)

/** What a node scores where it stands. */
export const emitScore = (weights: Weights, node: Node, text: Text): number =>
  node.kind === "literal"
    ? 0
    : node.kind === "word"
      ? (node.kept ? weights.kept : weights.word) * (node.end - node.start)
      : (weights.changes[node.mask] ?? 0) + summed(weights.emit, weights.emitBits, emitFeatures(node, text))

/** What a node scores after another. */
export const transScore = (weights: Weights, before: Node, after: Node, text: Text): number => summed(weights.trans, weights.transBits, transFeatures(before, after, text))

const maskOf = (node: Node): number => (node.kind === "kanji" ? node.mask : 0)

/** Whether one node may follow another, as their sounds changed. */
export const follows = (before: Node, after: Node): boolean => mayFollow(before.reading, maskOf(before), after.reading, maskOf(after))

/** A node reached, with the best score of a path ending in it and the node before it on that path. */
interface Reached {
  readonly node: Node
  readonly score: number
  readonly back: Reached | undefined
}

/** The best way to come to a node from the nodes that end where it starts. */
const reach = (weights: Weights, text: Text, node: Node, before: readonly Reached[]): Reached | undefined => {
  const own = emitScore(weights, node, text)
  if (node.start === 0) return { node, score: own, back: undefined }
  const best = before.reduce<Reached | undefined>((chosen, from) => {
    if (!follows(from.node, node)) return chosen
    const score = from.score + transScore(weights, from.node, node, text) + own
    return chosen === undefined || score > chosen.score ? { node, score, back: from } : chosen
  }, undefined)
  return best
}

const pathOf = (end: Reached | undefined): readonly Node[] => (end === undefined ? [] : [...pathOf(end.back), end.node])

/** The best path through a text's lattice, by Viterbi. */
export const bestPath = (model: Model, text: Text, lattice: readonly (readonly Node[])[]): readonly Node[] => {
  const ending = lattice.reduce<readonly (readonly Reached[])[]>(
    (ends, nodes, start) => {
      const reached = nodes.flatMap((node) => reach(model.weights, text, node, ends[start] ?? []) ?? [])
      return ends.map((list, at) => [...list, ...reached.filter((each) => each.node.end === at)])
    },
    Array.from({ length: lattice.length + 1 }, () => []),
  )
  const last = (ending[lattice.length] ?? []).reduce<Reached | undefined>((best, each) => (best === undefined || each.score > best.score ? each : best), undefined)
  return pathOf(last)
}

/** A text read whole, by the best path through its lattice. */
const readPart = (model: Model, part: string): string => {
  const text = textOf(Array.from(part, (character) => character.codePointAt(0) ?? 0))
  return bestPath(model, text, latticeOf(model, text, "with-words"))
    .map((node) => node.reading)
    .join("")
}

/**
 * A reader from a model. A text is taken as NFKC, full-width letters and
 * digits as ASCII and half-width kana as full, and each part of it between
 * spaces is read as a text of its own: what follows a space is read as a
 * name begins, ダイナム 鹿児島店 as ダイナム and 鹿児島店.
 */
export const readerOf =
  (model: Model): Read =>
  (written) =>
    written
      .normalize("NFKC")
      .split(/\s+/u)
      .map((part) => readPart(model, part))
      .join("")
