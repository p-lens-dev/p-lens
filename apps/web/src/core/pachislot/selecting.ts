import type { PachislotMachineDetail } from "../catalog/catalog"
import { autoSelect, selectById, type FormulaListing, type Selection } from "../formula/standing"
import type { Formula, FormulaId } from "./formula"
import { hypothesisMeasure, measure } from "./measure"

/** Every formula of a machine a play may be weighed by: its formulas, then their hypotheses. */
export const playable = (detail: Pick<PachislotMachineDetail, "formulas" | "hypotheses">): readonly FormulaListing<Formula>[] => [...detail.formulas, ...detail.hypotheses]

/** A formula chosen for a play and why: as any is, or, where nobody chose, as the middle of its hypotheses. */
export type Choice = Selection<Formula> | { readonly by: "middle"; readonly listing: FormulaListing<Formula> }

/**
 * The formula a play of a machine opens with: the one chosen by hand, a
 * hypothesis or not; else a favourite, one of its formulas before a
 * hypothesis; else the hypothesis in the middle of those its best formula
 * has, where it has enough to have one (`FindMiddle`); else the best ranked
 * of its formulas.
 */
export const selectFormula = (
  detail: Pick<PachislotMachineDetail, "formulas" | "hypotheses">,
  byHand: string | undefined,
  favorites: ReadonlySet<string>,
  middle: FormulaId | undefined,
): Choice | undefined => {
  const chosen = byHand === undefined ? undefined : selectById(playable(detail), byHand)
  if (chosen !== undefined) return chosen
  const among = [autoSelect(detail.formulas, measure, favorites), autoSelect(detail.hypotheses, hypothesisMeasure, favorites)]
  const favorite = among.find((selection) => selection?.by === "favorite")
  const between = detail.hypotheses.find((listing) => listing.formula.id === middle)
  return favorite ?? (between === undefined ? among[0] : { by: "middle", listing: between })
}
