import { markedBooksOf, type BookId, type ListedBook, type MemberId } from "../core/book/book"
import type { BookFiles } from "../core/journal/layout"
import type { Catalog } from "../catalog/port/catalog"
import type { BookSession } from "./book-session"
import type { VoterOf } from "./voter"

/** A book a person's hearts and marks are in, with its files. */
export interface MarkedBook {
  readonly bookId: BookId
  readonly files: BookFiles
}

/** What a press of a heart or a mark is told to and written by. */
export interface Pressing {
  readonly session: BookSession
  readonly catalog: Catalog
  readonly voterOf: VoterOf
  readonly newId: () => string
}

/** Books with their files as they are stored, without opening any in hledger; one that cannot be read is left out. */
export const readBooks = async (session: BookSession, books: readonly ListedBook[]): Promise<readonly MarkedBook[]> =>
  (await Promise.all(books.map(async (book) => ({ bookId: book.id, stored: await session.stored(book.id) })))).flatMap(({ bookId, stored }) => (stored.ok ? [{ bookId, files: stored.value.files }] : []))

/** The books a person's hearts and marks are read from, the one a new press is written in first. */
export const readMarkedBooks = (session: BookSession, books: readonly ListedBook[], member: MemberId): Promise<readonly MarkedBook[]> => readBooks(session, markedBooksOf(books, member))
