import type { BookId } from "./book"

/**
 * Books in the order a person put them in on this device: those it names
 * first, as it names them, then the rest as they came. None named, they
 * stand as they came.
 */
export const onDevice = <B extends { readonly id: BookId }>(books: readonly B[], placed: readonly BookId[] | undefined): readonly B[] =>
  placed === undefined ? books : [...placed.flatMap((id) => books.filter((book) => book.id === id)), ...books.filter((book) => !placed.includes(book.id))]

/** A list with one book and the one after it exchanged: as it was where it is the last, or is not in the list. */
export const exchangedWithNext = (ids: readonly BookId[], id: BookId): readonly BookId[] => {
  const next = ids[ids.indexOf(id) + 1]
  return !ids.includes(id) || next === undefined ? ids : ids.map((each) => (each === id ? next : each === next ? id : each))
}
