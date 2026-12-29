import type { PachislotMachineDetail } from "../catalog/catalog"
import { netVerifications, ranked, type FormulaListing } from "../formula/standing"
import type { Formula, FormulaId } from "./formula"
import { hypothesisMeasure, measure } from "./measure"

/** How many of a formula's hypotheses are shown under it; the rest are in the list of all of them. */
const PROMINENT = 4

/** The formula a hypothesis hangs under: the one it is of, or, where the machine lists that one no more, the machine's best ranked. */
export const baseIn = (formulas: PachislotMachineDetail["formulas"], of: FormulaId | undefined): Formula | undefined =>
  (formulas.find((listing) => listing.formula.id === of) ?? ranked(formulas, measure).at(0))?.formula

/** A formula's hypotheses, best first: those shown under it, and the rest. */
export interface Hanging {
  readonly prominent: readonly FormulaListing<Formula>[]
  readonly rest: readonly FormulaListing<Formula>[]
}

export const hangingOn = (detail: Pick<PachislotMachineDetail, "formulas" | "hypotheses">, id: FormulaId): Hanging => {
  const hung = ranked(
    detail.hypotheses.filter((listing) => baseIn(detail.formulas, listing.formula.hypothesis?.of)?.id === id),
    hypothesisMeasure,
  )
  return { prominent: hung.slice(0, PROMINENT), rest: hung.slice(PROMINENT) }
}

/** The fewest hypotheses that have a middle: of two, neither lies between. */
const FEWEST_WITH_A_MIDDLE = 3

/** The hypotheses the middle is chosen among: those shown under the machine's best formula, none refuted more than verified; none at all where they are too few to have one. */
export const contendingIn = (detail: Pick<PachislotMachineDetail, "formulas" | "hypotheses">): readonly Formula[] => {
  const best = baseIn(detail.formulas, undefined)
  if (best === undefined) return []
  const standing = hangingOn(detail, best.id).prominent.filter((listing) => netVerifications(listing.standing) >= 0)
  return standing.length < FEWEST_WITH_A_MIDDLE ? [] : standing.map((listing) => listing.formula)
}

/** The formula a play is weighed by and those it is set beside: the formula all of them hang under, and the hypotheses shown there, with the play's own where it is none of these. */
export interface Beside {
  readonly base: Formula
  readonly hypotheses: readonly Formula[]
}

/** What a play weighed by a formula is set beside; none where the machine lists it no more, or nothing hangs there. */
export const besideOf = (detail: Pick<PachislotMachineDetail, "formulas" | "hypotheses">, id: FormulaId): Beside | undefined => {
  const own = [...detail.formulas, ...detail.hypotheses].find((listing) => listing.formula.id === id)?.formula
  const base = own === undefined ? undefined : own.hypothesis === undefined ? own : baseIn(detail.formulas, own.hypothesis.of)
  if (own === undefined || base === undefined) return undefined
  const shown = hangingOn(detail, base.id).prominent.map((listing) => listing.formula)
  const hypotheses = own.hypothesis === undefined || shown.some((formula) => formula.id === id) ? shown : [...shown, own]
  return hypotheses.length === 0 ? undefined : { base, hypotheses }
}
