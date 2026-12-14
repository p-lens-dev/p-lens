import { Match, Switch, type JSX } from "solid-js"

import type { MachineSummary } from "../../../core/catalog/catalog"
import type { PlayGameKind } from "../../../core/play/play"
import * as FromPachinko from "../pachinko/@x/record-tally"
import * as FromPachislot from "../pachislot/@x/record-tally"

/**
 * The machine a tally names, chosen with the machine search borrowed from
 * each game's window for the tally screens (`pachinko/@x/record-tally`,
 * `pachislot/@x/record-tally`): a tally has nothing to do with formulas,
 * and borrows the search and list of its own game's machines alone, with
 * no plus that registers one.
 */
export function BorrowedMachineChooser(props: {
  readonly gameKind: PlayGameKind
  readonly query: string
  readonly onQuery: (query: string) => void
  readonly onChoose: (machine: MachineSummary) => void
}): JSX.Element {
  return (
    <Switch>
      <Match when={props.gameKind === "pachinko"}>
        <FromPachinko.MachineChooser query={props.query} onQuery={props.onQuery} onChoose={props.onChoose} />
      </Match>
      <Match when={props.gameKind === "pachislot"}>
        <FromPachislot.MachineChooser query={props.query} onQuery={props.onQuery} onChoose={props.onChoose} />
      </Match>
    </Switch>
  )
}
