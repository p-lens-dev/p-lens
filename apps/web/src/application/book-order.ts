import type { BookId } from "../core/book/book"
import { exchangedWithNext } from "../core/book/order"
import { mapOk } from "../core/result/result"
import type { BookSession } from "./book-session"
import type { Outcome } from "./errors"

/**
 * Swap a book with the next in the list, whoever's either is: the order is
 * the device's and is kept there (`keep`), nothing being written into any
 * book — the first writable book is the one recorded to by default.
 */
export const swapWithNext = async (session: BookSession, bookId: BookId, keep: (ids: readonly BookId[]) => void): Promise<Outcome<void>> =>
  mapOk(await session.books(), (books) => keep(exchangedWithNext(books.map((book) => book.id), bookId)))
