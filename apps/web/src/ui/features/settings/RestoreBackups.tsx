import { createSignal, For, Match, Show, Switch, type JSX } from "solid-js"

import { type ListedBackup, removeStoredBackup, restoreChosenFromStore, restoreFromFile, restorePickedFromStore, storedBackups } from "../../../application/backup"
import type { Outcome } from "../../../application/errors"
import type { BackupStore, StoredBackup } from "../../../backup/port/backup-store"
import type { BookId } from "../../../core/book/book"
import { useApp } from "../../context"
import { Button } from "../../primitives/button"
import { ConfirmDialog } from "../../primitives/dialog"
import { TrashIcon } from "../../primitives/icons"
import { EmptyState, Loaded } from "../../primitives/states"
import { bytesOfFile } from "../../primitives/file-bytes"
import { toast } from "../../primitives/toast"
import { destinationName, restoredChosenText, restoreFromZipText } from "../../wording/backup"
import { formatMoment } from "../../wording/dates"
import { WorkingNote, type Working } from "./BackupWorking"

/** The backups a store keeps, as this screen has them: not asked for yet, on their way, or as the store answered. */
type Listing =
  | { readonly type: "unasked" }
  | { readonly type: "asking" }
  | { readonly type: "answered"; readonly store: BackupStore; readonly backups: Outcome<readonly ListedBackup[]> }

/**
 * What stands where a row's tick would, for a backup of a book already on
 * the device: a tick drawn, not a control — there is nothing to tick or
 * untick, and a row reads like the others beside it.
 */
function HereMark(): JSX.Element {
  return (
    <span class="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-[3px] bg-surface-3 text-text-muted" aria-hidden="true">
      <svg viewBox="0 0 24 24" class="size-4" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
        <path d="M5 12.5l4.5 4.5L19 7.5" />
      </svg>
    </span>
  )
}

