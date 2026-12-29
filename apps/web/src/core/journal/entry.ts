import type { IsoDate } from "../calendar/calendar"
import { renderCommodity } from "../commodity/commodity"
import { toPlainString, type Decimal } from "../decimal/decimal"

/** A quantity of one commodity, as one posting carries it. */
export interface Amount {
  readonly quantity: Decimal
  readonly commodity: string
}

/** What one unit of the posted commodity cost, in another: hledger's `@`. */
export interface UnitCost {
  readonly rate: Decimal
  readonly commodity: string
}

/**
 * One line of an entry.
 *
 * `real` postings take part in the balance; a `virtual` one is written in
 * parentheses and does not — hledger adds it up when asked about its account,
 * and leaves it out of every balanced report. P-Lens uses it for the
 * theoretical value, which is a figure worth summing and not money.
 */
export type Posting = StatedPosting | BalancingPosting

export interface StatedPosting {
  readonly account: string
  readonly amount: Amount
  readonly cost?: UnitCost
  readonly kind: "real" | "virtual"
  /** Tags of the posting alone, by name, written with no value in its comment. */
  readonly tags?: readonly string[]
}

/**
 * A real posting written with no amount, for hledger to work out as
 * whatever balances the entry: the arithmetic is hledger's, and the app
 * never repeats it. One at most in an entry.
 */
export interface BalancingPosting {
  readonly account: string
  readonly kind: "balancing"
}

export interface Entry {
  readonly date: IsoDate
  readonly description: string
  readonly tags: readonly (readonly [string, string])[]
  readonly postings: readonly Posting[]
  /** Lines of comment under the entry's postings, each a note a person wrote: read by people, passed over by hledger. They must hold no colon, which would make a tag of the word before it. */
  readonly notes?: readonly string[]
}

/** One of the things a comment says between its commas: a tag, by its name, or words alone. Its text is as it was written. */
export interface Remark {
  readonly tag: string | undefined
  readonly text: string
}

/** What a hand wrote on one of an entry's postings, the `nth` to its account: a mark, a balance asserted, a comment on its line and lines of comment under it. */
export interface LegByHand {
  readonly account: string
  readonly nth: number
  readonly mark: string | undefined
  readonly assertion: string | undefined
  readonly remarks: readonly Remark[]
  readonly under: readonly (readonly Remark[])[]
}

/**
 * What a hand wrote on an entry, none of which the app writes or reads into
 * a tally (`byHandIn`): it goes with the entry whenever that is written
 * anew (`renderEntryKeeping`).
 */
export interface ByHand {
  readonly secondDate: string | undefined
  readonly mark: string | undefined
  readonly code: string | undefined
  /** A description written over the app's own, which was `over`. */
  readonly description: { readonly text: string; readonly over: string } | undefined
  /** What the header's comment says beside the app's tags. */
  readonly remarks: readonly Remark[]
  /** Lines of comment before the first posting. */
  readonly under: readonly (readonly Remark[])[]
  readonly legs: readonly LegByHand[]
  /** Lines of comment after the last posting. */
  readonly ending: readonly (readonly Remark[])[]
}

/** An entry no hand has written on. */
export const NOTHING_BY_HAND: ByHand = { secondDate: undefined, mark: undefined, code: undefined, description: undefined, remarks: [], under: [], legs: [], ending: [] }

/**
 * Text as a tag value or a description can hold it: a comma would end a
 * tag, a semicolon start a comment, a line break end the entry, so each
 * gives way to its full-width twin or a space.
 */
export const writableText = (text: string): string => text.replaceAll(",", "，").replaceAll(";", "；").replace(/[\r\n]+/g, " ").trim()

/** A bar would end a payee where it stands, so one inside a name gives way to its full-width twin. */
const barless = (text: string): string => text.replaceAll("|", "｜")

/**
 * An entry's description as hledger reads one: the payee, a bar, the
 * note — so `payee:` and `note:` find each, and a book groups by who was
 * paid without the app. The bar is written always: a description with no
 * bar is its own payee whole, so a note with no payee would be read as one
 * — a machine as the parlor paid. Where a side is missing it is left empty
 * beside the bar, and with both missing the bar stands alone.
 */
export const describedBy = (payee: string | undefined, note: string): string =>
  `${barless(payee ?? "").trim()} | ${barless(note).trim()}`.trim()

const renderAmount = (amount: Amount): string => `${toPlainString(amount.quantity)} ${renderCommodity(amount.commodity)}`

const renderCost = (cost: UnitCost | undefined): string =>
  cost === undefined ? "" : ` @ ${toPlainString(cost.rate)} ${renderCommodity(cost.commodity)}`

const renderAccount = (posting: StatedPosting): string => (posting.kind === "virtual" ? `(${posting.account})` : posting.account)

