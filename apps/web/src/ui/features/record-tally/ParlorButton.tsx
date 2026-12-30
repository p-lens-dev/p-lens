import { Show, type JSX } from "solid-js"

import { InfoMarkIcon, PlusIcon } from "../../primitives/icons"
import { leaveFor } from "../../primitives/leaving"
import { PARLOR_DETAIL_OFFLINE, SHOW_LISTED_PARLOR, SUBMIT_PARLOR } from "../../wording/parlor"
import type { YenTallyEditing } from "./yen-tally-editing"

const ROUND_BUTTON = "mb-1 flex size-8 shrink-0 items-center justify-center rounded-full border-[1.333px] border-current text-text-secondary hover:text-text-primary [&_svg]:size-4"

/** What stands at the end of the parlor's field: the way to submit one the list lacks, or, one chosen, to what the list says of it. */
export function ParlorButton(props: { readonly editing: YenTallyEditing }): JSX.Element {
  const editing = props.editing
  return (
    <Show
      when={editing.lookingUp()}
      keyed
      fallback={
        <button type="button" aria-label={SUBMIT_PARLOR} title={SUBMIT_PARLOR} tabIndex={-1} onMouseDown={(event) => event.preventDefault()} onClick={() => editing.submitParlor()} class={ROUND_BUTTON}>
          <PlusIcon />
        </button>
      }
    >
      {(address) => (
        <button type="button" aria-label={SHOW_LISTED_PARLOR} title={SHOW_LISTED_PARLOR} tabIndex={-1} onMouseDown={(event) => event.preventDefault()} onClick={() => leaveFor(address, PARLOR_DETAIL_OFFLINE)} class={ROUND_BUTTON}>
          <InfoMarkIcon />
        </button>
      )}
    </Show>
  )
}
