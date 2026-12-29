import { createEffect, createResource, createSignal, For, on, Show, untrack, type JSX } from "solid-js"
import { MainContent } from "solid-gathering-shell"

import type { Outcome } from "../../../application/errors"
import { loadTallies, TALLY_PAGE_SIZE, type TallyList } from "../../../application/tallies"
import type { BookId } from "../../../core/book/book"
import type { ListedTally } from "../../../core/report/tallies"
import { useApp } from "../../context"
import { Button } from "../../primitives/button"
import { filterButtonClass, FilterMark } from "../../primitives/filter"
import { createLongPress } from "../../primitives/long-press"
import { NearEnd } from "../../primitives/near-end"
import { CloseIcon, PlusIcon } from "../../primitives/icons"
import { EmptyState, Loaded } from "../../primitives/states"
import { GIVES_WAY_AT_ONCE } from "../../primitives/waiting"
import { useMoves } from "../../navigation/moves"
import type { Place } from "../../navigation/place"
import { formatDay } from "../../wording/dates"
import { actualLook, theoreticalLook } from "../../theme/emphasis"
import { formatCount, formatSignedYen, formatTheoreticalYen, toneOf, UNSEEN_ACTUAL, UNSEEN_THEORETICAL } from "../../wording/numbers"
import { memoHeadOf, tallyTitleOf, TITLE_SEPARATOR, type TallyTitle } from "../../wording/tallies"
import { PeriodPicker } from "../period/PeriodPicker"
import { ViewHeader } from "../shell/ViewHeader"
import { seal } from "../../../mummer"


const selectedTally = (place: Place): string | undefined => (place.kind === "tally" ? place.playId : undefined)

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
function TallyRow(props: { readonly tally: ListedTally; readonly selected: boolean; readonly onSelect: () => void }): JSX.Element {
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
          <Show
            when={props.tally.theoreticalValue}
            keyed
            fallback={
              <Show when={props.tally.inferredValue} keyed fallback={<span class="text-text-muted">期待値 {UNSEEN_THEORETICAL}</span>}>
                {(value) => <span class={theoreticalLook(toneOf(seal.tally(value)), "text-text-secondary")}>推定期待値 {formatTheoreticalYen(seal.tally(value))}</span>}
              </Show>
            }
          >
            {(value) => <span class={theoreticalLook(toneOf(seal.tally(value)), "text-text-secondary")}>期待値 {formatTheoreticalYen(seal.tally(value))}</span>}
          </Show>
        </div>
      </button>
    </li>
  )
}

const FILTER = "絞り込み"

/** A book's tallies as a query was read: from the newest, as many as the list showed when it was read. */
interface FirstRead {
  readonly bookId: BookId
  readonly query: string
  readonly outcome: Outcome<TallyList>
}

/** Tallies read on past a first read, a page each time the list's end came near: of that read alone, and how the next page is going. */
interface ReadOn {
  readonly of: FirstRead
  readonly tallies: readonly ListedTally[]
  readonly next: "idle" | "reading" | "failed"
}

/** How many tallies a list is read with: as many as it shows, where it is the same book and query read again after a write, and a page where it is another, or the first. */
const countToRead = (was: FirstRead | undefined, bookId: BookId, query: string, shown: () => number): number =>
  was !== undefined && was.bookId === bookId && was.query === query ? Math.max(TALLY_PAGE_SIZE, shown()) : TALLY_PAGE_SIZE

/**
 * The tallies the query matches, newest first. Choosing one opens its detail
 * beside the list. The funnel at the end of the count's row — the list's
 * own width, not the window's — brings out the filter: a card above the
 * list holding the period, chosen as two days as a breakdown's is and
 * written into the address as the same query. The card stays out until
 * its cross is pressed, so the list is seen narrowing under it, and 解除
 * at its end takes every narrowing off at once. While the
 * list is narrowed the funnel is filled in and wears a dot, so a part is
 * not taken for all the tallies there are. A book with no tally at all
 * says where its ＋ is, and offers 収支を追加 under it, a blue outline, as on
 * a phone the side's ＋ is not in sight. As the list's end comes near,
 * the next page is read on to it, the end saying so; a write reads again
 * as many as are shown, so the list stays as far down as it was read;
 * another book or narrowing is read from the top, where it is shown.
 */
