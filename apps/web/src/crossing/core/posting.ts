import { isUuidV7 } from "@p-lens/uuidv7"

import { parseIsoDate, type IsoDate } from "../../core/calendar/calendar"
import { writableText } from "../../core/journal/entry"
import { isWritableParlorName } from "../../core/parlor/shared"
import type { PlayGameKind, PlayId } from "../../core/play/play"
import { Err, Ok, type Result } from "../../core/result/result"
import { USER_MEMO_MOST, userMemoLength, userMemoOf } from "../../core/tally/user-memo"

/** A parlor a posting names, exactly as the parlor list has it. */
export interface PostedParlor {
  readonly id: string
  readonly name: string
}

/**
 * A tally as a program posts it to a postbox (PROTOCOL.md §13.2): the yen
 * that went in and came back, and whatever else was said of the play. What
 * was not settled is left out, never guessed at.
 */
export interface Posting {
  /** The tally's own id in the book, made by whoever posts it: posted twice under one, it is one tally. */
  readonly playId: PlayId
  readonly date: IsoDate
  readonly gameKind: PlayGameKind
  readonly outlay: number
  readonly takings: number
  /** The machine's name as a book writes it. */
  readonly machine: string | undefined
  readonly parlor: PostedParlor | undefined
  readonly cabinetNumber: string | undefined
  /** How long it was played (稼働時間), in whole minutes. */
  readonly minutes: number | undefined
  /** Tokens ¥1,000 rented at the corner the savings below are of: 250 at 4円, 50 at 20円スロット. */
  readonly rental: number | undefined
  /** Tokens ¥100 of prizes took there, as the board says it: 25 for 等価 at 4円, 28, 5.6. */
  readonly exchange: number | undefined
  /** A broker's fee taken off what the exchange pays, in percent, where one is: 2 in Osaka. */
  readonly exchangeFee: number | undefined
  /** Tokens drawn from savings to play (貯玉・貯メダルの利用、再プレイ). */
  readonly savingsDrawn: number | undefined
  /** Tokens left at the finish and put into savings, in place of being exchanged. */
  readonly savingsDeposited: number | undefined
  /** Tokens taken out of savings and exchanged for prizes with the rest, whose yen the takings hold already. */
  readonly savingsRedeemed: number | undefined
  readonly memo: string | undefined
}

export type PostingField = keyof Posting

/** What is wrong with a posting's field; a field of another name is one a posting does not have. */
export type PostingFault =
  | { readonly field: PostingField; readonly reason: "missing" | "not-a-uuid" | "not-a-date" | "not-a-game-kind" | "not-whole-yen" | "too-much" | "not-a-name" | "not-a-listed-parlor" | "not-one-line" | "too-long" | "not-whole-minutes" | "not-whole-tokens" | "not-an-exchange" | "not-a-fee" | "needed-with-savings" | "without-savings" }
  | { readonly field: string; readonly reason: "unknown-field" }

/** The most yen either side of a posting may say. */
export const MOST_YEN = 99_999_999

/** The most characters a cabinet's number may run to. */
export const CABINET_NUMBER_MOST = 8

const NAME_MOST = 100

/** The most minutes a play may be said to have lasted: a day's. */
export const MINUTES_MOST = 1_440

/** The most tokens ¥1,000 may be said to rent. */
export const RENTAL_MOST = 10_000

/** The most tokens savings may be said to have moved by, each way. */
export const TOKENS_MOST = 9_999_999

/** The most tokens ¥100 of prizes may be said to take. */
const EXCHANGE_MOST = 1_000

const SAVINGS: readonly PostingField[] = ["savingsDrawn", "savingsDeposited", "savingsRedeemed"]

const TERMS: readonly PostingField[] = ["rental", "exchange", "exchangeFee"]

const FIELDS: readonly PostingField[] = ["playId", "date", "gameKind", "outlay", "takings", "machine", "parlor", "cabinetNumber", "minutes", ...TERMS, ...SAVINGS, "memo"]

type Read<T> = Result<T, PostingFault>

/** What is posted, as JSON. */
export type Fields = Readonly<Record<string, unknown>>

export const isRecord = (value: unknown): value is Fields => typeof value === "object" && value !== null && !Array.isArray(value)

const CONTROL = /\p{Cc}/u

/** Whether a text stands in an entry exactly as it is written: nothing in it that a book would have to write otherwise. */
const standsAsWritten = (value: unknown): value is string => typeof value === "string" && value !== "" && !CONTROL.test(value) && writableText(value) === value

const readPlayId = (value: unknown): Read<PlayId> => (typeof value === "string" && isUuidV7(value) ? Ok(value as string as PlayId) : Err({ field: "playId", reason: "not-a-uuid" }))

