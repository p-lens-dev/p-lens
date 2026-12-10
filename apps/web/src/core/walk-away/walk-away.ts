import type { MemberId } from "../book/book"
import { parseIsoDate, type IsoDate } from "../calendar/calendar"
import type { BookFiles } from "../journal/layout"

/**
 * Where a book says on which days its person walked away: wanted to play
 * and did not, left a parlor without playing, or played and stopped before
 * chasing it — their mood on a day, and what they noted of it, if
 * anything — one line of JSON a press, a mood or a note,
 * oldest first and only ever added to, so what each of two devices added
 * comes together as lines do in a journal. What the days are now is these
 * lines read through (`walkAwaysOf`, `walkAwayMoodsOf`, `walkAwayNotesOf`).
 * A day nothing was said of has no mood and no note, and a day whose mood
 * or note was taken back has none again, written `null`: never a value
 * standing in for none, so that a day not said of is counted as one. It is the book's own record of what
 * was pressed and noted, which is why the book's activity says nothing of
 * it. No journal includes it, so hledger passes it by; and it is no
 * tally's: nothing in it is read beside the book's entries.
 */
export const WALK_AWAYS_LOG = "logs/walk-aways.jsonl"

/** The version of a line's own shape, written on each line as the activity's is; a line of another version is passed over. */
const LINE_VERSION = 1

/** What a press did, as the word its line says it in: a day said to be one walked away on, or that taken back. */
export type WalkAwayDeed = "walked-away" | "walk-away-taken-back"

/**
 * What a day was when it was stamped walked away on: one with no play
 * recorded, or one played and stopped. A fact of the day and nothing more,
 * in words that judge no one — never a lapse, a relapse, clean or
 * abstinent: stopping is a choice, not a vow kept or broken.
 */
export type StampedOn = "unplayed" | "played"

const STAMPED_ON: readonly StampedOn[] = ["unplayed", "played"]

/** The words a line says a mood and a note in. */
const MOOD_SET = "mood-set"

const NOTED = "noted"

/**
 * A person's mood on a day, on a step of five, 1 the lowest: left vague on
 * purpose, so that it serves whoever keeps it — how much they wanted to
 * play, or how they felt, to set beside how they fared.
 */
export type Mood = 1 | 2 | 3 | 4 | 5

export const MOODS: readonly Mood[] = [1, 2, 3, 4, 5]

const moodOf = (value: unknown): Mood | undefined => MOODS.find((mood) => mood === value)

/**
 * One press, mood or note in a book, shaped as a line of the book's
 * activity is: its id, when and by whom, what was done, and the day it was
 * done to; a mood or a note says what the day's is now, none where it was
 * taken back.
 */
export type WalkAwayLine = { readonly id: string; readonly at: string; readonly by: MemberId; readonly day: IsoDate } & (
  | { readonly did: "walked-away"; readonly on: StampedOn | undefined }
  | { readonly did: "walk-away-taken-back" }
  | { readonly did: typeof MOOD_SET; readonly mood: Mood | undefined }
  | { readonly did: typeof NOTED; readonly note: string | undefined }
)

/** What a line says beside its day: a mood or a note, `null` where it is none, as JSON says none. */
const sayingOf = (line: WalkAwayLine): Readonly<Record<string, unknown>> => {
  switch (line.did) {
    case MOOD_SET:
      return { mood: line.mood ?? null }
    case NOTED:
      return { note: line.note ?? null }
    case "walked-away":
      return line.on === undefined ? {} : { on: line.on }
    case "walk-away-taken-back":
      return {}
  }
}

const lineText = (line: WalkAwayLine): string => JSON.stringify({ v: LINE_VERSION, id: line.id, at: line.at, by: line.by, did: line.did, day: line.day, ...sayingOf(line) })

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> => typeof value === "object" && value !== null && !Array.isArray(value)

const parsed = (text: string): unknown => {
  try {
    return JSON.parse(text)
  } catch {
    return undefined
  }
}

/** A line as it reads: a press or a note, one a later version wrote in a shape or word this one does not know, or one that does not read at all. */
type LineRead = { readonly type: "read"; readonly line: WalkAwayLine } | { readonly type: "later" } | { readonly type: "broken" }

const dayOf = (value: unknown): IsoDate | undefined => ((found) => (found?.ok === true ? found.value : undefined))(typeof value === "string" ? parseIsoDate(value) : undefined)

/** A line read as a press or a note; one a later version wrote says nothing this one can go by, and is passed over, but one that is no line of any version does not read. */
const lineOf = (text: string): LineRead => {
  const value = parsed(text)
  if (!isRecord(value) || typeof value["v"] !== "number") return { type: "broken" }
  if (value["v"] !== LINE_VERSION) return { type: "later" }
  const { id, at, by, did, note, mood, on } = value
  const day = dayOf(value["day"])
  if (typeof id !== "string" || id === "" || typeof at !== "string" || Number.isNaN(Date.parse(at)) || typeof by !== "string" || day === undefined) return { type: "broken" }
  if (did === NOTED) return note === null || typeof note === "string" ? { type: "read", line: { id, at, by: by as MemberId, did: NOTED, day, note: note === null || note === "" ? undefined : note } } : { type: "broken" }
  if (did === MOOD_SET) return mood === null || moodOf(mood) !== undefined ? { type: "read", line: { id, at, by: by as MemberId, did: MOOD_SET, day, mood: moodOf(mood) } } : { type: "broken" }
  if (did === "walk-away-taken-back") return { type: "read", line: { id, at, by: by as MemberId, did, day } }
  return did === "walked-away" ? { type: "read", line: { id, at, by: by as MemberId, did, day, on: STAMPED_ON.find((each) => each === on) } } : { type: "later" }
}

