import type { Stance, Takings } from "./stance"

/**
 * A stretch of play at one machine: the tokens it took from the person's
 * hand before it won, and what it won. The last stretch of a sitting won
 * nothing — it is what was shot before the person left.
 */
export interface Stretch {
  readonly shot: number
  readonly won: number
}

/**
 * Why a person got up from a machine: the day was over, they gave up on
 * it after so much shot with no win, they had shot enough into it to tell
 * it was poor, a run they had won ended and they went to try another,
 * they won enough to take home, or the hand of tokens they had ran out.
 */
export type Leaving = "closing" | "gave-up" | "saw-through" | "run-over" | "won-enough" | "hand-gone"

/** A sitting at one machine as its game plays it out: what went in and came out, how long it took and what it was worth. */
export interface Sitting {
  readonly stretches: readonly Stretch[]
  readonly minutes: number
  /**
   * In yen, by the machine's formula on the sitting's terms, every token
   * taken to cost what it exchanges for: what renting cost above that is
   * the day's to take off, once it knows what was rented (`rentedPremiumOf`).
   */
  readonly valueAtExchange: number
  /** The spins ¥1,000 bought, on a game that counts them. */
  readonly spinPerformance: number | undefined
  readonly leaving: Leaving
}

/** What a sitting is played out on: how long there is, the parlor's terms in tokens, when the person gives up, how they play, and whether it is the day's last machine. */
export interface SittingTerms {
  /** Minutes there are to play before the day is over. */
  readonly minutes: number
  /** The tokens ¥1,000 rents. */
  readonly tokensPerThousand: number
  /** Yen a token exchanges for. */
  readonly tokenValue: number
  /** Tokens the person may shoot without renting as they sit down: the hand carried from the last machine, and the savings the day may still replay. */
  readonly ownAvailable: number
  /** Tokens shot with no win after which the person gives up on the machine; none on the last machine of a day, played until it is over. */
  readonly givingUpAfter: number | undefined
  readonly stance: Stance
  /** How the person plays out what the machine pays them. */
  readonly takings: Takings
  /** Whether it is the last machine a day sits at, never got up from as a run ends. */
  readonly last: boolean
}

/** Tokens so many yen rent: what a person who has shot as many into a machine has spent on it. */
export const tokensFor = (yen: number, terms: SittingTerms): number => (yen / 1000) * terms.tokensPerThousand

/** What renting a token costs above what it exchanges for, in yen. */
const rentalPremiumOf = (terms: SittingTerms): number => 1000 / terms.tokensPerThousand - terms.tokenValue

/**
 * An hour of a machine in yen, as the person reckons it as they sit down:
 * what it is worth with every token at what it exchanges for, less what
 * renting costs above that for the share of the hour's tokens the hand
 * and the day's replays will not cover — so a machine is read more
 * kindly with a hand of tokens than with cash alone, as its border falls
 * the more of its tokens are the player's own.
 */
export const worthPerHourOf = (terms: SittingTerms, valueAtExchangePerHour: number, shotPerHour: number): number =>
  valueAtExchangePerHour - Math.max(0, shotPerHour - terms.ownAvailable) * rentalPremiumOf(terms)

/** A reason to get up a sitting will come to after so many spins or games, unless a win comes first. */
export interface Limit {
  readonly count: number
  readonly leaving: Leaving
}

/** The reason to get up that comes first, the earlier given before a later one as soon. */
export const firstLimitOf = (limits: readonly Limit[]): Limit =>
  limits.reduce((first, limit) => (limit.count < first.count ? limit : first), { count: Number.POSITIVE_INFINITY, leaving: "closing" })
