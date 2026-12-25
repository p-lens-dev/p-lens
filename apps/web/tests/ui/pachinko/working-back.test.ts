import { describe, expect, test } from "bun:test"
import { readFile } from "node:fs/promises"

import { initSync, layOut, workBack } from "@p-lens/pachinko-lab/pachinko_lab.js"

import type { ModeForm } from "../../../src/ui/features/pachinko/formulas/formula-form"
import { EMPTY_ROW, newMode, readBasisForm, REGULAR, STARTING_BASIS, type BasisForm } from "../../../src/ui/features/pachinko/formulas/formula-form"
import { leftoverOf, leftoverStartsAlike, readUnfinished, withWorkedBack } from "../../../src/ui/features/pachinko/formulas/working-back"

initSync({ module: await readFile(new URL("../../../../../packages/pachinko-lab/pachinko_lab_bg.wasm", import.meta.url)) })

const mode = (key: string, label: string, changed: Partial<ModeForm>): ModeForm => ({ ...newMode(key, label), allotment: [{ ...EMPTY_ROW, share: "100", rounds: "10", next: "m1" }], ...changed })

/** An ST of 100 spins whose chance is not known yet, four queued after it, and an upper ST not known either. */
const form = (left: Partial<ModeForm> = {}, upper: Partial<ModeForm> = {}): BasisForm => ({
  ...STARTING_BASIS,
  modes: [
    mode("m1", "RUSH", { kind: "special-time", spins: "100", onMiss: "m2", allotment: [{ ...EMPTY_ROW, share: "100", rounds: "10", next: "m3" }] }),
    mode("m2", "残保留", { kind: "rapid", spins: "4", queued: true, ...left }),
    mode("m3", "上位", { kind: "special-time", spins: "50", chance: "30", ...upper }),
  ],
})

describe("the 残保留 of a mode", () => {
  test("is what play goes on to queued already, one after another, and nothing past a mode that is not", () => {
    const chained = [...form({ onMiss: "m4" }).modes, mode("m4", "残保留2", { kind: "special-time", spins: "1", queued: true, onMiss: "m1" })]
    expect(leftoverOf(chained, "m1").map(({ key }) => key)).toEqual(["m2", "m4"])
    expect(leftoverOf(form({ queued: false }).modes, "m1")).toEqual([])
    expect(leftoverOf(form().modes, "m3")).toEqual([])
    expect(form().modes[2]?.onMiss).toBe(REGULAR)
  })

  test("is taken as drawn alike until its chance is typed otherwise", () => {
    expect(leftoverStartsAlike(form().modes, "m1")).toBe(true)
    expect(leftoverStartsAlike(form({ chance: "319.7" }).modes, "m1")).toBe(false)
  })
})

describe("a chance worked back into the form", () => {
  const worked = (typed: BasisForm, alike: boolean) => {
    const unfinished = readUnfinished(typed, "m1", alike)
    if (!unfinished.ok) throw new Error(JSON.stringify(unfinished.error))
    const { spec, conditions } = unfinished.value.machine
    const bench = JSON.parse(layOut(JSON.stringify({ spec, conditions }))).value
    const answer = JSON.parse(workBack(JSON.stringify({ spec, conditions, oneIns: bench.landing.oneIns, goals: [{ mode: 0, low: 0.8, rate: 0.8, high: 0.8 }] }))).value
    const chance = answer.written.find((each: { place: { entity: string } }) => each.place.entity === "m1").chance
    return { bordered: unfinished.value.bordered, made: withWorkedBack(typed, "m1", alike, chance) }
  }
  const oneInOf = (made: BasisForm, at: number): number => Number(made.modes[at]?.chance)

  test("with its 残保留 alike is the chance of 104 spins, typed in both", () => {
    const { made, bordered } = worked(form(), true)
    expect(1 - (1 - 1 / oneInOf(made, 0)) ** 104).toBeCloseTo(0.8, 5)
    expect(made.modes[1]?.chance).toBe(made.modes[0]?.chance ?? "")
    expect(made.modes[2]?.chance).toBe("30")
    expect(bordered).toBe(true)
    expect(readBasisForm(made).ok).toBe(true)
  })

  test("with its 残保留 at the regular chance leaves that one as it was typed", () => {
    const { made } = worked(form(), false)
    expect((1 - 1 / oneInOf(made, 0)) ** 100 * (1 - 1 / 319.7) ** 4).toBeCloseTo(0.2, 5)
    expect(made.modes[1]?.chance).toBe("")
  })

  test("is found while another ST's is not known, whose border is nobody's yet", () => {
    const { made, bordered } = worked(form({}, { chance: "" }), true)
    expect(oneInOf(made, 0)).toBe(oneInOf(worked(form(), true).made, 0))
    expect(made.modes[2]?.chance).toBe("")
    expect(bordered).toBe(false)
  })

  test("waits on whatever else cannot be read", () => {
    const wanting = readUnfinished({ ...form(), prizeBalls: "" }, "m1", true)
    expect(wanting).toEqual({ ok: false, error: [{ field: "賞球", reason: "required" }] })
  })
})
