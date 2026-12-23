import { describe, expect, test } from "bun:test"

import type { BookSession } from "../../src/application/book-session"
import type { BookId, ListedBook, MemberId } from "../../src/core/book/book"
import type { IsoDate } from "../../src/core/calendar/calendar"
import { Err, Ok } from "../../src/core/result/result"
import { readAhead } from "../../src/ui/features/read-ahead/read-ahead"

const ME = "me" as MemberId

const owned = (id: string): ListedBook => ({ id: id as BookId, title: undefined, members: [{ id: ME, displayName: "me", role: "owner" }] })

/** A session that reads nothing, and says which books it was asked for and how many readings were ever under way at once. */
const watched = (books: readonly ListedBook[]) => {
  const seen: { asked: BookId[]; underWay: number; most: number } = { asked: [], underWay: 0, most: 0 }
  const read = async (bookId: BookId) => {
    seen.asked.push(bookId)
    seen.underWay += 1
    seen.most = Math.max(seen.most, seen.underWay)
    await Promise.resolve()
    seen.underWay -= 1
    return Err({ type: "tally-missing" })
  }
  return { seen, session: { books: async () => Ok(books), read, readViewed: read } as unknown as BookSession }
}

const readingAhead = (session: BookSession) => readAhead({ session, member: ME, businessDay: () => "2026-12-23" as IsoDate })

describe("reading ahead", () => {
  test("asks of the first book alone, one thing at a time, and goes on past what cannot be read", async () => {
    const { seen, session } = watched([owned("first"), owned("second")])
    await readingAhead(session)
    expect(new Set(seen.asked)).toEqual(new Set(["first" as BookId]))
    expect(seen.asked.length).toBe(10)
    expect(seen.most).toBe(1)
  })

  test("asks nothing on a device with no book", async () => {
    const { seen, session } = watched([])
    await readingAhead(session)
    expect(seen.asked).toEqual([])
  })
})