export function TalliesView(props: { readonly place: Place; readonly bookId: BookId; readonly query: string }): JSX.Element {
  const app = useApp()
  const moves = useMoves()
  const [firstRead] = createResource(
    () => ({ bookId: props.bookId, query: props.query, revision: app.revision() }),
    async (source, info): Promise<FirstRead> => ({
      bookId: source.bookId,
      query: source.query,
      outcome: await loadTallies(app.services.session, source.bookId, source.query, 0, countToRead(info.value, source.bookId, source.query, () => untrack(listed).length)),
    }),
  )
  const [readOn, setReadOn] = createSignal<ReadOn | undefined>()
  const [near, setNear] = createSignal(false)
  /** What was read on past the first read now shown: none from an earlier one. */
  const carried = (): ReadOn | undefined => ((first, on) => (first !== undefined && on?.of === first ? on : undefined))(firstRead(), readOn())
  /** Every tally the list holds, the first read's and those read on past it. */
  const listed = (): readonly ListedTally[] => ((first) => (first?.outcome.ok === true ? [...first.outcome.value.tallies, ...(carried()?.tallies ?? [])] : []))(firstRead())
  const total = (): number => ((first) => (first?.outcome.ok === true ? first.outcome.value.total : 0))(firstRead())
  const readNext = async (): Promise<void> => {
    const first = firstRead()
    const before = carried()
    if (first === undefined || before?.next === "reading" || listed().length >= total()) return
    const offset = listed().length
    const tallies = before?.tallies ?? []
    setReadOn({ of: first, tallies, next: "reading" })
    const page = await loadTallies(app.services.session, first.bookId, first.query, offset)
    if (firstRead() !== first) return
    setReadOn({ of: first, tallies: page.ok ? [...tallies, ...page.value.tallies] : tallies, next: page.ok ? "idle" : "failed" })
  }
  createEffect(() => {
    if (near() && carried()?.next !== "failed") void readNext()
  })
  const held: { top: HTMLDivElement | undefined } = { top: undefined }
  createEffect(on([() => props.bookId, () => props.query], () => held.top?.scrollIntoView({ block: "nearest" }), { defer: true }))
  /** Whether the filter's card is out: it stays above the list until its cross, or the funnel, is pressed, whatever is chosen in it. */
  const [filtering, setFiltering] = createSignal(false)
  const narrowed = (): boolean => props.query !== ""
  /** How many tallies are listed, of how many there are: nothing while they are awaited or could not be read, which is said below. */
  const countText = (): string => (firstRead()?.outcome.ok !== true ? "" : listed().length < total() ? `新しい順に${formatCount(listed().length)}件を表示（全${formatCount(total())}件）` : `全${formatCount(total())}件`)

  return (
    <MainContent header={<ViewHeader place={props.place} title="最近の収支" />}>
      <div class="max-w-5xl">
        <div class="flex flex-col gap-2 p-2">
          <div ref={(element) => (held.top = element)} class="flex items-center justify-between gap-2 pl-3 pr-1 pt-1">
            <p class="text-xs text-text-muted">{countText()}</p>
            <button type="button" aria-label={FILTER} title={FILTER} aria-expanded={filtering()} onClick={() => setFiltering((open) => !open)} class={filterButtonClass(narrowed())}>
              <FilterMark narrowed={narrowed()} />
            </button>
          </div>
          <Show when={filtering()}>
            <section class="flex flex-col gap-3 rounded-md border border-border bg-surface-1 p-3" aria-label={FILTER}>
              <div class="flex items-center gap-2">
                <h2 class="flex-1 text-sm font-semibold text-text-primary">{FILTER}</h2>
                <button type="button" class="-mr-1 flex size-7 items-center justify-center rounded text-text-muted hover:bg-surface-3 hover:text-text-primary [&_svg]:size-4" onClick={() => setFiltering(false)}>
                  <CloseIcon label="絞り込みを閉じる" />
                </button>
              </div>
              <div class="flex flex-wrap items-end gap-3">
                <PeriodPicker query={props.query} today={app.services.businessDay()} onTyped={(query) => moves.refine(props.place, query)} onPressed={(query) => moves.go(props.place, query)} />
                <Button type="button" variant="outline" class="ml-auto" onClick={() => moves.go(props.place, "")}>
                  解除
                </Button>
              </div>
            </section>
          </Show>
          <Loaded outcome={firstRead()?.outcome} pace={GIVES_WAY_AT_ONCE}>
            {(found) => (
              <Show
                when={found.tallies.length > 0}
                fallback={
                  <Show when={props.query === ""} fallback={<EmptyState title="この期間の収支はありません" />}>
                    <EmptyState title="収支はまだありません">
                      <p>収支の横の「＋」（収支を追加）から収支を記録できます。</p>
                      <button type="button" class="mt-3 inline-flex h-8 items-center gap-1 rounded-[3px] border border-accent px-3 text-accent transition-colors hover:bg-accent/10 [&_svg]:size-4" onClick={() => moves.go({ kind: "tally-new", bookId: props.bookId })}>
                        <PlusIcon />
                        収支を追加
                      </button>
                    </EmptyState>
                  </Show>
                }
              >
                <ul class="flex flex-col gap-0.5">
                  <For each={listed()}>
                    {(tally) => (
                      <TallyRow
                        tally={tally}
                        selected={selectedTally(props.place) === tally.id}
                        onSelect={() => moves.go({ kind: "tally", bookId: props.bookId, playId: tally.id }, props.query)}
                      />
                    )}
                  </For>
                </ul>
                <Show when={listed().length < total()}>
                  <NearEnd onNear={setNear} />
                  <Show when={carried()?.next === "failed"} fallback={<p class="px-3 py-2 text-xs text-text-muted">続きを読み込んでいます…</p>}>
                    <p role="alert" class="flex items-center gap-2 px-3 py-2 text-xs text-text-muted">
                      続きを読み込めませんでした
                      <button type="button" class="text-accent underline underline-offset-2" onClick={() => void readNext()}>
                        再試行
                      </button>
                    </p>
                  </Show>
                </Show>
              </Show>
            )}
          </Loaded>
        </div>
      </div>
    </MainContent>
  )
}
