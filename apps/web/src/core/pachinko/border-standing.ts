import { PACE_BY_DEFAULT } from "./inference"

/** Where a play stands against its border: above it, below it, or level with it. */
export type BorderStanding = "above" | "below" | "level"

/**
 * How far above or below its border a play stands, by what it is worth
 * an hour: from 5,000 yen up, 4,000, 3,000, 2,000, 1,750, 1,500 — the hour a
 * professional moves for — anything above nothing, down to 300 yen
 * under nothing with the border itself, down to 1,000 under, to 2,000,
 * to 3,000, and below that.
 */
export type BorderGrade = "crowned" | "shining" | "outstanding" | "excellent" | "strong" | "professional" | "modest" | "near" | "short" | "shorter" | "deep" | "deepest"

/** Where a play stands against its border, and how far. */
export interface BorderMark {
  readonly standing: BorderStanding
  readonly grade: BorderGrade
}

const FLOORS: readonly (readonly [BorderGrade, number])[] = [
  ["crowned", 5000],
  ["shining", 4000],
  ["outstanding", 3000],
  ["excellent", 2000],
  ["strong", 1750],
  ["professional", 1500],
  ["modest", 1],
  ["near", -300],
  ["short", -1000],
  ["shorter", -2000],
  ["deep", -3000],
]

/** How long a play has gone on: the regular spins measured, the balls they were measured over, the balls ¥1,000 rents at its corner, and the minutes from its start to its latest line written with a time. */
export interface PlayedSoFar {
  readonly spins: number
  readonly balls: number
  readonly rentedPerThousand: number | undefined
  readonly minutes: number | undefined
}

/**
 * Minutes a play is played for before it may wear each of the best four
 * marks, the best last: over a short stretch a spin performance swings by
 * more than a spin for ¥1,000, and a lucky first stretch would wear it.
 * Every gate asks as well that the hour's worth be sure to within its
 * wobble (`WOBBLE_LINE`), and for 100 measured spins: at a 1-yen corner,
 * or a cabinet spinning well, the wobble is within its line after a few
 * dozen spins or fewer, and minutes spent choosing a cabinet, with that
 * few played, would open one. A count mistyped early — 310 for 31 — may
 * still, and is borne.
 */
const GATES: readonly (readonly [BorderGrade, number])[] = [
  ["crowned", 120],
  ["shining", 90],
  ["outstanding", 60],
  ["excellent", 30],
]

/** Spins a play must have measured before any of the best four marks opens. */
export const SPINS_BEFORE_GATES = 100

/** The best mark a play may wear before its first gate opens. */
const BEFORE_GATES: BorderGrade = "strong"

/** Every grade, the best first: what a legend of the marks lists. */
export const BORDER_GRADES: readonly BorderGrade[] = [...FLOORS.map(([grade]) => grade), "deepest"]

const gradeOf = (hourly: number): BorderGrade => FLOORS.find(([, floor]) => hourly >= floor)?.[0] ?? "deepest"

/**
 * How far an hour's worth may be off, as one standard deviation in yen,
 * from the spins measured so far: each ball is taken to enter the heso by
 * itself, as the spin range does (`spinRangeOf`), so the spin performance
 * wobbles by √((1 − p) / spins) of itself, and a spin performance of R
 * for ¥1,000 being off by one moves a spin's cost by ¥1,000 / R², taken
 * at the rental, so that balls played from the hand, worth less, only
 * make it surer than it says. None until a spin is measured at a known
 * corner.
 */
const hourlyWobbleOf = (played: PlayedSoFar): number | undefined => {
  if (played.spins <= 0 || played.balls < played.spins || played.rentedPerThousand === undefined) return undefined
  const share = played.spins / played.balls
  return (PACE_BY_DEFAULT * 1000 * Math.sqrt((1 - share) / played.spins)) / (share * played.rentedPerThousand)
}

/**
 * The most an hour's worth may wobble, as one standard deviation in yen,
 * before a gate opens: as much as it wobbles for a cabinet spinning 18
 * for ¥1,000 at a 4-yen corner at its 100 spins, about ¥1,070, so that
 * there the gates open by the minutes alone. A spin performance moves an
 * hour's worth by more the lower it is, so a low one waits longer: 14 for
 * ¥1,000 asks about 170 spins.
 */
const WOBBLE_LINE = hourlyWobbleOf({ spins: SPINS_BEFORE_GATES, balls: (SPINS_BEFORE_GATES * 250) / 18, rentedPerThousand: 250, minutes: undefined }) ?? 0

/** What opens a mark, where one of the best four: the minutes played, and the most the hour's worth may wobble, in yen; none for the rest, which open with nothing asked. */
export const gateOf = (grade: BorderGrade): { readonly minutes: number; readonly wobble: number } | undefined =>
  ((gate) => (gate === undefined ? undefined : { minutes: gate[1], wobble: WOBBLE_LINE }))(GATES.find(([gated]) => gated === grade))

const sureEnough = (played: PlayedSoFar): boolean => ((wobble) => wobble !== undefined && wobble <= WOBBLE_LINE)(hourlyWobbleOf(played))

const opened = (minutes: number, played: PlayedSoFar): boolean =>
  played.spins >= SPINS_BEFORE_GATES && sureEnough(played) && played.minutes !== undefined && played.minutes >= minutes

const ceilingOf = (played: PlayedSoFar): BorderGrade => GATES.find(([, minutes]) => opened(minutes, played))?.[0] ?? BEFORE_GATES

const rankOf = (grade: BorderGrade): number => BORDER_GRADES.indexOf(grade)

const heldBack = (grade: BorderGrade, played: PlayedSoFar): BorderGrade => {
  const ceiling = ceilingOf(played)
  return rankOf(grade) < rankOf(ceiling) ? ceiling : grade
}

/**
 * Where a play stands against its border, told by what a spin is worth
 * carried over an hour at the pace every cabinet is taken to play at, in
 * whole yen — never by its spin performance set against the border, and
 * never by a formula's own pace, so that one spin's worth is one mark
 * whatever the machine. Level is an hour worth nothing to the yen. The
 * best four marks open one by one, by minutes played — the red star at
 * 30, the gold star at 60, the six-pointed star at 90 and the crown at
 * 120 — once 100 spins have been measured and the hour's worth wobbles
 * by no more than about ¥1,070, the best mark opened so far
 * standing in until then, the purple triangle before the first; a log
 * whose lines carry no time never wears any of them. Nothing where what a spin is worth is not known.
 */
export const borderMarkOf = (yenPerSpin: number | undefined, played: PlayedSoFar): BorderMark | undefined => {
  if (yenPerSpin === undefined) return undefined
  const hourly = Math.round(yenPerSpin * PACE_BY_DEFAULT)
  return { standing: hourly > 0 ? "above" : hourly < 0 ? "below" : "level", grade: heldBack(gradeOf(hourly), played) }
}