const readDate = (value: unknown): Read<IsoDate> => {
  const date = typeof value === "string" ? parseIsoDate(value) : undefined
  return date?.ok === true ? date : Err({ field: "date", reason: "not-a-date" })
}

const readGameKind = (value: unknown): Read<PlayGameKind> => (value === "pachinko" || value === "pachislot" ? Ok(value) : Err({ field: "gameKind", reason: "not-a-game-kind" }))

const readYen =
  (field: "outlay" | "takings") =>
  (value: unknown): Read<number> => {
    if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0) return Err({ field, reason: "not-whole-yen" })
    return value <= MOST_YEN ? Ok(value) : Err({ field, reason: "too-much" })
  }

const readMachine = (value: unknown): Read<string> => (standsAsWritten(value) && value.length <= NAME_MOST ? Ok(value) : Err({ field: "machine", reason: "not-a-name" }))

const PARLOR_ID = /^[A-Za-z0-9:/._-]{1,100}$/

const readParlor = (value: unknown): Read<PostedParlor> => {
  const [id, name] = isRecord(value) ? [value["id"], value["name"]] : []
  return isRecord(value) && Object.keys(value).length === 2 && typeof id === "string" && PARLOR_ID.test(id) && standsAsWritten(name) && name.length <= NAME_MOST && isWritableParlorName(name)
    ? Ok({ id, name })
    : Err({ field: "parlor", reason: "not-a-listed-parlor" })
}

const readCabinetNumber = (value: unknown): Read<string> => {
  if (!standsAsWritten(value)) return Err({ field: "cabinetNumber", reason: "not-one-line" })
  return [...value].length <= CABINET_NUMBER_MOST ? Ok(value) : Err({ field: "cabinetNumber", reason: "too-long" })
}

const readMinutes = (value: unknown): Read<number> =>
  typeof value === "number" && Number.isSafeInteger(value) && value >= 1 && value <= MINUTES_MOST ? Ok(value) : Err({ field: "minutes", reason: "not-whole-minutes" })

const readRental = (value: unknown): Read<number> =>
  typeof value === "number" && Number.isSafeInteger(value) && value >= 1 && value <= RENTAL_MOST ? Ok(value) : Err({ field: "rental", reason: "not-whole-tokens" })

const TO_SIX_PLACES = /^\d+(\.\d{1,6})?$/

const readExchange = (value: unknown): Read<number> =>
  typeof value === "number" && value > 0 && value <= EXCHANGE_MOST && TO_SIX_PLACES.test(String(value)) ? Ok(value) : Err({ field: "exchange", reason: "not-an-exchange" })

const TO_TWO_PLACES = /^\d+(\.\d{1,2})?$/

const readExchangeFee = (value: unknown): Read<number> =>
  typeof value === "number" && value > 0 && value < 100 && TO_TWO_PLACES.test(String(value)) ? Ok(value) : Err({ field: "exchangeFee", reason: "not-a-fee" })

const readTokens =
  (field: "savingsDrawn" | "savingsDeposited" | "savingsRedeemed") =>
  (value: unknown): Read<number> =>
    typeof value === "number" && Number.isSafeInteger(value) && value >= 0 && value <= TOKENS_MOST ? Ok(value) : Err({ field, reason: "not-whole-tokens" })

const readMemo = (value: unknown): Read<string> => {
  if (!standsAsWritten(value) || userMemoOf(value) !== value) return Err({ field: "memo", reason: "not-one-line" })
  return userMemoLength(value) <= USER_MEMO_MOST ? Ok(value) : Err({ field: "memo", reason: "too-long" })
}

const always = <T>(fields: Fields, field: PostingField, read: (value: unknown) => Read<T>): Read<T> => (fields[field] === undefined ? Err({ field, reason: "missing" }) : read(fields[field]))

const whereSaid = <T>(fields: Fields, field: PostingField, read: (value: unknown) => Read<T>): Read<T | undefined> => (fields[field] === undefined ? Ok(undefined) : read(fields[field]))

const faultsOf = (reads: readonly Read<unknown>[]): readonly PostingFault[] => reads.flatMap((read) => (read.ok ? [] : [read.error]))

/** The fields of what was posted that are none it may have. */
export const unknownFieldsIn = (fields: Fields, known: readonly string[]): readonly PostingFault[] =>
  Object.keys(fields)
    .filter((name) => !known.includes(name))
    .map((field) => ({ field, reason: "unknown-field" }))

const isSaid = (fields: Fields) => (field: PostingField): boolean => fields[field] !== undefined

/** Savings are weighed by the terms they were moved on, so that what they come to in yen is known: wherever savings or any of their terms are said, the rental and the exchange are too. */
export const termsFaults = (fields: Fields): readonly PostingFault[] =>
  [...SAVINGS, ...TERMS].some(isSaid(fields)) ? (["rental", "exchange"] as const).filter((field) => !isSaid(fields)(field)).map((field) => ({ field, reason: "needed-with-savings" })) : []

