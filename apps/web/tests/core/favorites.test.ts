import { describe, expect, test } from "bun:test"

import { FAVORITES_LOG, favoritePresses, favoritesAcross, favoritesOf, keptAmong, withFavorite, type FavoriteLine } from "../../src/core/favorites/favorites"
import type { BookId, MemberId } from "../../src/core/book/book"
import type { BookFiles } from "../../src/core/journal/layout"

const press = (at: string, id: string, kept: boolean, type: "formula" | "distribution" = "formula"): FavoriteLine => ({
  id: `${at}-${id}`,
  at,
  by: "local" as MemberId,
  did: kept ? "favorite-kept" : "favorite-let-go",
  target: { type, id },
})

const pressed = (...lines: readonly FavoriteLine[]): BookFiles => lines.reduce<BookFiles>(withFavorite, {})

describe("a book's favourites", () => {
  test("are what each thing's latest press says, a formula or a 設定配分 alike, and nothing in a book that never kept any", () => {
    expect([...favoritesOf({})]).toEqual([])
    const files = pressed(press("2026-10-01T10:00:00.000Z", "f1", true), press("2026-10-01T10:01:00.000Z", "d1", true, "distribution"), press("2026-10-01T10:02:00.000Z", "f2", true), press("2026-10-01T10:03:00.000Z", "f1", false))
    expect([...favoritesOf(files)].toSorted()).toEqual(["d1", "f2"])
  })

  test("are written a line a press, only ever added to, each line shaped as the activity's are: its id, when, who, what was done and to what", () => {
    const files = pressed(press("2026-10-01T10:00:00.000Z", "f1", true), press("2026-10-01T10:03:00.000Z", "f1", false))
    expect(files[FAVORITES_LOG]).toBe('{"v":1,"id":"2026-10-01T10:00:00.000Z-f1","at":"2026-10-01T10:00:00.000Z","by":"local","did":"favorite-kept","favorite":{"target":"formula","id":"f1"}}\n{"v":1,"id":"2026-10-01T10:03:00.000Z-f1","at":"2026-10-01T10:03:00.000Z","by":"local","did":"favorite-let-go","favorite":{"target":"formula","id":"f1"}}\n')
  })

  test("go by when a press was made, not where its line sits: two devices' lines come together in no order of time", () => {
    const merged = pressed(press("2026-10-02T09:00:00.000Z", "f1", false), press("2026-10-01T09:00:00.000Z", "f1", true))
    expect([...favoritesOf(merged)]).toEqual([])
    const sameMoment = pressed(press("2026-10-02T09:00:00.000Z", "f1", false), press("2026-10-02T09:00:00.000Z", "f1", true))
    expect([...favoritesOf(sameMoment)]).toEqual(["f1"])
  })

  test("pass over a line that does not read, is of another version, or says a word not known, and keep the rest", () => {
    const text = [
      "not json",
      '{"v":2,"id":"a","at":"2026-10-01T10:00:00.000Z","by":"local","did":"favorite-kept","favorite":{"target":"formula","id":"f9"}}',
      '{"v":1,"id":"b","at":"yesterday","by":"local","did":"favorite-kept","favorite":{"target":"formula","id":"f8"}}',
      '{"v":1,"id":"c","at":"2026-10-01T10:00:00.000Z","by":"local","did":"favorite-kept","favorite":{"target":"machine","id":"m1"}}',
      '{"v":1,"id":"d","at":"2026-10-01T10:00:00.000Z","by":"local","did":"favorite-pinned","favorite":{"target":"formula","id":"f7"}}',
      "",
    ].join("\n")
    const files = withFavorite({ [FAVORITES_LOG]: text }, press("2026-10-01T10:05:00.000Z", "f1", true))
    expect([...favoritesOf(files)]).toEqual(["f1"])
  })
})

const T = (hour: string): string => `2026-10-01T${hour}:00:00.000Z`

describe("favourites across a person's books", () => {
  const [kept, letGo] = [pressed(press(T("10"), "f1", true)), pressed(press(T("11"), "f1", false), press(T("11"), "f2", true))]

  test("are what each thing's latest press in any of them says, whatever order the books are in", () => {
    expect([...favoritesAcross([kept, letGo])]).toEqual(["f2"])
    expect([...favoritesAcross([letGo, kept])]).toEqual(["f2"])
  })

  test("a heart kept goes in a book that keeps it by itself already, else in the first, and one let go in every book that keeps it", () => {
    const books = [
      { bookId: "a" as BookId, files: pressed(press(T("10"), "f1", true)) },
      { bookId: "b" as BookId, files: pressed(press(T("10"), "f1", true), press(T("10"), "f2", true)) },
    ]
    const to = (id: string, keeps: boolean): readonly string[] => favoritePresses(books, press(T("12"), id, keeps)).map((each) => each.bookId)
    expect(to("f1", false)).toEqual(["a", "b"])
    expect(to("f2", true)).toEqual(["b"])
    expect(to("f3", true)).toEqual(["a"])
    expect(to("f3", false)).toEqual([])
    expect(favoritePresses([], press(T("12"), "f1", true))).toEqual([])
  })
})

describe("the favourites that choose among a machine's formulas", () => {
  test("are the first of those given that keep one of them, those after not asked", () => {
    expect([...keptAmong([new Set(["other"]), new Set(["b"]), new Set(["a"])], ["a", "b"])]).toEqual(["b"])
  })

  test("are none where none keeps one", () => {
    expect(keptAmong([new Set(["other"])], ["a", "b"]).size).toBe(0)
    expect(keptAmong([], ["a"]).size).toBe(0)
  })
})
