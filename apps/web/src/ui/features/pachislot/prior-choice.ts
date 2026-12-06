import { ranked, type FormulaListing, type Measure } from "../../../core/formula/standing"
import type { SettingDistribution, SettingDistributionId } from "../../../core/pachislot/formula"
import { STOCK_SPREADS, type ChosenPrior, type Prior, type StockSpreadKey } from "../../../core/pachislot/prior"
import type { SelectOption } from "../../primitives/select"
import { EVEN_PRIOR_NAME, STOCK_SPREAD_NAMES } from "../../wording/pachislot/formula"

/** A list value for the even spread. */
const EVEN = "even"

/** What a stock spread's value in the list begins with, so that it is told from a 設定配分's id. */
const STOCK = "stock:"

const stockValue = (key: StockSpreadKey): string => `${STOCK}${key}`

/** The priors a person can weigh a machine by, as a list: the stock spreads, the even spread, then the machine's 設定配分 by their ranking. */
export const priorOptions = (distributions: readonly FormulaListing<SettingDistribution>[], measure: Measure<SettingDistribution>): readonly SelectOption[] => [
  ...STOCK_SPREADS.map((key) => ({ value: stockValue(key), label: STOCK_SPREAD_NAMES[key] })),
  { value: EVEN, label: EVEN_PRIOR_NAME },
  ...ranked(distributions, measure).map((listing) => ({ value: listing.formula.id, label: listing.formula.label })),
]

/** A prior's value in the list. */
export const priorValue = (prior: Prior): string => {
  if (prior.type === "distribution") return prior.id
  return prior.type === "stock" ? stockValue(prior.key) : EVEN
}

/** Whether two priors are the same one, by which they are: a 設定配分 is never edited, so its id says its shares. */
export const samePrior = (before: Prior | undefined, after: Prior | undefined): boolean =>
  before === after || (before !== undefined && after !== undefined && priorValue(before) === priorValue(after))

/** The prior a value in the list chooses. */
export const chosenPriorOf = (value: string): ChosenPrior => {
  if (value === EVEN) return { type: "even" }
  return value.startsWith(STOCK) ? { type: "stock", key: value.slice(STOCK.length) } : { type: "distribution", id: value as SettingDistributionId }
}
