/** A text's katakana as hiragana. */
export const toHiragana = (text: string): string => text.replace(/[ァ-ヶ]/g, (character) => String.fromCodePoint((character.codePointAt(0) ?? 0) - 0x60))

/** A text's pairs of characters, its edges among them. */
const pairsOf = (text: string): ReadonlySet<string> => {
  const edged = `^${text}$`
  return new Set(Array.from({ length: edged.length - 1 }, (_, at) => edged.slice(at, at + 2)))
}

/** How much two texts share: of both together, of the text asked of, and of the text held; nothing at 0, all at 1. */
export interface Overlap {
  readonly both: number
  readonly asked: number
  readonly held: number
}

export const NO_OVERLAP: Overlap = { both: 0, asked: 0, held: 0 }

/** Many texts held, to be asked which of them share anything with another: each by its place, with how much. */
export type Field = (text: string) => ReadonlyMap<number, Overlap>

/**
 * Texts held by their pairs of characters, each pair counting by how rare it
 * is among them: a word every text has says little of which is meant, and
 * one few have says nearly all of it, without either being known as a word.
 */
export const fieldOf = (texts: readonly string[]): Field => {
  const pairs = texts.map(pairsOf)
  const places = new Map<string, number[]>()
  pairs.forEach((each, at) => each.forEach((pair) => void (places.get(pair)?.push(at) ?? places.set(pair, [at]))))
  const weightOf = (pair: string): number => Math.log(1 + texts.length / (1 + (places.get(pair)?.length ?? 0)))
  const whole = (each: ReadonlySet<string>): number => [...each].reduce((sum, pair) => sum + weightOf(pair), 0)
  const weights = pairs.map(whole)
  return (text) => {
    const asked = pairsOf(text)
    const weight = whole(asked)
    const shared = new Map<number, number>()
    asked.forEach((pair) => places.get(pair)?.forEach((at) => shared.set(at, (shared.get(at) ?? 0) + weightOf(pair))))
    return new Map([...shared].map(([at, common]) => [at, { both: (2 * common) / (weight + (weights[at] ?? 0)), asked: common / weight, held: common / (weights[at] ?? 1) }]))
  }
}

/** How near one text is to another by the characters put in, left out and changed between them: 1 where they are one, 0 where nothing of either stands. */
export const nearness = (left: string, right: string): number => {
  const longest = Math.max(left.length, right.length)
  if (longest === 0) return 1
  const last = [...left].reduce<readonly number[]>(
    (above, character, row) =>
      [...right].reduce<number[]>(
        (line, other, column) => {
          line.push(Math.min((above[column + 1] ?? 0) + 1, (line[column] ?? 0) + 1, (above[column] ?? 0) + (character === other ? 0 : 1)))
          return line
        },
        [row + 1],
      ),
    Array.from({ length: [...right].length + 1 }, (_, column) => column),
  )
  return 1 - (last[last.length - 1] ?? 0) / longest
}

/** What tells one candidate from another, as numbers in an order of its own. */
export type Features = readonly number[]

/** What each feature counts for, and the least a candidate comes to that is put forward at all: both learnt. */
export interface Weights {
  readonly weights: readonly number[]
  readonly least: number
}

export const scoreOf = (weights: readonly number[], features: Features): number => features.reduce((sum, value, at) => sum + value * (weights[at] ?? 0), 0)

/** A candidate by whatever it is known by, with what tells it from the others. */
export interface Candidate<T> {
  readonly of: T
  readonly features: Features
}

/** What a name is linked to: the likeliest there is, where it comes to the least that is put forward, and the nearest, likeliest first, whatever they come to. */
export interface Linked<T> {
  readonly likeliest: T | undefined
  readonly nearest: readonly T[]
}

/** How many of the nearest there are at most. */
const NEAREST = 10

/** Some candidates by how likely each is, those that come to the same in the order given: the likeliest of them, none where none comes to the least that is put forward, and the nearest. */
export const linkedAmong = <T>(learnt: Weights, candidates: readonly Candidate<T>[]): Linked<T> => {
  const ranked = candidates.map(({ of, features }) => ({ of, score: scoreOf(learnt.weights, features) })).toSorted((left, right) => right.score - left.score)
  const best = ranked[0]
  return { likeliest: best === undefined || best.score < learnt.least ? undefined : best.of, nearest: ranked.slice(0, NEAREST).map(({ of }) => of) }
}

/** The places of the texts that share most with one asked of, at most so many. */
export const nearestPlaces = (found: ReadonlyMap<number, Overlap>, most: number): readonly number[] =>
  [...found]
    .toSorted(([, left], [, right]) => right.both - left.both)
    .slice(0, most)
    .map(([at]) => at)
