import type { FormulaListing } from "../../../core/formula/standing"
import type { SettingDistribution } from "../../../core/pachislot/formula"
import { distributionMeasure } from "../../../core/pachislot/measure"
import { selectPrior, type ChosenPrior, type Prior } from "../../../core/pachislot/prior"
import { useBookFavorites } from "../live/book-favorites"
import { useStartForm } from "../live/start-form"

/** A machine whose figures are weighed, with its 設定配分. */
interface Weighed {
  readonly machine: { readonly id: string }
  readonly distributions: readonly FormulaListing<SettingDistribution>[]
}

/**
 * The prior a machine's figures are weighed by on its own screens: one
 * chosen on the screen, where one may be; else the one the start form would
 * weigh a play of it by — chosen there for it by hand, else a book's
 * favourite, else the ordinary day's. None until the favourites are read.
 */
export const useStandingPrior = (): ((found: Weighed, chosenHere?: ChosenPrior) => Prior | undefined) => {
  const start = useStartForm()
  const favorites = useBookFavorites()
  return (found, chosenHere) => {
    const kept = favorites.keptAmong(found.distributions.map((listing) => listing.formula.id))
    const chosen = start.form().pachislot
    const byHand = chosenHere ?? (chosen.machine.type === "catalog" && chosen.machine.machineId === found.machine.id ? chosen.prior : undefined)
    return kept === undefined ? undefined : selectPrior(found.distributions, distributionMeasure, byHand, kept).prior
  }
}
