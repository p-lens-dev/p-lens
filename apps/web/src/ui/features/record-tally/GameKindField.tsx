import type { JSX } from "solid-js"

import type { PlayGameKind } from "../../../core/play/play"
import { ToggleGroup, ToggleGroupItem } from "../../primitives/toggle-group"
import type { YenTallyEditing } from "./yen-tally-editing"

const isGameKind = (value: string | null): value is PlayGameKind => value === "pachinko" || value === "pachislot"

/** Which game a play was, pachinko or pachislot, whose catalog its machine is chosen from: a small toggle over the machine, with no name over it. */
export function GameKindField(props: { readonly editing: YenTallyEditing }): JSX.Element {
  const editing = props.editing
  return (
    <ToggleGroup
      value={editing.form().gameKind}
      onChange={(value: string | null) => {
        if (isGameKind(value) && value !== editing.form().gameKind) editing.switchGame(value)
      }}
      aria-label="種別"
      class="p-0.5"
    >
      <ToggleGroupItem value="pachinko" class="h-6 px-2 text-xs">パチンコ</ToggleGroupItem>
      <ToggleGroupItem value="pachislot" class="h-6 px-2 text-xs">スロット</ToggleGroupItem>
    </ToggleGroup>
  )
}
