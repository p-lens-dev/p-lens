import type { SpecDto } from "@p-lens/contracts/pachislot"
import { describe, expect, test } from "bun:test"

import { comparedRows, comparedSeats } from "../../../src/core/pachislot/comparing"
import type { Basis } from "../../../src/core/pachislot/formula"

type Zone = readonly [game: number, share: number]

/** An AT machine of one mode with the ceiling and the zones given. */
const machine = (ceiling: number, ...zones: readonly Zone[]): Pick<Basis, "spec" | "normalized"> => ({
  spec: { components: { gates: { at: zones.map(([game, value]) => ({ game, trigger: [{ settingLevel: 1, value }] })) } } } as unknown as SpecDto,
  normalized: { bet: 3, atRules: { base: 30, at: "at", modes: [{ id: "at", ceiling }] }, tables: [{ settingLevel: 1, at: { allotments: { afterAt: [1], afterReset: [1] } } }] } as unknown as Basis["normalized"],
})
const countersOf = (...formulas: Parameters<typeof comparedRows>[0]): readonly number[] => comparedRows(formulas).map((row) => row.counter)

describe("the rows formulas are set side by side down", () => {
  test("are every 50 games short of the deepest ceiling", () => {
    expect(countersOf(machine(200), machine(320))).toEqual([0, 50, 100, 150, 200, 250, 300])
  })

  test("have one just before each zone they do not share, marked, and none for one they do", () => {
    const rows = comparedRows([machine(300, [100, 1_000]), machine(300, [100, 1_000], [250, 2_500])])
    expect(rows.filter((row) => row.beforeZone)).toEqual([{ counter: 240, beforeZone: true }])
    expect(rows.map((row) => row.counter)).toEqual([0, 50, 100, 150, 200, 240, 250])
  })

  test("have a zone once where two draw at it otherwise, and on a row there already", () => {
    expect(comparedRows([machine(200, [160, 1_000]), machine(200, [160, 2_000])]).filter((row) => row.beforeZone)).toEqual([{ counter: 150, beforeZone: true }])
    expect(countersOf(machine(200, [160, 1_000]), machine(200, [160, 2_000]))).toEqual([0, 50, 100, 150])
  })

  test("have none before the first game or past the last ceiling", () => {
    expect(comparedRows([machine(100), machine(100, [5, 1_000], [400, 1_000])]).some((row) => row.beforeZone)).toBe(false)
  })
})

describe("where a formula has play stand down those rows", () => {
  test("is each row short of its own ceiling, and none past it", () => {
    expect(comparedSeats(machine(120), [0, 90, 100, 150]).map((seat) => [seat.sinceAt, seat.sinceTrigger])).toEqual([[0, 0], [90, 90], [100, 100]])
  })
})
