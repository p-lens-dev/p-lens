import type { SpecDto } from "@p-lens/contracts/pachislot"
import atSpec from "@p-lens/contracts/fixtures/pachislot/made-up-at/spec.json"
import modesSpec from "@p-lens/contracts/fixtures/pachislot/made-up-modes/spec.json"
import { describe, expect, test } from "bun:test"

import { toldAt, type Carrying, type World } from "../../../src/core/pachislot/carrying"
import type { Formula } from "../../../src/core/pachislot/formula"
import { carryingOf, clashTexts, settleText, typedAgain } from "../../../src/ui/features/pachislot/formulas/carried"
import { type HypothesisForm, hypothesisFormOf, readHypothesisForm, withWorld } from "../../../src/ui/features/pachislot/formulas/hypothesis-form"
import { EMPTY_GATE, type EntityRow, type GateForm, newRow, type WorldForm } from "../../../src/ui/features/pachislot/formulas/world-form"

const conditions = { payoutRate: { type: "measured", bySettingLevel: [{ settingLevel: 1, value: 9_710 }, { settingLevel: 6, value: 11_280 }] } } as const

const typed = hypothesisFormOf({ spec: atSpec as SpecDto, conditions })

const read = (form: HypothesisForm): World => ((found) => (found.ok ? found.value : expect.unreachable(JSON.stringify(found.error))))(readHypothesisForm(form))
const formulaOf = (world: World): Formula => ({ basis: world }) as unknown as Formula
const world = (change: (world: WorldForm) => WorldForm): World => read(withWorld(typed, change(typed.form.world)))
const at = (change: Partial<EntityRow>): World => world((form) => ({ ...form, rows: form.rows.map((row) => (row.kind === "at" ? { ...row, ...change } : row)) }))
const zone = (game: string, share: string): GateForm => ({ ...EMPTY_GATE, game, trigger: { "1": share, "6": share } })
const plain = at({})
const over = (hypothesis: World, next: World, base: World = plain): Carrying => carryingOf(formulaOf(hypothesis), formulaOf(base), next)
const clashing = (carrying: Carrying): Extract<Carrying, { readonly type: "clashes" }> => (carrying.type === "clashes" ? carrying : expect.unreachable(carrying.type))

describe("a hypothesis set over a new formula", () => {
  test("keeps what it guesses and takes all else from the analysis", () => {
    const next = at({ ceiling: "900", gates: [zone("300", "5")] })
    expect(over(at({ gates: [zone("100", "20"), zone("350", "20")] }), next)).toEqual({ type: "fits", world: at({ ceiling: "900", gates: [zone("100", "20"), zone("300", "5"), zone("350", "20")] }) })
  })

  test("is itself again over a formula with nothing changed", () => {
    const hypothesis = at({ ceiling: "800", gates: [zone("350", "25")] })
    expect(over(hypothesis, plain)).toEqual({ type: "fits", world: hypothesis })
  })

  test("clashes where the analysis says something else of the same zone, and comes over without it once that is let stand", () => {
    const found = clashing(over(at({ gates: [zone("300", "20"), zone("350", "20")] }), at({ gates: [zone("300", "5")] })))
    expect(clashTexts(found.clashes, plain)).toEqual(["300Gは解析で約5%、この説では約20%です。"])
    expect(settleText(found.clashes)).toBe("300Gを約5%に直す")
    expect(found.settled).toEqual(at({ gates: [zone("300", "5"), zone("350", "20")] }))
  })

  test("has nothing to come over where all it guessed is known otherwise, or is said by the analysis already", () => {
    expect(clashing(over(at({ gates: [zone("300", "20")] }), at({ gates: [zone("300", "5")] }))).settled).toBeUndefined()
    expect(over(at({ gates: [zone("350", "25")] }), at({ gates: [zone("350", "25")] }))).toEqual({ type: "said-already" })
  })

  test("clashes over a figure, a base and a rate too, each told by what it is", () => {
    const name = typed.form.world.rows.find((row) => row.kind === "at")?.label ?? ""
    const ceiling = clashing(over(at({ ceiling: "800" }), at({ ceiling: "900" })))
    expect(clashTexts(ceiling.clashes, plain)).toEqual([`「${name}」の数字が、新しい解析でも変わりました。`])
    expect(settleText(ceiling.clashes)).toBe("解析の数字に合わせる")
    const base = clashing(over(world((form) => ({ ...form, base: "35" })), world((form) => ({ ...form, base: "38" }))))
    expect(clashTexts(base.clashes, plain)).toEqual(["ベースや機械割などの数字が、新しい解析でも変わりました。"])
  })

  test("carries a row it added and lacks one it took away", () => {
    const role = { ...newRow(typed.form.world.rows, "role"), label: "共通ベル", chances: { "1": "1/100", "6": "1/90" } }
    const withRole = world((form) => ({ ...form, rows: [...form.rows, role] }))
    const next = at({ ceiling: "900" })
    const added = over(withRole, next)
    expect(added).toEqual({ type: "fits", world: world((form) => ({ ...form, rows: [...form.rows.map((row) => (row.kind === "at" ? { ...row, ceiling: "900" } : row)), role] })) })
    expect(over(plain, withRole, withRole)).toEqual({ type: "fits", world: plain })
  })

  test("is told from a little ahead of the first zone it guesses, or the start", () => {
    expect(toldAt(at({ gates: [zone("350", "20"), zone("100", "20")] }), plain)).toBe(90)
    expect(toldAt(at({ gates: [zone("5", "20")] }), plain)).toBe(0)
    expect(toldAt(at({ ceiling: "800" }), plain)).toBe(0)
  })

  test("reads a machine of modes and writes it again as it was", () => {
    const formula = formulaOf({ spec: modesSpec as SpecDto, conditions: { payoutRate: { type: "from-spec" } } })
    expect(carryingOf(formula, formula, typedAgain(formula))).toEqual({ type: "said-already" })
  })
})
