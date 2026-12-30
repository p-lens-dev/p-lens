import type { JSX } from "solid-js"

import { TickFilter, type Offered } from "../../primitives/filter"
import { BY_PLAYERS, NO_PLAYERS } from "./wording"

/** Whose tallies a book's calendar is of, chosen among those that played it. */
export function PlayersFilter(props: { readonly offered: readonly Offered[]; readonly chosen: readonly string[] | undefined; readonly onChosen: (chosen: readonly string[] | undefined) => void }): JSX.Element {
  return <TickFilter label={BY_PLAYERS} offered={props.offered} none={NO_PLAYERS} chosen={props.chosen} onChosen={props.onChosen} />
}
