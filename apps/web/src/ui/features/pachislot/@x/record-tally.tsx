import { type JSX } from "solid-js"

import type { MachineSummary } from "../../../../core/catalog/catalog"
import { MachineChooser as ChooserWithRegistering } from "../formulas/MachineChooser"

/**
 * The machine search, lent to the tally screens (`record-tally`) from
 * this window, which is all of it they reach: 収支を追加 and 収支の修正 have
 * nothing to do with formulas, and borrow the search that starting a play
 * chooses its machine from, as it is, without the plus — a machine is
 * registered by its first formula, which a tally never makes.
 */
export function MachineChooser(props: { readonly query: string; readonly onQuery: (query: string) => void; readonly onChoose: (machine: MachineSummary) => void }): JSX.Element {
  return <ChooserWithRegistering query={props.query} onQuery={props.onQuery} onChoose={props.onChoose} />
}
