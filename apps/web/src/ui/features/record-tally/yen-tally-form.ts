import { parseIsoDate, type IsoDate } from "../../../core/calendar/calendar"
import { ZERO, add, decimal, isNegative, isZero, multiply, parseDecimal, quotient, rounded, subtract, toPlainString, type Decimal } from "../../../core/decimal/decimal"
import type { InferenceTerms, KeptInferenceTerms } from "../../../core/book/settings"
import type { LastTermsByGame, ReportMoved } from "../../../core/parlor/last-terms"
import { identityKey, type Parlor } from "../../../core/parlor/parlor"
import { rentalOfCorner, reportedRateAt, REPORTED_TIER, type ReportedRate, type ReportedRates } from "../../../core/parlor/reported-rates"
import type { SharedParlorId } from "../../../core/parlor/shared"
import { statedExchangeOf } from "../../../core/parlor/terms"
import * as Pachinko from "../../../core/pachinko"
import * as Pachislot from "../../../core/pachislot"
import type { UninferredTally } from "../../../core/tally/inferred"
import type { InferredWorth, Settlement, TallySavings, YenTally } from "../../../core/tally/tally"
import { savingsPoolOf, savingsTermsOf, savingsTermsRead, savingsYenOf } from "../../../core/tally/savings"
import type { PlayGameKind, PlayId } from "../../../core/play/play"
import { Err, Ok, type Result } from "../../../core/result/result"
import { tidyTyped } from "../../../core/text/tidy"
import { RATE_PLACES } from "../../../core/valuation/valuation"
import { readOptionalYen, type FieldProblem } from "./form"
import { USER_MEMO_MOST, userMemoLength, userMemoOf } from "../../../core/tally/user-memo"
import { userTagsOf } from "../../../core/tally/user-tags"

/** A tally typed in by its totals in yen — what went in and what came back: every field text, nothing yet read. */
export interface YenTallyForm {
  readonly date: string
  /** The chosen parlor's identity key; empty when no parlor is named. */
  readonly parlorKey: string
  readonly gameKind: PlayGameKind
  readonly machine: string
  readonly cabinetNumber: string
  readonly outlay: string
  readonly takings: string
  readonly theoreticalValue: string
  /** How long the play lasted, in hours to the hundredth, as the hours and minutes chosen come to; empty when it is not said. */
  readonly hours: string
  readonly jackpots: string
  /** What a pachinko play is weighed on, as typed: so many balls for ¥1,000, so many for ¥100. */
  readonly weighingTerms: WeighingTermsForm
  /** What a pachislot play's data counter showed at the finish: the day's games, and each bonus by the id the counter shows it as. Its setting level is read from them. */
  readonly counterGames: string
  readonly counterBonuses: Readonly<Record<string, string>>
  /** What a pachislot play's medals were rented and exchanged at, as typed: so many for ¥1,000, so many for ¥100. */
  readonly medalTerms: MedalTermsForm
  /** An AT machine's history as typed: the games since the last AT when sat down at, whether the settings had been changed before then, each AT won and the games since the last at the finish. Its setting level is read from them. */
  readonly atHistory: AtHistoryForm
  /** The words the tally is tagged with, in the order they were put on. */
  readonly userTags: readonly string[]
  /** The note the tally is written down with, as typed. */
  readonly userMemo: string
  /** How a recorded tally's two sides were settled, carried as it was through setting it right: no field asks it, and one that says none is read as cash and prizes (`settlementTyped`). */
  readonly settlement: Settlement | undefined
  /** What a recorded tally of a play at no parlor said was handed between players, in yen, carried as it was through setting it right: no field asks it. */
  readonly handed?: Decimal
  /** The savings drawn on, in tokens, as typed: undefined while it is said to be none (なし), so that its field is not there. */
  readonly savingsDrawn: string | undefined
  /**
   * How far the savings rose, or with a minus fell, beside what came back,
   * in tokens, as typed: undefined while it is said to be none (なし). A
   * rise is savings put in; a fall is savings redeemed for prizes taken
   * home with the rest, which the takings hold already.
   */
  readonly savingsChange: string | undefined
}

