import { bookNameOf } from "../../core/catalog/catalog"
import { parseIsoDate, previousDay, type IsoDate } from "../../core/calendar/calendar"
import { writableText } from "../../core/journal/entry"
import type { PlayGameKind, PlayId } from "../../core/play/play"
import { userMemoOf } from "../../core/tally/user-memo"
import { tidyTyped } from "../../core/text/tidy"
import { readPostboxAddress, type PostboxAddress } from "../core/postbox"
import { readCorrection, type CorrectionFault } from "../core/correction"
import { isRecord, readPosting, type Fields } from "../core/posting"
import type { Posted } from "./notebook"
import { machineSaid, parlorSaid, postedParlorOf, type Found, type NamedMachine, type NamedParlor } from "./names"

/** The lists a name said is looked up in: each none where its file was not there to read. */
export interface Lists {
  readonly machines: readonly NamedMachine[] | undefined
  readonly parlors: readonly NamedParlor[] | undefined
}

/** What the program can put right itself, knowing what was said. */
export type Fault =
  | CorrectionFault
  | { readonly field: "date" | "posted"; readonly reason: "in-the-future" }
  | { readonly field: "posted"; readonly reason: "not-a-date" }
  | { readonly field: "machine" | "parlor"; readonly reason: "list-not-there" }
  | { readonly field: "playId"; readonly reason: "posted-otherwise" }
  | { readonly field: "form"; readonly reason: "not-json" }
  | { readonly field: "connect"; readonly reason: "not-a-name" }

/** What only the person knows. */
export type Ask =
  | { readonly about: "postbox"; readonly why: "not-an-address" | "closed" | "full" }
  | { readonly about: "outlay" | "takings" | "gameKind" }
  | { readonly about: "machine"; readonly said: string; readonly candidates: readonly Pick<NamedMachine, "name" | "gameKind">[] }
  | { readonly about: "parlor"; readonly said: string; readonly candidates: readonly Pick<NamedParlor, "id" | "name" | "address">[] }
  | { readonly about: "date"; readonly said: DayWord; readonly is: IsoDate }

/** The words for a day counted from the business day: what a person means by them between midnight and five is the person's to say. */
type DayWord = "today" | "yesterday"

/** A form as a program filled it in: ready to post, posted under the id a form was given back once already; asking what was posted before, on a day or lately; or not one that can be. */
export type Filled =
  | { readonly type: "filled"; readonly address: PostboxAddress; readonly posted: Posted; readonly numbered: boolean }
  | { readonly type: "looking-back"; readonly on: IsoDate | "latest" }
  | { readonly type: "faulty"; readonly faults: readonly Fault[] }
  | { readonly type: "wanting"; readonly asks: readonly Ask[] }

/** What filling in a form needs of the moment: the business day it is, whether the calendar's day has turned over before it, and a fresh id for a tally of a day. */
export interface Moment {
  readonly businessDay: IsoDate
  readonly beforeTurn: boolean
  readonly newIdOn: (date: IsoDate) => PlayId
}

/** The fields said: one given as `null` or as nothing but space is one not said. */
const saidIn = (typed: Fields): Fields => Object.fromEntries(Object.entries(typed).filter(([, value]) => value !== null && value !== undefined && !(typeof value === "string" && value.trim() === "")))

const JAPAN_AHEAD_MILLIS = 9 * 60 * 60 * 1000

const TURNS_AFTER_MILLIS = 5 * 60 * 60 * 1000

/** The business day it is in Japan at a moment, turning over at five in the morning, whatever clock and zone the program's machine keeps. */
export const businessDayInJapan = (millis: number): IsoDate => new Date(millis + JAPAN_AHEAD_MILLIS - TURNS_AFTER_MILLIS).toISOString().slice(0, 10) as IsoDate

/** Whether it is between midnight and five in the morning in Japan: the calendar's day is new, and the business day is still the one before. */
export const beforeTurnInJapan = (millis: number): boolean => new Date(millis + JAPAN_AHEAD_MILLIS).toISOString().slice(0, 10) !== businessDayInJapan(millis)

