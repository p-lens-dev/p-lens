import { describe, expect, test } from "bun:test"

import { shareMeasuredOf, SPINS_MEASURED } from "../../../src/core/pachinko/own-share"
import { shareGoneBy, unsaidShare } from "../../../src/ui/features/pachinko/formulas/sheet-typed"

/** A spin wins 14 balls, so that 250 of them last 250 / 14 spins at the border. */
const FIGURES = { roundChanceOneIn: 10, payoutPerRound: 140, totalChanceOneIn: undefined, spinsPerHour: undefined }

describe("the share played with one's own balls", () => {
  test("is what cash did not pay for", () => {
    const cashForAll = (SPINS_MEASURED * 1000) / (250 / 14)
    expect([0, 0.35, 1].map((inCash) => shareMeasuredOf(FIGURES, -cashForAll * inCash))).toEqual([1, 0.65, 0])
  })

  test("is the machine's own until another is typed, one of nothing at all too", () => {
    expect([shareGoneBy("", 0.71), shareGoneBy(" ", 0.71), shareGoneBy("0", 0.71), shareGoneBy("40", 0.71)]).toEqual(["71", "71", "0", "40"])
    expect(unsaidShare("0")).toBe(false)
  })
})