/** An empty form, on a day, its terms of each game those the book keeps, else the usual ones. */
export const emptyYenTallyForm = (date: string, kept: KeptInferenceTerms): YenTallyForm => ({
  date,
  parlorKey: "",
  gameKind: "pachinko",
  machine: "",
  cabinetNumber: "",
  outlay: "",
  takings: "",
  theoreticalValue: "",
  hours: "",
  jackpots: "",
  weighingTerms: weighingTermsFormOf(kept.pachinko ?? Pachinko.TERMS_BY_DEFAULT),
  counterGames: "",
  counterBonuses: {},
  medalTerms: medalTermsFormOf(kept.pachislot ?? Pachislot.MEDAL_TERMS_BY_DEFAULT),
  atHistory: EMPTY_AT_HISTORY,
  userTags: [],
  userMemo: "",
  settlement: undefined,
  savingsDrawn: undefined,
  savingsChange: undefined,
})

/** The whole hours a play may be said to have lasted — up to a day and a night, some parlors being open the clock round at the turn of the year — and the minutes beside them, five at a time. */
export const HOUR_CHOICES: readonly number[] = Array.from({ length: 25 }, (_, hours) => hours)

const MINUTE_STEP = 5

export const MINUTE_CHOICES: readonly number[] = Array.from({ length: 60 / MINUTE_STEP }, (_, step) => step * MINUTE_STEP)

/** The minutes the hours a form holds come to, to the five minutes they are chosen by; none where no hours are said. */
export const minutesToldIn = (form: Pick<YenTallyForm, "hours">): number | undefined => {
  const hours = Number(form.hours)
  return form.hours === "" || !Number.isFinite(hours) ? undefined : Math.round((hours * 60) / MINUTE_STEP) * MINUTE_STEP
}

/** So many minutes as the hours a form holds, to the hundredth of an hour; no time at all is hours not said. */
export const hoursOfMinutes = (minutes: number): string => (minutes <= 0 ? "" : String(Math.round((minutes / 60) * 100) / 100))

type Read<T> = Result<T, FieldProblem>

/** An outlay must be given: a tally that cost nothing is typed as 0, not left out. */
const readOutlay = (text: string): Read<Decimal> => {
  if (tidyTyped(text) === "") return Err({ field: "outlay", reason: "required" })
  const parsed = parseDecimal(tidyTyped(text))
  return parsed.ok ? parsed : Err({ field: "outlay", reason: "not-a-number" })
}

/** Takings left empty are none: nothing came back. */
const readTakings = (text: string): Read<Decimal> => {
  if (tidyTyped(text) === "") return Ok(ZERO)
  const parsed = parseDecimal(tidyTyped(text))
  return parsed.ok ? parsed : Err({ field: "takings", reason: "not-a-number" })
}

/** Savings typed are whole tokens; one said to be none, or left empty, is none. */
const readSavingsCount = (text: string | undefined, field: "savings-drawn" | "savings-deposited"): Read<Decimal> => {
  const plain = tidyTyped(text ?? "").replaceAll(",", "")
  if (plain === "") return Ok(ZERO)
  return WHOLE.test(plain) ? Ok(decimal(BigInt(plain), 0)) : Err({ field, reason: "not-a-number" })
}

const SIGNED_WHOLE = /^-?\d+$/

/** How far the savings rose or fell, as typed: whole tokens, a rise put in and a fall redeemed; one said to be none, left empty, or a sign alone not yet followed by its count, is none each way. */
const readSavingsChange = (text: string | undefined): Read<{ readonly deposited: Decimal; readonly redeemed: Decimal }> => {
  const plain = tidyTyped(text ?? "").replaceAll(",", "")
  if (plain === "" || plain === "-") return Ok({ deposited: ZERO, redeemed: ZERO })
  if (!SIGNED_WHOLE.test(plain)) return Err({ field: "savings-deposited", reason: "not-a-number" })
  const tokens = BigInt(plain)
  return Ok(tokens < 0n ? { deposited: ZERO, redeemed: decimal(-tokens, 0) } : { deposited: decimal(tokens, 0), redeemed: ZERO })
}

