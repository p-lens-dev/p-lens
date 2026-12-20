import { describe, expect, test } from "bun:test"

import type { FormulaListing } from "../../../src/core/formula/standing"
import { autoSelect, ranked } from "../../../src/core/formula/standing"
import type { Formula } from "../../../src/core/pachinko/formula"
import { measure } from "../../../src/core/pachinko/measure"
import { readBasisForm, STARTING_BASIS } from "../../../src/ui/features/pachinko/formulas/formula-form"

const STARTING = readBasisForm(STARTING_BASIS)

const listing = (id: string, settingLevel: number | undefined, createdAt: string, verifications = 0): FormulaListing<Formula> => {
  const basis = settingLevel === undefined ? STARTING : readBasisForm({ ...STARTING_BASIS, assumedSettingLevel: settingLevel })
  if (!basis.ok) return expect.unreachable("the starting basis reads")
  return {
    formula: {
      id,
      createdAt,
      derivedFrom: undefined,
      kind: "simulated",
      basis: basis.value,
      figures: { roundChanceOneIn: 10, payoutPerRound: 140, totalChanceOneIn: undefined, spinsPerHour: undefined },
    } as unknown as Formula,
    standing: { verifications, refutations: 0, adoptions: 0, rejections: 0, favorites: 0 },
  }
}

const idsOf = (listings: readonly FormulaListing<Formula>[]): readonly string[] => ranked(listings, measure).map((each) => each.formula.id)

describe("ranking a pachinko machine's formulas", () => {
  test("setting levels are listed in order, however late or well checked the higher ones are", () => {
    const levels = [listing("six", 6, "2026-11-03", 3), listing("two", 2, "2026-11-02"), listing("one", 1, "2026-11-01")]
    expect(idsOf(levels)).toEqual(["one", "two", "six"])
    expect(autoSelect(levels, measure, new Set())?.listing).toBe(levels[2])
  })

  test("a favourite still opens, whatever its setting level", () => {
    const levels = [listing("one", 1, "2026-11-01"), listing("six", 6, "2026-11-01")]
    expect(autoSelect(levels, measure, new Set(["six"]))?.listing).toBe(levels[1])
  })

  test("among one setting level the score decides, a formula that says none being ranked beside 設定1", () => {
    expect(idsOf([listing("two", 2, "2026-11-03"), listing("one", 1, "2026-11-01", 1), listing("unsaid", undefined, "2026-11-02")])).toEqual(["one", "unsaid", "two"])
    expect(idsOf([listing("one", 1, "2026-11-01"), listing("unsaid", undefined, "2026-11-02")])).toEqual(["unsaid", "one"])
  })
})
