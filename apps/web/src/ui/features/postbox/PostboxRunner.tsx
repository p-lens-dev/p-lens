import { createEffect, on, onCleanup, type JSX } from "solid-js"

import { closePostbox, openPostboxLine, type Postbox, type PostboxServices } from "../../../crossing"
import { useApp } from "../../context"
import { away, whileInSight } from "../../primitives/in-sight"
import { toast } from "../../primitives/toast"
import { describeError } from "../../wording/errors"
import { closedAsAskedText, CORRECTION_NOT_MADE, correctedText, POSTED_NOT_RECORDED, postedText, programName } from "../../wording/postbox"

/**
 * Every postbox this device opened, read for as long as the app is open,
 * wherever it is: what a program posted while the app was closed is written
 * into its book as the app is opened, and what it posts meanwhile as it
 * comes, each said once it is in the book; the socket let rest while the
 * page is out of sight. A postbox whose book is no longer on the device is
 * closed, as is one its program asked to be cut off from. Nothing is drawn, and nothing connected to where no postbox was
 * opened.
 */
export function PostboxRunner(props: { readonly postboxes: PostboxServices }): JSX.Element {
  const app = useApp()
  const lines = app.postboxLines
  const held = lines.held

  const read = async (postbox: Postbox): Promise<void> => {
    const connection = props.postboxes.relays.connect(postbox.relay)
    const line = await openPostboxLine(props.postboxes, postbox, connection, {
      onRecorded: (count) => {
        app.wrote()
        toast({ title: postedText(count) })
      },
      onUnrecorded: (_count, error) => void toast({ title: POSTED_NOT_RECORDED, description: describeError(error), tone: "error" }),
      onCorrected: (count) => {
        app.wrote()
        toast({ title: correctedText(count) })
      },
      onUncorrected: (_count, error) => void toast({ title: CORRECTION_NOT_MADE, description: describeError(error), tone: "error" }),
      onClosingAsked: () => void closeAsAsked(postbox),
    })
    held.lines.set(postbox.bookId, { line, connection })
    if (away()) connection.pause()
  }

  const open = async (postbox: Postbox): Promise<void> => {
    if (held.lines.has(postbox.bookId) || held.opening.has(postbox.bookId) || held.closing.has(postbox.bookId)) return
    const opening = read(postbox).finally(() => held.opening.delete(postbox.bookId))
    held.opening.set(postbox.bookId, opening)
    await opening
  }

  /** A postbox its program asked to be cut off from: closed, and said so; tried again the next time it is read where its relay was not reached. */
  const closeAsAsked = async (postbox: Postbox): Promise<void> => {
    if (held.closing.has(postbox.bookId)) return
    const closed = await lines.whileClosing(postbox.bookId, () => closePostbox(props.postboxes, postbox))
    lines.relisted()
    if (closed.ok) toast({ title: closedAsAskedText(programName(postbox.program)) })
  }

  /** A postbox of a book that is gone: closed, and tried again the next time where its relay was not reached. */
  const closeLeftOver = async (postbox: Postbox): Promise<void> => {
    if (!held.closing.has(postbox.bookId)) await lines.whileClosing(postbox.bookId, () => closePostbox(props.postboxes, postbox))
  }

  /** Every postbox the device has read, and every one it no longer has let go of. */
  const keepUp = async (): Promise<void> => {
    if (away()) return
    const postboxes = await props.postboxes.lines.postboxes()
    if (!postboxes.ok) return
    const listed = new Set(postboxes.value.map((postbox) => postbox.bookId))
    Array.from(held.lines.keys()).filter((bookId) => !listed.has(bookId)).forEach((bookId) => void lines.letGo(bookId))
    if (postboxes.value.length === 0) return
    const books = await app.services.session.books()
    if (!books.ok) return
    const here = new Set(books.value.map((book) => book.id))
    await Promise.all(postboxes.value.map((postbox) => (here.has(postbox.bookId) ? open(postbox) : closeLeftOver(postbox))))
  }

  createEffect(on([lines.listed, app.written], () => void keepUp()))
  whileInSight({
    back: () => {
      held.lines.forEach(({ connection }) => connection.reopen())
      void keepUp()
    },
    gone: () => undefined,
    rested: () => held.lines.forEach(({ connection }) => connection.pause()),
  })
  onCleanup(() => [...held.opening.keys(), ...held.lines.keys()].forEach((bookId) => void lines.letGo(bookId)))
  return undefined
}