/** The parts of a form the savings typed beside its two sides are read from. */
type SavingsTyped = Pick<YenTallyForm, "gameKind" | "weighingTerms" | "medalTerms" | "savingsDrawn" | "savingsChange">

/**
 * The savings typed, as a tally keeps them: none where neither way says
 * any, weighed on the terms the form says for its game — terms that do not
 * read say no rate, which the core refuses — of the pool those terms name
 * at a parlor, and none at no parlor.
 */
const readSavings = (form: SavingsTyped, parlor: Parlor | undefined): Read<TallySavings | undefined> => {
  const drawn = readSavingsCount(form.savingsDrawn, "savings-drawn")
  if (!drawn.ok) return drawn
  const change = readSavingsChange(form.savingsChange)
  if (!change.ok) return change
  if (isZero(drawn.value) && isZero(change.value.deposited) && isZero(change.value.redeemed)) return Ok(undefined)
  const typed = termsTypedOf(form)
  const terms = (typed === undefined ? undefined : savingsTermsOf(typed)) ?? { tokenRental: ZERO, tokenExchange: ZERO }
  return Ok({ drawn: drawn.value, ...change.value, ...terms, pool: parlor === undefined || !savingsTermsRead(terms) ? undefined : savingsPoolOf(form.gameKind, terms) })
}

/** What the savings typed come to in yen, each way, at the exchange the form's terms say: none while any way or the terms do not read, and nothing each way where none is typed. */
export const savingsYenTyped = (form: SavingsTyped): { readonly drawn: Decimal; readonly deposited: Decimal; readonly redeemed: Decimal } | undefined => {
  const savings = readSavings(form, undefined)
  if (!savings.ok) return undefined
  if (savings.value === undefined) return { drawn: ZERO, deposited: ZERO, redeemed: ZERO }
  const found = savings.value
  return savingsTermsRead(found) ? { drawn: savingsYenOf(found.drawn, found), deposited: savingsYenOf(found.deposited, found), redeemed: savingsYenOf(found.redeemed, found) } : undefined
}

/** Whether any savings are typed any way, whatever they come to: what moves a parlor's savings where one is named. */
export const savingsTypedAny = (form: SavingsTyped): boolean => {
  const savings = readSavings(form, undefined)
  return savings.ok && savings.value !== undefined
}

/** What a tally typed comes to in yen, part by part, in the order they are typed: what went in, the savings drawn on, what came back, and the savings put in or redeemed. */
export interface YenSides {
  readonly outlay: Decimal
  readonly drawn: Decimal
  readonly takings: Decimal
  readonly deposited: Decimal
  readonly redeemed: Decimal
}

/** The parts typed, in yen, the savings at the exchange the form's terms say: none while anything of them does not read, or while no outlay is said. */
export const yenSidesOf = (form: Pick<YenTallyForm, "outlay" | "takings"> & SavingsTyped): YenSides | undefined => {
  const outlay = readOutlay(form.outlay)
  const takings = readTakings(form.takings)
  const savings = savingsYenTyped(form)
  return outlay.ok && takings.ok && savings !== undefined ? { outlay: outlay.value, drawn: savings.drawn, takings: takings.value, deposited: savings.deposited, redeemed: savings.redeemed } : undefined
}

const isPositive = (value: Decimal): boolean => !isNegative(value) && !isZero(value)

/**
 * What a day's other tallies left in savings that the tally typed has not
 * taken back, as a person typing one machine after another, tokens carried
 * on between them, is told it: none where they left none, or the tally
 * typed takes it all back, or more. `left` is what they left: at a parlor
 * in tokens, at none in yen, savings the book does not keep, counted back
 * to tokens at the exchange the form's terms say — and none while those do
 * not read.
 */
