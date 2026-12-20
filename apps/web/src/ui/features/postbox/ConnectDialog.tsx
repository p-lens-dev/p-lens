import { createEffect, createResource, createSignal, Match, on, Show, Switch, type JSX } from "solid-js"

import { deviceHoldsAnything } from "../../../application/onboarding/welcome"
import { roleIn, type BookId, type ListedBook } from "../../../core/book/book"
import { answerable, connectPostbox, readConnectionRequest, type ConnectionProblem, type ConnectionRequest, type PostboxServices } from "../../../crossing"
import { useApp } from "../../context"
import { entranceOf } from "../../navigation/entrance"
import { useMoves } from "../../navigation/moves"
import type { Place } from "../../navigation/place"
import { Button } from "../../primitives/button"
import { PanelDialog } from "../../primitives/dialog"
import { Select } from "../../primitives/select"
import { bookTitle } from "../../wording/book"
import {
  BACK_TO_APP,
  CONNECT,
  CONNECT_BOOK,
  CONNECT_BOOK_PLACEHOLDER,
  CONNECT_CAN,
  CONNECT_HEADING,
  CONNECT_CANNOT,
  CONNECT_ELSEWHERE,
  CONNECT_LATER,
  CONNECT_NO_BOOK,
  CONNECT_UNREADABLE,
  CONNECTED,
  connectedText,
  connectElsewhereText,
  connectOnIosText,
  CONNECTING,
  connectQuestion,
  DECLINE_CONNECTING,
  describeConnectionProblem,
  NOT_CONNECTED,
} from "../../wording/postbox"
import { inBrowserOnIos, isInstalled } from "../mummer/installed"

/**
 * What a program's link comes to where it is opened: unreadable; opened
 * somewhere that does not hold the person's books, a browser apart from
 * the app on the home screen; with no book of their own to post to; or a
 * question put to them, and what came of answering it.
 */
type Asked =
  | { readonly type: "unreadable" }
  | { readonly type: "elsewhere" }
  | { readonly type: "bookless"; readonly home: Place }
  | { readonly type: "unanswerable"; readonly problem: ConnectionProblem; readonly home: Place }
  | { readonly type: "asking"; readonly request: ConnectionRequest; readonly books: readonly ListedBook[]; readonly home: Place }

type Answered = { readonly type: "unanswered" } | { readonly type: "connecting" } | { readonly type: "connected" } | { readonly type: "failed"; readonly problem: ConnectionProblem }

/** The question the link asks, with the books it may be answered for, the first of them chosen. */
function Asking(props: { readonly asked: Extract<Asked, { type: "asking" }>; readonly postboxes: PostboxServices; readonly onConnected: (bookId: BookId) => void; readonly onDeclined: () => void }): JSX.Element {
  const app = useApp()
  const [chosen, setChosen] = createSignal<BookId | undefined>(props.asked.books[0]?.id)
  const [answered, setAnswered] = createSignal<Answered>({ type: "unanswered" })
  const connect = async (): Promise<void> => {
    const bookId = chosen()
    if (bookId === undefined || answered().type === "connecting") return
    setAnswered({ type: "connecting" })
    const connected = await connectPostbox(props.postboxes, bookId, props.asked.request)
    if (connected.ok) {
      app.postboxLines.relisted()
      props.onConnected(bookId)
    }
    setAnswered(connected.ok ? { type: "connected" } : { type: "failed", problem: connected.error })
  }
  return (
    <Switch>
      <Match when={answered().type === "connected"}>
        <p class="font-semibold text-text-primary">{CONNECTED}</p>
        <p>{connectedText(props.asked.request.name)}</p>
        <div class="flex justify-end">
          <Button size="small" onClick={props.onDeclined}>
            {BACK_TO_APP}
          </Button>
        </div>
      </Match>
      <Match when={answered().type !== "connected"}>
        <p class="font-semibold text-text-primary">{connectQuestion(props.asked.request.name)}</p>
        <ul class="flex flex-col gap-1">
          <li>{CONNECT_CAN}</li>
          <li>{CONNECT_CANNOT}</li>
        </ul>
        <Show when={props.asked.books.length > 1}>
          <Select label={CONNECT_BOOK} placeholder={CONNECT_BOOK_PLACEHOLDER} options={props.asked.books.map((book) => ({ value: book.id, label: bookTitle(book) }))} value={chosen()} onChange={(id) => setChosen(id as BookId)} />
        </Show>
        <p>{CONNECT_LATER}</p>
        <Show when={((now) => (now.type === "failed" ? now.problem : undefined))(answered())} keyed>
          {(problem) => (
            <p role="alert" class="text-negative">
              {NOT_CONNECTED}：{describeConnectionProblem(problem)}
            </p>
          )}
        </Show>
        <div class="flex flex-wrap justify-end gap-2">
          <Button size="small" variant="outline" onClick={props.onDeclined}>
            {DECLINE_CONNECTING}
          </Button>
          <Button size="small" onClick={() => void connect()} aria-busy={answered().type === "connecting"}>
            {answered().type === "connecting" ? CONNECTING : CONNECT}
          </Button>
        </div>
      </Match>
    </Switch>
  )
}

