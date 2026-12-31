import type { IsoDate } from "../../core/calendar/calendar"
import { decimal, multiply, toPlainString, ZERO, type Decimal } from "../../core/decimal/decimal"
import { savingsAccount } from "../../core/journal/accounts"
import type { Entry } from "../../core/journal/entry"
import type { PlayGameKind, PlayId } from "../../core/play/play"
import { Err, Ok, collect, type Result } from "../../core/result/result"
import { prizeExchangeEntry, type PrizeExchangeProblem } from "../../core/savings/prize-exchange"
import { composeTokenTallyEntry } from "../../core/tally/compose"
import type { TallyError, TokenTally } from "../../core/tally/tally"
import type { PricePoint } from "../../core/valuation/valuation"
import { chance, weighted, wholeBetween, type Draws, type Drawn } from "./draws"
import { machineOn, onSaleOn, type OnSale } from "./lineup"
import * as Pachinko from "./pachinko"
import * as Pachislot from "./pachislot"
import { cornerRateOn, type Corner, type SampleParlor } from "./parlors"
import { clockTimeOf, moveOf, SHORTEST_SITTING, type Break, type Minutes } from "./schedule"
import type { Sitting, SittingTerms, Stretch } from "./sitting"
import { givingUpYenFor, homewardOf, hoursFor, keepsSavings, mostSittingsFor, playsLastOut, takingsOf, type Stance } from "./stance"

/** The machines a sample book may play, of each game, each from the day it went on sale. */
export interface Lineup {
  readonly pachinko: readonly OnSale<Pachinko.Seat>[]
  readonly pachislot: readonly OnSale<Pachislot.Seat>[]
}

/** Everything a day of a sample book is played from, the same every day: the game and how it is played, too. */
export interface Playing {
  readonly gameKind: PlayGameKind
  readonly stance: Stance
  readonly parlors: readonly SampleParlor[]
  readonly lineup: Lineup
  readonly prices: readonly PricePoint[]
  /** The id of a day's play, by the day and its place among the day's. */
  readonly playIdOn: (date: IsoDate, index: number) => PlayId
}

/** What every pool holds in savings, by its account. */
export type Savings = ReadonlyMap<string, number>

/** A day played, as it is told while a book is made and kept: where, at which machines, what it came to and was worth in yen, and its entries. */
export interface DayPlayed {
  readonly date: IsoDate
  readonly parlor: string
  readonly machines: readonly string[]
  readonly result: number
  readonly theoreticalValue: number
  readonly tallies: number
  readonly entries: readonly Entry[]
}

export type DayProblem = { readonly type: "tally"; readonly error: TallyError } | { readonly type: "exchange"; readonly problem: PrizeExchangeProblem }

/** How many tokens a pool holds before its savings are now and then exchanged, how likely that is at a day's end, and the cabinets' numbers. */
const EXCHANGE_FLOORS: Readonly<Record<PlayGameKind, number>> = {
  pachinko: 5000,
  pachislot: 1000,
}

const EXCHANGING = 0.15

/** Special prizes are handed over in hundreds of yen; what is left is odd prizes. */
const SPECIAL_PRIZE_STEP = 100

const CABINETS = { low: 101, high: 899 } as const

/** A game's machines as a day sits at them: a machine on sale and not yet left, and how a sitting at it is played out. */
interface Table {
  readonly gameKind: PlayGameKind
  readonly onSale: (day: IsoDate) => number
  readonly machineOn: (
    day: IsoDate,
    left: readonly string[],
    draws: Draws,
  ) => Drawn<
    | {
        readonly id: string
        readonly name: string
        readonly sit: (terms: SittingTerms, draws: Draws) => Drawn<Sitting>
      }
    | undefined
  >
}

const tableOf = <S>(gameKind: PlayGameKind, lineup: readonly OnSale<S>[], sittingOf: (seat: S, terms: SittingTerms, draws: Draws) => Drawn<Sitting>): Table => ({
  gameKind,
  onSale: (day) => onSaleOn(lineup, day).length,
  machineOn: (day, left, draws) => {
    const [machine, next] = machineOn(lineup, day, left, draws)
    return [
      machine === undefined
        ? undefined
        : {
            id: machine.id,
            name: machine.name,
            sit: (terms, run) => sittingOf(machine.seat, terms, run),
          },
      next,
    ]
  },
})