export const savingsLeftOver = (form: SavingsTyped, left: Decimal, atParlor: boolean): Decimal | undefined => {
  const savings = readSavings(form, undefined)
  if (!savings.ok || !isPositive(left)) return undefined
  const moved = savings.value === undefined ? ZERO : subtract(subtract(savings.value.deposited, savings.value.redeemed), savings.value.drawn)
  if (atParlor) return isPositive(add(left, moved)) ? left : undefined
  const typed = termsTypedOf(form)
  const terms = typed === undefined ? undefined : savingsTermsOf(typed)
  if (terms === undefined || !savingsTermsRead(terms) || !isPositive(add(left, savingsYenOf(moved, terms)))) return undefined
  return rounded(quotient(multiply(left, terms.tokenExchange), decimal(100n, 0), RATE_PLACES), 0)
}

/** Whether a tally typed says something came back of nothing — no cash put in, no savings drawn on or redeemed, and takings all the same — as tokens carried in from the machine before would, typed nowhere. */
export const cameOfNothing = (form: Pick<YenTallyForm, "outlay" | "takings"> & SavingsTyped): boolean =>
  ((sides) => sides !== undefined && isZero(sides.outlay) && isZero(sides.drawn) && isZero(sides.redeemed) && isPositive(sides.takings))(yenSidesOf(form))

/** What came back of a tally typed, in yen: the takings, with the savings put in added and those redeemed, which the takings hold already, taken off. */
export const returnedOf = (sides: YenSides): Decimal => subtract(add(sides.takings, sides.deposited), sides.redeemed)

/**
 * What the two sides typed come to with the savings beside them, what came
 * back (`returnedOf`) less the outlay and the savings drawn on:
 * the result a person reads beside them and never types, as the book will
 * count it. None while anything of it does not read, or while no outlay is
 * said.
 */
export const resultOfYenTally = (form: Pick<YenTallyForm, "outlay" | "takings"> & SavingsTyped): Decimal | undefined =>
  ((sides) => (sides === undefined ? undefined : subtract(returnedOf(sides), add(sides.outlay, sides.drawn))))(yenSidesOf(form))

/** No parlor named is a choice; a parlor named that the book does not keep is not. */
const readParlor = (key: string, parlors: readonly Parlor[]): Read<Parlor | undefined> => {
  if (key === "") return Ok(undefined)
  const parlor = parlors.find((candidate) => identityKey(candidate.identity) === key)
  return parlor === undefined ? Err({ field: "parlor", reason: "required" }) : Ok(parlor)
}

const WHOLE = /^\d+$/

/** A count left empty was not looked at, which is not the same as none. */
const readOptionalCount = (text: string, field: "jackpots"): Read<number | undefined> => {
  const plain = tidyTyped(text).replaceAll(",", "")
  if (plain === "") return Ok(undefined)
  return WHOLE.test(plain) ? Ok(Number(plain)) : Err({ field, reason: "not-a-number" })
}

/** What was told of the play beside its two sides: nothing unless its hours are said, its jackpots being told of a play whose hours are known. */
const readTold = (form: YenTallyForm): Read<UninferredTally["told"]> => {
  const hours = parseDecimal(form.hours)
  const jackpots = readOptionalCount(form.jackpots, "jackpots")
  if (!jackpots.ok) return jackpots
  return Ok(form.hours === "" || !hours.ok ? undefined : { hours: hours.value, netJackpots: jackpots.value })
}

const problemOf = (read: Read<unknown>): readonly FieldProblem[] => (read.ok ? [] : [read.error])

/**
 * How a tally typed by hand was settled: as its recorded tally said, and
 * otherwise in cash and prizes, the form asking for the cash put in and
 * the special prizes taken home. Both sides are then written as they are,
 * so a tally's cash and prizes are counted whole, not only what lies
 * between them; a tally recorded with that alone is written so once set
 * right.
 */
const settlementTyped = (form: Pick<YenTallyForm, "settlement">): Settlement => form.settlement ?? { type: "cash-and-prizes" }

/**
 * The form read into a tally in yen, or every field that could not be
 * read. Whether the tally can be written is the core's to say afterwards.
 * The tally's id is asked for once its date is read: a tally added by hand
 * is named for the day its play was played. What the play was inferred to
 * be worth no field holds, and the tally read says nothing of it.
 */
