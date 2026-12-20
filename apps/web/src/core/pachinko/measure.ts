import type { FormulaListing, Measure } from "../formula/standing"
import { assumedSettingLevelOf, basisOf, worthOf, type Formula } from "./formula"

/** The kinds of detail a formula's basis fills: the components it gives anything in, by name, a label being none; none where it has no basis. */
const detailsOf = (formula: Formula): ReadonlySet<string> =>
  new Set(
    Object.entries(basisOf(formula)?.spec.components ?? {})
      .filter(([name, table]) => name !== "label" && Object.keys(table ?? {}).length > 0)
      .map(([name]) => name),
  )

/** The setting level a formula that says none is ranked beside: the one a machine is registered at first. */
const UNSAID_SETTING_LEVEL = 1

/** A formula's tier: its setting level, the lowest first, so a machine lists its setting levels in order whatever the score of each. */
const tierOf = (listing: FormulaListing<Formula>): number => -(assumedSettingLevelOf(listing.formula) ?? UNSAID_SETTING_LEVEL)

/**
 * How a machine's formulas are set against each other beside their marks:
 * by setting level, from the first, and among those of one level a fork
 * weighed by the detail it fills.
 */
export const measure: Measure<Formula> = { tier: tierOf, details: detailsOf, worth: worthOf }
