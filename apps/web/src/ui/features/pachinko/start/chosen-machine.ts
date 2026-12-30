import { createMemo, createResource, type Accessor } from "solid-js"

import { loadMachine } from "../../../../application/pachinko/formulas"
import type { ApplicationError } from "../../../../application/errors"
import type { PachinkoMachineDetail } from "../../../../core/catalog/catalog"
import { autoSelect, selectById, type Selection } from "../../../../core/formula/standing"
import type { Formula } from "../../../../core/pachinko/formula"
import { measure } from "../../../../core/pachinko/measure"
import type { Result } from "../../../../core/result/result"
import { useApp } from "../../../context"
import { useBookFavorites } from "../../live/book-favorites"
import { useStartForm, type PachinkoMachineChoice } from "../../live/start-form"

/** The machine chosen in the start form: what was chosen, all the catalog has of it, and the formula it is weighed by — the one chosen by hand, else the one chosen for the person. */
interface ChosenMachine {
  readonly chosenMachine: () => (PachinkoMachineChoice & { readonly type: "catalog" }) | undefined
  readonly machineDetail: Accessor<Result<PachinkoMachineDetail, ApplicationError> | undefined>
  readonly selection: Accessor<Selection<Formula> | undefined>
}

export const useChosenMachine = (): ChosenMachine => {
  const app = useApp()
  const start = useStartForm()
  const chosenMachine = (): (PachinkoMachineChoice & { readonly type: "catalog" }) | undefined => {
    const machine = start.form().pachinko.machine
    return machine.type === "catalog" ? machine : undefined
  }
  /** The chosen machine's id as a value of its own, so typing elsewhere does not reload the machine. */
  const machineId = createMemo((): string | undefined => chosenMachine()?.machineId)
  const [machineDetail] = createResource(
    () => {
      const chosen = machineId()
      return chosen === undefined ? undefined : { machineId: chosen, revision: app.revision() }
    },
    (source) => loadMachine(app.services.catalog, source.machineId),
  )
  const favorites = useBookFavorites()
  /** The formula chosen by hand as a value of its own, so typing elsewhere chooses nothing again. */
  const chosenFormulaId = createMemo(() => start.form().pachinko.formulaId)
  const selection = createMemo((): Selection<Formula> | undefined => {
    const found = machineDetail()
    const kept = found?.ok === true ? favorites.keptAmong(found.value.formulas.map((listing) => listing.formula.id)) : undefined
    if (found?.ok !== true || kept === undefined) return undefined
    const chosen = chosenFormulaId()
    return (chosen === undefined ? undefined : selectById(found.value.formulas, chosen)) ?? autoSelect(found.value.formulas, measure, kept)
  })
  return { chosenMachine, machineDetail, selection }
}
