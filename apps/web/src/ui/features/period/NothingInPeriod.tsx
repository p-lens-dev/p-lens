import { Show, type JSX } from "solid-js"
import { useArrangement } from "solid-gathering-shell"

import { EmptyState } from "../../primitives/states"
import { NOTHING_IN_PERIOD, PERIOD_TURNS } from "../../wording/breakdown"
import { besideRange, rangeOf } from "./periods"

/** A period with no tally in it, and the way to the ones beside it where a finger drawn across turns it. */
export function NothingInPeriod(props: { readonly query: string }): JSX.Element {
  const arrangement = useArrangement()
  const turns = (): boolean => arrangement() === "narrow" && ((range) => range !== undefined && besideRange(range, "earlier", "days") !== undefined)(rangeOf(props.query))
  return (
    <EmptyState title={NOTHING_IN_PERIOD}>
      <Show when={turns()}>{PERIOD_TURNS}</Show>
    </EmptyState>
  )
}
