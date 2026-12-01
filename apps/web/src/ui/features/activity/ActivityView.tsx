import { createMemo, createResource, createSignal, For, Show, type JSX } from "solid-js"
import { MainContent } from "solid-gathering-shell"

import { loadActivity } from "../../../application/activity"
import type { Outcome } from "../../../application/errors"
import { restoreTally } from "../../../application/restore-tally"
import { undoRateChange } from "../../../application/undo-rate-change"
import { undoSavings } from "../../../application/undo-savings"
import { memberCan, type Book, type BookId } from "../../../core/book/book"
import { ACTIVITY_LOG, type ActivityId, type ActivityLine } from "../../../core/activity/activity"
import { undoableRateChanges } from "../../../core/activity/recorded-rate-change"
import { undoableSavings } from "../../../core/activity/recorded-savings"
import { restorableRemovals } from "../../../core/activity/removed-tally"
import type { SavingsUndone } from "../../../core/change/journal-change"
import { useApp } from "../../context"
import { Revealed } from "../../primitives/revealed"
import { EmptyState, Loaded } from "../../primitives/states"
import { useMoves } from "../../navigation/moves"
import type { Place } from "../../navigation/place"
import { describeActivity } from "../../wording/activity"
import { formatMoment } from "../../wording/dates"
import { describeError, unreadableFileText } from "../../wording/errors"
import { toast } from "../../primitives/toast"
import { formatTheoreticalYen } from "../../wording/numbers"
import { ViewHeader } from "../shell/ViewHeader"
import { seal } from "../../../mummer"
import { sourceName } from "../../../other-apps"

const authorName = (book: Book | undefined, line: ActivityLine): string => book?.members.find((member) => member.id === line.by)?.displayName ?? line.by

function ActivityRow(props: {
  readonly line: ActivityLine
  readonly author: string
  readonly onOpenTally: (() => void) | undefined
  readonly onTakeBack: (() => void) | undefined
}): JSX.Element {
  return (
    <li class="flex gap-3 rounded px-3 py-2 hover:bg-surface-3/40">
      <time class="w-20 shrink-0 pt-0.5 text-xs tabular-nums text-text-muted" datetime={props.line.at}>
        {formatMoment(props.line.at)}
      </time>
      <div class="flex min-w-0 flex-1 flex-col">
        <span class="text-sm font-semibold text-text-primary">{props.author}</span>
        <span class="text-sm text-text-secondary">{describeActivity(props.line, sourceName)}</span>
        <Show when={props.line.parts.theoretical} keyed>
          {(theoretical) => <span class="text-xs text-text-muted">期待値 {formatTheoreticalYen(seal.tally(theoretical.value))}</span>}
        </Show>
      </div>
      <Show when={props.onTakeBack} keyed>
        {(takeBack) => (
          <button type="button" class="self-center text-sm text-accent hover:underline" onClick={() => takeBack()}>
            取り消す
          </button>
        )}
      </Show>
      <Show when={props.onOpenTally} keyed>
        {(open) => (
          <button type="button" class="self-center text-sm text-accent hover:underline" onClick={() => open()}>
            開く
          </button>
        )}
      </Show>
    </li>
  )
}

/** What was done to savings, as it is called where it is undone. */
const SAVINGS_NAMES: Readonly<Record<SavingsUndone, string>> = {
  "savings-opening-undone": "開始残高の登録",
  "savings-adjustment-undone": "残高調整",
  "savings-exchange-undone": "交換払出",
  "savings-forfeiture-undone": "失効",
}

/** Something that can be taken back from its line: how, and what is said of it once it is, or where it is refused. */
interface TakingBack {
  readonly take: (line: ActivityId) => Promise<Outcome<unknown>>
  readonly done: string
  readonly refused: string
}

/**
 * What has been done to the book, as a person reads it: the lines of its
 * activity log, newest first.
 */
