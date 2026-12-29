import type { SpecDto } from "@p-lens/contracts/pachislot"
import atSpec from "@p-lens/contracts/fixtures/pachislot/made-up-at/spec.json"
import modesSpec from "@p-lens/contracts/fixtures/pachislot/made-up-modes/spec.json"
import { describe, expect, test } from "bun:test"

import type { Formula } from "../../../src/core/pachislot/formula"
import { guessesOf } from "../../../src/ui/features/pachislot/formulas/guesses"
import { type HypothesisForm, hypothesisFormOf, readHypothesisForm, withWorld } from "../../../src/ui/features/pachislot/formulas/hypothesis-form"
import { EMPTY_GATE, type EntityRow, newRow, type WorldForm } from "../../../src/ui/features/pachislot/formulas/world-form"

const conditions = {
  payoutRate: {
    type: "measured",
    bySettingLevel: [
      { settingLevel: 1, value: 9_710 },
      { settingLevel: 6, value: 11_280 },
    ],
  },
} as const

const formulaOf = (basis: unknown): Formula => ({ basis, figures: [{ payoutRate: 0.98 }, { payoutRate: 1.13 }] }) as unknown as Formula
const base = formulaOf({ spec: atSpec, conditions })
const typed = hypothesisFormOf({ spec: atSpec as SpecDto, conditions })

const madeOf = (form: HypothesisForm): Formula => {
  const read = readHypothesisForm(form)
  if (!read.ok) return expect.unreachable(JSON.stringify(read.error))
  return formulaOf(read.value)
}
const world = (change: (world: WorldForm) => WorldForm): Formula => madeOf(withWorld(typed, change(typed.form.world)))
const at = (change: Partial<EntityRow>): Formula => world((form) => ({ ...form, rows: form.rows.map((row) => (row.kind === "at" ? { ...row, ...change } : row)) }))
const atName = typed.form.world.rows.find((row) => row.kind === "at")?.label ?? ""

describe("what a hypothesis guesses otherwise", () => {
  test("is nothing where it comes to the formula it hangs under", () => {
    expect(guessesOf(base, base)).toEqual([])
  })

  test("is its zones, each by where it is and what it brings, a share told by its ends where the levels differ", () => {
    const gates = [
      { ...EMPTY_GATE, game: "350", trigger: { "1": "25", "6": "25" } },
      { ...EMPTY_GATE, game: "1", span: "66", trigger: { "1": "10", "6": "20" } },
    ]
    expect(guessesOf(at({ gates }), base)).toEqual(["ゾーン 1Gから66G間 10〜20%・350G 25%"])
  })

  test("says a zone it lacks, and none the two share", () => {
    const shared = { ...EMPTY_GATE, game: "100", trigger: { "1": "15", "6": "15" } }
    const gone = { ...EMPTY_GATE, game: "300", trigger: { "1": "5", "6": "5" } }
    expect(guessesOf(at({ gates: [shared] }), at({ gates: [shared, gone] }))).toEqual(["ゾーン 300G なし"])
  })

  test("is a ceiling, a base, a rate and what was added, each in a few words", () => {
    expect(guessesOf(at({ ceiling: "800" }), base)).toEqual([`「${atName}」天井 800G`])
    expect(guessesOf(world((form) => ({ ...form, base: "35" })), base)).toEqual(["ベース 35G"])
    expect(guessesOf(formulaOf({ spec: atSpec, conditions: { payoutRate: { type: "measured", bySettingLevel: [{ settingLevel: 1, value: 9_800 }, { settingLevel: 6, value: 11_300 }] } } }), base)).toEqual(["機械割 98.0%〜113.0%"])
    const role = { ...newRow(typed.form.world.rows, "role"), label: "共通ベル", chances: { "1": "1/100", "6": "1/90" } }
    expect(guessesOf(world((form) => ({ ...form, rows: [...form.rows, role] })), base)).toEqual(["「共通ベル」を追加"])
  })

  test("names the mode a zone is of", () => {
    const modes = hypothesisFormOf({ spec: modesSpec as SpecDto, conditions })
    const [mode] = modes.form.world.rows.filter((row) => row.kind === "mode")
    const levels = Object.fromEntries(modes.form.world.settingLevels.map((level) => [String(level), "20"]))
    const guess = withWorld(modes, { ...modes.form.world, rows: modes.form.world.rows.map((row) => (row.key === mode?.key ? { ...row, gates: [{ ...EMPTY_GATE, game: "37", trigger: levels }] } : row)) })
    expect(guessesOf(madeOf(guess), formulaOf({ spec: modesSpec, conditions }))[0]).toStartWith(`${mode?.label}のゾーン 37G 20%`)
  })
})
