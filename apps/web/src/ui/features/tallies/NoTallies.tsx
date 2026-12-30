import type { JSX } from "solid-js"

import type { BookId } from "../../../core/book/book"
import { useMoves } from "../../navigation/moves"
import { PlusIcon } from "../../primitives/icons"
import { EmptyState } from "../../primitives/states"

/** A book with no tally at all: where its ＋ is, and the way to add one. */
export function NoTallies(props: { readonly bookId: BookId }): JSX.Element {
  const moves = useMoves()
  return (
    <EmptyState title="収支はまだありません">
      <p>収支の横の「＋」（収支を追加）から収支を記録できます。</p>
      <button type="button" class="mt-3 inline-flex h-8 items-center gap-1 rounded-[3px] border border-accent px-3 text-accent transition-colors hover:bg-accent/10 [&_svg]:size-4" onClick={() => moves.go({ kind: "tally-new", bookId: props.bookId })}>
        <PlusIcon />
        収支を追加
      </button>
    </EmptyState>
  )
}
