import type { PlayDto, WeightDto } from "@p-lens/contracts/pachislot"

import type { PachislotMachineDetail } from "../../core/catalog/catalog"
import { worthOf, type Formula, type FormulaId } from "../../core/pachislot/formula"
import { baseIn, contendingIn } from "../../core/pachislot/hanging"
import { middleOf, type Outline } from "../../core/pachislot/middle"
import { huntSeatsOf, type AtStanding } from "../../core/pachislot/path"
import { Ok, type Result } from "../../core/result/result"
import type { EngineClient } from "../../pachislot-engine/client/client"
import type { Outcome } from "../errors"
import { fromPachislotEngine } from "../lift"

/** Which hypothesis of a machine lies in the middle of those shown under its best formula; none where they are too few to have one. */
export type FindMiddle = (detail: PachislotMachineDetail) => Promise<Outcome<FormulaId | undefined>>

/** Medals alone, at no price: the middle is the machine's, and no parlor's terms move it. */
const IN_MEDALS: PlayDto = { medalValue: 1, rentalPrice: 1, cashShare: 0 }

/** The lowest setting level and the highest, evenly: what is guessed of those between lies between them, and an outline of two is read in a third of the time. */
const endsOf = (formula: Formula): readonly WeightDto[] => {
  const levels = formula.basis.normalized.tables.map((table) => table.settingLevel)
  const ends = [...new Set([Math.min(...levels), Math.max(...levels)])]
  return ends.map((settingLevel) => ({ settingLevel, probability: 1 / ends.length }))
}

/** An AT machine's outline: what playing on to the next AT is worth, seat by seat. */
const huntOutline = async (engine: EngineClient, formula: Formula, seats: readonly AtStanding[]): Promise<Outcome<Outline>> => {
  const hunts = fromPachislotEngine(await engine.call("hunt", { source: { type: "normalized", normalized: formula.basis.normalized }, weights: endsOf(formula), play: IN_MEDALS, seats }))
  return hunts.ok ? Ok(hunts.value.map((hunt) => hunt.medals)) : hunts
}

const together = <T, E>(results: readonly Result<T, E>[]): Result<readonly T[], E> =>
  results.reduce<Result<readonly T[], E>>((all, result) => (!all.ok ? all : result.ok ? Ok([...all.value, result.value]) : result), Ok([]))

/**
 * The middle found by the engine, each hypothesis's outline kept once it is
 * worked out: a formula never changes, and a heavy machine's takes seconds
 * on a phone. The seats are those of the formula they all hang under. A machine of bonuses is outlined by its 機械割 alone.
 */
export const createMiddleFinder = (engine: EngineClient): FindMiddle => {
  const kept = new Map<string, Promise<Outcome<Outline>>>()
  const outlineOf = (formula: Formula, base: Formula): Promise<Outcome<Outline>> => {
    const key = `${base.id} ${formula.id}`
    const before = kept.get(key)
    if (before !== undefined) return before
    const outline = huntOutline(engine, formula, huntSeatsOf(base.basis.normalized, false, 0))
    kept.set(key, outline)
    void outline.then((found) => {
      if (!found.ok) kept.delete(key)
    })
    return outline
  }
  return async (detail) => {
    const contending = contendingIn(detail)
    const base = baseIn(detail.formulas, undefined)
    const hunted = base !== undefined && [base, ...contending].every((formula) => formula.basis.normalized.atRules !== undefined)
    const outlines = hunted
      ? together(await Promise.all(contending.map((formula) => outlineOf(formula, base))))
      : Ok(contending.map((formula): Outline => [worthOf(formula)]))
    if (!outlines.ok) return outlines
    return Ok(((at) => (at === undefined ? undefined : contending[at]?.id))(middleOf(outlines.value)))
  }
}
