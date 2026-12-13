import { describe, expect, test } from "bun:test"

import { borderMarkOf } from "../../../src/core/pachinko/border-standing"

const AT_18 = { balls: (100 * 250) / 18, rentedPerThousand: 250 }
const MEASURED = { spins: 100, ...AT_18, minutes: 120 }
const at18 = (spins: number, minutes: number | undefined) => ({ spins, balls: (spins * 250) / 18, rentedPerThousand: 250, minutes })

describe("where a play stands against its border", () => {
  test("is graded by what a spin is worth over an hour of 200 spins", () => {
    expect(borderMarkOf(25, MEASURED)).toEqual({ standing: "above", grade: "crowned" })
    expect(borderMarkOf(24.99, MEASURED)).toEqual({ standing: "above", grade: "shining" })
    expect(borderMarkOf(20, MEASURED)).toEqual({ standing: "above", grade: "shining" })
    expect(borderMarkOf(19.99, MEASURED)).toEqual({ standing: "above", grade: "outstanding" })
    expect(borderMarkOf(15, MEASURED)).toEqual({ standing: "above", grade: "outstanding" })
    expect(borderMarkOf(14.99, MEASURED)).toEqual({ standing: "above", grade: "excellent" })
    expect(borderMarkOf(10, MEASURED)).toEqual({ standing: "above", grade: "excellent" })
    expect(borderMarkOf(9.99, MEASURED)).toEqual({ standing: "above", grade: "strong" })
    expect(borderMarkOf(8.75, MEASURED)).toEqual({ standing: "above", grade: "strong" })
    expect(borderMarkOf(8.74, MEASURED)).toEqual({ standing: "above", grade: "professional" })
    expect(borderMarkOf(7.5, MEASURED)).toEqual({ standing: "above", grade: "professional" })
    expect(borderMarkOf(7.49, MEASURED)).toEqual({ standing: "above", grade: "modest" })
    expect(borderMarkOf(0.005, MEASURED)).toEqual({ standing: "above", grade: "modest" })
    expect(borderMarkOf(-1.5, MEASURED)).toEqual({ standing: "below", grade: "near" })
    expect(borderMarkOf(-1.51, MEASURED)).toEqual({ standing: "below", grade: "short" })
    expect(borderMarkOf(-5, MEASURED)).toEqual({ standing: "below", grade: "short" })
    expect(borderMarkOf(-5.01, MEASURED)).toEqual({ standing: "below", grade: "shorter" })
    expect(borderMarkOf(-10, MEASURED)).toEqual({ standing: "below", grade: "shorter" })
    expect(borderMarkOf(-10.01, MEASURED)).toEqual({ standing: "below", grade: "deep" })
    expect(borderMarkOf(-15, MEASURED)).toEqual({ standing: "below", grade: "deep" })
    expect(borderMarkOf(-15.01, MEASURED)).toEqual({ standing: "below", grade: "deepest" })
  })

  test("opens the red star, the gold star, the six-pointed star and the crown one by one, at 30, 60, 90 and 120 minutes, once 100 spins are measured", () => {
    expect(borderMarkOf(30, at18(1, 0))).toEqual({ standing: "above", grade: "strong" })
    expect(borderMarkOf(30, at18(100, 29.9))).toEqual({ standing: "above", grade: "strong" })
    expect(borderMarkOf(30, at18(100, 30))).toEqual({ standing: "above", grade: "excellent" })
    expect(borderMarkOf(30, at18(100, 59.9))).toEqual({ standing: "above", grade: "excellent" })
    expect(borderMarkOf(30, at18(100, 60))).toEqual({ standing: "above", grade: "outstanding" })
    expect(borderMarkOf(30, at18(100, 89.9))).toEqual({ standing: "above", grade: "outstanding" })
    expect(borderMarkOf(30, at18(100, 90))).toEqual({ standing: "above", grade: "shining" })
    expect(borderMarkOf(30, at18(100, 119.9))).toEqual({ standing: "above", grade: "shining" })
    expect(borderMarkOf(30, at18(100, 120))).toEqual({ standing: "above", grade: "crowned" })
  })

  test("opens none before 100 spins are measured, nor where the log carries no time", () => {
    expect(borderMarkOf(30, at18(99, 120))).toEqual({ standing: "above", grade: "strong" })
    expect(borderMarkOf(30, at18(400, undefined))).toEqual({ standing: "above", grade: "strong" })
  })

  test("leaves a mark under its gate as it is", () => {
    expect(borderMarkOf(15, at18(100, 120))).toEqual({ standing: "above", grade: "outstanding" })
    expect(borderMarkOf(8.75, at18(1, 0))).toEqual({ standing: "above", grade: "strong" })
    expect(borderMarkOf(7.5, at18(1, 0))).toEqual({ standing: "above", grade: "professional" })
    expect(borderMarkOf(-5, at18(1, 0))).toEqual({ standing: "below", grade: "short" })
  })

  test("waits where the hour's worth still wobbles by more than ¥1,070", () => {
    const at14 = (spins: number) => ({ spins, balls: (spins * 250) / 14, rentedPerThousand: 250, minutes: 120 })
    expect(borderMarkOf(30, at14(100))).toEqual({ standing: "above", grade: "strong" })
    expect(borderMarkOf(30, at14(165))).toEqual({ standing: "above", grade: "strong" })
    expect(borderMarkOf(30, at14(170))).toEqual({ standing: "above", grade: "crowned" })
    expect(borderMarkOf(30, { spins: 100, balls: 400, rentedPerThousand: 1000, minutes: 120 })).toEqual({ standing: "above", grade: "crowned" })
    expect(borderMarkOf(30, { spins: 400, balls: 5000, rentedPerThousand: undefined, minutes: 120 })).toEqual({ standing: "above", grade: "strong" })
  })

  test("is level with the border where an hour comes to nothing to the yen", () => {
    expect(borderMarkOf(0, MEASURED)).toEqual({ standing: "level", grade: "near" })
    expect(borderMarkOf(0.002, MEASURED)).toEqual({ standing: "level", grade: "near" })
    expect(borderMarkOf(-0.002, MEASURED)).toEqual({ standing: "level", grade: "near" })
  })

  test("is nothing where what a spin is worth is not known", () => {
    expect(borderMarkOf(undefined, MEASURED)).toBeUndefined()
  })
})
