import type { JSX } from "solid-js"

import type { ParlorPassbookShown } from "../../../application/savings"
import { Button, SWITCHED_ON } from "../../primitives/button"
import { cn } from "../../primitives/cn"

/** Leaves the plays' tallies out of a parlor's passbook, and puts them back: 遊技を除く. */
export function WithoutTalliesButton(props: { readonly shown: ParlorPassbookShown; readonly onShown: (shown: ParlorPassbookShown) => void }): JSX.Element {
  return (
    <Button
      variant="outline"
      size="small"
      class={cn("shrink-0", props.shown !== "every" && SWITCHED_ON)}
      aria-pressed={props.shown !== "every"}
      onClick={() => props.onShown(props.shown === "every" ? "without-tallies" : "every")}
    >
      遊技を除く
    </Button>
  )
}
