import { describe, expect, test } from "bun:test"

import type { FormulaListing } from "../../../src/core/formula/standing"
import type { Formula, FormulaId } from "../../../src/core/pachislot/formula"
import { readHypothesisName, typedHypothesisName } from "../../../src/core/pachislot/hypothesis"
import { selectFormula } from "../../../src/core/pachislot/selecting"
import { Ok } from "../../../src/core/result/result"

describe("a hypothesis's name", () => {
  test("ends in 説 once, however it was typed, and none typed is none", () => {
    for (const typed of ["350Gで約25%", "350Gで約25%説", "350Gで約25%説説", " 350Gで約25% 説 "]) expect([typed, readHypothesisName(typed)]).toEqual([typed, Ok("350Gで約25%説")])
    for (const typed of ["", " ", "説"]) expect([typed, readHypothesisName(typed)]).toEqual([typed, Ok(undefined)])
  })

  test("goes back into its field without the 説 drawn after it", () => {
    expect(typedHypothesisName("350Gで約25%説")).toBe("350Gで約25%")
    expect(typedHypothesisName(undefined)).toBe("")
  })

  test("is refused too long, with nothing to read, or with a link", () => {
    expect(readHypothesisName("あ".repeat(19))).toEqual(Ok(`${"あ".repeat(19)}説`))
    expect(readHypothesisName("あ".repeat(20))).toEqual({ ok: false, error: { type: "too-long", longest: 19 } })
    expect(readHypothesisName("!?")).toEqual({ ok: false, error: { type: "unreadable" } })
    expect(readHypothesisName("www.a.jp")).toEqual({ ok: false, error: { type: "link" } })
  })
})

describe("the formula a play opens with", () => {
  const listing = (id: string, of?: string): FormulaListing<Formula> => ({
    formula: {
      id: id as FormulaId,
      kind: "manual",
      figures: [],
      basis: { normalized: { tables: [] } },
      derivedFrom: undefined,
      hypothesis: of === undefined ? undefined : { of: of as FormulaId, name: undefined },
      createdAt: "2026-12-28T00:00:00.000Z",
    } as unknown as Formula,
    standing: { verifications: of === undefined ? 0 : 50, refutations: 0, adoptions: 0, rejections: 0, favorites: 0 },
  })
  const detail = { formulas: [listing("published")], hypotheses: [listing("guess", "published")] }
  const chosen = (byHand: string | undefined, favorites: readonly string[]) => ((selection) => [selection?.by, selection?.listing.formula.id])(selectFormula(detail, byHand, new Set(favorites), undefined))

  test("is no hypothesis nobody chose, however well it stands, where none is the middle one", () => {
    expect(chosen(undefined, [])).toEqual(["ranking", "published"] as never)
  })

  test("is a hypothesis chosen by hand or kept as a favourite, a formula kept beside it first", () => {
    expect(chosen("guess", [])).toEqual(["person", "guess"] as never)
    expect(chosen(undefined, ["guess"])).toEqual(["favorite", "guess"] as never)
    expect(chosen(undefined, ["guess", "published"])).toEqual(["favorite", "published"] as never)
  })
})
