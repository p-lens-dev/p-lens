import { createMemo, createResource, Show, type JSX } from "solid-js"

import { firstGainingRow, huntTable, type HuntRow } from "../../../../application/pachislot/hunt"
import type { Basis } from "../../../../core/pachislot/formula"
import type { ChosenPrior, Prior } from "../../../../core/pachislot/prior"
import { useApp } from "../../../context"
import { bringIntoView } from "../../../primitives/bring-into-view"
import type { SelectOption } from "../../../primitives/select"
import { Loaded } from "../../../primitives/states"
import { useStartForm } from "../../live/start-form"
import { readTerms } from "../../live/start-terms"
import { samePrior } from "../prior-choice"
import { createHuntConditions, huntSeatsUnder, huntShiftUnder } from "./hunt-conditions"
import { HuntFields } from "./HuntFields"
import { HuntNote } from "./HuntNote"
import { HuntRows } from "./HuntRows"

/**
 * 天井狙い at an AT machine down a table, by the games since the last AT
 * sat down at — or, where a bonus that misses the AT starts the counter
 * again, by the games the counter shows, the games from the AT to the last
 * such bonus said behind the [AT] button beside: what playing on to the
 * next AT's end comes to, the games it takes and how often a ceiling wins
 * it — after a setting change or not, and just after so many CZs missed
 * where a スルー天井 makes them count;
 * and, where the machine allots its modes by how an AT ended, after a last
 * AT that ended a given way, or however it ended (指定なし); and where
 * the machine has a side bonus, so many games since the last of it, or not
 * knowing how many; and where it has modes, in one known (a shortened
 * ceiling after a ceiling CZ, a 天国 told on screen), or not said. Weighed
 * by `prior`, which the screen holds and another of `priors` is chosen
 * for; on the pachislot terms the start screen holds. `brought` is a place asking for the table: its
 * first row that gains is brought to the middle of the view once it is
 * reckoned, or the table where none does.
 */
export function HuntTable(props: {
  readonly basis: Basis
  /** The prior the table is weighed by; none until it is known, and the table waits on it. */
  readonly prior: Prior | undefined
  /** The priors that may be chosen in its place, as `priorOptions` lists them. */
  readonly priors: readonly SelectOption[]
  readonly onChoosePrior: (prior: ChosenPrior) => void
  readonly brought: boolean
}): JSX.Element {
  const app = useApp()
  const start = useStartForm()
  const conditions = createHuntConditions()
  const terms = createMemo(() => ((read) => (read.ok ? read.value : undefined))(readTerms(start.form().terms.pachislot, "pachislot")))
  const prior = createMemo(() => props.prior, undefined, { equals: samePrior })
  const seats = createMemo(() => huntSeatsUnder(props.basis.normalized, conditions))
  const [rows] = createResource(
    () => ((found, weighed) => (found === undefined || weighed === undefined ? undefined : { terms: found, prior: weighed, seats: seats(), shift: huntShiftUnder(props.basis.normalized, conditions) }))(terms(), prior()),
    (asked) => huntTable(app.services.pachislot, props.basis, asked.prior, asked.terms, asked.seats, asked.shift),
  )
  const line = (): HuntRow | undefined => ((found) => (found?.ok === true ? firstGainingRow(found.value) : undefined))(rows.latest)
  const bring = bringIntoView(
    () => props.brought,
    () => rows.latest?.ok === true,
  )
  return (
    <section ref={bring.fallback} class="flex flex-col gap-3" aria-label="天井狙い">
      <h2 class="text-xs font-bold uppercase tracking-wide text-text-muted">天井狙い（AT終了まで）</h2>
      <HuntFields basis={props.basis} conditions={conditions} prior={props.prior} priors={props.priors} onChoosePrior={props.onChoosePrior} />
      <Show when={terms()} fallback={<p class="text-xs text-text-muted">スロット開始で貸枚と交換を入れると、天井狙いの表が出ます。</p>}>
        <Loaded outcome={rows()}>{(found) => <HuntRows normalized={props.basis.normalized} rows={found} line={line()} onLine={bring.target} />}</Loaded>
      </Show>
      <HuntNote basis={props.basis} prior={props.prior} conditions={conditions} />
    </section>
  )
}
