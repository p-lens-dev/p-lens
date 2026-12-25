import { createEffect, createResource, type JSX } from "solid-js"
import { MainContent } from "solid-gathering-shell"

import { loadMachine } from "../../../../application/pachinko/formulas"
import { hyenaHuntOf } from "../../../../application/pachinko/hyena-hunt"
import { ranked } from "../../../../core/formula/standing"
import { basisOf, type Formula } from "../../../../core/pachinko/formula"
import { useApp } from "../../../context"
import { Loaded } from "../../../primitives/states"
import { useMoves } from "../../../navigation/moves"
import type { Place } from "../../../navigation/place"
import { ViewHeader } from "../../shell/ViewHeader"
import { missingUndelivered } from "../../catalog/undelivered"
import { measure } from "../../../../core/pachinko/measure"

/** Where a way in from outside leads: a formula's 期待値算出, its 遊タイム狙い table, or its スペックラボ. */
export type WayIn = "value" | "hunt" | "lab"

/**
 * The place a way in leads to of a machine's formulas, the best first: for
 * the table and the lab, the best of those that have one, or the best of
 * all, shown as it is, where none has; the machine's list where it has no
 * formula.
 */
const ledTo = (toward: WayIn, machineId: string, order: readonly Formula[]): Place => {
  const best = order[0]
  if (best === undefined) return { kind: "pachinko-machine", machineId }
  const plain: Place = { kind: "pachinko-formula", machineId, formulaId: best.id }
  switch (toward) {
    case "value":
      return { kind: "pachinko-formula-value", machineId, formulaId: best.id }
    case "hunt": {
      const hunted = order.find((formula) => hyenaHuntOf(formula) !== undefined)
      return hunted === undefined ? plain : { kind: "pachinko-formula-hunt", machineId, formulaId: hunted.id }
    }
    case "lab": {
      const made = order.find((formula) => basisOf(formula) !== undefined)
      return made === undefined ? plain : { kind: "pachinko-formula-lab", machineId, formulaId: made.id }
    }
  }
}

/**
 * The way in from outside the app to a machine's 期待値算出, to its
 * 遊タイム狙い table or to its スペックラボ: its best formula as the list ranks
 * them now, with the sheet laid over it, the table brought into view or the
 * lab opened, in place of this address.
 * The machine is looked for again whenever the catalog is delivered, as a
 * person come from outside is often new and the catalog not yet here, and
 * it is loading, not missing, until the delivery under way has come.
 */
export function MachineWayInView(props: { readonly place: Place; readonly machineId: string; readonly toward: WayIn }): JSX.Element {
  const app = useApp()
  const moves = useMoves()
  const [detail] = createResource(
    () => ({ machineId: props.machineId, revision: app.revision() }),
    (source) => loadMachine(app.services.catalog, source.machineId),
  )
  createEffect(() => {
    const found = detail()
    if (found?.ok !== true) return
    const order = ranked(found.value.formulas, measure).map((listing) => listing.formula)
    moves.replace(ledTo(props.toward, found.value.machine.id, order))
  })
  return (
    <MainContent header={<ViewHeader place={props.place} title="算出条件" />}>
      <Loaded outcome={detail.loading ? undefined : missingUndelivered(detail, app.delivery.state())}>{() => undefined}</Loaded>
    </MainContent>
  )
}
