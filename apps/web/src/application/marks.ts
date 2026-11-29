import type { MemberId } from "../core/book/book"
import type { MyMarks } from "../core/formula/standing"
import { markPresses, marksAcross, pressOf, withMarkLine, type MarkLine, type MarkPress } from "../core/marks/marks"
import { Err, Ok, mapOk } from "../core/result/result"
import type { BookSession } from "./book-session"
import { markTarget } from "./catalog"
import type { Outcome } from "./errors"
import { readMarkedBooks, type Pressing } from "./marked-books"

/** What a member holds on each formula and 設定配分 they marked, as their books say between them. */
export const loadMarks = async (session: BookSession, member: MemberId): Promise<Outcome<ReadonlyMap<string, MyMarks>>> => {
  const books = await session.books()
  return books.ok ? Ok(marksAcross((await readMarkedBooks(session, books.value, member)).map((book) => book.files), member)) : books
}

/** One book's line of a press: told to the shared catalog under that book's voter, which may refuse it, then written in the book. */
const pressIn = async (pressing: Pressing, { bookId, press }: MarkPress): Promise<Outcome<void>> => {
  const { mark, on } = pressOf(press.did)
  const told = await markTarget(pressing.catalog, press.target, mark, on, await pressing.voterOf(bookId, press.by))
  if (!told.ok) return told
  const written = await pressing.session.write(bookId, async (_journal, stored) =>
    Ok({ files: withMarkLine(stored.files, { ...press, id: pressing.newId() }), intent: { type: "mark-pressed", did: press.did, target: press.target.type, id: press.target.id } }),
  )
  return mapOk(written, () => undefined)
}

/**
 * A press of a mark, in each of the person's books it is to be written in
 * (`markPresses`), one after another, the first refused stopping the rest.
 * The catalog is told here and nowhere else — a book's marks read on
 * another device, from a backup or off its line are only read, and never
 * sent again.
 */
export const pressMark = async (pressing: Pressing, press: Omit<MarkLine, "id">): Promise<Outcome<void>> => {
  const books = await pressing.session.books()
  if (!books.ok) return books
  const marked = await readMarkedBooks(pressing.session, books.value, press.by)
  if (marked.length === 0) return Err({ type: "forbidden", capability: "write" })
  return markPresses(marked, press).reduce<Promise<Outcome<void>>>(async (before, each) => ((done) => (done.ok ? pressIn(pressing, each) : done))(await before), Promise.resolve(Ok(undefined)))
}
