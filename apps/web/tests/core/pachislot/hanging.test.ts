import { describe, expect, test } from "bun:test"

import type { FormulaListing, Standing } from "../../../src/core/formula/standing"
import type { Formula, FormulaId } from "../../../src/core/pachislot/formula"
import { hangingOn } from "../../../src/core/pachislot/hanging"

const NONE: Standing = { verifications: 0, refutations: 0, adoptions: 0, rejections: 0, favorites: 0 }
const listing = (id: string, of: string | undefined, standing: Partial<Standing> = {}): FormulaListing<Formula> => ({
  formula: {
    id,
    kind: "manual",
    figures: [],
    basis: { normalized: { tables: [] } },
    derivedFrom: undefined,
    hypothesis: of === undefined ? undefined : { of, name: undefined },
    createdAt: "2026-12-28T00:00:00.000Z",
  } as unknown as Formula,
  standing: { ...NONE, ...standing },
})
const idsOf = (listings: readonly FormulaListing<Formula>[]): readonly string[] => listings.map((each) => each.formula.id)
const formulas = [listing("best", undefined, { verifications: 3 }), listing("other", undefined)]

describe("the hypotheses hung under a formula", () => {
  test("are the four best by their marks, and the rest, one refuted below them all", () => {
    const hypotheses = [listing("refuted", "best", { refutations: 1, adoptions: 9 }), listing("fourth", "best"), listing("adopted", "best", { adoptions: 2 }), listing("checked", "best", { verifications: 1 }), listing("twice", "best", { verifications: 2 })]
    const hanging = hangingOn({ formulas, hypotheses }, "best" as FormulaId)
    expect([idsOf(hanging.prominent), idsOf(hanging.rest)]).toEqual([["twice", "checked", "adopted", "fourth"], ["refuted"]])
  })

  test("are each formula's own, and one whose formula is listed no more hangs under the best", () => {
    const hypotheses = [listing("a", "other"), listing("b", "gone")]
    expect(idsOf(hangingOn({ formulas, hypotheses }, "other" as FormulaId).prominent)).toEqual(["a"])
    expect(idsOf(hangingOn({ formulas, hypotheses }, "best" as FormulaId).prominent)).toEqual(["b"])
  })
})
