import { describe, expect, test } from "bun:test"

import type { Book, BookId, MemberId } from "../../src/core/book/book"
import { troublesOf } from "../../src/ui/features/sync/troubles"

const ME = "me" as MemberId

const book = (id: string, role: "owner" | "editor" | "viewer"): Book => ({ id: id as BookId, members: [{ id: ME, displayName: "me", role }] })

describe("the lines that go no further, as a person is told of them", () => {
  const books = [book("shared", "editor"), book("mine", "owner"), book("read", "viewer"), book("well", "owner")]

  test("are the conflicts they may settle, in the books' order, each with where it is settled", () => {
    const standings = new Map([
      ["mine" as BookId, { type: "conflict" as const }],
      ["shared" as BookId, { type: "conflict" as const }],
      ["read" as BookId, { type: "conflict" as const }],
      ["well" as BookId, { type: "synced" as const }],
    ])
    expect(troublesOf(books, standings, ME)).toEqual([
      { bookId: "shared" as BookId, what: "conflict", section: "sharing" },
      { bookId: "mine" as BookId, what: "conflict", section: "sync" },
    ])
  })

  test("are a line stopped or lacking a change whatever the person may do, after any conflict", () => {
    const standings = new Map([
      ["shared" as BookId, { type: "stopped" as const }],
      ["read" as BookId, { type: "lacking" as const }],
      ["mine" as BookId, { type: "conflict" as const }],
    ])
    expect(troublesOf(books, standings, ME)).toEqual([
      { bookId: "mine" as BookId, what: "conflict", section: "sync" },
      { bookId: "shared" as BookId, what: "stopped", section: "sharing" },
      { bookId: "read" as BookId, what: "stopped", section: "sharing" },
    ])
  })

  test("are none where every line goes on, or no book is on one", () => {
    expect(troublesOf(books, new Map(), ME)).toEqual([])
    expect(troublesOf(books, new Map([["mine" as BookId, { type: "unreachable" as const }]]), ME)).toEqual([])
  })
})
