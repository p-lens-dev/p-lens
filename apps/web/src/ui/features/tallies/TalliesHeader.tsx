import { Show, type JSX } from "solid-js"
import { useArrangement } from "solid-gathering-shell"

import { useMoves } from "../../navigation/moves"
import type { Place } from "../../navigation/place"
import { Button } from "../../primitives/button"
import { ViewHeader } from "../shell/ViewHeader"

/** The head of the tallies, with the way to add one at its end in a narrow window, where the side's ＋ is not in sight. */
export function TalliesHeader(props: { readonly place: Place }): JSX.Element {
  const arrangement = useArrangement()
  const moves = useMoves()
  const add = (): void => {
    if (props.place.kind === "book-view") moves.go({ kind: "tally-new", bookId: props.place.bookId })
  }
  return (
    <ViewHeader
      place={props.place}
      title="最近の収支"
      framed="5xl"
      actions={
        <Show when={arrangement() === "narrow"}>
          <Button type="button" variant="ghost" size="small" class="shrink-0 text-text-muted" onClick={add}>
            収支を追加
          </Button>
        </Show>
      }
    />
  )
}
