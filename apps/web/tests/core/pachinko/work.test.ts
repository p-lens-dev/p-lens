import { describe, expect, test } from "bun:test"

import { yenPerSpinAt, type PlayTheoreticalValue } from "../../../src/core/pachinko/theoretical-value"
import { minutesPlayedOf, minutesUntilPlayedUntil, workOf } from "../../../src/core/pachinko/work"

const value: PlayTheoreticalValue = { spinPerformance: 20, border: 18, yenPerSpin: 5, costPerSpin: 50, theoreticalValue: 1000 }

describe("minutesUntilPlayedUntil", () => {
  test("counts to nine in the evening", () => {
    expect(minutesUntilPlayedUntil(new Date(2026, 11, 8, 18, 30), 5)).toBe(150)
  })
  test("is none past nine, and past midnight before the business day turns", () => {
    expect(minutesUntilPlayedUntil(new Date(2026, 11, 8, 22, 0), 5)).toBe(0)
    expect(minutesUntilPlayedUntil(new Date(2026, 11, 9, 2, 0), 5)).toBe(0)
  })
  test("counts from the turn's hour on", () => {
    expect(minutesUntilPlayedUntil(new Date(2026, 11, 8, 5, 0), 5)).toBe(16 * 60)
  })
})

describe("minutesPlayedOf", () => {
  test("rests ten minutes in every two hours", () => {
    expect(minutesPlayedOf(0)).toBe(0)
    expect(minutesPlayedOf(100)).toBe(100)
    expect(minutesPlayedOf(115)).toBe(110)
    expect(minutesPlayedOf(120)).toBe(110)
    expect(minutesPlayedOf(150)).toBe(140)
    expect(minutesPlayedOf(240)).toBe(220)
  })
})

describe("yenPerSpinAt", () => {
  test("is the value a spin at the play's own spin performance", () => {
    expect(yenPerSpinAt(value, 20)).toBeCloseTo(5)
  })
  test("a spin costs less as more come of the same balls", () => {
    expect(yenPerSpinAt(value, 25)).toBeCloseTo(5 + 50 * (1 - 20 / 25))
    expect(yenPerSpinAt(value, 16)).toBeCloseTo(5 + 50 * (1 - 20 / 16))
  })
})

describe("workOf", () => {
  test("adds the spins left at the value a spin now, the rest taken out", () => {
    const work = workOf(value, 200, 120, undefined)
    expect(work.value).toBeCloseTo(1000 + (5 * 110 * 200) / 60)
    expect(work.range).toBeUndefined()
  })
  test("ranges the spins left alone over the cabinet's likely spin performance", () => {
    const work = workOf(value, 200, 60, { coveragePercent: 80, low: 16, high: 25 })
    expect(work.range?.coveragePercent).toBe(80)
    expect(work.range?.low).toBeCloseTo(1000 + (5 + 50 * (1 - 20 / 16)) * 200)
    expect(work.range?.high).toBeCloseTo(1000 + (5 + 50 * (1 - 20 / 25)) * 200)
  })
  test("is the value so far once no minute is left", () => {
    expect(workOf(value, 200, 0, { coveragePercent: 80, low: 16, high: 25 })).toEqual({ value: 1000, range: { coveragePercent: 80, low: 1000, high: 1000 } })
  })
})
