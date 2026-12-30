import { createSignal, Show, type JSX } from "solid-js"

import type { ListedTally } from "../../../core/report/tallies"
import { useApp } from "../../context"
import { createLongPress } from "../../primitives/long-press"
import { formatDay } from "../../wording/dates"
import { actualLook } from "../../theme/emphasis"
import { formatSignedYen, toneOf, UNSEEN_ACTUAL } from "../../wording/numbers"
import { memoHeadOf, tallyTitleOf, TITLE_SEPARATOR, type TallyTitle } from "../../wording/tallies"
import { seal } from "../../../mummer"
import { RowWorth } from "./RowWorth"

/** How many full-width characters of a note a list keeps in sight however long the parlor's name beside it. */
const MEMO_KEPT = 4

/** How wide a text runs in full-width characters: a half-width one, ASCII or half-width kana, counts half. */
const fullWidthsOf = (text: string): number =>
  Array.from(text).reduce((sum, character) => {
    const point = character.codePointAt(0) ?? 0
    return sum + (point < 0x100 || (point >= 0xff61 && point <= 0xff9f) ? 0.5 : 1)
  }, 0)

/**
 * A tally's title on one line. A parlor with a note is two pieces: a long
 * note gives way first, down to its first few characters, and the
 * parlor's name is clipped after it; a note no longer than that is kept
 * whole and takes no more room than it needs. Only the note's head is
 * shown, and it is cut off with no ellipsis, which would take the room of
 * a character the parlor's name could have.
 */
function TitleLine(props: { readonly title: TallyTitle }): JSX.Element {
  return (
    <Show
      when={props.title.type === "parlor-and-memo" ? props.title : undefined}
      keyed
      fallback={<span class="truncate text-text-primary">{props.title.type === "whole" ? props.title.text : ""}</span>}
    >
      {(title) => <MemoLine shownParlor={title.shownParlor} shownMemo={memoHeadOf(title.shownMemo)} />}
    </Show>
  )
}

/** A parlor's name and the head of its note, on one line. */
function MemoLine(props: { readonly shownParlor: string; readonly shownMemo: string }): JSX.Element {
  const kept = (): boolean => fullWidthsOf(props.shownMemo) <= MEMO_KEPT
  return (
    <span class="flex min-w-0 whitespace-nowrap text-text-primary">
      <span class="min-w-0 truncate">{props.shownParlor}</span>
      <span class="shrink-0 whitespace-pre text-text-muted">{TITLE_SEPARATOR}</span>
      <span class="overflow-hidden" classList={{ "shrink-0": kept(), "shrink-[100]": !kept() }} style={{ "min-width": kept() ? undefined : `${MEMO_KEPT}em` }}>
        {props.shownMemo}
      </span>
    </span>
  )
}

/**
 * One tally of the list: what it is and its day, and at the row's end what
 * it made, in the colour of which way it went, over what it was worth by
 * its formula, which has none — said to be inferred where nobody measured
 * it. A tally hledger could not value, and one with no theoretical value
 * written, each keeps the
 * figure's shape with nothing in it. Held down, as a play in the live
 * space is to be removed, it shakes its head: a tally is removed from its
 * detail, not here.
 */
export function TallyRow(props: { readonly tally: ListedTally; readonly selected: boolean; readonly onSelect: () => void }): JSX.Element {
  const app = useApp()
  const [refusing, setRefusing] = createSignal(false)
  const hold = createLongPress(() => setRefusing(true))
  return (
    <li>
      <button
        type="button"
        aria-current={props.selected ? "true" : undefined}
        onClick={() => {
          if (!hold.wasLong()) props.onSelect()
        }}
        onPointerDown={hold.onPointerDown}
        onPointerMove={hold.onPointerMove}
        onPointerUp={hold.onPointerUp}
        onPointerLeave={hold.onPointerLeave}
        onPointerCancel={hold.onPointerCancel}
        onContextMenu={hold.onContextMenu}
        onAnimationEnd={() => setRefusing(false)}
        class="flex w-full select-none items-center gap-3 rounded px-3 py-2 text-left transition-colors [-webkit-touch-callout:none]"
        classList={{ "bg-surface-3": props.selected, "hover:bg-surface-3/60": !props.selected, "animate-[refuse_480ms_ease-out]": refusing() }}
      >
        <div class="flex min-w-0 flex-1 flex-col">
          <TitleLine title={tallyTitleOf(props.tally, props.tally.parlorName, app.machineNames())} />
          <span class="text-xs text-text-muted">{formatDay(props.tally.date)}</span>
        </div>
        <div class="flex flex-col items-end text-sm tabular-nums text-text-secondary">
          <Show when={props.tally.actual} keyed fallback={<span class="text-text-muted">実収支 {UNSEEN_ACTUAL}</span>}>
            {(actual) => <span class={actualLook(toneOf(seal.tally(actual)))}>実収支 {formatSignedYen(seal.tally(actual))}</span>}
          </Show>
          <RowWorth tally={props.tally} />
        </div>
      </button>
    </li>
  )
}