export const readYenTallyForm = (form: YenTallyForm, parlors: readonly Parlor[], idOn: (date: IsoDate) => PlayId): Result<UninferredTally, readonly FieldProblem[]> => {
  const date = parseIsoDate(form.date)
  const dateRead: Read<IsoDate> = date.ok ? date : Err({ field: "date", reason: "not-a-date" })
  const parlor = readParlor(form.parlorKey, parlors)
  const outlay = readOutlay(form.outlay)
  const takings = readTakings(form.takings)
  const theoreticalValue = readOptionalYen(form.theoreticalValue, "theoretical-value")
  const told = readTold(form)
  const userMemo: Read<string> = userMemoLength(form.userMemo) <= USER_MEMO_MOST ? Ok(userMemoOf(form.userMemo)) : Err({ field: "user-memo", reason: "too-long" })
  const savings = readSavings(form, parlor.ok ? parlor.value : undefined)
  if (!dateRead.ok || !parlor.ok || !outlay.ok || !takings.ok || !theoreticalValue.ok || !told.ok || !userMemo.ok || !savings.ok) return Err([dateRead, parlor, outlay, takings, theoreticalValue, told, userMemo, savings].flatMap(problemOf))
  return Ok({
    id: idOn(dateRead.value),
    date: dateRead.value,
    parlor: parlor.value,
    gameKind: form.gameKind,
    machine: form.machine,
    cabinetNumber: form.cabinetNumber.trim() === "" ? undefined : form.cabinetNumber,
    outlay: outlay.value,
    takings: takings.value,
    settlement: settlementTyped(form),
    theoreticalValue: theoreticalValue.value,
    told: told.value,
    ...(form.handed === undefined ? {} : { handed: form.handed }),
    ...((tags) => (tags.length === 0 ? {} : { userTags: tags }))(userTagsOf(form.userTags)),
    ...(userMemo.value === "" ? {} : { userMemo: userMemo.value }),
    ...(savings.value === undefined ? {} : { savings: savings.value }),
  })
}

/** What was told of a play, as the figures it is weighed from; none for a play whose hours are not said. */
export const toldFiguresOf = (tally: UninferredTally): Pachinko.Told | undefined =>
  tally.told?.hours === undefined
    ? undefined
    : { hours: Number(toPlainString(tally.told.hours)), outlay: Number(toPlainString(tally.outlay)), takings: Number(toPlainString(tally.takings)), jackpots: tally.told.netJackpots }

/** A pachinko play's terms as the form holds them. */
interface WeighingTermsForm {
  readonly rentedPerThousand: string
  readonly exchangedPerHundred: string
}

/** The terms as the form opens on them, the exchange as players say it: 28, 27.5. */
export const weighingTermsFormOf = (terms: Pachinko.WeighingTerms): WeighingTermsForm => ({ rentedPerThousand: String(terms.rentedPerThousand), exchangedPerHundred: String(terms.exchangedPerHundred) })

const TO_RATE_PLACES = new RegExp(`^\\d+(\\.\\d{1,${String(RATE_PLACES)}})?$`)

/** A pachinko play's terms as typed, where both read: a whole number of balls rented, and a number exchanged to six places at most — 28.57143 where a broker's fee leaves no shorter — each more than none. */
export const readWeighingTerms = (form: WeighingTermsForm): Pachinko.WeighingTerms | undefined => {
  const rented = tidyTyped(form.rentedPerThousand).replaceAll(",", "")
  const exchanged = tidyTyped(form.exchangedPerHundred)
  return WHOLE_COUNT.test(rented) && Number(rented) > 0 && TO_RATE_PLACES.test(exchanged) && Number(exchanged) > 0 ? { rentedPerThousand: Number(rented), exchangedPerHundred: Number(exchanged) } : undefined
}