/**
 * Where a program a person talks to sends them, by a link, to let it post
 * tallies to one of their books (`connect`): the question, asked by the name
 * the program gave itself, with what it will and will not be able to do;
 * or, where the link was answered already or has expired, only that.
 * Opened anywhere that does not hold their books, it says to open it in
 * the app instead; nothing is connected there, where nobody would read it.
 * On an iPhone the link never opens the app, so it is pasted into it
 * (設定 → 端末の同期), and asks there the same, over the screen it was
 * pasted at.
 */
export function ConnectDialog(props: { readonly place: Place; readonly postboxes: PostboxServices }): JSX.Element {
  const app = useApp()
  const moves = useMoves()
  /** The link's request, held from the moment the link is opened until the dialog is closed, while the screen behind it moves to a book. */
  const [held, setHeld] = createSignal<string | undefined>(undefined)
  createEffect(on(() => props.place.kind, (kind) => (kind === "connect" ? setHeld(window.location.hash) : undefined)))
  createEffect(on(app.postboxLines.pasted, (pasted) => (pasted === undefined ? undefined : setHeld(pasted))))
  const [asked] = createResource(held, async (opened): Promise<Asked> => {
    const request = readConnectionRequest(opened)
    if (request === undefined) return { type: "unreadable" }
    if (inBrowserOnIos()) return { type: "elsewhere" }
    if (!isInstalled() && !(await deviceHoldsAnything(app.services.session, app.services.drafts, app.services.firstBook()))) return { type: "elsewhere" }
    const books = await app.services.session.books()
    const listed = books.ok ? books.value : []
    const own = listed.filter((book) => roleIn(book, app.services.member) === "owner")
    const home = entranceOf(listed, app.services.member)
    const open = await answerable(props.postboxes, request)
    if (!open.ok) return { type: "unanswerable", problem: open.error, home }
    return own.length === 0 ? { type: "bookless", home } : { type: "asking", request, books: own, home }
  })
  createEffect(on(asked, (now) => (now !== undefined && "home" in now && props.place.kind === "connect" ? moves.refine(now.home, "") : undefined)))
  const closed = (): void => {
    setHeld(undefined)
    app.postboxLines.paste(undefined)
    if (props.place.kind === "connect") moves.refine({ kind: "live" }, "")
  }
  const connected = (bookId: BookId): void => (app.postboxLines.pasted() === undefined ? moves.refine({ kind: "book", bookId }, "") : undefined)
  return (
    <PanelDialog open={held() !== undefined && asked() !== undefined} title={CONNECT_HEADING} onClosed={closed}>
      <div class="flex flex-col gap-3 text-sm leading-relaxed text-text-secondary">
        <Switch>
          <Match when={((now) => (now?.type === "asking" ? now : undefined))(asked())} keyed>
            {(now) => <Asking asked={now} postboxes={props.postboxes} onConnected={connected} onDeclined={closed} />}
          </Match>
          <Match when={asked()?.type === "elsewhere"}>
            <p class="font-semibold text-text-primary">{CONNECT_ELSEWHERE}</p>
            {(inBrowserOnIos() ? connectOnIosText : connectElsewhereText)(app.services.name).map((line) => (
              <p>{line}</p>
            ))}
          </Match>
          <Match when={asked()?.type === "unreadable"}>
            <p class="font-semibold text-text-primary">{NOT_CONNECTED}</p>
            <p>{CONNECT_UNREADABLE}</p>
          </Match>
          <Match when={asked()?.type === "bookless"}>
            <p class="font-semibold text-text-primary">{NOT_CONNECTED}</p>
            <p>{CONNECT_NO_BOOK}</p>
          </Match>
          <Match when={((now) => (now?.type === "unanswerable" ? now.problem : undefined))(asked())} keyed>
            {(problem) => (
              <>
                <p class="font-semibold text-text-primary">{NOT_CONNECTED}</p>
                <p>{describeConnectionProblem(problem)}</p>
              </>
            )}
          </Match>
        </Switch>
      </div>
    </PanelDialog>
  )
}
