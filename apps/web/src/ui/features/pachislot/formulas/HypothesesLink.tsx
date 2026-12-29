import type { JSX } from "solid-js"

/** The way from a formula to the list of all its hypotheses, by how many there are. It stands above a press that covers the line it is on, and is pressed a little above and below what is seen of it. */
export function HypothesesLink(props: { readonly count: number; readonly onOpen: () => void }): JSX.Element {
  return (
    <button type="button" onClick={() => props.onOpen()} class="relative -ml-2 flex h-6 items-center gap-1 rounded px-2 text-xs tabular-nums text-text-secondary hover:bg-surface-3 hover:text-text-primary before:absolute before:-inset-y-1.5 before:inset-x-0">
      仮説条件 {props.count}
      <span aria-hidden="true">›</span>
    </button>
  )
}
