import { memberCan, roleIn, type Book, type BookId, type MemberId } from "../../../core/book/book"
import type { LineStanding } from "../../../crossing"

/** A book in conflict that this person may settle, and the settings it is settled in: a book of their own where their devices are synced, another's where it is shared. */
export interface ConflictToSettle {
  readonly bookId: BookId
  readonly section: "sync" | "sharing"
}

/** The books in conflict a person may settle, in the books' order. One they may only read waits on somebody else, and is none of these. */
export const conflictsToSettle = (books: readonly Book[], standings: ReadonlyMap<BookId, Pick<LineStanding, "type">>, member: MemberId): readonly ConflictToSettle[] =>
  books
    .filter((book) => standings.get(book.id)?.type === "conflict" && memberCan(book, member, "write"))
    .map((book) => ({ bookId: book.id, section: roleIn(book, member) === "owner" ? "sync" : "sharing" }))
