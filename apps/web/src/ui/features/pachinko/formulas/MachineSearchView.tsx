import { type JSX } from "solid-js"
import { MainContent } from "solid-gathering-shell"

import { bookNameOf, type MachineSummary } from "../../../../core/catalog/catalog"
import { useMoves } from "../../../navigation/moves"
import type { Place } from "../../../navigation/place"
import { useStartForm } from "../../live/start-form"
import { ViewHeader } from "../../shell/ViewHeader"
import { MachineChooser } from "./MachineChooser"
import { registerNewMachine } from "./new-machine"

/**
 * Finding the machine to play: the machines to choose from, with a plus
 * for a machine not listed. Choosing one returns to the start of the play
 * with it; a machine not in the catalog is registered by making its first
 * formula.
 */
export function MachineSearchView(props: { readonly place: Place; readonly query: string }): JSX.Element {
  const moves = useMoves()
  const start = useStartForm()
  const choose = (machine: MachineSummary): void => {
    start.updatePachinko({ machine: { type: "catalog", machineId: machine.id, name: bookNameOf(machine) }, formulaId: undefined })
    moves.up(props.place)
  }
  const trail = () => [{ label: "パチンコ開始", onSelect: () => moves.up(props.place) }, { label: "機種選択" }]
  return (
    <MainContent header={<ViewHeader place={props.place} title="機種選択" trail={trail()} />}>
      <div class="max-w-5xl">
        <MachineChooser query={props.query} onQuery={(query) => moves.refine(props.place, query)} onChoose={choose} onRegister={(searched) => registerNewMachine(start, moves, searched)} />
      </div>
    </MainContent>
  )
}
