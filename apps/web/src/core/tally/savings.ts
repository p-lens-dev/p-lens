import { decimal, isNegative, isZero, multiply, parseDecimal, quotient, toPlainString, type Decimal } from "../decimal/decimal"
import { samePool, type SavingsPool } from "../parlor/parlor"
import { poolOf, type PlayTerms } from "../parlor/terms"
import type { PlayGameKind } from "../play/play"
import { RATE_PLACES } from "../valuation/valuation"
import type { TallySavings, YenTally } from "./tally"

/** The terms savings are weighed by, as a form says them: so many tokens for ¥1,000, so many for ¥100. */
export interface SavingsTermsTyped {
  readonly rentedPerThousand: number
  readonly exchangedPerHundred: number
}

/** The terms as a tally keeps them: what a token rented for, to six places, and the tokens ¥100 took, as typed; none where either says no rate. */
export const savingsTermsOf = (typed: SavingsTermsTyped): Pick<TallySavings, "tokenRental" | "tokenExchange"> | undefined => {
  const exchange = parseDecimal(String(typed.exchangedPerHundred))
  return !Number.isInteger(typed.rentedPerThousand) || typed.rentedPerThousand <= 0 || !exchange.ok || isZero(exchange.value) || isNegative(exchange.value)
    ? undefined
    : { tokenRental: quotient(decimal(1000n, 0), decimal(BigInt(typed.rentedPerThousand), 0), RATE_PLACES), tokenExchange: exchange.value }
}

/** Whether terms a tally keeps say a rate: a token rents for something, and ¥100 takes some tokens. */
export const savingsTermsRead = (terms: Pick<TallySavings, "tokenRental" | "tokenExchange">): boolean =>
  !isZero(terms.tokenRental) && !isNegative(terms.tokenRental) && !isZero(terms.tokenExchange) && !isNegative(terms.tokenExchange)

/** The terms a tally keeps as a play's are, in whole tokens: the exchange as so many for a power of ten of ¥100, so that 27.5 is 275 for ¥1,000. */
const playTermsOf = (terms: Pick<TallySavings, "tokenRental" | "tokenExchange">): PlayTerms => ({
  rental: { yen: 1000, tokens: Math.round(1000 / Number(toPlainString(terms.tokenRental))) },
  exchange: { yen: 100 * 10 ** terms.tokenExchange.places, tokens: Number(terms.tokenExchange.mantissa) },
  replay: { paidOut: 1, deducted: 1 },
})

/** The parlor's savings terms a tally keeps draw on and pay into: the pool a play on them would. */
export const savingsPoolOf = (gameKind: PlayGameKind, terms: Pick<TallySavings, "tokenRental" | "tokenExchange">): SavingsPool => poolOf(gameKind, playTermsOf(terms))

/** What a token is worth in yen on the terms a tally keeps, to six places: ¥100 over the tokens it takes. */
export const savingsRateOf = (terms: Pick<TallySavings, "tokenExchange">): Decimal => quotient(decimal(100n, 0), terms.tokenExchange, RATE_PLACES)

/** A tally in yen as it will be once the pool its savings move at its parlor is opened there, as recording it opens it first: its parlor keeping that pool, where it did not yet. */
export const withSavingsPoolKept = (tally: YenTally): YenTally => {
  const pool = tally.savings?.pool
  const parlor = tally.parlor
  return pool === undefined || parlor === undefined || parlor.pools.some((kept) => samePool(kept, pool)) ? tally : { ...tally, parlor: { ...parlor, pools: [...parlor.pools, pool] } }
}

/** What so many tokens of savings come to in yen on the terms a tally keeps. */
export const savingsYenOf = (tokens: Decimal, terms: Pick<TallySavings, "tokenExchange">): Decimal => multiply(tokens, savingsRateOf(terms))