/** Putting books back: those ticked among a store's backups, together, or one from a file — only ever a book the device does not have, so a backup of one that is here has no tick to give. A backup a store keeps can also be taken out of it, once the person has been asked. Looking through a store's backups is the rarest of these, so it comes last, under a rule of its own, below the restoring a person does now and then. */
export function RestoreBackups(props: { readonly store: BackupStore | undefined }): JSX.Element {
  const app = useApp()
  const picker: { input: HTMLInputElement | undefined } = { input: undefined }
  const [listing, setListing] = createSignal<Listing>({ type: "unasked" })
  const [working, setWorking] = createSignal<Working>({ type: "idle" })
  /** Where a press among the store's backups as listed stands — putting back what is ticked, or taking one out — said beneath that list, apart from the restoring above it. */
  const [looking, setLooking] = createSignal<Working>({ type: "idle" })
  /** Whether restoring or the listed backups are busy: one thing is done at a time across the two. */
  const busy = (): boolean => working().type === "working" || looking().type === "working"
  /** The store's backups ticked to be put back, by the store's id for each: every one that can be, as the list is read, for the person to untick what they do not want. */
  const [chosen, setChosen] = createSignal<readonly string[]>([])
  /** Reads the store's backups, ticking every one that can be put back — or, where `keeping` names which, those of them still to be. */
  const list = async (store: BackupStore, keeping?: readonly string[]): Promise<void> => {
    if (listing().type === "asking") return
    setListing({ type: "asking" })
    const backups = await storedBackups(app.services.backup, store)
    const restorable = backups.ok ? backups.value.filter((each) => !each.here).map((each) => each.backup.id) : []
    setChosen(keeping === undefined ? restorable : restorable.filter((id) => keeping.includes(id)))
    setListing({ type: "answered", store, backups })
  }
  const restore = async (restoring: () => Promise<Outcome<BookId>>): Promise<void> => {
    if (busy()) return
    setWorking({ type: "working" })
    const restored = await restoring()
    setWorking(restored.ok ? { type: "idle" } : { type: "failed", error: restored.error })
    if (!restored.ok) return
    toast({ title: "帳簿を復元しました" })
    app.wrote()
  }
  const choose = (id: string, on: boolean): void => {
    setChosen((current) => (on ? [...current.filter((each) => each !== id), id] : current.filter((each) => each !== id)))
  }
  /** Puts back what is ticked, one after another; nothing ticked is said, not done. What was put back before one failed stays and is counted; the list is read again either way, the books put back shown as on the device and unticked, and the rest left ticked as they were, so a press again goes on from the one that stopped. */
  const restoreChosen = async (store: BackupStore): Promise<void> => {
    if (busy()) return
    const ids = chosen()
    if (ids.length === 0) {
      toast({ title: "復元する帳簿を選んでください", description: "復元したいバックアップにチェックを付けます。" })
      return
    }
    setLooking({ type: "working" })
    const restored = await restoreChosenFromStore(app.services.backup, store, ids)
    setLooking(restored.failure === undefined ? { type: "idle" } : { type: "failed", error: restored.failure })
    if (restored.restored.length > 0 || restored.failure === undefined) toast({ title: restoredChosenText(restored.restored.length, ids.length) })
    app.wrote()
    void list(store, restored.failure === undefined ? undefined : ids.filter((id) => !restored.restored.includes(id)))
  }
  /** The backup a person pressed to have taken out of the store, held while they are asked whether they mean it. */
  const [removing, setRemoving] = createSignal<{ readonly store: BackupStore; readonly backup: StoredBackup } | undefined>(undefined)
  const remove = async (asked: { readonly store: BackupStore; readonly backup: StoredBackup }): Promise<void> => {
    setRemoving(undefined)
    if (busy()) return
    setLooking({ type: "working" })
    const removed = await removeStoredBackup(app.services.backup, asked.store, asked.backup)
    setLooking(removed.ok ? { type: "idle" } : { type: "failed", error: removed.error })
    if (!removed.ok) return
    toast({ title: "バックアップを削除しました", description: `${asked.backup.name}（${destinationName(asked.store.destination)}）` })
    app.backups.made()
    void list(asked.store)
  }
  /** Puts back what the person chooses in the store's own window, as what is ticked is put back; closing the window does nothing. The list, where it was read, is read again. */
  const restorePicked = async (store: BackupStore): Promise<void> => {
    if (busy()) return
    setWorking({ type: "working" })
    const picked = await restorePickedFromStore(app.services.backup, store)
    if (!picked.ok) {
      setWorking({ type: "failed", error: picked.error })
      return
    }
    const { restored } = picked.value
    setWorking(restored.failure === undefined ? { type: "idle" } : { type: "failed", error: restored.failure })
    if (picked.value.picked === 0) return
    if (restored.restored.length > 0 || restored.failure === undefined) toast({ title: restoredChosenText(restored.restored.length, picked.value.picked) })
    app.wrote()
    if (listing().type === "answered") void list(store)
  }
  const picked = (input: HTMLInputElement): void => {
    const file = input.files?.[0]
    input.value = ""
    if (file !== undefined) void restore(async () => ((bytes) => (bytes.ok ? restoreFromFile(app.services.backup, bytes.value) : Promise.resolve(bytes)))(await bytesOfFile(file)))
  }
  return (
    <>
      <section class="flex flex-col gap-2">
        <h2 class="text-xs font-bold uppercase tracking-wide text-text-muted">帳簿を復元</h2>
        <p class="text-sm text-text-muted">この端末にない帳簿だけ復元します。変更の履歴は復元されません。</p>
        <div class="flex flex-col gap-3">
          <div class="flex flex-col gap-2 @roomy:flex-row">
            <Show when={props.store} keyed>
              {(store) => (
                <Button variant="secondary" onClick={() => void restorePicked(store)}>
                  {destinationName(store.destination)}から選んで復元
                </Button>
              )}
            </Show>
            <Button variant="secondary" onClick={() => picker.input?.click()}>
              {restoreFromZipText(app.services.backup.handover.cloudDrive)}
            </Button>
            <input ref={(element) => (picker.input = element)} type="file" accept=".zip,application/zip" class="hidden" onChange={(event) => picked(event.currentTarget)} />
          </div>
          <WorkingNote working={working()} busy="処理しています" />
        </div>
      </section>
      <Show when={props.store} keyed>
        {(store) => (
          <>
            <hr class="border-border" />
            <section class="flex flex-col gap-3">
              <div class="flex flex-col gap-2 @roomy:flex-row">
                <Button variant="secondary" onClick={() => void list(store)}>
                  {destinationName(store.destination)}のバックアップを見る
                </Button>
              </div>
              <WorkingNote working={looking()} busy="処理しています" />
              <ConfirmDialog
                open={removing() !== undefined}
                title="バックアップを削除しますか？"
                confirm="削除する"
                decline="やめる"
                onConfirmed={() => {
                  const asked = removing()
                  if (asked !== undefined) void remove(asked)
                }}
                onDeclined={() => setRemoving(undefined)}
              >
                <Show when={removing()} keyed>
                  {(asked) => (
                    <>
                      <p>
                        {destinationName(asked.store.destination)}の「{asked.backup.name}」（{formatMoment(asked.backup.savedAt)}）をゴミ箱に移します。
                      </p>
                      <p>この端末の帳簿は消えませんが、この帳簿は「バックアップされていません」に戻ります。</p>
                    </>
                  )}
                </Show>
              </ConfirmDialog>
              <Switch>
                <Match when={listing().type === "asking"}>
                  <p class="text-sm text-text-muted" role="status">
                    バックアップを探しています…
                  </p>
                </Match>
                <Match when={((state) => (state.type === "answered" ? state : undefined))(listing())} keyed>
                  {(answered) => (
                    <Loaded outcome={answered.backups}>
                      {(backups) => (
                        <Show when={backups.length > 0} fallback={<EmptyState title="バックアップが見つかりません" />}>
                          <div class="flex flex-col gap-2">
                            <ul class="flex flex-col gap-1">
                              <For each={backups}>
                                {(each) => (
                                  <li class="flex items-start gap-3 rounded-md bg-surface-1 p-3">
                                    <label class="flex min-w-0 flex-1 items-start gap-3" classList={{ "cursor-pointer": !each.here }}>
                                      <Show when={!each.here} fallback={<HereMark />}>
                                        <input
                                          type="checkbox"
                                          aria-label={`${each.backup.name} を復元する`}
                                          checked={chosen().includes(each.backup.id)}
                                          onChange={(event) => choose(each.backup.id, event.currentTarget.checked)}
                                          class="mt-0.5 size-5 shrink-0 accent-accent"
                                        />
                                      </Show>
                                      <div class="flex min-w-0 flex-1 flex-col gap-0.5">
                                        <span class="break-words text-sm font-medium text-text-primary">{each.backup.name}</span>
                                        <span class="text-xs text-text-muted">
                                          {formatMoment(each.backup.savedAt)}
                                          {each.here ? "・この端末にあります" : ""}
                                        </span>
                                      </div>
                                    </label>
                                    <button
                                      type="button"
                                      aria-label={`${each.backup.name} を${destinationName(answered.store.destination)}から削除`}
                                      class="flex size-9 shrink-0 items-center justify-center rounded border border-current/80 text-text-secondary hover:text-negative [&_svg]:size-4"
                                      onClick={() => setRemoving({ store: answered.store, backup: each.backup })}
                                    >
                                      <TrashIcon />
                                    </button>
                                  </li>
                                )}
                              </For>
                            </ul>
                            <Show
                              when={backups.some((each) => !each.here)}
                              fallback={<p class="text-xs text-text-muted">どれもこの端末にある帳簿のバックアップです。復元するには、先に「帳簿の管理」でこの端末の帳簿を削除してください。</p>}
                            >
                              <Button variant="secondary" class="w-full @roomy:w-auto @roomy:self-start" onClick={() => void restoreChosen(answered.store)}>
                                選んだ帳簿をこの端末に復元
                              </Button>
                            </Show>
                          </div>
                        </Show>
                      )}
                    </Loaded>
                  )}
                </Match>
              </Switch>
            </section>
          </>
        )}
      </Show>
    </>
  )
}
