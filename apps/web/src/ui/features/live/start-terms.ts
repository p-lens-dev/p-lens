import { rentalOfCorner, type ReportedRate } from "../../../core/parlor/reported-rates"
import { compare, decimal, parseDecimal, type Decimal } from "../../../core/decimal/decimal"
import { exchangeLessFee, exchangeOfStated, statedExchangeOf, type PlayTerms } from "../../../core/parlor/terms"
import type { LastTerms, ReportMoved } from "../../../core/parlor/last-terms"
import type { PlayGameKind } from "../../../core/play/play"
import { Err, Ok, type Result } from "../../../core/result/result"
import { tidyTyped } from "../../../core/text/tidy"

/**
 * The sum a corner's rental is stated for. A board says it as tokens for
 * ¥1,000 — 250玉, 46枚 — so only the tokens are typed: with a field for the
 * sum too, 250 and 280 went into it and the rate came out a quarter of what
 * it was. The exchange is stated as each game states it (`exchangeOfStated`).
 */
const TERMS_YEN = 1000

/**
 * A corner's terms as typed for one game, each still text: the tokens ¥1,000
 * rents, the exchange as the game states it, for ¥100 — 28玉, 5.1枚 —
 * and a replay's two counts —
 * what it pays out and what it takes off the savings. Few corners take a fee
 * on a replay, and with none the two counts are the same.
 */
export interface TermsForm {
  readonly rentalTokens: string
  readonly exchange: string
  readonly replayPaidOut: string
  readonly replayDeducted: string
}

export type TermsField = keyof TermsForm

/** The form as it opens, from what a corner of the game usually has: the rates and the tokens a replay is stated for, typed over where the corner differs, the replay taking what it pays out. */
export const termsAsOpened = (usual: { readonly rentalTokens: string; readonly exchange: string; readonly replayTokens: string }): TermsForm => ({
  rentalTokens: usual.rentalTokens,
  exchange: usual.exchange,
  replayPaidOut: usual.replayTokens,
  replayDeducted: usual.replayTokens,
})

/** A rental's tokens as a board says them, for ¥1,000. */
const forTermsYen = (stated: { readonly yen: number; readonly tokens: number }): string => String((stated.tokens * TERMS_YEN) / stated.yen)

/** Terms as the form that states them for a game: what a play is on, set out to be typed over. */
export const termsFormOf = (terms: PlayTerms, gameKind: PlayGameKind): TermsForm => ({
  rentalTokens: forTermsYen(terms.rental),
  exchange: statedExchangeOf(gameKind, terms.exchange),
  replayPaidOut: String(terms.replay.paidOut),
  replayDeducted: String(terms.replay.deducted),
})

/**
 * The form with a corner of a parlor put over what it held: the rental
 * reported, or the one the corner's rate names where none was; the
 * exchange as the game states it and the replay's counts, each only where
 * one was reported — an exchange is never guessed at.
 */
export const withCorner = (form: TermsForm, rate: ReportedRate | undefined, gameKind: PlayGameKind, tier: string): TermsForm => ({
  rentalTokens: String(rentalOfCorner(rate, gameKind, tier)),
  exchange: rate?.exchange === undefined ? form.exchange : statedExchangeOf(gameKind, rate.exchange),
  replayPaidOut: rate?.replay === undefined ? form.replayPaidOut : String(rate.replay.paidOut),
  replayDeducted: rate?.replay === undefined ? form.replayDeducted : String(rate.replay.deducted),
})

/** The form with the terms a game was last on at a parlor put over what it held: a replay's counts only where they are known. */
export const withLastTerms = (form: TermsForm, last: LastTerms): TermsForm => ({
  rentalTokens: String(last.terms.rentedPerThousand),
  exchange: String(last.terms.exchangedPerHundred),
  replayPaidOut: last.replay === undefined ? form.replayPaidOut : String(last.replay.paidOut),
  replayDeducted: last.replay === undefined ? form.replayDeducted : String(last.replay.deducted),
})

