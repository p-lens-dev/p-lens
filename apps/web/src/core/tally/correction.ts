import type { IsoDate } from "../calendar/calendar"
import { ZERO, isZero, type Decimal } from "../decimal/decimal"
import type { Parlor } from "../parlor/parlor"
import type { PlayGameKind, PlayId } from "../play/play"
import { savingsPoolOf } from "./savings"
import type { TallySavings, TallyTold, YenTally } from "./tally"

/** What a correction says otherwise of a tally: whatever it leaves out stays as the book has it. */
export interface TallyChanges {
  readonly date?: IsoDate
  readonly machine?: { readonly name: string; readonly gameKind: PlayGameKind }
  readonly parlor?: Parlor
  readonly cabinetNumber?: string
  readonly outlay?: Decimal
  readonly takings?: Decimal
  /** How long it was played (稼働時間), in hours, as `TallyTold` keeps it. */
  readonly hours?: Decimal
  readonly savings?: SavingsChanges
  readonly userMemo?: string
}

/** What a correction says otherwise of the savings a tally moved: the terms they were weighed by, said each time, and the tokens each way that are other than the book has them. */
export interface SavingsChanges {
  readonly drawn?: Decimal
  readonly deposited?: Decimal
  readonly redeemed?: Decimal
  readonly tokenRental: Decimal
  readonly tokenExchange: Decimal
}

/** A posted tally set right by the program that posted it: which, what of it, and an id of its own, so that it is made once. */
export interface TallyCorrection {
  readonly id: string
  readonly playId: PlayId
  readonly changes: TallyChanges
}

/**
 * Whether a tally holds what a correction, which knows only its two sides,
 * cannot set right beside them: tokens handed between players, or savings
 * the book does not keep, either way; and savings it moved, where the
 * correction says another day, game or parlor, whose rates and pools they
 * would have to go to.
 */
const beyond = (tally: YenTally, { date, machine, parlor }: TallyChanges): boolean =>
  tally.handed !== undefined ||
  tally.settlement?.type === "off-book-savings" ||
  tally.settlement?.type === "off-book-exchanged" ||
  (tally.savings !== undefined && (date !== undefined || parlor !== undefined || (machine !== undefined && machine.gameKind !== tally.gameKind)))

/** What was told of a play, once its tally is corrected: its hours as the correction says them, where it does; what it was inferred to be worth goes with the machine, the two sides and the hours it was weighed from, and its jackpots with the game they were counted on. */
const toldAfter = (tally: YenTally, { machine, outlay, takings, hours }: TallyChanges): TallyTold | undefined => {
  if (tally.told === undefined && hours === undefined) return undefined
  const told: TallyTold = {
    hours: hours ?? tally.told?.hours,
    netJackpots: machine === undefined || machine.gameKind === tally.gameKind ? tally.told?.netJackpots : undefined,
    inferred: machine === undefined && outlay === undefined && takings === undefined && hours === undefined ? tally.told?.inferred : undefined,
  }
  return told.hours === undefined && told.inferred === undefined ? undefined : told
}

/** The savings a tally moves once corrected: those the correction says put over those the book has, on the terms it says, of the pool they name at the parlor the tally is at then; none where they move nothing any way. */
const savingsAfter = (tally: YenTally, said: SavingsChanges | undefined, parlor: Parlor | undefined, gameKind: PlayGameKind): TallySavings | undefined => {
  if (said === undefined) return tally.savings
  const drawn = said.drawn ?? tally.savings?.drawn ?? ZERO
  const deposited = said.deposited ?? tally.savings?.deposited ?? ZERO
  const redeemed = said.redeemed ?? tally.savings?.redeemed ?? ZERO
  if (isZero(drawn) && isZero(deposited) && isZero(redeemed)) return undefined
  const terms = { tokenRental: said.tokenRental, tokenExchange: said.tokenExchange }
  return { drawn, deposited, redeemed, ...terms, pool: parlor === undefined ? undefined : savingsPoolOf(gameKind, terms) }
}

/** A tally as a correction leaves it: what it says put in place, and everything else — a person's own hand since included — as it was. None where the tally holds what a correction cannot set right. */
export const corrected = (tally: YenTally, changes: TallyChanges): YenTally | undefined => {
  if (beyond(tally, changes)) return undefined
  const { machine, hours: _hours, savings: said, ...rest } = changes
  const parlor = changes.parlor ?? tally.parlor
  const gameKind = machine?.gameKind ?? tally.gameKind
  const savings = savingsAfter(tally, said, parlor, gameKind)
  const { savings: _was, ...kept } = tally
  return { ...kept, ...rest, ...(machine === undefined ? {} : { machine: machine.name, gameKind }), told: toldAfter(tally, changes), ...(savings === undefined ? {} : { savings }) }
}
