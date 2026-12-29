import { netVerifications, type FormulaListing, type Measure } from "../formula/standing"
import { discriminationGradeOf, discriminationOf, type DiscriminationGrade } from "./discrimination"
import { worthOf, type Formula, type SettingDistribution } from "./formula"

const GRADE_TIERS: Readonly<Record<DiscriminationGrade, number>> = { S: 6, A: 5, B: 4, C: 3, D: 2, E: 1 }

/** A formula's grade of discrimination, from what its counter counts. */
export const gradeOf = (formula: Formula): DiscriminationGrade => discriminationGradeOf(discriminationOf(formula.basis.normalized, formula.figures))

/** A formula's tier: its grade of discrimination, one refuted more than verified below every grade, its figures being said to be wrong. */
const tierOf = (listing: FormulaListing<Formula>): number => (netVerifications(listing.standing) < 0 ? 0 : GRADE_TIERS[gradeOf(listing.formula)])

const NO_DETAILS: ReadonlySet<string> = new Set()

/**
 * How a machine's formulas are set against each other beside their marks:
 * by the grade of their power to tell setting levels apart — what a fork
 * fills shows there.
 */
export const measure: Measure<Formula> = { tier: tierOf, details: () => NO_DETAILS, worth: worthOf }

/**
 * How a formula's hypotheses are set against each other: by their marks,
 * one refuted more than verified below the rest. What a counter tells is
 * mostly the formula's they hang under, and never puts one guess first.
 */
export const hypothesisMeasure: Measure<Formula> = { tier: (listing) => (netVerifications(listing.standing) < 0 ? 0 : 1), details: () => NO_DETAILS, worth: worthOf }

/** How a machine's 設定配分 are set against each other: by their marks, in one tier. */
export const distributionMeasure: Measure<SettingDistribution> = { tier: () => 0, details: () => NO_DETAILS, worth: () => 0 }
