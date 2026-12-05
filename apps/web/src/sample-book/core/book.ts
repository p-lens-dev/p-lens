import type { IsoDate } from "../../core/calendar/calendar"
import { tokenCommodity } from "../../core/commodity/commodity"
import { openingText } from "../../core/parlor/opening"
import type { PlayGameKind, PlayId } from "../../core/play/play"
import { Ok, mapOk, type Result } from "../../core/result/result"
import { renderPricePoint, workedOut, type PricePoint } from "../../core/valuation/valuation"
import { dayOf, type DayPlayed, type DayProblem, type Lineup, type Playing, type Savings } from "./day"
import { drawsFrom, type Draws } from "./draws"
import { cornerRateOn, type SampleParlor } from "./parlors"
import { playDaysFor, type Stance } from "./stance"

/** What a sample book is made from, as it can be handed to another thread: its days, its game and how it is played, its parlors and machines, and the seed its draws are drawn from. */
export interface SampleWork {
  readonly from: IsoDate
  readonly through: IsoDate
  readonly gameKind: PlayGameKind
  readonly stance: Stance
  readonly parlors: readonly SampleParlor[]
  readonly lineup: Lineup
  readonly seed: string
}

/** A sample book's work, with how its plays are given ids. */
export interface SampleOrder extends SampleWork {
  readonly playIdOn: (date: IsoDate, index: number) => PlayId
}

/** A sample book as far as it has been made: the days to play, how many are played, what savings hold, and its draws. */
export interface Making {
  readonly days: readonly IsoDate[]
  readonly at: number
  readonly savings: Savings
  readonly draws: Draws
}

/** Every exchange rate of the parlors' corners of the game, as the book's prices keep them. */
const pricesOf = (parlors: readonly SampleParlor[], gameKind: PlayGameKind): readonly PricePoint[] =>
  parlors.flatMap((sample) => {
    const corner = sample.corners[gameKind]
    return corner.rates.map((rate) => ({
      date: rate.from,
      commodity: tokenCommodity(corner.pool.kind, sample.parlor.name, corner.pool.tier),
      ...workedOut(rate.rate),
    }))
  })

/** What a sample book's accounts and prices begin with: every parlor's pool of the game declared, and every rate it is exchanged at. */
export const openingOf = (order: SampleWork): { readonly declarations: string; readonly prices: string } => ({
  declarations: order.parlors
    .map(
      (sample) =>
        openingText(
          {
            identity: sample.parlor.identity,
            parlorName: sample.parlor.name,
            pool: sample.corners[order.gameKind].pool,
            rate: cornerRateOn(sample.corners[order.gameKind], order.from),
            date: order.from,
          },
          [],
          [],
        ).declarations ?? "",
    )
    .join(""),
  prices: pricesOf(order.parlors, order.gameKind)
    .toSorted((left, right) => left.date.localeCompare(right.date))
    .map(renderPricePoint)
    .join(""),
})

/** A sample book about to be made: its days drawn, none played yet. */
export const makingOf = (order: SampleOrder): Making => {
  const [days, draws] = playDaysFor(order.stance, order.from, order.through, drawsFrom(order.seed))
  return { days, at: 0, savings: new Map(), draws }
}

const playingOf = (order: SampleOrder): Playing => ({
  gameKind: order.gameKind,
  stance: order.stance,
  parlors: order.parlors,
  lineup: order.lineup,
  prices: pricesOf(order.parlors, order.gameKind),
  playIdOn: order.playIdOn,
})

/** What a sample book's days played so far come to: how many days and tallies, and what they came to and were worth in yen. */
export interface Tallied {
  readonly days: number
  readonly tallies: number
  readonly result: number
  readonly theoreticalValue: number
}

export const NOTHING_TALLIED: Tallied = { days: 0, tallies: 0, result: 0, theoreticalValue: 0 }

/** What the days played come to with one more; a day nothing was played on adds nothing. */
export const withDay = (tallied: Tallied, day: DayPlayed | undefined): Tallied =>
  day === undefined
    ? tallied
    : { days: tallied.days + 1, tallies: tallied.tallies + day.tallies, result: tallied.result + day.result, theoreticalValue: tallied.theoreticalValue + day.theoreticalValue }

/** Whether every day of a sample book has been played. */
export const madeAll = (making: Making): boolean => making.at >= making.days.length

/** The next day of a sample book played, and the making as it stands after it: nothing played where no machine was out yet that day. */
export const nextDayOf = (
  order: SampleOrder,
  making: Making,
): Result<
  {
    readonly making: Making
    readonly date: IsoDate | undefined
    readonly day: DayPlayed | undefined
  },
  DayProblem
> => {
  const date = making.days[making.at]
  if (date === undefined) return Ok({ making, date: undefined, day: undefined })
  return mapOk(dayOf(playingOf(order), making.savings, date, making.draws), (played) => ({
    making: {
      ...making,
      at: making.at + 1,
      savings: played.savings,
      draws: played.draws,
    },
    date,
    day: played.day,
  }))
}
