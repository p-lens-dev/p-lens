import type { BookId, MemberId } from "../core/book/book"

/**
 * The name a member of a book is counted under in the shared catalog: the
 * same wherever the book is opened, so a person's devices that hold the
 * book are one voter between them, and telling nothing of the book.
 */
export type VoterOf = (bookId: BookId, member: MemberId) => Promise<string>
