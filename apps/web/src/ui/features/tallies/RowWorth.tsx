import { Show, type JSX } from "solid-js"

import type { ListedTally } from "../../../core/report/tallies"
import { seal } from "../../../mummer"
import { theoreticalLook } from "../../theme/emphasis"
import { formatTheoreticalYen, toneOf, UNSEEN_THEORETICAL } from "../../wording/numbers"

/** What a listed tally was worth, under what it made: said to be inferred where nobody measured it, and the figure's shape with nothing in it where it says none. */
export function RowWorth(props: { readonly tally: ListedTally }): JSX.Element {
  return (
    <Show
      when={props.tally.theoreticalValue}
      keyed
      fallback={
        <Show when={props.tally.inferredValue} keyed fallback={<span class="text-text-muted">期待値 {UNSEEN_THEORETICAL}</span>}>
          {(value) => <span class={theoreticalLook(toneOf(seal.tally(value)), "text-text-secondary")}>推定期待値 {formatTheoreticalYen(seal.tally(value))}</span>}
        </Show>
      }
    >
      {(value) => <span class={theoreticalLook(toneOf(seal.tally(value)), "text-text-secondary")}>期待値 {formatTheoreticalYen(seal.tally(value))}</span>}
    </Show>
  )
}