/** Terms said of a tally that moved no savings weigh nothing, and are taken off rather than kept unread. */
const termsAloneFaults = (fields: Fields): readonly PostingFault[] =>
  SAVINGS.some(isSaid(fields)) ? [] : TERMS.filter(isSaid(fields)).map((field) => ({ field, reason: "without-savings" }))

/** What may be said of a play, each none where it is not. */
export type Said = { readonly [F in Exclude<PostingField, "playId">]: Posting[F] | undefined }

/** What is said of a play, each field read where it is said at all, or everything wrong with them. */
export const readSaid = (fields: Fields): Result<Said, readonly PostingFault[]> => {
  const date = whereSaid(fields, "date", readDate)
  const gameKind = whereSaid(fields, "gameKind", readGameKind)
  const outlay = whereSaid(fields, "outlay", readYen("outlay"))
  const takings = whereSaid(fields, "takings", readYen("takings"))
  const machine = whereSaid(fields, "machine", readMachine)
  const parlor = whereSaid(fields, "parlor", readParlor)
  const cabinetNumber = whereSaid(fields, "cabinetNumber", readCabinetNumber)
  const minutes = whereSaid(fields, "minutes", readMinutes)
  const rental = whereSaid(fields, "rental", readRental)
  const exchange = whereSaid(fields, "exchange", readExchange)
  const exchangeFee = whereSaid(fields, "exchangeFee", readExchangeFee)
  const savingsDrawn = whereSaid(fields, "savingsDrawn", readTokens("savingsDrawn"))
  const savingsDeposited = whereSaid(fields, "savingsDeposited", readTokens("savingsDeposited"))
  const savingsRedeemed = whereSaid(fields, "savingsRedeemed", readTokens("savingsRedeemed"))
  const memo = whereSaid(fields, "memo", readMemo)
  const each = [date, gameKind, outlay, takings, machine, parlor, cabinetNumber, minutes, rental, exchange, exchangeFee, savingsDrawn, savingsDeposited, savingsRedeemed, memo]
  return !date.ok || !gameKind.ok || !outlay.ok || !takings.ok || !machine.ok || !parlor.ok || !cabinetNumber.ok || !minutes.ok || !rental.ok || !exchange.ok || !exchangeFee.ok || !savingsDrawn.ok || !savingsDeposited.ok || !savingsRedeemed.ok || !memo.ok
    ? Err(faultsOf(each))
    : Ok({
        date: date.value,
        gameKind: gameKind.value,
        outlay: outlay.value,
        takings: takings.value,
        machine: machine.value,
        parlor: parlor.value,
        cabinetNumber: cabinetNumber.value,
        minutes: minutes.value,
        rental: rental.value,
        exchange: exchange.value,
        exchangeFee: exchangeFee.value,
        savingsDrawn: savingsDrawn.value,
        savingsDeposited: savingsDeposited.value,
        savingsRedeemed: savingsRedeemed.value,
        memo: memo.value,
      })
}

/**
 * A posting read, or everything wrong with it. A program posting and the
 * device recording both read it here, so that one told its posting is
 * written is never refused afterwards for what it says.
 */
export const readPosting = (value: unknown): Result<Posting, readonly PostingFault[]> => {
  const fields: Fields = isRecord(value) ? value : {}
  const playId = always(fields, "playId", readPlayId)
  const date = always(fields, "date", readDate)
  const gameKind = always(fields, "gameKind", readGameKind)
  const outlay = always(fields, "outlay", readYen("outlay"))
  const takings = always(fields, "takings", readYen("takings"))
  const said = readSaid(fields)
  const unknown = unknownFieldsIn(fields, FIELDS)
  const together = [...termsFaults(fields), ...termsAloneFaults(fields)]
  if (unknown.length > 0 || together.length > 0 || !playId.ok || !date.ok || !gameKind.ok || !outlay.ok || !takings.ok || !said.ok) {
    const needed = faultsOf([playId, date, gameKind, outlay, takings])
    const beside = said.ok ? [] : said.error.filter((fault) => !needed.some(({ field }) => field === fault.field))
    return Err([...needed, ...beside, ...together, ...unknown])
  }
  return Ok({ ...said.value, playId: playId.value, date: date.value, gameKind: gameKind.value, outlay: outlay.value, takings: takings.value })
}

/** What is posted as it is written: its fields, what was not said left out. */
export const writtenJson = (posted: object): Fields => Object.fromEntries(Object.entries(posted).filter(([, value]) => value !== undefined))

/** A posting as it is written (PROTOCOL.md §13.2). */
export const postingJson = (posting: Posting): Fields => writtenJson(posting)
