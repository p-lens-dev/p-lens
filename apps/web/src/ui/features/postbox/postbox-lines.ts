import { createSignal, type Accessor } from "solid-js"

import type { BookId } from "../../../core/book/book"
import type { Connection, PostboxLine } from "../../../crossing"

/** A postbox as the runner keeps it open, over a connection of its own. */
export interface OpenPostbox {
  readonly line: PostboxLine
  readonly connection: Connection
}

/**
 * The postboxes the page keeps open, for as long as it is open rather than
 * as long as one screen is (`PostboxRunner`).
 *
 * - `listed`: counts the times a postbox was opened or closed, so that the
 *   runner reads it or lets go of it as it is told.
 * - `pasted`: what follows the `#` of a program's link a person pasted into
 *   the app, until what it asks is answered (`ConnectDialog`).
 * - `held.lines`: each postbox read, by its book; `held.opening` those about
 *   to be, and `held.closing` those being closed, which are not read again.
 */
export interface PostboxLines {
  readonly listed: Accessor<number>
  readonly relisted: () => void
  readonly pasted: Accessor<string | undefined>
  readonly paste: (hash: string | undefined) => void
  readonly held: { readonly lines: Map<BookId, OpenPostbox>; readonly opening: Map<BookId, Promise<void>>; readonly closing: Set<BookId> }
  /** A postbox read no more, what is under way on it done first. */
  readonly letGo: (bookId: BookId) => Promise<void>
  /** A postbox closed by `work`, read by nobody on this page from before it begins until it is done. */
  readonly whileClosing: <T>(bookId: BookId, work: () => Promise<T>) => Promise<T>
}

export const createPostboxLines = (): PostboxLines => {
  const [listed, setListed] = createSignal(0)
  const [pasted, setPasted] = createSignal<string | undefined>(undefined)
  const held: PostboxLines["held"] = { lines: new Map(), opening: new Map(), closing: new Set() }
  const letGo = async (bookId: BookId): Promise<void> => {
    await held.opening.get(bookId)
    const open = held.lines.get(bookId)
    if (open === undefined) return
    held.lines.delete(bookId)
    await open.line.close().finally(open.connection.close)
  }
  return {
    listed,
    relisted: () => void setListed((count) => count + 1),
    pasted,
    paste: (hash) => void setPasted(hash),
    held,
    letGo,
    whileClosing: async (bookId, work) => {
      held.closing.add(bookId)
      await letGo(bookId)
      return work().finally(() => held.closing.delete(bookId))
    },
  }
}
