import { describe, expect, test } from "bun:test"

import { middleOf } from "../../../src/core/pachislot/middle"

describe("the middle of several outlines", () => {
  test("is the one least far from all the others, wherever it is listed", () => {
    expect(middleOf([[0, 0], [50, 40], [25, 20], [26, 20]])).toBe(2)
    expect(middleOf([[50], [10], [25]])).toBe(2)
  })

  test("is not drawn to one far out, as a mean would be", () => {
    expect(middleOf([[10], [12], [11], [900]])).toBe(1)
  })

  test("is the earlier of two as near, and none of none", () => {
    expect(middleOf([[1], [2]])).toBe(0)
    expect(middleOf([])).toBeUndefined()
  })
})