/** A game's terms as the form holds them, with the parlor's 4-yen or 20-yen corner put over them where any of it was reported: its rental, or the one the rate names, and its exchange only where one was seen. */
const withFirstCorner = <T extends WeighingTermsForm | MedalTermsForm>(terms: T, rate: ReportedRate | undefined, gameKind: PlayGameKind): T =>
  rate === undefined
    ? terms
    : {
        ...terms,
        rentedPerThousand: String(rentalOfCorner(rate, gameKind, REPORTED_TIER[gameKind])),
        exchangedPerHundred: rate.exchange === undefined ? terms.exchangedPerHundred : statedExchangeOf(gameKind, rate.exchange),
      }

/** Both games' terms as a form holds them. */
export type TermsHeld = Pick<YenTallyForm, "weighingTerms" | "medalTerms">

/** The form with the terms each game was last on at a parlor put into it, to be typed over; a game never on any there as it was. */
export const withLastTerms = (form: YenTallyForm, last: LastTermsByGame): YenTallyForm => ({
  ...form,
  weighingTerms: last.pachinko === undefined ? form.weighingTerms : weighingTermsFormOf(last.pachinko.terms),
  medalTerms: last.pachislot === undefined ? form.medalTerms : medalTermsFormOf(last.pachislot.terms),
})

/** The form at the day's parlor, on the terms each game was last on there: a game's terms typed over what the app had put in left standing. */
export const withDayParlor = (form: YenTallyForm, parlorKey: string, last: LastTermsByGame, putIn: TermsHeld): YenTallyForm => {
  const recalled = withLastTerms(form, last)
  return {
    ...form,
    parlorKey,
    weighingTerms: form.weighingTerms === putIn.weighingTerms ? recalled.weighingTerms : form.weighingTerms,
    medalTerms: form.medalTerms === putIn.medalTerms ? recalled.medalTerms : form.medalTerms,
  }
}

/** The form with what players reported of a parlor's corners put into both games' terms, to be typed over, but a game's last terms there, and those typed over what the app had put in, left standing. */
export const withReportedRates = (form: YenTallyForm, rates: ReportedRates, parlor: SharedParlorId, last: LastTermsByGame, putIn: TermsHeld): YenTallyForm => ({
  ...form,
  weighingTerms: last.pachinko !== undefined || form.weighingTerms !== putIn.weighingTerms ? form.weighingTerms : withFirstCorner(form.weighingTerms, reportedRateAt(rates, parlor, "pachinko", REPORTED_TIER.pachinko), "pachinko"),
  medalTerms: last.pachislot !== undefined || form.medalTerms !== putIn.medalTerms ? form.medalTerms : withFirstCorner(form.medalTerms, reportedRateAt(rates, parlor, "pachislot", REPORTED_TIER.pachislot), "pachislot"),
})

/** The form with what players report otherwise than when its game's terms were last used put into them, the rest as it was. */
export const withReportMoved = (form: YenTallyForm, moved: ReportMoved): YenTallyForm => {
  const [rental, exchange] = [moved.rentedPerThousand?.to, moved.exchangedPerHundred?.to]
  const put = <T extends WeighingTermsForm | MedalTermsForm>(terms: T): T => ({ ...terms, ...(rental === undefined ? {} : { rentedPerThousand: String(rental) }), ...(exchange === undefined ? {} : { exchangedPerHundred: String(exchange) }) })
  return form.gameKind === "pachinko" ? { ...form, weighingTerms: put(form.weighingTerms) } : { ...form, medalTerms: put(form.medalTerms) }
}

/** Whether the terms of the form's own game were typed over what the app had put in. */
export const termsTypedOver = (form: Pick<YenTallyForm, "gameKind"> & TermsHeld, putIn: TermsHeld): boolean =>
  form.gameKind === "pachinko" ? form.weighingTerms !== putIn.weighingTerms : form.medalTerms !== putIn.medalTerms

/** The terms a form says for the game it is of, where they read. */
export const termsTypedOf = (form: Pick<YenTallyForm, "gameKind" | "weighingTerms" | "medalTerms">): InferenceTerms | undefined =>
  form.gameKind === "pachinko" ? readWeighingTerms(form.weighingTerms) : readMedalTerms(form.medalTerms)

