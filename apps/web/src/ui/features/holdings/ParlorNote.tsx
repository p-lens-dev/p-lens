import { createResource, createSignal, onCleanup, onMount, Show, type Accessor, type JSX } from "solid-js"

import { loadParlorNote, setParlorNote } from "../../../application/parlor-note"
import type { BookId } from "../../../core/book/book"
import { keptNote } from "../../../core/book/settings"
import { Ok } from "../../../core/result/result"
import { seal } from "../../../mummer"
import { useApp } from "../../context"
import { SWITCHED_ON } from "../../primitives/button"
import { cn } from "../../primitives/cn"
import { PanelDialog } from "../../primitives/dialog"
import { toast } from "../../primitives/toast"
import { describeError } from "../../wording/errors"
import { parlorNameText } from "../../wording/parlor"
import { PARLOR_NOTE, PARLOR_NOTE_HINT, PARLOR_NOTE_NOT_SAVED, PARLOR_NOTE_REACH, parlorNoteTitle } from "../../wording/parlor-note"
import { Withheld } from "../mummer/Withheld"
import { ROW_BUTTON } from "./PassbookPanel"

/** A parlor's note as a passbook holds it: whether it was read, whether this person may write it, what it says, and its dialog. */
export interface ParlorNoteHeld {
  readonly parlorName: string
  readonly read: Accessor<boolean>
  readonly writable: Accessor<boolean>
  readonly text: Accessor<string>
  readonly open: Accessor<boolean>
  readonly show: () => void
  readonly close: () => void
  readonly type: (text: string) => void
}

/**
 * The note of a parlor, held above whatever is read anew as the book is
 * written, so that typing in it is never rebuilt. It is kept as its dialog
 * closes, as the page is hidden and as the passbook is left; what could not
 * be kept stays typed, and its dialog opens again on it.
 */
export const createParlorNote = (bookId: BookId, parlorName: string): ParlorNoteHeld => {
  const app = useApp()
  const [kept, { mutate }] = createResource(
    () => ({ revision: app.revision() }),
    () => loadParlorNote(app.services.session, bookId, app.services.member, parlorName),
  )
  const [typed, setTyped] = createSignal<string | undefined>()
  const [open, setOpen] = createSignal(false)
  const found = () => ((answer) => (answer?.ok === true ? answer.value : undefined))(kept())
  const keep = async (): Promise<void> => {
    const text = typed()
    if (text === undefined) return
    const set = await setParlorNote(app.services.session, bookId, parlorName, text)
    if (!set.ok) {
      toast({ title: PARLOR_NOTE_NOT_SAVED, description: describeError(set.error), tone: "error" })
      setOpen(true)
      return
    }
    mutate(Ok({ text: keptNote(text), access: "write" as const }))
    if (!open() && typed() === text) setTyped(undefined)
    if (set.value === "written") app.wrote()
  }
  const keepAsHidden = (): void => {
    if (document.visibilityState === "hidden") void keep()
  }
  onMount(() => document.addEventListener("visibilitychange", keepAsHidden))
  onCleanup(() => {
    document.removeEventListener("visibilitychange", keepAsHidden)
    void keep()
  })
  return {
    parlorName,
    read: () => found() !== undefined,
    writable: () => found()?.access === "write",
    text: () => typed() ?? found()?.text ?? "",
    open,
    show: () => setOpen(true),
    close: () => {
      setOpen(false)
      void keep()
    },
    type: setTyped,
  }
}

/** The way to a parlor's note, at a row's end: tinted while anything is noted, while mumming too, and not there for who may only read and has nothing to. */
export function ParlorNoteButton(props: { readonly note: ParlorNoteHeld }): JSX.Element {
  return (
    <Show when={props.note.read() && (props.note.writable() || props.note.text().trim() !== "")}>
      <button type="button" class={cn(ROW_BUTTON, props.note.text().trim() !== "" && SWITCHED_ON)} onClick={() => props.note.show()}>
        {PARLOR_NOTE}
      </button>
    </Show>
  )
}

/** A parlor's note, read and typed in one field: closed, it is kept, with no button to say so. Who may only read the book reads it there. While mumming, the field's frame stands as large as ever, saying that what is in it is withheld. */
export function ParlorNoteDialog(props: { readonly note: ParlorNoteHeld }): JSX.Element {
  return (
    <PanelDialog open={props.note.open()} title={parlorNoteTitle(parlorNameText(seal.parlor(props.note.parlorName)))} onClosed={() => props.note.close()}>
      <div class="flex min-h-46 items-center justify-center rounded-[3px] bg-surface-input focus-within:outline-2 focus-within:outline-focus-ring">
        <Withheld kind="parlorNote" inline>
          <textarea
            aria-label={PARLOR_NOTE}
            rows={7}
            value={props.note.text()}
            onInput={(event) => props.note.type(event.currentTarget.value)}
            readOnly={!props.note.writable()}
            placeholder={props.note.writable() ? PARLOR_NOTE_HINT : undefined}
            autocomplete="off"
            autocapitalize="off"
            spellcheck={false}
            class="block min-w-0 flex-1 resize-none bg-transparent px-3 py-2 text-base leading-6 text-text-primary outline-none placeholder:text-text-placeholder"
          />
        </Withheld>
      </div>
      <p class="text-xs text-text-muted">{PARLOR_NOTE_REACH}</p>
    </PanelDialog>
  )
}
