import { createMemo, createResource, For, Show, type JSX } from "solid-js"

import { huntTable } from "../../../../application/pachislot/hunt"
import { comparedRows, comparedSeats } from "../../../../core/pachislot/comparing"
import type { Formula } from "../../../../core/pachislot/formula"
import type { Prior } from "../../../../core/pachislot/prior"
import { seal } from "../../../../mummer"
import { useApp } from "../../../context"
import { formatCount, signedAmountText } from "../../../wording/numbers"
import { NO_HYPOTHESIS, priorName } from "../../../wording/pachislot/formula"
import { sinceAtName } from "../../../wording/pachislot/trigger"
import { useStartForm } from "../../live/start-form"
import { readTerms } from "../../live/start-terms"
import { samePrior } from "../prior-choice"
import { hypothesisTitle } from "./guesses"

/**
 * A formula and its hypotheses side by side, a column each: what 天井狙い
 * begun at so many games comes to by each, for choosing among them before a
 * play is begun. Those of the formula alone stand first. A column is there
 * as soon as it is worked out, the others in dashes until theirs is, and a
 * row past a formula's own ceiling is dashes in its column for good. What
 * gains is tinted, and a row just before a zone is ruled off. A name at
 * the head begins a play by it. In yen with no mark, for five columns to
 * stand on a phone.
 */
export function HypothesisComparison(props: { readonly base: Formula; readonly hypotheses: readonly Formula[]; readonly prior: Prior | undefined; readonly onUse: (formula: Formula) => void }): JSX.Element {
  const app = useApp()
  const start = useStartForm()
  const formulas = [props.base, ...props.hypotheses]
  const rows = comparedRows(formulas.map((formula) => formula.basis))
  const terms = createMemo(() => ((read) => (read.ok ? read.value : undefined))(readTerms(start.form().terms.pachislot, "pachislot")))
  const prior = createMemo(() => props.prior, undefined, { equals: samePrior })
  const columns = formulas.map((formula) => {
    const seats = comparedSeats(formula.basis, rows.map((row) => row.counter))
    const [hunts] = createResource(
      () => ((found, weighed) => (found === undefined || weighed === undefined ? undefined : { terms: found, prior: weighed }))(terms(), prior()),
      (asked) => huntTable(app.services.pachislot, formula.basis, asked.prior, asked.terms, seats),
    )
    const worths = createMemo((): ReadonlyMap<number, number> => new Map(((found) => (found?.ok === true ? found.value.map((row) => [row.counter, Math.round(row.hunt.yen)] as const) : []))(hunts.latest)))
    return { formula, name: formula.id === props.base.id ? NO_HYPOTHESIS : hypothesisTitle(formula, props.base), worths }
  })
  return (
    <Show when={terms()} fallback={<p class="py-2 text-xs text-text-muted">スロット開始で貸枚と交換を入れると、比較の表が出ます。</p>}>
      <div class="flex max-w-xl flex-col gap-2 pb-3">
        <table class="w-full table-fixed text-xs tabular-nums">
          <thead>
            <tr class="align-bottom text-[11px] leading-tight">
              <th class="w-11 pb-1 text-left font-normal text-text-muted">{sinceAtName(props.base.basis.normalized)}</th>
              <For each={columns}>
                {(column) => (
                  <th class="p-0 font-normal">
                    <button
                      type="button"
                      aria-label={`${column.name}を使う`}
                      onClick={() => props.onUse(column.formula)}
                      class="flex min-h-11 w-full items-end justify-end break-words px-0.5 pb-1 text-right font-semibold text-text-primary underline decoration-text-muted underline-offset-2 hover:bg-surface-3 [overflow-wrap:anywhere]"
                    >
                      {column.name}
                    </button>
                  </th>
                )}
              </For>
            </tr>
          </thead>
          <tbody>
            <For each={rows}>
              {(row) => (
                <tr class="border-t" classList={{ "border-y border-warning": row.beforeZone, "border-border": !row.beforeZone }}>
                  <th scope="row" class="py-0.5 text-left font-normal text-text-secondary">{formatCount(row.counter)}G</th>
                  <For each={columns}>
                    {(column) => {
                      const worth = (): number | undefined => column.worths().get(row.counter)
                      return (
                        <td class="px-0.5 py-0.5 text-right" classList={{ "bg-accent/30 font-semibold text-text-primary": (worth() ?? 0) > 0, "text-text-secondary": (worth() ?? 0) <= 0 }}>
                          {((found) => (found === undefined ? "--" : signedAmountText(seal.formula(found))))(worth())}
                        </td>
                      )
                    }}
                  </For>
                </tr>
              )}
            </For>
          </tbody>
        </table>
        <p class="text-xs text-text-muted">
          打ち始めのG数ごとの期待値（円）です。設定配分「{((weighed) => (weighed === undefined ? "--" : priorName(weighed)))(prior())}」のもとで、通常時は現金で打ち、次のATが終わるまでの平均です。
          {rows.some((row) => row.beforeZone) ? "線で囲んだ行は、ゾーンの直前です。" : ""}
          名前を押すと、それを使います。
        </p>
      </div>
    </Show>
  )
}
