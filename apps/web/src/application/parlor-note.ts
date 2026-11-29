import { memberCan, type BookId, type MemberId } from "../core/book/book"
import { BOOK_SETTINGS_FILE, bookSettingsOf, keptNote, withParlorNote } from "../core/book/settings"
import { Ok, andThen, mapOk } from "../core/result/result"
import type { BookSession } from "./book-session"
import type { Outcome } from "./errors"

/** What a book notes of a parlor, blank where nothing is noted, for everyone who may read the book: to write too, or to read alone. */
export interface ParlorNote {
  readonly text: string
  readonly access: "write" | "read"
}

/** What is noted of a parlor in a book, read from its settings without opening the book in hledger. */
export const loadParlorNote = async (session: BookSession, bookId: BookId, member: MemberId, parlorName: string): Promise<Outcome<ParlorNote>> =>
  andThen(await session.stored(bookId), ({ book, files }): Outcome<ParlorNote> =>
    mapOk(bookSettingsOf(files[BOOK_SETTINGS_FILE]), (settings) => ({ text: settings.parlorNotes[parlorName] ?? "", access: memberCan(book, member, "write") ? "write" : "read" })),
  )

/** What setting a note came to: written into the book, or left alone as what it says already. */
export type ParlorNoteSet = "written" | "unchanged"

/**
 * What a book notes of a parlor, written into the book's settings as one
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
