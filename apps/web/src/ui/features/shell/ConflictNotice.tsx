import { createMemo, createResource, Show, type JSX } from "solid-js"

import { useApp } from "../../context"
import { useMoves } from "../../navigation/moves"
import { CollisionIcon } from "../../primitives/icons"
import { CONFLICT_STANDS } from "../../wording/sync"
import { conflictsToSettle } from "../sync/conflicts"

/**
 * A book in conflict, said in red in the top bar's corner wherever the app
 * is, for as long as one stands that this person may settle: until it is,
 * what one device writes does not reach the others. Pressed, it goes to
 * where the first of them is settled, brought into view. A narrow window's
 * corner has no room for the words, so there it is a burst alone, named by
 * them.
 */
export function ConflictNotice(): JSX.Element {
  const app = useApp()
  const moves = useMoves()
  const [books] = createResource(() => app.revision(), () => app.services.session.books())
  const first = createMemo(() => ((found) => (found?.ok === true ? conflictsToSettle(found.value, app.bookLines.standings(), app.services.member)[0] : undefined))(books.latest))
  return (
    <Show when={first()}>
      {(conflict) => (
        <button
          type="button"
          onClick={() => {
            app.bookLines.seekConflict(conflict().bookId)
            moves.go({ kind: "settings-section", section: conflict().section })
          }}
          aria-label={CONFLICT_STANDS}
          title={CONFLICT_STANDS}
          class="flex h-7 min-w-7 shrink-0 items-center justify-center rounded bg-negative text-xs font-medium text-accent-contrast hover:opacity-90 sm:px-2 [&_svg]:size-5"
        >
          <span class="hidden whitespace-nowrap sm:inline">{CONFLICT_STANDS}</span>
          <span class="sm:hidden">
            <CollisionIcon />
          </span>
        </button>
      )}
    </Show>
  )
}
