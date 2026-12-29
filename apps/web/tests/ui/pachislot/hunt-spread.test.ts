import { describe, expect, test } from "bun:test"

import { placesOf } from "../../../src/ui/features/pachislot/hunt-spread"

describe("the line hypotheses' figures are drawn on", () => {
  test("runs from the lowest to the highest, with nothing's place between", () => {
    expect(placesOf([-100, 300, 100])).toEqual({ from: -100, to: 300, zero: 25, points: [0, 100, 50] })
  })

  test("always reaches ¥0, so that every figure below it is seen to be", () => {
    expect(placesOf([-400, -100])).toEqual({ from: -400, to: 0, zero: 100, points: [0, 75] })
    expect(placesOf([100, 200])).toEqual({ from: 0, to: 200, zero: 0, points: [50, 100] })
  })

  test("is none where there is nothing to draw", () => {
    expect([placesOf([]), placesOf([0, 0])]).toEqual([undefined, undefined])
  })
})