const tablesOf = (lineup: Lineup): Readonly<Record<PlayGameKind, Table>> => ({
  pachinko: tableOf("pachinko", lineup.pachinko, Pachinko.sittingOf),
  pachislot: tableOf("pachislot", lineup.pachislot, Pachislot.sittingOf),
})

/** The sample book's game as a day plays it: none where nothing of it is out yet. */
const tableOn = (playing: Playing, day: IsoDate): Table | undefined => ((table) => (table.onSale(day) > 0 ? table : undefined))(tablesOf(playing.lineup)[playing.gameKind])

/** The tokens in hand and what has paid for them so far in a day: cash, and savings replayed. */
interface Funds {
  readonly hand: number
  readonly stored: number
  readonly replayLeft: number
  readonly cash: number
  readonly rented: number
  readonly replayed: number
}

/** Tokens one press of the rental button gives. */
const pressTokens = (corner: Corner): number => (corner.terms.rental.tokens * corner.cashStep) / corner.terms.rental.yen

/**
 * A stretch paid for as a person pays: the tokens in hand first, then
 * savings replayed while the day's replays last, then cash a press at a
 * time; what it won goes into the hand.
 */
const funded =
  (corner: Corner) =>
  (funds: Funds, stretch: Stretch): Funds => {
    const fromHand = Math.min(funds.hand, stretch.shot)
    const short = stretch.shot - fromHand
    const fromReplay = Math.min(short, funds.replayLeft, funds.stored)
    const unpaid = short - fromReplay
    const presses = Math.ceil(unpaid / pressTokens(corner))
    const bought = presses * pressTokens(corner)
    return {
      hand: funds.hand - fromHand + bought - unpaid + stretch.won,
      stored: funds.stored - fromReplay,
      replayLeft: funds.replayLeft - fromReplay,
      cash: funds.cash + presses * corner.cashStep,
      rented: funds.rented + bought,
      replayed: funds.replayed + fromReplay,
    }
  }

/**
 * A sitting's theoretical value, reckoned as a live play's is: its tokens
 * at what they exchange for, less what renting cost above that for those
 * shot of the rented, which are taken as shot first — so the more of a
 * sitting the hand and savings paid for, the more it was worth.
 */
const theoreticalValueOf = (sitting: Sitting, corner: Corner, rate: number, rented: number): number =>
  sitting.valueAtExchange - Math.min(rented, sitting.stretches.reduce((sum, stretch) => sum + stretch.shot, 0)) * (corner.terms.rental.yen / corner.terms.rental.tokens - rate)

const whole = (value: number): Decimal => decimal(BigInt(Math.round(value)), 0)

const tenths = (value: number): Decimal => decimal(BigInt(Math.round(value * 10)), 1)

const numberOf = (value: Decimal): number => Number(toPlainString(value))

/** A day as far as it has gone: the clock, the breaks still to be taken, the tokens and funds, the machines left and how many of the last were seen through in a row, and its tallies. */
interface Going {
  readonly clock: Minutes
  readonly breaksLeft: readonly Break[]
  readonly seenThroughInARow: number
  readonly funds: Funds
  readonly left: readonly string[]
  readonly tallies: readonly TokenTally[]
  readonly theoreticalValue: number
}

interface DayTerms {
  readonly playing: Playing
  readonly date: IsoDate
  readonly table: Table
  readonly parlor: SampleParlor
  readonly corner: Corner
  readonly closing: Minutes
  readonly givingUpAfter: number
}

const minutesOf = (breaks: readonly Break[]): Minutes => breaks.reduce((sum, pause) => sum + pause.minutes, 0)