/** Whether a form's terms for the game it is of come to those it opened on: ones that do not read come to none. */
export const termsAsOpened = (form: Pick<YenTallyForm, "gameKind"> & TermsHeld, opened: TermsHeld): boolean => {
  const [now, then] = [termsTypedOf(form), termsTypedOf({ ...opened, gameKind: form.gameKind })]
  return now !== undefined && now.rentedPerThousand === then?.rentedPerThousand && now.exchangedPerHundred === then.exchangedPerHundred
}

/** A pachislot play's medal terms as the form holds them. */
interface MedalTermsForm {
  readonly rentedPerThousand: string
  readonly exchangedPerHundred: string
}

/** The terms as the form opens on them, the exchange to the places it needs and no more, six at most: 5.1, 5.15, 5.714286. */
export const medalTermsFormOf = (terms: Pachislot.MedalTerms): MedalTermsForm => ({ rentedPerThousand: String(terms.rentedPerThousand), exchangedPerHundred: String(Math.round(terms.exchangedPerHundred * 10 ** RATE_PLACES) / 10 ** RATE_PLACES) })

const WHOLE_COUNT = /^\d+$/

/** A count as typed, whole: none where left empty, undefined where it does not read as one. */
const countTyped = (text: string): number | undefined => {
  const plain = tidyTyped(text).replaceAll(",", "")
  return plain === "" ? 0 : WHOLE_COUNT.test(plain) ? Number(plain) : undefined
}

/** A pachislot play's medal terms as typed, where both read: a whole number rented, any positive number exchanged. */
export const readMedalTerms = (form: MedalTermsForm): Pachislot.MedalTerms | undefined => {
  const rented = tidyTyped(form.rentedPerThousand).replaceAll(",", "")
  const exchanged = Number(tidyTyped(form.exchangedPerHundred))
  return WHOLE_COUNT.test(rented) && Number(rented) > 0 && Number.isFinite(exchanged) && exchanged > 0 ? { rentedPerThousand: Number(rented), exchangedPerHundred: exchanged } : undefined
}

/**
 * What a pachislot tally tells to read its setting level from, where it
 * tells enough: the counter's day games, more than none, and every bonus
 * that reads — one left empty is none — with the play's hours and the cash
 * it put in. None while the games, the hours or any bonus does not read.
 */
export const pachislotToldOf = (form: YenTallyForm, bonusIds: readonly string[]): Pachislot.Told | undefined => {
  const games = countTyped(form.counterGames)
  const hours = Number(form.hours)
  const outlay = Number(tidyTyped(form.outlay).replaceAll(",", "") || "0")
  const bonuses = bonusIds.map((id) => [id, countTyped(form.counterBonuses[id] ?? "")] as const)
  if (games === undefined || games === 0 || form.hours === "" || !Number.isFinite(hours) || !Number.isFinite(outlay) || bonuses.some(([, count]) => count === undefined)) return undefined
  return { games, bonuses: Object.fromEntries(bonuses.map(([id, count]) => [id, count ?? 0])), hours, outlay }
}

/** An AT machine's history as typed. */
export interface AtHistoryForm {
  readonly sinceAt: string
  readonly settingChange: Pachislot.SettingChange
  /** Each AT won, in order: its games, and the triggers missed in them where counted. */
  readonly ats: readonly AtWonForm[]
  readonly since: string
}

export interface AtWonForm {
  readonly games: string
  readonly misses: string
}

const EMPTY_AT_HISTORY: AtHistoryForm = { sinceAt: "", settingChange: "unknown", ats: [], since: "" }

/** An AT row as it is added: nothing typed in it. */
export const NEW_AT_WON: AtWonForm = { games: "", misses: "" }

/** An AT row read: its games, more than none, and its misses where typed; none where either is typed and does not read. */
const atWonOf = (at: AtWonForm): Pachislot.AtWon | undefined => {
  const games = countTyped(at.games)
  const misses = at.misses.trim() === "" ? undefined : countTyped(at.misses)
  return games === undefined || games === 0 || (at.misses.trim() !== "" && misses === undefined) ? undefined : { games, misses }
}

