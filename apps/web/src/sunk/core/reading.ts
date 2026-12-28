import type { OutlayDto, SunkSummaryDto } from "@p-lens/contracts/pachinko"

import type { Counter } from "./counter"

/** Days played out for a counter, at most: ten seconds or so on a computer for a counter so rare it never stops sooner. */
export const TRIALS = 3_000_000

/** Days matching a counter after which no more are played: enough for the spread of what they took to stand still. */
export const ENOUGH = 20_000

/** Days matching a counter below which what they took is read as rough: too few to say its spread. */
const FEW = 30

/**
 * How seldom what the counter shows comes: the longest spell without a
 * jackpot it is known to have had (`dry`), a cabinet of as many spins with
 * no more jackpots (`few`) or with at least as many (`many`), or a cabinet
 * like it, by how many of the days searched matched (`day`).
 */
export type Rarity =
  | { readonly type: "dry"; readonly spins: number; readonly oneIn: number }
  | { readonly type: "few"; readonly spins: number; readonly jackpots: number; readonly oneIn: number }
  | { readonly type: "many"; readonly spins: number; readonly jackpots: number; readonly oneIn: number }
  | { readonly type: "day"; readonly oneIn: number }

/**
 * What a run of a counter says so far.
 *
 * - `outlay`: what the cabinet took in cash, by the days that match its
 *   counter (`rough` while they are few), and how seldom it comes, once
 *   that can be said.
 * - `unmatched`: no day matched the counter; where the run is over, none
 *   did in all it played (`played`).
 */
export type Reading =
  | { readonly type: "outlay"; readonly outlay: OutlayDto; readonly rough: boolean; readonly rarity: Rarity | undefined }
  | { readonly type: "unmatched"; readonly played: number; readonly over: boolean }

/** All that can be said of how seldom the counter's day comes. */
const raritiesOf = (summary: SunkSummaryDto, counter: Counter): readonly Rarity[] => [
  ...(summary.drySpell === undefined ? [] : [{ type: "dry", ...summary.drySpell } as const]),
  ...(summary.fewOneIn === undefined ? [] : [{ type: "few", spins: counter.spins, jackpots: counter.jackpots, oneIn: summary.fewOneIn } as const]),
  ...(summary.manyOneIn === undefined ? [] : [{ type: "many", spins: counter.spins, jackpots: counter.jackpots, oneIn: summary.manyOneIn } as const]),
  ...(summary.way === "searched" && summary.matched > 0 ? [{ type: "day", oneIn: summary.trials / summary.matched } as const] : []),
]

/** The most seldom of what can be said, once a run is over: a run still going would say one and then another. */
const rarityOf = (summary: SunkSummaryDto, counter: Counter): Rarity | undefined =>
  summary.finished || summary.way === "searched"
    ? raritiesOf(summary, counter)
        .toSorted((one, other) => other.oneIn - one.oneIn)
        .at(0)
    : undefined

/** What a run's summary says of its counter. */
export const readingOf = (summary: SunkSummaryDto, counter: Counter): Reading =>
  summary.outlay === undefined
    ? { type: "unmatched", played: summary.trials, over: summary.finished }
    : { type: "outlay", outlay: summary.outlay, rough: summary.way !== "dry" && summary.matched < FEW, rarity: rarityOf(summary, counter) }

/** Whether how many days were played and matched is still to be said: not of a run that is over with none matched, which is said already, or played none. */
export const tellsItsCount = (summary: SunkSummaryDto): boolean => !summary.finished || summary.matched > 0

/** How far a run is toward its end, from nothing to whole: played to its most days, or matched enough of them, whichever it is nearer. */
export const doneShareOf = (summary: SunkSummaryDto | undefined): number =>
  summary === undefined ? 0 : summary.finished ? 1 : Math.min(1, Math.max(summary.trials / summary.planned, summary.matched / ENOUGH))

/**
 * How widely what the matching days took is spread: not at all, all of them
 * at one figure (`none`); the middle half as wide as the middle eight
 * tenths, said once (`one`); or each of them (`two`).
 */
export type Spread = { readonly type: "none" } | { readonly type: "one"; readonly low: number; readonly high: number } | { readonly type: "two"; readonly outlay: OutlayDto }

export const spreadOf = (outlay: OutlayDto): Spread => {
  if (outlay.low === outlay.high) return { type: "none" }
  return outlay.lower === outlay.low && outlay.upper === outlay.high ? { type: "one", low: outlay.low, high: outlay.high } : { type: "two", outlay }
}