/** One sitting after another, until the day is over, every machine on sale has been left, the last a day may sit at was got up from, or the person went home as their stance does. */
const sittingsOf = (terms: DayTerms, going: Going, draws: Draws): Drawn<Going> => {
  const budget = terms.closing - going.clock - minutesOf(going.breaksLeft)
  const most = mostSittingsFor(terms.playing.stance)
  if (going.tallies.length >= most || budget < SHORTEST_SITTING) return [going, draws]
  const [machine, afterMachine] = terms.table.machineOn(terms.date, going.left, draws)
  if (machine === undefined) return [going, afterMachine]
  const last = going.tallies.length === most - 1
  const rate = numberOf(cornerRateOn(terms.corner, terms.date))
  const [sitting, afterSitting] = machine.sit(
    {
      minutes: budget,
      tokensPerThousand: terms.corner.terms.rental.tokens,
      tokenValue: rate,
      ownAvailable: going.funds.hand + Math.min(going.funds.stored, going.funds.replayLeft),
      givingUpAfter: last && playsLastOut(terms.playing.stance) ? undefined : terms.givingUpAfter,
      stance: terms.playing.stance,
      takings: takingsOf(terms.playing.stance, terms.table.gameKind),
      last,
    },
    afterMachine,
  )
  const [cabinet, afterCabinet] = wholeBetween(afterSitting, CABINETS.low, CABINETS.high)
  const [move, afterMove] = moveOf(afterCabinet)
  const taken = going.breaksLeft.filter((pause) => going.clock + sitting.minutes >= pause.at)
  const finish = going.clock + sitting.minutes + minutesOf(taken)
  const start: Funds = { ...going.funds, cash: 0, rented: 0, replayed: 0 }
  const funds = sitting.stretches.reduce(funded(terms.corner), start)
  const theoreticalValue = theoreticalValueOf(sitting, terms.corner, rate, funds.rented)
  const tally: TokenTally = {
    id: terms.playing.playIdOn(terms.date, going.tallies.length),
    date: terms.date,
    gameKind: terms.table.gameKind,
    machine: machine.name,
    cabinetNumber: String(cabinet),
    theoreticalValue: whole(theoreticalValue),
    clock: { started: clockTimeOf(going.clock), finished: clockTimeOf(finish) },
    ...(sitting.spinPerformance === undefined ? {} : { spinPerformance: tenths(sitting.spinPerformance) }),
    parlor: terms.parlor.parlor,
    pool: terms.corner.pool,
    rental: funds.cash === 0 ? undefined : { outlay: whole(funds.cash), tokens: whole(funds.rented) },
    replay: { paidOut: whole(funds.replayed), deducted: whole(funds.replayed) },
    carriedIn: whole(going.funds.hand),
    handed: ZERO,
    payout: whole(funds.hand),
  }
  const next: Going = {
    clock: finish + move,
    breaksLeft: going.breaksLeft.filter((pause) => !taken.includes(pause)),
    seenThroughInARow: sitting.leaving === "saw-through" ? going.seenThroughInARow + 1 : 0,
    funds: {
      ...funds,
      cash: going.funds.cash + funds.cash,
      rented: going.funds.rented + funds.rented,
      replayed: going.funds.replayed + funds.replayed,
    },
    left: [...going.left, machine.id],
    tallies: [...going.tallies, tally],
    theoreticalValue: going.theoreticalValue + theoreticalValue,
  }
  const [homeward, afterHomeward] = homewardOf(terms.playing.stance, sitting.leaving, next.seenThroughInARow, afterMove)
  return homeward ? [next, afterHomeward] : sittingsOf(terms, next, afterHomeward)
}

/** Tokens exchanged for prizes: special prizes in whole hundreds of yen at the day's rate, the rest left to odd prizes. */
const exchangedOf = (terms: DayTerms, tokens: number): { readonly tokens: number; readonly specialPrizes: number } => {
  const worth = numberOf(multiply(whole(tokens), cornerRateOn(terms.corner, terms.date)))
  return { tokens, specialPrizes: Math.floor(worth / SPECIAL_PRIZE_STEP) * SPECIAL_PRIZE_STEP }
}

