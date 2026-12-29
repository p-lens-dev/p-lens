import type { ConditionsDto, SpecDto } from "@p-lens/contracts/pachislot"
import atSpec from "@p-lens/contracts/fixtures/pachislot/made-up-at/spec.json"
import modesSpec from "@p-lens/contracts/fixtures/pachislot/made-up-modes/spec.json"
import { describe, expect, test } from "bun:test"

import { addedRows, differs, hypothesisFormOf, opened, partsOf, readHypothesisForm, restored, supposesOtherwise, withWorld, type HypothesisForm } from "../../../src/ui/features/pachislot/formulas/hypothesis-form"
import { type EntityRow, EMPTY_GATE, newRow } from "../../../src/ui/features/pachislot/formulas/world-form"

const conditions: ConditionsDto = {
  payoutRate: {
    type: "measured",
    bySettingLevel: [
      { settingLevel: 1, value: 9_710 },
      { settingLevel: 6, value: 11_280 },
    ],
  },
}
const spec = atSpec as SpecDto
const base = hypothesisFormOf({ spec, conditions })
const atWith = (typed: HypothesisForm, change: Partial<EntityRow>): HypothesisForm =>
  withWorld(typed, { ...typed.form.world, rows: typed.form.world.rows.map((row) => (row.kind === "at" ? { ...row, ...change } : row)) })

describe("a hypothesis being made", () => {
  test("opens with an empty zone to type in, which supposes nothing until something is typed", () => {
    const start = opened(base)
    expect(start.form.world.rows.find((row) => row.kind === "at")?.gates).toEqual([EMPTY_GATE])
    expect(supposesOtherwise(start, base)).toBe(false)
    expect(readHypothesisForm(start)).toEqual({ ok: true, value: { spec, conditions } })
  })

  test("opens no zone on a machine of several modes, whose zones are each mode's own", () => {
    const modes = hypothesisFormOf({ spec: modesSpec as SpecDto, conditions })
    expect(opened(modes)).toEqual(modes)
  })

  test("is the whole formula with what was typed over it", () => {
    const guess = atWith(opened(base), { gates: [{ ...EMPTY_GATE, game: "350", trigger: { "1": "25", "6": "25" } }, EMPTY_GATE] })
    const trigger = [
      { settingLevel: 1, value: 2_500 },
      { settingLevel: 6, value: 2_500 },
    ]
    expect(supposesOtherwise(guess, base)).toBe(true)
    expect(readHypothesisForm(guess)).toEqual({ ok: true, value: { spec: { ...spec, components: { ...spec.components, gates: { at: [{ game: 350, trigger }] } } }, conditions } })
  })

  test("tells which part stands otherwise than the formula it is of, and puts it back alone", () => {
    const zones = [{ ...EMPTY_GATE, game: "350" }]
    const guess = withWorld(atWith(base, { ceiling: "800", gates: zones }), { ...atWith(base, { ceiling: "800", gates: zones }).form.world, base: "35" })
    expect(partsOf(base).filter((part) => differs(guess, base, part))).toEqual([{ type: "row", key: "at" }, { type: "counted-in" }])
    const back = restored(guess, base, { type: "row", key: "at" })
    expect(back.form.world.rows.find((row) => row.kind === "at")).toMatchObject({ ceiling: "1000", gates: zones })
    expect(back.form.world.base).toBe("35")
    expect(restored(back, base, { type: "counted-in" }).form.world.base).toBe(base.form.world.base)
  })

  test("puts back a row taken away where it stood, before what was added", () => {
    const role = { ...newRow(base.form.world.rows, "role"), label: "共通ベル" }
    const without = withWorld(base, { ...base.form.world, rows: [role] })
    expect(addedRows(without, base)).toEqual([role])
    expect(restored(without, base, { type: "row", key: "at" }).form.world.rows).toEqual([...base.form.world.rows, role])
  })
})
