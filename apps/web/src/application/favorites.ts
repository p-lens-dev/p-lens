import { markedBooksOf, type MemberId } from "../core/book/book"
import { favoritePresses, favoritesAcross, favoritesOf, withFavorite, type FavoriteLine, type FavoritePress } from "../core/favorites/favorites"
import { Err, Ok } from "../core/result/result"
import type { BookSession } from "./book-session"
import { markTarget } from "./catalog"
import type { Outcome } from "./errors"
import { readBooks, readMarkedBooks, type Pressing } from "./marked-books"

/** The formulas and 設定配分 kept handy: in a person's own books between them, and in each other book on the device, in the books' order. */
export interface Favorites {
  readonly own: ReadonlySet<string>
  readonly others: readonly ReadonlySet<string>[]
}

/** What the device's books keep as favourites. A book that cannot be read is left out: it has no say in what is chosen, and the rest still do. */
export const loadFavorites = async (session: BookSession, member: MemberId): Promise<Outcome<Favorites>> => {
  const books = await session.books()
  if (!books.ok) return books
  const own = markedBooksOf(books.value, member)
  const [ownRead, othersRead] = await Promise.all([readBooks(session, own), readBooks(session, books.value.filter((book) => !own.includes(book)))])
  return Ok({ own: favoritesAcross(ownRead.map((book) => book.files)), others: othersRead.map((book) => favoritesOf(book.files)) })
}

/** One book's line of a press: written in the book, then told to the shared catalog under that book's voter, which counts it. */
const pressIn = async (pressing: Pressing, { bookId, press }: FavoritePress): Promise<Outcome<void>> => {
  const written = await pressing.session.write(bookId, async (_journal, stored) =>
    Ok({
      files: withFavorite(stored.files, { ...press, id: pressing.newId() }),
      intent: { type: press.did, target: press.target.type, id: press.target.id },
    }),
  )
  return written.ok ? markTarget(pressing.catalog, press.target, "favorite", press.did === "favorite-kept", await pressing.voterOf(bookId, press.by)) : written
}

/**
 * A press of the heart, in each of the person's books it is to be written
 * in (`favoritePresses`), one after another, the first refused stopping the
 * rest. The catalog is told here and nowhere else — a book's favourites
 * read on another device, from a backup or off its line are only read, and
 * never sent again.
 */
export const pressFavorite = async (pressing: Pressing, press: Omit<FavoriteLine, "id">): Promise<Outcome<void>> => {
  const books = await pressing.session.books()
  if (!books.ok) return books
  const marked = await readMarkedBooks(pressing.session, books.value, press.by)
  if (marked.length === 0) return Err({ type: "forbidden", capability: "write" })
  return favoritePresses(marked, press).reduce<Promise<Outcome<void>>>(async (before, each) => ((done) => (done.ok ? pressIn(pressing, each) : done))(await before), Promise.resolve(Ok(undefined)))
}
