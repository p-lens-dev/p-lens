import { createMemo, createResource, type Accessor } from "solid-js"

import { loadMachine } from "../../../application/pachislot/formulas"
import type { PachislotMachineDetail } from "../../../core/catalog/catalog"
import { besideOf, type Beside } from "../../../core/pachislot/hanging"
import { snapshotOf } from "../../../core/pachislot/snapshot"
import type { Weighing } from "../../../core/pachislot/weighing"
import { useApp } from "../../context"

/** The hypotheses a play is set beside, of its machine as the catalog has it now; none until it is read, or where the catalog has it no more. */
export const useBeside = (weighing: Accessor<Weighing>): Accessor<Beside | undefined> => {
  const app = useApp()
  const machineId = createMemo(() => weighing().formula.machineId)
  const formulaId = createMemo(() => weighing().formula.id)
  const [loaded] = createResource(
    () => ({ machineId: machineId(), revision: app.revision() }),
    (source) => loadMachine(app.services.catalog, source.machineId),
  )
  const detail = (): PachislotMachineDetail | undefined => ((found) => (found?.ok === true && found.value.machine.id === machineId() ? found.value : undefined))(loaded.latest)
  return createMemo(() => ((found) => (found === undefined ? undefined : besideOf(found, formulaId())))(detail()))
}

/** A play weighed by each of what it is set beside, all else of it the same: the formula first, then its hypotheses. */
export const weighingsBeside = (weighing: Weighing, beside: Beside): readonly Weighing[] => [beside.base, ...beside.hypotheses].map((formula) => ({ ...weighing, formula: snapshotOf(formula) }))
