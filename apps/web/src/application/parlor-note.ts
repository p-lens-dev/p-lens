import { roleIn, type BookId, type MemberId } from "../core/book/book"
import { BOOK_SETTINGS_FILE, bookSettingsOf, keptNote, withParlorNote } from "../core/book/settings"
import { Ok, andThen, mapOk } from "../core/result/result"
import type { BookSession } from "./book-session"
import type { Outcome } from "./errors"

/** What the owner of a book notes of a parlor for themselves: theirs to read and write, blank where nothing is noted; or a book of somebody else's, whose notes are not shown. */
export type ParlorNote = { readonly type: "own"; readonly text: string } | { readonly type: "others" }

/** What is noted of a parlor in a book, read from its settings without opening the book in hledger. */
export const loadParlorNote = async (session: BookSession, bookId: BookId, member: MemberId, parlorName: string): Promise<Outcome<ParlorNote>> =>
  andThen(await session.stored(bookId), ({ book, files }): Outcome<ParlorNote> =>
    roleIn(book, member) === "owner"
      ? mapOk(bookSettingsOf(files[BOOK_SETTINGS_FILE]), (settings) => ({ type: "own", text: settings.parlorNotes[parlorName] ?? "" }))
      : Ok({ type: "others" }),
  )

/** What setting a note came to: written into the book, or left alone as what it says already. */
export type ParlorNoteSet = "written" | "unchanged"

/**
 * What the owner notes of a parlor, written into the book's settings as one
 * change to that book — kept in its history, backed up and carried to its
 * other devices like any other, every other parlor and setting left as it
 * was — where it is not what the book keeps already.
 */
export const setParlorNote = async (session: BookSession, bookId: BookId, parlorName: string, note: string): Promise<Outcome<ParlorNoteSet>> => {
  const kept = andThen(await session.stored(bookId), (stored) => bookSettingsOf(stored.files[BOOK_SETTINGS_FILE]))
  if (!kept.ok) return kept
  if ((kept.value.parlorNotes[parlorName] ?? "") === keptNote(note)) return Ok("unchanged")
  const written = await session.write(bookId, async (_journal, stored) =>
    mapOk(withParlorNote(stored.files[BOOK_SETTINGS_FILE], parlorName, note), (settings) => ({ files: { ...stored.files, [BOOK_SETTINGS_FILE]: settings }, intent: { type: "parlor-note-set" as const, parlor: parlorName } })),
  )
  return mapOk(written, () => "written" as const)
}
