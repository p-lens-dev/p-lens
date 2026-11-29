import { can, type Capability, type Role } from "../access/role"

export type BookId = string & { readonly __brand: "BookId" }

export type MemberId = string & { readonly __brand: "MemberId" }

export interface Member {
  readonly id: MemberId
  readonly displayName: string
  readonly role: Role
}

/**
 * A book: who it belongs to and who else may read or write it.
 *
 * Nothing the journal can answer is kept here — no balance, no count of tallies,
 * not even its title. The book is its journal files; this is only the cover.
 */
export interface Book {
  readonly id: BookId
  readonly members: readonly Member[]
}

/** A book as it is listed: its cover, and the title its main journal gives it, if it gives one. */
export interface ListedBook extends Book {
  readonly title: string | undefined
}

export const roleIn = (book: Book, member: MemberId): Role | undefined =>
  book.members.find((candidate) => candidate.id === member)?.role

/** Whether a member may do something with a book; a stranger may do nothing. */
export const memberCan = (book: Book, member: MemberId, capability: Capability): boolean => {
  const role = roleIn(book, member)
  return role !== undefined && can(role, capability)
}

/**
 * The book in use: the first this member may write. Nobody is asked which:
 * a tally is recorded there unless another is chosen as it is recorded.
 */
export const bookInUse = (books: readonly Book[], member: MemberId): BookId | undefined => books.find((book) => memberCan(book, member, "write"))?.id

/**
 * The books a person's hearts and marks are read from, the one a new press
 * is written in first: every book of their own, the oldest first — by id,
 * which tells when it was made, so it is the same one however books are put
 * in order, and on every device that holds it. One with no book of their
 * own has the book in use.
 */
export const markedBooksOf = <B extends Book>(books: readonly B[], member: MemberId): readonly B[] => {
  const own = books.filter((book) => roleIn(book, member) === "owner").toSorted((left, right) => (left.id < right.id ? -1 : 1))
  return own.length > 0 ? own : books.filter((book) => book.id === bookInUse(books, member))
}
