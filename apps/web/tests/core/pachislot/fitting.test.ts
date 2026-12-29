import type { PathDto } from "@p-lens/contracts/pachislot"
import { describe, expect, test } from "bun:test"

import { fitsOf, stretchOf, tellsNothing } from "../../../src/core/pachislot/fitting"

const from = (sinceAt: number, legs: PathDto["legs"]): PathDto => ({ start: { sinceTrigger: sinceAt, sinceAt, misses: 0, afterReset: false }, legs })

describe("how near the best each likelihood comes", () => {
  test("is a whole for the best and a share of it for the rest, nothing where the play could not have gone so", () => {
    const [best, half, never] = fitsOf([-900, -900 + Math.log(0.5), Number.NEGATIVE_INFINITY])
    expect([best, never]).toEqual([1, 0])
    expect(half).toBeCloseTo(0.5, 12)
    expect(fitsOf([Number.NEGATIVE_INFINITY])).toEqual([0])
  })

  test("tells nothing where all are about as good", () => {
    expect([tellsNothing([1, 0.99, 0.96]), tellsNothing([1, 0.9])]).toEqual([true, false])
  })
})

describe("what a play came to", () => {
  test("is one stretch won or left, by the games since the last AT, or several", () => {
    expect(stretchOf(from(340, [{ games: 10, end: "won-at" }]))).toEqual({ type: "won", from: 340, to: 350 })
    expect(stretchOf(from(340, [{ games: 260, end: "going" }]))).toEqual({ type: "left", from: 340, to: 600 })
    for (const path of [undefined, from(0, []), from(0, [{ games: 10, end: "missed" }]), from(0, [{ games: 10, end: "won-at" }, { games: 5, end: "going" }])]) expect(stretchOf(path)).toEqual({ type: "several" })
  })
})