/** The word for a day a form says, in either language; none for a date or anything else. */
const dayWordOf = (value: unknown): DayWord | undefined => {
  if (value === "today" || value === "今日") return "today"
  return value === "yesterday" || value === "昨日" ? "yesterday" : undefined
}

/** Between midnight and five, a day said as today or yesterday is asked of the person once, as the business day counts it, to be written as a date. */
const dayAsked = (value: unknown, moment: Moment): readonly Ask[] => {
  const said = dayWordOf(value)
  if (!moment.beforeTurn || said === undefined) return []
  return [{ about: "date", said, is: said === "today" ? moment.businessDay : previousDay(moment.businessDay) }]
}

/** A day as said: today where none is, the words for today and yesterday, and any other text as it stands for the posting's own reading to judge. */
const dateSaid = (value: unknown, today: IsoDate): unknown => {
  if (value === undefined || value === "today" || value === "今日") return today
  return value === "yesterday" || value === "昨日" ? previousDay(today) : value
}

/** A text as an entry holds it; anything else as it stands. */
const textSaid = (value: unknown, kept: (text: string) => string): unknown => (typeof value === "string" ? kept(value) : value)

const lookedUp = <T>(value: unknown, list: readonly T[] | undefined, find: (list: readonly T[], said: string) => Found<T>): Found<T> | undefined =>
  typeof value === "string" && list !== undefined ? find(list, value) : undefined

const gameKindSaid = (value: unknown): PlayGameKind | undefined => (value === "pachinko" || value === "pachislot" ? value : undefined)

/** Everything a form says of a play, the names in it looked up and each text as an entry holds it, ready for the posting's own reading. */
interface Looked {
  readonly address: PostboxAddress | undefined
  readonly fields: Fields
  readonly asks: readonly Ask[]
  readonly faults: readonly Fault[]
}

const lookedOver = ({ postbox, machine: machineTyped, parlor: parlorTyped, date, gameKind, cabinetNumber, memo, ...rest }: Fields, lists: Lists, moment: Moment): Looked => {
  const address = typeof postbox === "string" ? readPostboxAddress(postbox) : undefined
  const machine = lookedUp(machineTyped, lists.machines, (machines, said) => machineSaid(machines, said, gameKindSaid(gameKind)))
  const parlor = lookedUp(parlorTyped, lists.parlors, parlorSaid)
  const day = typeof date === "string" ? parseIsoDate(date) : undefined
  return {
    address,
    fields: saidIn({
      date,
      gameKind: machine?.type === "settled" ? machine.is.gameKind : gameKind,
      ...rest,
      machine: machine?.type === "settled" ? bookNameOf(machine.is) : typeof machineTyped === "string" ? undefined : machineTyped,
      parlor: parlor?.type === "settled" ? postedParlorOf(parlor.is) : typeof parlorTyped === "string" ? undefined : parlorTyped,
      cabinetNumber: textSaid(cabinetNumber, (text) => writableText(tidyTyped(text))),
      memo: textSaid(memo, userMemoOf),
    }),
    asks: [
      ...(address === undefined ? [{ about: "postbox", why: "not-an-address" } as const] : []),
      ...(machine?.type === "unsettled" ? [{ about: "machine", said: String(machineTyped), candidates: machine.candidates.map(({ name, gameKind: of }) => ({ name, gameKind: of })) } as const] : []),
      ...(parlor?.type === "unsettled" ? [{ about: "parlor", said: String(parlorTyped), candidates: parlor.candidates.map(({ id, name, address: at }) => ({ id, name, address: at })) } as const] : []),
    ],
    faults: [
      ...(day?.ok === true && day.value > moment.businessDay ? [{ field: "date", reason: "in-the-future" } as const] : []),
      ...(typeof machineTyped === "string" && lists.machines === undefined ? [{ field: "machine", reason: "list-not-there" } as const] : []),
      ...(typeof parlorTyped === "string" && lists.parlors === undefined ? [{ field: "parlor", reason: "list-not-there" } as const] : []),
    ],
  }
}

