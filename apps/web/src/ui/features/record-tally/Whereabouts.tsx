import { Show, type JSX } from "solid-js"

import { stayWhileOffline } from "../../primitives/leaving"
import { locateFailedText, SURVEY_OFFLINE } from "../../wording/parlor"
import type { YenTallyEditing } from "./yen-tally-editing"

/** Under the parlor's field, of where things are: why the parlors are not offered nearest first, and, of a chosen one the list has not placed, the way to say where it is. */
export function Whereabouts(props: { readonly editing: YenTallyEditing }): JSX.Element {
  const editing = props.editing
  return (
    <>
        <Show when={editing.locateFailure()} keyed>
          {(error) => <p class="text-xs text-text-muted">{locateFailedText(error)}</p>}
        </Show>
        <Show when={editing.locating()} keyed>
          {(address) => (
            <a href={address} onClick={(event) => stayWhileOffline(event, SURVEY_OFFLINE)} class="animate-[emerge_1.6s_ease-out] text-xs text-text-secondary underline underline-offset-2 hover:text-text-primary">
              {editing.locateRequest()}
            </a>
          )}
        </Show>
    </>
  )
}
