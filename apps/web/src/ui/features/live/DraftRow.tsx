import { Show, type JSX } from "solid-js"

import { shownNameOf } from "../../../core/catalog/catalog"
import type { PlayDraft } from "../../../core/live-play/draft"
import { useApp } from "../../context"
import { CloseIcon, SendIcon } from "../../primitives/icons"
import { createLongPress } from "../../primitives/long-press"
import { captionOf } from "./play-caption"
import { SEND_PLAY, STOP_SENDING } from "../../wording/sending"

/**
 * One of the day's plays: pressed, it opens; held — by a finger or a mouse
 * — it asks to be given up, and where a pointer can hover, a small cross
 * shows there for the same. A red dot stands before one left over from a
 * day before, still to be recorded. Where the device sends plays to a book,
 * a paper plane at the row's end sends the play, painted while it is sent.
 * A play another device holds, or someone sent, is given up there, and has
 * none of these.
 */
export function DraftRow(props: {
  readonly draft: PlayDraft
  /** Whether the play is this device's own, to be given up here. */
  readonly own: boolean
  /** What stands under its place and time, each a word. */
  readonly marks: readonly string[]
  readonly leftOver: boolean
  readonly selected: boolean
  /** Whether the play is being sent; none where the device sends plays nowhere, or the play is not its own. */
  readonly sending: boolean | undefined
  readonly onSelect: () => void
  readonly onAbandon: () => void
  readonly onSend: () => void
}): JSX.Element {
  const app = useApp()
  const abandon = (): void => {
    if (props.own) props.onAbandon()
  }
  const hold = createLongPress(abandon)
  return (
    <li class="group relative">
      <button
        type="button"
        aria-current={props.selected ? "page" : undefined}
        onClick={() => {
          if (!hold.wasLong()) props.onSelect()
        }}
        onPointerDown={hold.onPointerDown}
        onPointerMove={hold.onPointerMove}
        onPointerUp={hold.onPointerUp}
        onPointerLeave={hold.onPointerLeave}
        onPointerCancel={hold.onPointerCancel}
        onContextMenu={hold.onContextMenu}
        class="flex w-full select-none flex-col rounded px-2 py-1.5 text-left transition-colors [-webkit-touch-callout:none]"
        classList={{ "bg-surface-3 text-text-primary": props.selected, "text-text-muted hover:bg-surface-3/60 hover:text-text-secondary": !props.selected, "pr-9": props.sending !== undefined }}
      >
        <span class="flex items-center gap-1.5 truncate text-[15px]">
          <Show when={props.leftOver}>
            <span class="size-2 shrink-0 rounded-full bg-negative" role="img" aria-label="前の日の、まだ記帳していない稼働" />
          </Show>
          <span class="truncate">{shownNameOf(app.machineNames(), props.draft.machine)}</span>
        </span>
        <span class="truncate text-xs text-text-muted">{captionOf(props.draft, app.services.businessDay())}</span>
        <Show when={props.marks.length > 0}>
          <span class="truncate text-xs text-text-secondary">{props.marks.join("・")}</span>
        </Show>
      </button>
      <Show when={props.sending !== undefined}>
        <button
          type="button"
          onClick={() => props.onSend()}
          class="absolute bottom-1 right-1 flex size-7 items-center justify-center rounded hover:bg-surface-0 [&_svg]:size-4"
          classList={{ "text-accent [&_path]:fill-accent/25": props.sending === true, "text-text-secondary hover:text-text-primary": props.sending !== true }}
        >
          <SendIcon label={props.sending === true ? STOP_SENDING : SEND_PLAY} />
        </button>
      </Show>
      <Show when={props.own}>
        <button
          type="button"
          aria-label="この稼働を削除"
          title="この稼働を削除"
          onClick={abandon}
          class="absolute right-0.5 top-0.5 hidden size-5 items-center justify-center rounded text-text-muted hover:bg-surface-0 hover:text-text-primary focus-visible:flex group-hover:flex [&_svg]:size-3.5"
        >
          <CloseIcon label="" />
        </button>
      </Show>
    </li>
  )
}
