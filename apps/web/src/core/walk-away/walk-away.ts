import type { MemberId } from "../book/book"
import { parseIsoDate, type IsoDate } from "../calendar/calendar"
import type { BookFiles } from "../journal/layout"

/**
 * Where a book says on which days its person walked away: wanted to play
 * and did not, left a parlor without playing, or played and stopped before
 * chasing it — one line of JSON a press, oldest first and only ever added
 * to, so what each of two devices added comes together as lines do in a
 * journal. What the days are now is these lines read through
 * (`walkAwaysOf`). It is the book's own record of what was pressed, which
 * is why the book's activity says nothing of it. No journal includes it,
 * so hledger passes it by.
 */
export const WALK_AWAYS_LOG = "logs/walk-aways.jsonl"

/** The version of a line's own shape, written on each line as the activity's is; a line of another version is passed over. */
const LINE_VERSION = 1

/** What a press did, as the word its line says it in: a day said to be one walked away on, or that taken back. */
export type WalkAwayDeed = "walked-away" | "walk-away-taken-back"

const DEEDS: readonly WalkAwayDeed[] = ["walked-away", "walk-away-taken-back"]

/** One press in a book, shaped as a line of the book's activity is: its id, when and by whom, what was done, and the day it was done to. */
export interface WalkAwayLine {
  readonly id: string
  readonly at: string
  readonly by: MemberId
  readonly did: WalkAwayDeed
  readonly day: IsoDate
}

/** The word for a day said to be walked away on, or taken back. */
export const walkAwayDeedOf = (on: boolean): WalkAwayDeed => (on ? "walked-away" : "walk-away-taken-back")

const lineText = (line: WalkAwayLine): string => JSON.stringify({ v: LINE_VERSION, id: line.id, at: line.at, by: line.by, did: line.did, day: line.day })

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> => typeof value === "object" && value !== null && !Array.isArray(value)

const parsed = (text: string): unknown => {
  try {
    return JSON.parse(text)
  } catch {
    return undefined
  }
}

/** A line as it reads: a press, one a later version wrote in a shape or word this one does not know, or one that does not read at all. */
type LineRead = { readonly type: "press"; readonly line: WalkAwayLine } | { readonly type: "later" } | { readonly type: "broken" }

const dayOf = (value: unknown): IsoDate | undefined => ((found) => (found?.ok === true ? found.value : undefined))(typeof value === "string" ? parseIsoDate(value) : undefined)

/** A line read as a press; one a later version wrote says nothing this one can go by, and is passed over, but one that is no line of any version does not read. */
const lineOf = (text: string): LineRead => {
  const value = parsed(text)
  if (!isRecord(value) || typeof value["v"] !== "number") return { type: "broken" }
  if (value["v"] !== LINE_VERSION) return { type: "later" }
  const { id, at, by, did } = value
  const day = dayOf(value["day"])
  if (typeof id !== "string" || id === "" || typeof at !== "string" || Number.isNaN(Date.parse(at)) || typeof by !== "string" || day === undefined) return { type: "broken" }
  const deed = DEEDS.find((each) => each === did)
  return deed === undefined ? { type: "later" } : { type: "press", line: { id, at, by: by as MemberId, did: deed, day } }
}

const readLines = (text: string): readonly { readonly number: number; readonly read: LineRead }[] =>
  text.split("\n").flatMap((line, index) => (line.trim() === "" ? [] : [{ number: index + 1, read: lineOf(line) }]))

/** The lines of a book's walk-aways that do not read, by number: the presses they were are not counted. */
export const unreadableWalkAwayLines = (files: BookFiles): readonly number[] => readLines(files[WALK_AWAYS_LOG] ?? "").flatMap(({ number, read }) => (read.type === "broken" ? [number] : []))

/**
 * The days a book says were walked away on: its lines made in the order
 * they were pressed — by when, not by where a line sits, since two
 * devices' lines come together in no order of time — the last press of a
 * day saying what it is.
 */
export const walkAwaysOf = (files: BookFiles): ReadonlySet<IsoDate> =>
  new Set(
    [
      ...readLines(files[WALK_AWAYS_LOG] ?? "")
        .flatMap(({ read }) => (read.type === "press" ? [read.line] : []))
        .toSorted((left, right) => Date.parse(left.at) - Date.parse(right.at))
        .reduce((days, line) => new Map(days).set(line.day, line.did === "walked-away"), new Map<IsoDate, boolean>()),
    ].flatMap(([day, on]) => (on ? [day] : [])),
  )

/** A book's files with one more press written in its walk-aways. */
export const withWalkAwayLine = (files: BookFiles, line: WalkAwayLine): BookFiles => {
  const held = files[WALK_AWAYS_LOG] ?? ""
  return { ...files, [WALK_AWAYS_LOG]: `${held === "" || held.endsWith("\n") ? held : `${held}\n`}${lineText(line)}\n` }
}
