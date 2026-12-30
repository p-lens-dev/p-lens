import { createResource, createSignal, For, onMount, Show, type JSX } from "solid-js"
import { MainContent } from "solid-gathering-shell"

import { backUpToFile, backUpToStore, bookStandings, type BookStanding } from "../../../application/backup"
import type { Outcome } from "../../../application/errors"
import type { BackupStore } from "../../../backup/port/backup-store"
import type { Receipt } from "../../../core/backup/standing"
import { useApp } from "../../context"
import { isSampleTitle } from "../../../sample-book"
import { Button } from "../../primitives/button"
import { Loaded } from "../../primitives/states"
import { toast } from "../../primitives/toast"
import type { Place } from "../../navigation/place"
import { destinationName, lastBackupText, standingText, writeOutText } from "../../wording/backup"
import { bookTitle } from "../../wording/book"
import { ViewHeader } from "../shell/ViewHeader"
import { WorkingNote, type Working } from "./BackupWorking"
import { RestoreBackups } from "./RestoreBackups"

/**
 * One book: where it stands against its backups, and the ways to back it up
 * now. Laid out for a phone first — the title, how it stands and its last
 * backup each on a line of their own, then the buttons the row's whole
 * width, one under the other; a wider window sets the buttons beside.
 */
function BookRow(props: { readonly listed: BookStanding; readonly store: BackupStore | undefined }): JSX.Element {
  const app = useApp()
  const [working, setWorking] = createSignal<Working>({ type: "idle" })
  const backUp = async (made: Promise<Outcome<Receipt>>): Promise<void> => {
    if (working().type === "working") return
    setWorking({ type: "working" })
    const receipt = await made
    setWorking(receipt.ok ? { type: "idle" } : { type: "failed", error: receipt.error })
    if (!receipt.ok) return
    toast({ title: "バックアップしました", description: `${bookTitle(props.listed.book)}（${destinationName(receipt.value.destination)}）` })
    app.backups.made()
  }
  return (
    <li class="flex flex-col gap-3 rounded-md bg-surface-1 p-3">
      <div class="flex flex-col gap-3 @roomy:flex-row @roomy:items-center">
        <div class="flex min-w-0 flex-col gap-0.5 @roomy:flex-1">
          <span class="break-words text-sm font-medium text-text-primary">{bookTitle(props.listed.book)}</span>
          <span class="text-xs text-text-secondary">{standingText(props.listed.standing)}</span>
          <Show when={lastBackupText(props.listed.standing)} keyed>
            {(last) => <span class="text-xs text-text-muted">{last}</span>}
          </Show>
        </div>
        <div class="flex flex-col gap-2 @roomy:shrink-0 @roomy:flex-row">
          <Show when={props.store} keyed>
            {(store) => (
              <Button variant="secondary" onClick={() => void backUp(backUpToStore(app.services.backup, store, props.listed.book.id))}>
                {destinationName(store.destination)}に保存
              </Button>
            )}
          </Show>
          <Button variant="secondary" onClick={() => void backUp(backUpToFile(app.services.backup, props.listed.book.id))}>
            {writeOutText(app.services.backup.handover.cloudDrive)}
          </Button>
        </div>
      </div>
      <WorkingNote working={working()} busy="バックアップしています" />
    </li>
  )
}

/**
 * Backing a person's books up, and putting one back: each book with where
 * it stands, backed up only when its button is pressed — to Google Drive
 * where the build names it, or to a file saved wherever they choose, iCloud
 * Drive or Google Drive among them. Nothing is sent on its own; opening the screen only
 * makes the store ready for a press — its sign-in script fetched, nothing
 * asked about anyone — so the press itself can open the sign-in window,
 * which a phone's browser allows at no other moment. What goes is the book's
 * hledger files as they are, in a zip, readable by whoever holds it. A
 * sample book as it was made is not listed: it holds nothing of anyone's,
 * and a line under the list says renaming one makes it the person's.
 */
export function BackupSettings(props: { readonly place: Place }): JSX.Element {
  const app = useApp()
  const [listed] = createResource(
    () => ({ revision: app.revision(), made: app.backups.count() }),
    () => bookStandings(app.services.backup),
  )
  onMount(() => app.services.backupStore?.warm())
  return (
    <MainContent header={<ViewHeader place={props.place} title="バックアップ" />}>
      <div class="max-w-5xl">
        <div class="flex flex-col gap-6 p-4">
          <p class="text-sm text-text-muted">
            ボタンを押したときだけ、帳簿を端末の外に写します。自動では送りません。中身は hledger のファイルの zip で、暗号化していません。
          </p>
          <section class="flex flex-col gap-2">
            <h2 class="text-xs font-bold uppercase tracking-wide text-text-muted">帳簿</h2>
            <Loaded outcome={listed()}>
              {(books) => (
                <Show when={books.filter((each) => !isSampleTitle(each.book.title))} keyed>
                  {(kept) => (
                    <>
                      <Show when={kept.length > 0} fallback={<p class="text-sm text-text-muted">バックアップする帳簿はありません。</p>}>
                        <ul class="flex flex-col gap-1">
                          <For each={kept}>{(each) => <BookRow listed={each} store={app.services.backupStore} />}</For>
                        </ul>
                      </Show>
                      <Show when={kept.length < books.length}>
                        <p class="text-xs text-text-muted">サンプル帳簿は、「帳簿の管理」で名前を変えるとバックアップできます。</p>
                      </Show>
                    </>
                  )}
                </Show>
              )}
            </Loaded>
          </section>
          <hr class="border-border" />
          <RestoreBackups store={app.services.backupStore} />
        </div>
      </div>
    </MainContent>
  )
}
