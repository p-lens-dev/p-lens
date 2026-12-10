import { ACTIVITY_LOG, activityOfText } from "../core/activity/activity"
import { memberCan, type BookId, type MemberId } from "../core/book/book"
import { businessDayOf, type BusinessDayTurn, type IsoDate } from "../core/calendar/calendar"
import { unplayedGrownBy, type Ground } from "../core/pasture/pasture"
import { Ok, mapOk } from "../core/result/result"
import { TALLY_TAGS } from "../core/tally/tally"
import { keptWalkAwayNote, saidDaysOf, walkAwayNotesOf, walkAwaysOf, walkAwayMoodsOf, withWalkAwayLine, type Mood, type SaidDay, type StampedOn, type WalkAwayLine } from "../core/walk-away/walk-away"
import { tallyHeadsRequest } from "../hledger/query/requests"
import { untaggedTerm } from "../hledger/query/terms"
import type { BookSession } from "./book-session"
import type { Outcome } from "./errors"
import { fromHledger } from "./lift"

/** What a book's pasture grows from, and whether the person may say which days they walked away on, or only look. */
export interface PastureGround {
  readonly ground: Ground
  readonly access: "write" | "read"
}

const earliestOf = (days: Iterable<IsoDate>): IsoDate | undefined => [...days].reduce<IsoDate | undefined>((sofar, day) => (sofar === undefined || day < sofar ? day : sofar), undefined)

/** The business day a book was made on, as its activity says; none where its activity has no such line. */
const madeOn = (activity: string, turn: BusinessDayTurn): IsoDate | undefined =>
  ((line) => (line === undefined ? undefined : businessDayOf(new Date(line.at), turn)))(activityOfText(activity).find((line) => line.did === "book-created"))

/**
 * What a book's pasture grows from: the days its own tallies were played on —
 * those that name no sender, for the pasture is its person's — asked of
 * hledger once, whatever the days shown; the days walked away on, read from
 * its walk-aways; and the day it began: the day it was made, or the day of
 * its first play where that is earlier, as in a book plays were taken into,
 * or today where its activity does not say when it was made — unless the
 * person chose the day it begins on; and whether today, not played, has
 * grown yet, by the moment given.
 */
export const loadPastureGround = (session: BookSession, bookId: BookId, member: MemberId, now: Date, turn: BusinessDayTurn, chosenBegan: IsoDate | undefined): Promise<Outcome<PastureGround>> => {
  const today = businessDayOf(now, turn)
  return session.read(bookId, async (journal, stored) =>
    mapOk(fromHledger(await journal.ask(tallyHeadsRequest(untaggedTerm(TALLY_TAGS.senderId)))), (page): PastureGround => {
      const played: ReadonlySet<IsoDate> = new Set(page.items.map((head) => head.tdate as IsoDate))
      return {
        ground: { began: chosenBegan ?? earliestOf([...played, madeOn(stored.files[ACTIVITY_LOG] ?? "", turn) ?? today]) ?? today, beganChosen: chosenBegan !== undefined, played, walkedAway: walkAwaysOf(stored.files), today, todayGrown: unplayedGrownBy(today, now) },
        access: memberCan(stored.book, member, "write") ? "write" : "read",
      }
    }),
  )
}

/** A day stamped walked away on, as what it was, or its stamp taken back, written in the book's walk-aways as one change to that book. */
export const pressWalkAway = async (session: BookSession, bookId: BookId, press: { readonly day: IsoDate; readonly stamp: StampedOn | undefined; readonly by: MemberId; readonly at: string; readonly id: string }): Promise<Outcome<void>> => {
  const said = { id: press.id, at: press.at, by: press.by, day: press.day }
  const line: WalkAwayLine = press.stamp === undefined ? { ...said, did: "walk-away-taken-back" } : { ...said, did: "walked-away", on: press.stamp }
  const written = await session.write(bookId, async (_journal, stored) => Ok({ files: withWalkAwayLine(stored.files, line), intent: { type: "walk-away-pressed" as const, did: line.did, day: press.day } }))
  return mapOk(written, () => undefined)
}

/** What a book says of a day of its pasture beyond what grew: its person's mood, and what they noted, each none where nothing is said; and whether this person may say it too, or only read it. */
export interface WalkAwayDay {
  readonly mood: Mood | undefined
  readonly note: string | undefined
  readonly access: "write" | "read"
}

/** What a book says of a day, read from its walk-aways without opening the book in hledger: nothing of its tallies is asked. */
export const loadWalkAwayDay = async (session: BookSession, bookId: BookId, member: MemberId, day: IsoDate): Promise<Outcome<WalkAwayDay>> =>
  mapOk(await session.stored(bookId), ({ book, files }): WalkAwayDay => ({ mood: walkAwayMoodsOf(files).get(day), note: walkAwayNotesOf(files).get(day), access: memberCan(book, member, "write") ? "write" : "read" }))

/** What saying something of a day came to: written into the book, or left alone as what it says already. */
export type WalkAwaySaid = "written" | "unchanged"

/** Who says something of a day, and when, with the line's own id. */
interface Saying {
  readonly day: IsoDate
  readonly by: MemberId
  readonly at: string
  readonly id: string
}

/** The person's mood on a day, written in the book's walk-aways as one change to that book, where it is not what the book says of the day already; none takes it back. */
export const setWalkAwayMood = async (session: BookSession, bookId: BookId, saying: Saying & { readonly mood: Mood | undefined }): Promise<Outcome<WalkAwaySaid>> => {
  const kept = await session.stored(bookId)
  if (!kept.ok) return kept
  if (walkAwayMoodsOf(kept.value.files).get(saying.day) === saying.mood) return Ok("unchanged")
  const written = await session.write(bookId, async (_journal, stored) =>
    Ok({ files: withWalkAwayLine(stored.files, { id: saying.id, at: saying.at, by: saying.by, did: "mood-set", day: saying.day, mood: saying.mood }), intent: { type: "walk-away-mood-set" as const, day: saying.day } }),
  )
  return mapOk(written, () => "written" as const)
}

/** What a book notes of a day, written in its walk-aways as one change to that book, where it is not what the book notes of the day already; a blank note takes it back. */
export const noteWalkAway = async (session: BookSession, bookId: BookId, saying: Saying & { readonly text: string }): Promise<Outcome<WalkAwaySaid>> => {
  const note = ((kept) => (kept === "" ? undefined : kept))(keptWalkAwayNote(saying.text))
  const kept = await session.stored(bookId)
  if (!kept.ok) return kept
  if (walkAwayNotesOf(kept.value.files).get(saying.day) === note) return Ok("unchanged")
  const written = await session.write(bookId, async (_journal, stored) =>
    Ok({ files: withWalkAwayLine(stored.files, { id: saying.id, at: saying.at, by: saying.by, did: "noted", day: saying.day, note }), intent: { type: "walk-away-noted" as const, day: saying.day } }),
  )
  return mapOk(written, () => "written" as const)
}

/** The days a book says something of, newest first, read from its walk-aways without opening the book in hledger: nothing of its tallies is asked. */
export const loadSaidDays = async (session: BookSession, bookId: BookId): Promise<Outcome<readonly SaidDay[]>> => mapOk(await session.stored(bookId), ({ files }) => saidDaysOf(files))