/** The form with what players report otherwise than when it was last used put in, the rest as it was. */
export const withReportMoved = (form: TermsForm, moved: ReportMoved): TermsForm => ({
  ...form,
  rentalTokens: moved.rentedPerThousand === undefined ? form.rentalTokens : String(moved.rentedPerThousand.to),
  exchange: moved.exchangedPerHundred === undefined ? form.exchange : String(moved.exchangedPerHundred.to),
})

/** Whether the counts typed say a replay takes a fee: it does unless it takes exactly what it pays out. */
export const replayFeeOf = (form: TermsForm): "none" | "charged" => (tidyTyped(form.replayPaidOut) !== "" && tidyTyped(form.replayPaidOut) === tidyTyped(form.replayDeducted) ? "none" : "charged")

const COUNT = /^\d+$/

/** A whole number above zero, commas allowed, or nothing. */
const countOf = (text: string): number | undefined => {
  const plain = tidyTyped(text).replaceAll(",", "")
  return COUNT.test(plain) && Number(plain) > 0 ? Number(plain) : undefined
}

/** The terms the form states for a game, or every field that does not read: a count not a whole number above zero, an exchange not one as the game states it. */
export const readTerms = (form: TermsForm, gameKind: PlayGameKind): Result<PlayTerms, readonly TermsField[]> => {
  const [rentalTokens, paidOut, deducted] = [form.rentalTokens, form.replayPaidOut, form.replayDeducted].map(countOf)
  const exchange = exchangeOfStated(gameKind, tidyTyped(form.exchange).replaceAll(",", ""))
  if (rentalTokens === undefined || exchange === undefined || paidOut === undefined || deducted === undefined) {
    const unread: readonly (TermsField | false)[] = [rentalTokens === undefined && "rentalTokens", exchange === undefined && "exchange", paidOut === undefined && "replayPaidOut", deducted === undefined && "replayDeducted"]
    return Err(unread.filter((field) => field !== false))
  }
  return Ok({ rental: { yen: TERMS_YEN, tokens: rentalTokens }, exchange, replay: { paidOut, deducted } })
}

/**
 * Whether the terms typed say a replay pays out more than it takes from
 * the pool: a parlor never gives tokens away, so the two are most likely
 * the wrong way round. It is cautioned about and stops nothing.
 */
export const replayPaysMoreThanItTakes = (form: TermsForm): boolean => {
  const [paidOut, deducted] = [countOf(form.replayPaidOut), countOf(form.replayDeducted)]
  return paidOut !== undefined && deducted !== undefined && paidOut > deducted
}

/** The exchange fee calculator as typed: the exchange a board states, and the fee its broker takes, in percent. */
export interface FeeForm {
  readonly exchange: string
  readonly fee: string
}

export type FeeField = keyof FeeForm

/** The fee the calculator opens on, in percent: what Osaka's brokers take from December 2026. */
export const USUAL_EXCHANGE_FEE = "2"

const FEE_TYPED = /^\d+(\.\d{1,2})?$/

const HUNDRED = decimal(100n, 0)

/** A fee as typed, in percent: to two places at most, and below 100. */
const feeOf = (text: string): Decimal | undefined => {
  const typed = tidyTyped(text)
  const parsed = FEE_TYPED.test(typed) ? parseDecimal(typed) : undefined
  return parsed?.ok === true && compare(parsed.value, HUNDRED) < 0 ? parsed.value : undefined
}

/** The exchange the fee calculator comes to, as the game states one, for the terms; or the fields that do not read: an exchange not one as the game states it, a fee not one to two places below 100. */
export const exchangeLessFeeTyped = (form: FeeForm, gameKind: PlayGameKind): Result<string, readonly FeeField[]> => {
  const exchange = exchangeOfStated(gameKind, tidyTyped(form.exchange).replaceAll(",", ""))
  const fee = feeOf(form.fee)
  const less = exchange === undefined || fee === undefined ? undefined : exchangeLessFee(exchange, fee)
  if (less !== undefined) return Ok(statedExchangeOf(gameKind, less))
  const unread: readonly (FeeField | false)[] = [exchange === undefined && "exchange", fee === undefined && "fee"]
  return Err(unread.filter((field) => field !== false))
}
