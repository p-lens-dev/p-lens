import type { Basis } from "./formula"
import { countersTo, huntingGroundOf, type AtStanding } from "./path"

/** What is read of a formula to set its 天井狙い beside another's. */
type Compared = Pick<Basis, "spec" | "normalized">

/** The games between one row and the next. */
const STEP = 50

/** How many games short of a zone a seat just before it is. */
const JUST_BEFORE = 10

const ceilingOf = (basis: Compared): number => huntingGroundOf(basis.normalized, false, 0)?.ceiling ?? 0

/** Each zone of a formula, as it draws, with the game it is on. */
const zonesOf = (basis: Compared): ReadonlyMap<string, number> =>
  new Map(Object.entries(basis.spec.components.gates ?? {}).flatMap(([entity, gates]) => gates.map((gate) => [JSON.stringify([entity, gate]), gate.game] as const)))

/** A row of formulas set side by side: the games the counter shows, and whether it is there for being just before a zone. */
export interface ComparedRow {
  readonly counter: number
  readonly beforeZone: boolean
}

/**
 * The rows several formulas' 天井狙い are set side by side down: every 50
 * games to the deepest ceiling of them all, and one just before each zone
 * they do not all have alike. Such a zone is where they part the most, and
 * a row past it says only what is left once it has come to nothing.
 */
export const comparedRows = (formulas: readonly Compared[]): readonly ComparedRow[] => {
  const deepest = Math.max(0, ...formulas.map(ceilingOf))
  const zones = formulas.map(zonesOf)
  const apart = zones.flatMap((own) => [...own].filter(([zone]) => !zones.every((other) => other.has(zone))).map(([, game]) => game - JUST_BEFORE))
  const before = new Set(apart.filter((counter) => counter > 0 && counter < deepest))
  return [...new Set([...countersTo(deepest, STEP), ...before])].toSorted((left, right) => left - right).map((counter) => ({ counter, beforeZone: before.has(counter) }))
}

/** Where a formula has play stand at each row of the games given; none past its own ceiling, where its AT would have come. */
export const comparedSeats = (basis: Compared, counters: readonly number[]): readonly AtStanding[] => {
  const ground = huntingGroundOf(basis.normalized, false, 0)
  return ground === undefined ? [] : counters.filter((counter) => counter < ground.ceiling).map(ground.seatAt)
}