const readLines = (text: string): readonly { readonly number: number; readonly read: LineRead }[] =>
  text.split("\n").flatMap((line, index) => (line.trim() === "" ? [] : [{ number: index + 1, read: lineOf(line) }]))

/** The lines of a book's walk-aways that do not read, by number: the presses they were are not counted. */
export const unreadableWalkAwayLines = (files: BookFiles): readonly number[] => readLines(files[WALK_AWAYS_LOG] ?? "").flatMap(({ number, read }) => (read.type === "broken" ? [number] : []))

/** A book's lines that read, in the order they were written — by when, not by where a line sits, since two devices' lines come together in no order of time. */
const linesInOrder = (files: BookFiles): readonly WalkAwayLine[] =>
  readLines(files[WALK_AWAYS_LOG] ?? "")
    .flatMap(({ read }) => (read.type === "read" ? [read.line] : []))
    .toSorted((left, right) => Date.parse(left.at) - Date.parse(right.at))

/** What a book's lines say of each day, by day, read off the lines of one kind: the last of a day saying what it is, a day whose last says none having none. */
const lastOfEachDay = <T>(files: BookFiles, said: (line: WalkAwayLine) => { readonly value: T | undefined } | undefined): ReadonlyMap<IsoDate, T> =>
  new Map(
    [...linesInOrder(files).reduce((days, line) => ((saying) => (saying === undefined ? days : new Map(days).set(line.day, saying.value)))(said(line)), new Map<IsoDate, T | undefined>())].flatMap(([day, value]) =>
      value === undefined ? [] : [[day, value] as const],
    ),
  )

/** The days a book says were walked away on, each with what it was when stamped, none where the stamp does not say (`on` unwritten, or a word this version does not know): the last press of a day saying what it is. */
export const walkAwayStampsOf = (files: BookFiles): ReadonlyMap<IsoDate, { readonly on: StampedOn | undefined }> =>
  lastOfEachDay(files, (line) => (line.did === "walked-away" ? { value: { on: line.on } } : line.did === "walk-away-taken-back" ? { value: undefined } : undefined))

/** The days a book says were walked away on. */
export const walkAwaysOf = (files: BookFiles): ReadonlySet<IsoDate> => new Set(walkAwayStampsOf(files).keys())

/** A book's person's mood, by day: a day absent from it was never said of, or was taken back. */
export const walkAwayMoodsOf = (files: BookFiles): ReadonlyMap<IsoDate, Mood> => lastOfEachDay(files, (line) => (line.did === MOOD_SET ? { value: line.mood } : undefined))

/** What a book notes of its days, by day: a day absent from it notes nothing. */
export const walkAwayNotesOf = (files: BookFiles): ReadonlyMap<IsoDate, string> => lastOfEachDay(files, (line) => (line.did === NOTED ? { value: line.note } : undefined))

/** A day a book says something of now: walked away on, its person's mood, what they noted; each none where nothing is said. */
export interface SaidDay {
  readonly day: IsoDate
  /** The day's stamp, where it was walked away on, and what it was stamped on, none where the stamp does not say. */
  readonly stamp: { readonly on: StampedOn | undefined } | undefined
  readonly mood: Mood | undefined
  readonly note: string | undefined
}

/**
 * The days a book says something of now, newest first: walked away on, or
 * with a mood or a note that is not none. A day whose press, mood and note
 * were all taken back says nothing, and is not among them: taking each back
 * is all there is to removing a day, and nothing is ever struck out.
 */
export const saidDaysOf = (files: BookFiles): readonly SaidDay[] => {
  const stamps = walkAwayStampsOf(files)
  const moods = walkAwayMoodsOf(files)
  const notes = walkAwayNotesOf(files)
  return [...new Set([...stamps.keys(), ...moods.keys(), ...notes.keys()])]
    .toSorted((left, right) => (left < right ? 1 : left > right ? -1 : 0))
    .map((day) => ({ day, stamp: stamps.get(day), mood: moods.get(day), note: notes.get(day) }))
}

/** A note as it is kept: its trailing blanks gone, so that a note of blanks alone is none. */
export const keptWalkAwayNote = (typed: string): string => typed.trimEnd()

/** A book's files with one more press, mood or note written in its walk-aways. */
export const withWalkAwayLine = (files: BookFiles, line: WalkAwayLine): BookFiles => {
  const held = files[WALK_AWAYS_LOG] ?? ""
  return { ...files, [WALK_AWAYS_LOG]: `${held === "" || held.endsWith("\n") ? held : `${held}\n`}${lineText(line)}\n` }
}
