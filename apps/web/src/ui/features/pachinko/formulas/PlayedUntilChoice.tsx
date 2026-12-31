import { For, type JSX } from "solid-js"

import type { PlayedUntil } from "../../../../core/pachinko/sitting"
import { ToggleGroup, ToggleGroupItem } from "../../../primitives/toggle-group"
import { PLAYED_UNTIL } from "../../../wording/pachinko/sitting"

const WAYS: readonly PlayedUntil[] = ["relief-drive", "first-win"]

/** Until when a cabinet with a 遊タイム is played, which every figure of it turns on. */
export function PlayedUntilChoice(props: { readonly value: PlayedUntil; readonly onChange: (way: PlayedUntil) => void }): JSX.Element {
  return (
    <ToggleGroup
      class="flex-nowrap"
      value={props.value}
      onChange={(value: string | null) => {
        const way = WAYS.find((each) => each === value)
        if (way !== undefined) props.onChange(way)
      }}
      aria-label="いつまで打つか"
    >
      <For each={WAYS}>{(way) => <ToggleGroupItem value={way}>{PLAYED_UNTIL[way]}</ToggleGroupItem>}</For>
    </ToggleGroup>
  )
}
