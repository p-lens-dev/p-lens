import { createResource, For, Show, type JSX } from "solid-js"
import { MainContent } from "solid-gathering-shell"

import { loadMachine } from "../../../../application/pachislot/formulas"
import type { FormulaListing } from "../../../../core/formula/standing"
import type { Formula } from "../../../../core/pachislot/formula"
import { hangingOn } from "../../../../core/pachislot/hanging"
import { useApp } from "../../../context"
import { useMoves } from "../../../navigation/moves"
import type { Place } from "../../../navigation/place"
import { EmptyState, Loaded } from "../../../primitives/states"
import { missingUndelivered } from "../../catalog/undelivered"
import { ViewHeader } from "../../shell/ViewHeader"
import { Button } from "../../../primitives/button"
import { HypothesisRow } from "./HypothesisRow"
import { trailTo } from "./trail"
import { useHypothesisRows } from "./use-hypothesis-rows"

const TITLE = "すべての仮説条件"

/** Every hypothesis hung under one formula of a machine, best first: those the machine's screen shows, then those only this one does. */
export function HypothesesView(props: { readonly place: Place; readonly machineId: string; readonly formulaId: string }): JSX.Element {
  const app = useApp()
  const moves = useMoves()
  const [detail] = createResource(
    () => ({ machineId: props.machineId, revision: app.revision() }),
    (source) => loadMachine(app.services.catalog, source.machineId),
  )
  const rowOf = useHypothesisRows()
  const trail = () => {
    const found = detail()
    return found?.ok === true ? [...trailTo(moves, "machine", found.value.machine, undefined), { label: TITLE }] : undefined
  }
  return (
    <MainContent header={<ViewHeader place={props.place} title={TITLE} trail={trail()} />}>
      <div class="max-w-5xl">
        <Loaded outcome={missingUndelivered(detail, app.delivery.state())}>
          {(found) => {
            const base = (): Formula | undefined => found.formulas.find((listing) => listing.formula.id === props.formulaId)?.formula
            const Rows = (section: { readonly title: string; readonly listings: readonly FormulaListing<Formula>[]; readonly of: Formula }): JSX.Element => (
              <Show when={section.listings.length > 0}>
                <section class="flex flex-col gap-2">
                  <h2 class="text-xs font-bold uppercase tracking-wide text-text-secondary">
                    {section.title}（{section.listings.length}）
                  </h2>
                  <ul class="flex flex-col">
                    <For each={section.listings}>{(listing) => <HypothesisRow {...rowOf(listing, found)} base={section.of} favoritesShown />}</For>
                  </ul>
                </section>
              </Show>
            )
            return (
              <Show when={base()} keyed fallback={<EmptyState title="算出条件が見つかりません">機種の画面から選び直してください。</EmptyState>}>
                {(formula) => {
                  const hanging = hangingOn(found, formula.id)
                  return (
                    <div class="flex flex-col gap-6 p-4">
                      <div class="flex justify-end">
                        <Button variant="outline" size="small" onClick={() => moves.go({ kind: "pachislot-hypothesis-new", machineId: found.machine.id, from: formula.id })}>
                          仮説条件を作る
                        </Button>
                      </div>
                      <Show when={hanging.prominent.length > 0} fallback={<EmptyState title="仮説条件はまだありません">算出条件と違うと思うところを、予想で入れられます。</EmptyState>}>
                        <Rows title="機種の画面に出ている" listings={hanging.prominent} of={formula} />
                        <Rows title="ここだけで見られる" listings={hanging.rest} of={formula} />
                        <p class="text-xs text-text-muted">機種の画面に出るのは、検証とイチオシの順位で上から4つです。</p>
                      </Show>
                    </div>
                  )
                }}
              </Show>
            )
          }}
        </Loaded>
      </div>
    </MainContent>
  )
}