/** What a pool's savings are exchanged for at a day's end: everything, by one who keeps none; else now and then, where they have grown, all but what the next days may replay. */
const exchangeOf = (terms: DayTerms, stored: number, draws: Draws): Drawn<{ readonly tokens: number; readonly specialPrizes: number } | undefined> => {
  if (!keepsSavings(terms.playing.stance)) return [stored > 0 ? exchangedOf(terms, stored) : undefined, draws]
  const [exchanges, afterExchanging] = chance(draws, EXCHANGING)
  if (!exchanges || stored < EXCHANGE_FLOORS[terms.table.gameKind]) return [undefined, afterExchanging]
  const [kept, afterKept] = wholeBetween(afterExchanging, 0, terms.corner.replayCap)
  return [exchangedOf(terms, stored - kept), afterKept]
}

/** The day's result in yen: the tokens it ended with beyond what it drew from savings, at the day's rate, less the cash it spent. */
const resultOf = (funds: Funds, rate: Decimal): number => numberOf(multiply(whole(funds.hand - funds.replayed), rate)) - funds.cash

/**
 * A day of a sample book played: at one parlor, its game's newest
 * machines, for the hours its stance plays — from ten until somewhere
 * between six and nine, a weekday evening or a weekend afternoon — one
 * machine after another; the tokens left at the end put into savings, and
 * those now and then exchanged for prizes, or that day, by one who keeps
 * no savings. Nothing, where no machine of its game is out yet. Every entry is composed as the app composes one, so the
 * book is no different from one a person kept.
 */
export const dayOf = (
  playing: Playing,
  savings: Savings,
  date: IsoDate,
  draws: Draws,
): Result<
  {
    readonly day: DayPlayed | undefined
    readonly savings: Savings
    readonly draws: Draws
  },
  DayProblem
> => {
  const table = tableOn(playing, date)
  const [parlor, afterParlor] = weighted(draws, playing.parlors, (choice) => choice.pull)
  if (table === undefined || parlor === undefined) return Ok({ day: undefined, savings, draws: afterParlor })
  const corner = parlor.corners[table.gameKind]
  const account = savingsAccount(corner.pool.kind, parlor.parlor.name, corner.pool.tier)
  const [hours, afterHours] = hoursFor(playing.stance, date, afterParlor)
  const [givingUpYen, afterGivingUp] = givingUpYenFor(playing.stance, date, afterHours)
  const terms: DayTerms = {
    playing,
    date,
    table,
    parlor,
    corner,
    closing: hours.closing,
    givingUpAfter: (givingUpYen / 1000) * corner.terms.rental.tokens,
  }
  const funds: Funds = {
    hand: 0,
    stored: savings.get(account) ?? 0,
    replayLeft: keepsSavings(playing.stance) ? corner.replayCap : 0,
    cash: 0,
    rented: 0,
    replayed: 0,
  }
  const [gone, afterSittings] = sittingsOf(
    terms,
    {
      clock: hours.opening,
      breaksLeft: hours.breaks,
      seenThroughInARow: 0,
      funds,
      left: [],
      tallies: [],
      theoreticalValue: 0,
    },
    afterGivingUp,
  )
  const stored = gone.funds.stored + gone.funds.hand
  const [exchange, afterExchange] = exchangeOf(terms, stored, afterSittings)
  const tallies = collect(gone.tallies.map((tally) => composeTokenTallyEntry(tally, playing.prices)))
  if (!tallies.ok) return Err({ type: "tally", error: tallies.error })
  const exchanged =
    exchange === undefined
      ? Ok(undefined)
      : prizeExchangeEntry(
          {
            parlor: parlor.parlor,
            pool: corner.pool,
            date,
            tokens: whole(exchange.tokens),
            specialPrizes: whole(exchange.specialPrizes),
          },
          playing.prices,
          playing.playIdOn(date, gone.tallies.length),
        )
  if (!exchanged.ok) return Err({ type: "exchange", problem: exchanged.error })
  return Ok({
    day:
      gone.tallies.length === 0
        ? undefined
        : {
            date,
            parlor: parlor.parlor.name,
            machines: gone.tallies.map((tally) => tally.machine),
            result: resultOf(gone.funds, cornerRateOn(corner, date)),
            theoreticalValue: gone.theoreticalValue,
            tallies: gone.tallies.length,
            entries: [...tallies.value, ...(exchanged.value === undefined ? [] : [exchanged.value])],
          },
    savings: new Map([...savings, [account, stored - (exchange?.tokens ?? 0)]]),
    draws: afterExchange,
  })
}
