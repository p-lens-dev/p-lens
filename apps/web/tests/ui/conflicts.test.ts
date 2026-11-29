import { describe, expect, test } from "bun:test"

import type { Book, BookId, MemberId } from "../../src/core/book/book"
import { conflictsToSettle } from "../../src/ui/features/sync/conflicts"

const ME = "me" as MemberId

const book = (id: string, role: "owner" | "editor" | "viewer"): Book => ({ id: id as BookId, members: [{ id: ME, displayName: "me", role }] })

describe("the conflicts a person is told of", () => {
  const books = [book("shared", "editor"), book("mine", "owner"), book("read", "viewer"), book("well", "owner")]

  test("are those they may settle, in the books' order, each with where it is settled", () => {
    const standings = new Map([
      ["mine" as BookId, { type: "conflict" as const }],
      ["shared" as BookId, { type: "conflict" as const }],
      ["read" as BookId, { type: "conflict" as const }],
      ["well" as BookId, { type: "synced" as const }],
    ])
    expect(conflictsToSettle(books, standings, ME)).toEqual([
      { bookId: "shared" as BookId, section: "sharing" },
      { bookId: "mine" as BookId, section: "sync" },
    ])
  })

  test("are none where no book is in conflict, or is on a line at all", () => {
    expect(conflictsToSettle(books, new Map(), ME)).toEqual([])
    expect(conflictsToSettle(books, new Map([["mine" as BookId, { type: "unreachable" as const }]]), ME)).toEqual([])
  })
})
