/** How a candidate reading came to a kanji: its on reading, its kun reading, or neither, as a name gives it. */
export const ORIGIN = { on: 0, kun: 1, other: 2 } as const

export type Origin = (typeof ORIGIN)[keyof typeof ORIGIN]

/** One reading a kanji may take, before any change of sound. */
export interface Candidate {
  /** Its place among every candidate of the model: what its features are hashed by. */
  readonly id: number
  readonly reading: string
  readonly origin: Origin
  /** Its place among its kanji's candidates, the commonest first. */
  readonly rank: number
}

/**
 * What a candidate is scored by. Features are hashed into the rows of
 * `emit` (a candidate where it stands) and `trans` (a candidate after
 * another); `changes` scores each mask of sound changes, and `word` and
 * `kept` are what each character of a word of the lexicon scores, a word
 * learnt and a word kept as it was given.
 */
export interface Weights {
  readonly emitBits: number
  readonly emit: Float32Array
  readonly transBits: number
  readonly trans: Float32Array
  readonly changes: Float32Array
  readonly word: number
  readonly kept: number
}

/** A word of the lexicon: its reading, and whether it was given to be kept, such as a name, rather than learnt from what the scorer read wrong. */
export interface Word {
  readonly reading: string
  readonly kept: boolean
}

/**
 * What the reader reads with: each kanji's candidate readings, by code
 * point, the words read whole, and the weights that choose among them.
 */
export interface Model {
  readonly candidates: ReadonlyMap<number, readonly Candidate[]>
  readonly lexicon: ReadonlyMap<string, Word>
  /** The most characters a word of the lexicon has. */
  readonly longestWord: number
  readonly weights: Weights
}