/** What comes of a form: what a program gets wrong first, since it can put that right without a word to the person; then everything only the person knows, at once, so that they are asked once; and only then is it ready to post. */
const settled = (address: PostboxAddress | undefined, faults: readonly Fault[], asks: readonly Ask[], posted: Posted | undefined, numbered: boolean): Filled => {
  if (faults.length > 0) return { type: "faulty", faults }
  return asks.length > 0 || address === undefined || posted === undefined ? { type: "wanting", asks } : { type: "filled", address, posted, numbered }
}

/** A form of a tally: what must be said and was not is asked of the person, and the day is today where none is said. */
const tallyIn = (typed: Fields, lists: Lists, moment: Moment): Filled => {
  const date = dateSaid(typed["date"], moment.businessDay)
  const { address, fields, asks: unsettled, faults } = lookedOver({ ...typed, date }, lists, moment)
  const day = typeof date === "string" ? parseIsoDate(date) : undefined
  const read = readPosting({ ...fields, playId: typed["playId"] ?? moment.newIdOn(day?.ok === true ? day.value : moment.businessDay) })
  const asks: readonly Ask[] = [
    ...unsettled,
    ...dayAsked(typed["date"] ?? "today", moment),
    ...(["outlay", "takings"] as const).filter((field) => typed[field] === undefined).map((about) => ({ about })),
    ...(typed["machine"] === undefined && typed["gameKind"] === undefined ? [{ about: "gameKind" } as const] : []),
  ]
  const asked: readonly string[] = asks.map((ask) => ask.about)
  const wrong = read.ok ? [] : read.error.filter((fault) => fault.reason !== "missing" || !(asked.includes(fault.field) || (fault.field === "gameKind" && typed["machine"] !== undefined)))
  return settled(address, [...wrong, ...faults], asks, read.ok ? { type: "posting", posting: read.value } : undefined, typed["playId"] !== undefined)
}

/** A form of a correction: only what is other than was posted is said, and nothing left out is asked about. */
const correctionIn = (typed: Fields, lists: Lists, moment: Moment): Filled => {
  const { address, fields, asks: namesAsked, faults } = lookedOver({ ...typed, date: typed["date"] === undefined ? undefined : dateSaid(typed["date"], moment.businessDay) }, lists, moment)
  const asks = [...namesAsked, ...dayAsked(typed["date"], moment)]
  const read = readCorrection({ ...fields, correctionId: typed["correctionId"] ?? moment.newIdOn(moment.businessDay) })
  const unsettled = typeof typed["machine"] === "string" && fields["machine"] === undefined
  const nameless = unsettled || (typeof typed["parlor"] === "string" && fields["parlor"] === undefined)
  const wrong = read.ok ? [] : read.error.filter(({ reason }) => !(reason === "without-machine" && unsettled) && !(reason === "nothing-changed" && nameless))
  return settled(address, [...wrong, ...faults], asks, read.ok ? { type: "correction", correction: read.value } : undefined, typed["correctionId"] !== undefined)
}

/** A form asking what was posted before: on a day, or lately. */
const lookingBack = (on: unknown, moment: Moment): Filled => {
  if (on === "latest") return { type: "looking-back", on }
  const said = dateSaid(on, moment.businessDay)
  const day = typeof said === "string" ? parseIsoDate(said) : undefined
  if (day?.ok !== true) return { type: "faulty", faults: [{ field: "posted", reason: "not-a-date" }] }
  return day.value > moment.businessDay ? { type: "faulty", faults: [{ field: "posted", reason: "in-the-future" }] } : { type: "looking-back", on: day.value }
}

/** A form read as what it is for: a correction where it names the tally it corrects, a look back where it asks for one, and a tally otherwise. */
export const filledIn = (typed: unknown, lists: Lists, moment: Moment): Filled => {
  if (!isRecord(typed)) return { type: "faulty", faults: [{ field: "form", reason: "not-json" }] }
  const said = saidIn(typed)
  if (said["posted"] !== undefined) return lookingBack(said["posted"], moment)
  return said["corrects"] === undefined ? tallyIn(said, lists, moment) : correctionIn(said, lists, moment)
}
