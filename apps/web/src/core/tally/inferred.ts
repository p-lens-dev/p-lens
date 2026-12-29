import { compare, type Decimal } from "../decimal/decimal"
import type { InferredWorth, TallyTold, YenTally } from "./tally"

/**
 * A tally in yen as whoever reads or changes its figures knows it: what was
 * told of its play, and nothing of what the play was inferred to be worth,
 * which is not theirs to say. It is no tally to write until that is said
 * (`withInferred`), be it none.
 */
export type UninferredTally = Omit<YenTally, "told"> & { readonly told: Omit<TallyTold, "inferred"> | undefined }

const sameAmount = (left: Decimal | undefined, right: Decimal | undefined): boolean => (left === undefined || right === undefined ? left === right : compare(left, right) === 0)

/**
 * What a recorded tally's play was inferred to be worth, where that still
 * stands once the tally is set right: while all it was weighed from is as
 * it was — its game and machine, its two sides, its hours and its
 * jackpots — and no theoretical value has been given in its place.
 */
export const inferredStanding = (recorded: YenTally, after: UninferredTally): InferredWorth | undefined =>
  recorded.gameKind === after.gameKind &&
  recorded.machine === after.machine &&
  sameAmount(recorded.outlay, after.outlay) &&
  sameAmount(recorded.takings, after.takings) &&
  sameAmount(recorded.told?.hours, after.told?.hours) &&
  recorded.told?.netJackpots === after.told?.netJackpots &&
  sameAmount(recorded.theoreticalValue, after.theoreticalValue)
    ? recorded.told?.inferred
    : undefined

/** A tally with what its play was taken to be worth, or none; one whose hours were not said is told of by that alone. */
export const withInferred = (tally: UninferredTally, inferred: InferredWorth | undefined): YenTally => ({
  ...tally,
  told: tally.told === undefined && inferred === undefined ? undefined : { hours: tally.told?.hours, netJackpots: tally.told?.netJackpots, inferred },
})
