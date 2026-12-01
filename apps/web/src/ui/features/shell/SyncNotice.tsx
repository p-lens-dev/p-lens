import { createMemo, createResource, Show, type JSX } from "solid-js"

import { useApp } from "../../context"
import { useMoves } from "../../navigation/moves"
import { CollisionIcon, StoppedIcon } from "../../primitives/icons"
import { troubleText } from "../../wording/sync"
import { troublesOf } from "../sync/troubles"

/**
 * A book whose line goes no further, said in red in the top bar's corner
 * wherever the app is, for as long as one stands: a conflict this person may
 * settle, a line stopped, or one lacking a change that never came. Until it
 * is put right, what one device writes does not reach the others. Pressed,
 * it goes to where the first of them is told of, a conflict brought into
 * view. A narrow window's corner has no room for the words, so there it is a
 * burst alone for a conflict, a stop sign alone for the rest, named by them.
 */
export function SyncNotice(): JSX.Element {
  const app = useApp()
  const moves = useMoves()
  const [books] = createResource(() => app.revision(), () => app.services.session.books())
  const first = createMemo(() => ((found) => (found?.ok === true ? troublesOf(found.value, app.bookLines.standings(), app.services.member)[0] : undefined))(books.latest))
  return (
    <Show when={first()}>
      {(trouble) => (
        <button
          type="button"
          onClick={() => {
            if (trouble().what === "conflict") app.bookLines.seekConflict(trouble().bookId)
            moves.go({ kind: "settings-section", section: trouble().section })
          }}
          aria-label={troubleText(trouble().what)}
          title={troubleText(trouble().what)}
          class="flex h-7 min-w-7 shrink-0 items-center justify-center rounded bg-negative text-xs font-medium text-accent-contrast hover:opacity-90 sm:px-2 [&_svg]:size-5"
        >
          <span class="hidden whitespace-nowrap sm:inline">{troubleText(trouble().what)}</span>
          <span class="sm:hidden">
            <Show when={trouble().what === "conflict"} fallback={<StoppedIcon />}>
              <CollisionIcon />
            </Show>
          </span>
        </button>
      )}
    </Show>
  )
}