export function ActivityView(props: { readonly place: Place; readonly bookId: BookId }): JSX.Element {
  const app = useApp()
  const moves = useMoves()
  const [activity] = createResource(
    () => ({ bookId: props.bookId, revision: app.revision() }),
    (source) => loadActivity(app.services.session, app.services.history, source.bookId),
  )
  const openerOf = (line: ActivityLine): (() => void) | undefined => {
    const tally = line.parts.play
    return tally === undefined ? undefined : () => moves.go({ kind: "tally", bookId: props.bookId, playId: tally.id })
  }
  const removalRestored: TakingBack = {
    take: (line) => restoreTally(app.services.session, props.bookId, line),
    done: "収支の削除を取り消しました",
    refused: "削除を取り消せませんでした",
  }
  const savingsUndone = (undone: SavingsUndone): TakingBack => ({
    take: (line) => undoSavings(app.services.session, props.bookId, line),
    done: `${SAVINGS_NAMES[undone]}を取り消しました`,
    refused: `${SAVINGS_NAMES[undone]}を取り消せませんでした`,
  })
  const rateChangeUndone: TakingBack = {
    take: (line) => undoRateChange(app.services.session, props.bookId, line),
    done: "交換率の変更を取り消しました",
    refused: "交換率の変更を取り消せませんでした",
  }
  /** What of the book's activity can be taken back, and how, worked out once each time it is read. */
  const takeable = createMemo((): ReadonlyMap<ActivityId, TakingBack> => {
    const found = activity()
    if (found?.ok !== true) return new Map()
    const { lines } = found.value
    return new Map([
      ...[...restorableRemovals(lines)].map((id) => [id, removalRestored] as const),
      ...[...undoableSavings(lines)].map(([id, undone]) => [id, savingsUndone(undone)] as const),
      ...[...undoableRateChanges(lines)].map((id) => [id, rateChangeUndone] as const),
    ])
  })
  /** The line being taken back, until it is done or refused: a press meanwhile is passed over. */
  const [taking, setTaking] = createSignal<ActivityId | undefined>()
  const takeBack = async (line: ActivityId, how: TakingBack): Promise<void> => {
    if (taking() !== undefined) return
    setTaking(line)
    const done = await how.take(line)
    setTaking(undefined)
    if (!done.ok) {
      toast({ title: how.refused, description: describeError(done.error), tone: "error" })
      return
    }
    toast({ title: how.done })
    app.wrote()
  }
  /** Taking a line back, on a book this member may write, where the line is one that can be. */
  const takerBackOf = (book: Book | undefined, line: ActivityLine): (() => void) | undefined => {
    const how = takeable().get(line.id)
    return book !== undefined && memberCan(book, app.services.member, "write") && how !== undefined ? () => void takeBack(line.id, how) : undefined
  }

  return (
    <MainContent header={<ViewHeader place={props.place} title="操作履歴" />}>
      <div class="max-w-5xl">
        <Loaded outcome={activity()}>
          {(found) => (
            <>
              <Show when={found.unreadable.length > 0}>
                <p role="alert" class="mx-4 mt-3 rounded-md border border-negative/40 bg-negative/10 px-3 py-2 text-sm text-text-primary">
                  {unreadableFileText(ACTIVITY_LOG, found.unreadable)}その行は下の一覧に入っていません。
                </p>
              </Show>
              <Show when={found.lines.length > 0} fallback={<EmptyState title="操作履歴はまだありません">収支を記録すると、ここに並びます。</EmptyState>}>
                <ul class="flex flex-col gap-0.5 p-2">
                  <Revealed count={found.lines.length}>
                    {(shown) => (
                      <For each={found.lines.slice(0, shown())}>
                        {(line) => (
                          <ActivityRow
                            line={line}
                            author={authorName(found.book, line)}
                            onOpenTally={openerOf(line)}
                            onTakeBack={takerBackOf(found.book, line)}
                          />
                        )}
                      </For>
                    )}
                  </Revealed>
                </ul>
              </Show>
            </>
          )}
        </Loaded>
      </div>
    </MainContent>
  )
}
