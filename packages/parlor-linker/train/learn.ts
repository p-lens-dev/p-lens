import { scoreOf, type Features, type Weights } from "../src/likeness"

/** A name asked of, as what its candidates are told apart by, and which of them it is: none where it is not among them. */
export interface Lesson {
  readonly candidates: readonly Features[]
  readonly right: number | undefined
}

const ROUNDS = 12

const RATE = 0.3

/** How many of those put first rightly may fall below the least put forward: one in a hundred. */
const LET_GO = 0.01

/** The place of the candidate that comes to most. */
const firstOf = (weights: readonly number[], candidates: readonly Features[]): number =>
  candidates.reduce((best, features, at) => (scoreOf(weights, features) > scoreOf(weights, candidates[best] ?? []) ? at : best), 0)

/** Weights learnt so that the right candidate of each lesson comes out likeliest, a log-linear choice fitted by gradient; and the least that is put forward. */
export const learn = (lessons: readonly Lesson[], size: number): Weights => {
  const weights: number[] = Array.from({ length: size }, () => 0)
  for (let round = 0; round < ROUNDS; round += 1) {
    const rate = RATE / (1 + round)
    for (const { candidates, right } of lessons) {
      if (right === undefined) continue
      const scores = candidates.map((features) => scoreOf(weights, features))
      const most = Math.max(...scores)
      const shares = scores.map((score) => Math.exp(score - most))
      const all = shares.reduce((sum, share) => sum + share, 0)
      weights.forEach((weight, at) => {
        const expected = candidates.reduce((sum, features, index) => sum + ((shares[index] ?? 0) / all) * (features[at] ?? 0), 0)
        weights[at] = weight + rate * ((candidates[right]?.[at] ?? 0) - expected)
      })
    }
  }
  const rightly = lessons.filter((lesson) => lesson.right !== undefined && firstOf(weights, lesson.candidates) === lesson.right).map((lesson) => scoreOf(weights, lesson.candidates[lesson.right ?? 0] ?? []))
  const rounded = (value: number): number => Math.round(value * 1000) / 1000
  return { weights: weights.map(rounded), least: rounded(rightly.toSorted((left, right) => left - right)[Math.floor(rightly.length * LET_GO)] ?? 0) }
}

/** How many lessons are put right first, and within three. */
export const measured = (learnt: Weights, lessons: readonly Lesson[]): { readonly first: number; readonly third: number; readonly put: number } => {
  const standing = lessons.map(({ candidates, right }) => {
    const order = candidates.map((features, at) => [at, scoreOf(learnt.weights, features)] as const).toSorted((left, rightOne) => rightOne[1] - left[1])
    return { at: order.findIndex(([at]) => at === right), put: (order[0]?.[1] ?? Number.NEGATIVE_INFINITY) >= learnt.least }
  })
  return { first: standing.filter(({ at }) => at === 0).length, third: standing.filter(({ at }) => at >= 0 && at < 3).length, put: standing.filter(({ at, put }) => at === 0 && put).length }
}
