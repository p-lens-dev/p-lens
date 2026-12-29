import { bookNameOf, type PachislotMachineDetail } from "../../../../core/catalog/catalog"
import type { FormulaListing, MyMarks } from "../../../../core/formula/standing"
import type { Formula } from "../../../../core/pachislot/formula"
import { useMoves } from "../../../navigation/moves"
import { useBookFavorites } from "../../live/book-favorites"
import { useActions } from "./use-actions"

/** What a hypothesis's line says of the person's own, and what its presses do, wherever it is listed. */
export interface RowOfHypothesis {
  readonly listing: FormulaListing<Formula>
  readonly favorite: boolean
  readonly mine: MyMarks
  readonly onOpen: () => void
  readonly onUse: () => void
}

/** Each of a machine's hypotheses as a line of its list. */
export const useHypothesisRows = (): ((listing: FormulaListing<Formula>, found: PachislotMachineDetail) => RowOfHypothesis) => {
  const moves = useMoves()
  const actions = useActions()
  const favorites = useBookFavorites()
  return (listing, found) => ({
    listing,
    get favorite() {
      return favorites.keeps(listing.formula.id)
    },
    get mine() {
      return actions.mine(listing.formula.id)
    },
    onOpen: () => moves.go({ kind: "pachislot-formula", machineId: found.machine.id, formulaId: listing.formula.id }),
    onUse: () => actions.useFormula(listing.formula, bookNameOf(found.machine)),
  })
}