/**
 * What an AT machine's tally tells to read its setting level from, where it
 * tells enough: every AT row's games, more than none — a row left wholly
 * empty is no AT — its misses where typed, the games since sitting down and
 * since the last AT, none where left empty, and at least one game in all;
 * with the cash put in. None while anything typed does not read.
 */
export const atToldOf = (form: YenTallyForm): Pachislot.AtTold | undefined => {
  const history = form.atHistory
  const ats = history.ats.filter((at) => at.games.trim() !== "" || at.misses.trim() !== "").map(atWonOf)
  const sinceAt = countTyped(history.sinceAt)
  const since = countTyped(history.since)
  const outlay = Number(tidyTyped(form.outlay).replaceAll(",", "") || "0")
  const read = ats.filter((at) => at !== undefined)
  if (sinceAt === undefined || since === undefined || !Number.isFinite(outlay) || read.length < ats.length) return undefined
  return read.length === 0 && since === 0 ? undefined : { sinceAt, afterReset: Pachislot.isAfterReset(history.settingChange), ats: read, since, outlay }
}

/** The terms a recorded tally was weighed on, where it was: those its savings were weighed by, else those its play was inferred on. */
const termsWeighedOf = (tally: YenTally): Pick<InferredWorth, "tokenRental" | "tokenExchange"> | undefined => tally.savings ?? tally.told?.inferred

/** A count of savings recorded, as its field holds it: none is said to be none (なし). */
const savingsFieldOf = (tokens: Decimal | undefined): string | undefined => (tokens === undefined || isZero(tokens) ? undefined : toPlainString(tokens))

/** How far a tally's recorded savings rose or fell, as its field holds it: what was put in less what was redeemed, which one written with both comes to; none is said to be none (なし). */
const savingsChangeFieldOf = (savings: TallySavings | undefined): string | undefined => (savings === undefined ? undefined : savingsFieldOf(subtract(savings.deposited, savings.redeemed)))

/** The yen tally form filled in from a recorded tally in yen, for setting it right: its words and its figures as its entry has them, its savings among them, and the terms it was weighed on — else those the book keeps, else the usual ones. */
export const yenTallyFormOf = (tally: YenTally, kept: KeptInferenceTerms): YenTallyForm => ({
  date: tally.date,
  parlorKey: tally.parlor === undefined ? "" : identityKey(tally.parlor.identity),
  gameKind: tally.gameKind,
  machine: tally.machine,
  cabinetNumber: tally.cabinetNumber ?? "",
  outlay: toPlainString(tally.outlay),
  takings: toPlainString(tally.takings),
  theoreticalValue: tally.theoreticalValue === undefined ? "" : toPlainString(tally.theoreticalValue),
  hours: tally.told?.hours === undefined ? "" : toPlainString(tally.told.hours),
  jackpots: tally.told?.netJackpots === undefined ? "" : String(tally.told.netJackpots),
  settlement: tally.settlement,
  ...(tally.handed === undefined ? {} : { handed: tally.handed }),
  userTags: tally.userTags ?? [],
  userMemo: tally.userMemo ?? "",
  savingsDrawn: savingsFieldOf(tally.savings?.drawn),
  savingsChange: savingsChangeFieldOf(tally.savings),
  weighingTerms: weighingTermsFormOf(((weighed) => (weighed === undefined || tally.gameKind !== "pachinko" ? undefined : Pachinko.weighingTermsOf(weighed)))(termsWeighedOf(tally)) ?? kept.pachinko ?? Pachinko.TERMS_BY_DEFAULT),
  counterGames: "",
  counterBonuses: {},
  atHistory: EMPTY_AT_HISTORY,
  medalTerms: medalTermsFormOf(((weighed) => (weighed === undefined || tally.gameKind !== "pachislot" ? undefined : Pachislot.medalTermsOf(weighed)))(termsWeighedOf(tally)) ?? kept.pachislot ?? Pachislot.MEDAL_TERMS_BY_DEFAULT),
})
