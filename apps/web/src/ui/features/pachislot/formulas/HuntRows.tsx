import type { NormalizedSpecDto } from "@p-lens/contracts/pachislot"
import { For, Show, type JSX } from "solid-js"

import type { HuntRow } from "../../../../application/pachislot/hunt"
import { atToBonusOf } from "../../../../core/pachislot/at-counter"
import { seal } from "../../../../mummer"
import { formatCount, theoreticalFigureText } from "../../../wording/numbers"
import { aboutText, shareText } from "../../../wording/pachislot/formula"
import { sinceAtName } from "../../../wording/pachislot/trigger"

/** A 天井狙い table's rows, a seat to a row. `line` is the first that gains, handed to `onLine` as it is drawn. */
export function HuntRows(props: { readonly normalized: NormalizedSpecDto; readonly rows: readonly HuntRow[]; readonly line: HuntRow | undefined; readonly onLine: (element: HTMLElement) => void }): JSX.Element {
  const counting = (): boolean => atToBonusOf(props.normalized) !== undefined
  return (
    <table class="w-full max-w-xl text-sm tabular-nums">
      <thead>
        <tr class="text-left text-xs text-text-muted">
          <th class="py-1 font-normal">打ち始め</th>
          <th class="py-1 text-right font-normal">期待値</th>
          <th class="py-1 text-right font-normal">ATまで</th>
          <th class="py-1 text-right font-normal">天井で当選</th>
        </tr>
      </thead>
      <tbody>
        <For each={props.rows}>
          {(row) => (
            <tr ref={(element) => props.line?.seat.sinceAt === row.seat.sinceAt && props.onLine(element)} class="border-t border-border">
              <td class="py-1.5">
                <Show when={counting()} fallback={<>{sinceAtName(props.normalized)} {formatCount(row.seat.sinceAt)}G</>}>
                  現在 {formatCount(row.counter)}G
                  <Show when={((fromAt) => (fromAt === row.counter ? undefined : fromAt))(row.seat.sinceAtAcrossBonuses ?? row.seat.sinceAt)}>
                    {(fromAt) => <span class="block text-xs text-text-muted">ATから{formatCount(fromAt())}G</span>}
                  </Show>
                </Show>
              </td>
              <td class="py-1.5 text-right font-semibold">{theoreticalFigureText(seal.formula(row.hunt.yen))}</td>
              <td class="py-1.5 text-right">{aboutText(row.hunt.games, "G")}</td>
              <td class="py-1.5 text-right">{shareText(row.hunt.byCeiling)}</td>
            </tr>
          )}
        </For>
      </tbody>
    </table>
  )
}
