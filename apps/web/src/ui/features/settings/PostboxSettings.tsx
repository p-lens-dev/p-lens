import { createMemo, createResource, createSignal, For, Show, type JSX } from "solid-js"
import { MainContent } from "solid-gathering-shell"

import type { Outcome } from "../../../application/errors"
import type { BookId, ListedBook } from "../../../core/book/book"
import { mapOk } from "../../../core/result/result"
import { closePostbox, type Postbox, type PostboxServices } from "../../../crossing"
import { useApp } from "../../context"
import type { Place } from "../../navigation/place"
import { Button } from "../../primitives/button"
import { ConfirmDialog } from "../../primitives/dialog"
import { toast } from "../../primitives/toast"
import { bookTitle } from "../../wording/book"
import { describeError } from "../../wording/errors"
import { CLOSE_POSTBOX, closePostboxWording, describePostboxProblem, NO_POSTBOX, NO_PROGRAM_CONNECTED, POSTBOX_CLOSED, POSTBOX_HEADING, POSTBOX_INTRO, POSTBOX_NOT_CLOSED, programName } from "../../wording/postbox"
import { ViewHeader } from "../shell/ViewHeader"

/** A program connected to a book: the book it posts to, and the postbox it was handed. */
interface Listed {
  readonly book: ListedBook
  readonly postbox: Postbox
}

/** One program, by the name it gave itself, the book it posts to, and the way to cut it off. */
function ProgramRow(props: { readonly listed: Listed; readonly postboxes: PostboxServices }): JSX.Element {
  const app = useApp()
  const [busy, setBusy] = createSignal(false)
  const [asking, setAsking] = createSignal(false)
  const program = (): string => programName(props.listed.postbox.program)
  const close = async (): Promise<void> => {
    setAsking(false)
    if (busy()) return
    setBusy(true)
    const closed = await app.postboxLines.whileClosing(props.listed.book.id, () => closePostbox(props.postboxes, props.listed.postbox))
    setBusy(false)
    app.postboxLines.relisted()
    toast(closed.ok ? { title: POSTBOX_CLOSED } : { title: POSTBOX_NOT_CLOSED, description: describePostboxProblem(closed.error), tone: "error" })
  }
  const wording = () => closePostboxWording(program(), bookTitle(props.listed.book))
  return (
    <li class="flex flex-wrap items-center justify-end gap-2 rounded-md bg-surface-1 px-3 py-3">
      <span class="flex min-w-0 flex-1 flex-col">
        <span class="truncate text-sm text-text-primary">{program()}</span>
        <span class="truncate text-xs text-text-muted">{bookTitle(props.listed.book)}</span>
      </span>
      <Button size="small" variant="outline" onClick={() => setAsking(true)} aria-busy={busy()}>
        {CLOSE_POSTBOX}
      </Button>
      <ConfirmDialog open={asking()} title={wording().question} confirm={wording().confirm} decline={wording().decline} onConfirmed={() => void close()} onDeclined={() => setAsking(false)}>
        <p>{wording().body}</p>
      </ConfirmDialog>
    </li>
  )
}

/** The programs connected to the books of one's own. */
function ConnectedPrograms(props: { readonly postboxes: PostboxServices }): JSX.Element {
  const app = useApp()
  const [listed] = createResource(
    () => ({ written: app.written(), listed: app.postboxLines.listed() }),
    async (): Promise<Outcome<readonly Listed[]>> => {
      const [books, postboxes] = await Promise.all([app.services.session.books(), props.postboxes.lines.postboxes()])
      const open = postboxes.ok ? postboxes.value : []
      return mapOk(books, (found) => found.flatMap((book) => open.filter((postbox) => postbox.bookId === book.id).map((postbox) => ({ book, postbox }))))
    },
  )
  /** The programs as last read, kept while they are read again, so that no row is drawn anew as a book is written. */
  const rows = createMemo((): readonly Listed[] => ((found) => (found?.ok === true ? found.value : []))(listed.latest))
  const ids = createMemo((): readonly BookId[] => rows().map((row) => row.book.id), [], { equals: (one, other) => one.length === other.length && one.every((id, index) => id === other[index]) })
  return (
    <div class="flex max-w-5xl flex-col gap-4 p-4">
      <p class="text-sm text-text-muted">{POSTBOX_INTRO}</p>
      <Show when={((found) => (found?.ok === false ? found.error : undefined))(listed.latest)} keyed>
        {(error) => <p role="alert" class="text-sm text-negative">{describeError(error)}</p>}
      </Show>
      <Show when={ids().length > 0} fallback={<p class="text-sm text-text-muted">{NO_PROGRAM_CONNECTED}</p>}>
        <ul class="flex flex-col gap-1">
          <For each={ids()}>{(bookId) => <Show when={rows().find((row) => row.book.id === bookId)}>{(row) => <ProgramRow listed={row()} postboxes={props.postboxes} />}</Show>}</For>
        </ul>
      </Show>
    </div>
  )
}

/** つないでいるAI, where the build carries what a program posts with; where it does not, only that there is none. */
export function PostboxSettings(props: { readonly place: Place }): JSX.Element {
  const app = useApp()
  return (
    <MainContent header={<ViewHeader place={props.place} title={POSTBOX_HEADING} />}>
      <Show when={app.crossing?.postboxes} keyed fallback={<p class="p-4 text-sm text-text-muted">{NO_POSTBOX}</p>}>
        {(postboxes) => <ConnectedPrograms postboxes={postboxes} />}
      </Show>
    </MainContent>
  )
}
