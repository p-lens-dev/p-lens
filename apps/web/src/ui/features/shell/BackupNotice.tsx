import { createResource, Show, type JSX } from "solid-js"

import { bookStandings } from "../../../application/backup"
import { type Note, noteOf } from "../../../core/backup/standing"
import { useApp } from "../../context"
import { isSampleTitle } from "../../../sample-book"
import { useMoves } from "../../navigation/moves"
import { BackupIcon } from "../../primitives/icons"
import { backupButtonText, noteText } from "../../wording/backup"

/**
 * The backup's mark in the top bar's corner, always there and drawn in the
 * text's own colour: pressed, it opens the backup settings, and nothing is
 * ever sent because it showed. While a book on the device has never been
 * backed up, or has changed since it was, a red dot sits on it —
 * something to do, not an error — and a wide window says why beside it.
 * Where the books' standing cannot be read it has no dot, and books
 * nothing was written in, or sample books as they were made, are passed
 * over.
 */
export function BackupNotice(): JSX.Element {
  const app = useApp()
  const moves = useMoves()
  const [note] = createResource(
    () => ({ revision: app.revision(), made: app.backups.count() }),
    async (): Promise<Note | undefined> => {
      const standings = await bookStandings(app.services.backup)
      return standings.ok ? noteOf(standings.value.map((each) => ({ standing: each.standing, holdsAnything: each.holdsAnything && !isSampleTitle(each.book.title) }))) : undefined
    },
  )
  const found = (): Note | undefined => note.latest
  return (
    <button
      type="button"
      onClick={() => moves.go({ kind: "settings-section", section: "backup" })}
      aria-label={backupButtonText(found())}
      title={backupButtonText(found())}
      class="flex h-7 min-w-7 shrink-0 items-center justify-center gap-1.5 rounded text-xs text-text-primary hover:bg-surface-3 [&_svg]:size-5"
      classList={{ "sm:px-2": found() !== undefined }}
    >
      <span class="relative">
        <BackupIcon />
        <Show when={found() !== undefined}>
          <span aria-hidden="true" class="absolute -right-0.5 -top-0.5 size-2 rounded-full bg-negative ring-2 ring-surface-0" />
        </Show>
      </span>
      <Show when={found()}>{(said) => <span class="hidden whitespace-nowrap sm:inline">{noteText(said())}</span>}</Show>
    </button>
  )
}
