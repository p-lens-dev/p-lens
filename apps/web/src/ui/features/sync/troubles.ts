import { memberCan, roleIn, type Book, type BookId, type MemberId } from "../../../core/book/book"
import type { LineStanding } from "../../../crossing"

/** A book whose line goes no further, what stands in its way, and the settings that say so: a book of one's own where its devices are synced, another's where it is shared. */
export interface Trouble {
  readonly bookId: BookId
  readonly what: "conflict" | "stopped"
  readonly section: "sync" | "sharing"
}

/** Whether a line goes no further on its own: what its standing says is said in red. */
export const isTrouble = (type: LineStanding["type"]): boolean => type === "conflict" || type === "stopped" || type === "lacking"

/**
 * The books whose lines go no further, conflicts first, in the books' order.
 * A conflict a person may only read waits on somebody else, and is none of
 * these.
 */
export const troublesOf = (books: readonly Book[], standings: ReadonlyMap<BookId, Pick<LineStanding, "type">>, member: MemberId): readonly Trouble[] => {
  const troubles = books.flatMap((book): Trouble[] => {
    const type = standings.get(book.id)?.type
    if (type === undefined || !isTrouble(type) || (type === "conflict" && !memberCan(book, member, "write"))) return []
    return [{ bookId: book.id, what: type === "conflict" ? "conflict" : "stopped", section: roleIn(book, member) === "owner" ? "sync" : "sharing" }]
  })
  return [...troubles.filter((trouble) => trouble.what === "conflict"), ...troubles.filter((trouble) => trouble.what !== "conflict")]
}
