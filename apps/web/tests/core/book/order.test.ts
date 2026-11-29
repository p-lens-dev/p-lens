import { describe, expect, test } from "bun:test"

import type { BookId } from "../../../src/core/book/book"
import { exchangedWithNext, onDevice } from "../../../src/core/book/order"

const ids = (...given: readonly string[]): readonly BookId[] => given as BookId[]

const books = (...given: readonly string[]): readonly { readonly id: BookId }[] => ids(...given).map((id) => ({ id }))

describe("the order books are listed in", () => {
  test("is as they came until a person puts them in one on the device, the books it does not name after those it does", () => {
    expect(onDevice(books("a", "b", "c"), undefined)).toEqual(books("a", "b", "c"))
    expect(onDevice(books("a", "b", "c"), ids("c", "gone", "a"))).toEqual(books("c", "a", "b"))
  })
})

describe("exchanging a book with the one after it", () => {
  test("moves the two alone, and leaves the list as it was for the last book, or one not in it", () => {
    expect(exchangedWithNext(ids("a", "b", "c"), "a" as BookId)).toEqual(ids("b", "a", "c"))
    expect(exchangedWithNext(ids("a", "b", "c"), "b" as BookId)).toEqual(ids("a", "c", "b"))
    expect(exchangedWithNext(ids("a", "b", "c"), "c" as BookId)).toEqual(ids("a", "b", "c"))
    expect(exchangedWithNext(ids("a", "b", "c"), "z" as BookId)).toEqual(ids("a", "b", "c"))
    expect(exchangedWithNext(ids(), "z" as BookId)).toEqual(ids())
  })
})