/** The column amounts start at, so a block of postings reads as a table. */
const AMOUNT_COLUMN = 36

const visualWidth = (text: string): number =>
  [...text].reduce((width, character) => width + (character.charCodeAt(0) > 0x2e7f ? 2 : 1), 0)

/** A comment at a line's end, of all it says; nothing where it says nothing. */
const renderComment = (said: readonly string[]): string => ((comment) => (comment === "" ? "" : `  ; ${comment}`))(said.filter((each) => each !== "").join(", "))

/** A hand's remarks as they were written, but a tag the app now writes itself. */
const renderRemarks = (remarks: readonly Remark[], apps: readonly string[]): string =>
  remarks
    .filter(({ tag }) => tag === undefined || !apps.includes(tag))
    .map(({ text }) => text)
    .join(",")
    .trim()

const commentLines = (texts: readonly string[]): readonly string[] => texts.filter((text) => text !== "").map((text) => `    ; ${text}`)

/** A posting's line, and the lines of comment under it, with what a hand wrote on it. */
const renderPosting = (posting: Posting, byHand: readonly LegByHand[]): readonly string[] => {
  const mark = byHand.find((leg) => leg.mark !== undefined)?.mark
  const assertion = byHand.findLast((leg) => leg.assertion !== undefined)?.assertion
  const account = `${mark === undefined ? "" : `${mark} `}${posting.kind === "balancing" ? posting.account : renderAccount(posting)}`
  const gap = " ".repeat(Math.max(2, AMOUNT_COLUMN - visualWidth(account)))
  const amount = [...(posting.kind === "balancing" ? [] : [`${renderAmount(posting.amount)}${renderCost(posting.cost)}`]), ...(assertion === undefined ? [] : [assertion])].join(" ")
  const tags = posting.kind === "balancing" ? [] : (posting.tags ?? [])
  const comment = renderComment([...tags.map((tag) => `${tag}:`), ...byHand.map((leg) => renderRemarks(leg.remarks, tags))])
  return [`    ${account}${amount === "" ? "" : `${gap}${amount}`}${comment}`, ...commentLines(byHand.flatMap((leg) => leg.under.map((remarks) => renderRemarks(remarks, tags))))]
}

/** The posting a hand's writing goes back on: the one to its account in the same place among them, else the last to it; none where nothing is posted there now. */
const placeOf =
  (postings: readonly Posting[]) =>
  (leg: LegByHand): number | undefined => {
    const places = postings.flatMap((posting, index) => ((posting.kind === "balancing" ? posting.account : renderAccount(posting)) === leg.account ? [index] : []))
    return places[leg.nth] ?? places.at(-1)
  }

/** A description that would stand in a comment, no word of it a tag. */
const untagged = (text: string): string => text.replaceAll(":", "：")

/**
 * An entry as journal text with what a hand wrote on it, ending with a
 * newline. A description written by hand stands while the app's own would
 * be what it was written over; where the entry now says another parlor or
 * machine, the app's is written and the hand's goes under the entry. What
 * was written on a posting there is no longer goes under the entry too,
 * but its mark and the balance it asserted, which were that posting's.
 *
 * A tag's value cannot carry a comma, which would end it, so commas are
 * refused before an entry is composed.
 */
export const renderEntryKeeping = (entry: Entry, byHand: ByHand): string => {
  const names = entry.tags.map(([name]) => name)
  const place = placeOf(entry.postings)
  const written = byHand.description
  const stands = written === undefined || written.over === entry.description
  const homeless = byHand.legs.filter((leg) => place(leg) === undefined)
  const header = [
    `${entry.date}${byHand.secondDate === undefined ? "" : `=${byHand.secondDate}`}`,
    ...(byHand.mark === undefined ? [] : [byHand.mark]),
    ...(byHand.code === undefined ? [] : [`(${byHand.code})`]),
    stands && written !== undefined ? written.text : entry.description,
  ].join(" ")
  return `${[
    `${header}${renderComment([...entry.tags.map(([name, value]) => `${name}: ${value}`), renderRemarks(byHand.remarks, names)])}`,
    ...commentLines(byHand.under.map((remarks) => renderRemarks(remarks, names))),
    ...entry.postings.flatMap((posting, index) => renderPosting(posting, byHand.legs.filter((leg) => place(leg) === index))),
    ...commentLines([
      ...(entry.notes ?? []),
      ...homeless.flatMap((leg) => [leg.remarks, ...leg.under].map((remarks) => renderRemarks(remarks, []))),
      ...byHand.ending.map((remarks) => renderRemarks(remarks, [])),
      ...(stands || written === undefined ? [] : [untagged(written.text)]),
    ]),
  ].join("\n")}\n`
}

/** An entry as journal text, ending with a newline. */
export const renderEntry = (entry: Entry): string => renderEntryKeeping(entry, NOTHING_BY_HAND)
