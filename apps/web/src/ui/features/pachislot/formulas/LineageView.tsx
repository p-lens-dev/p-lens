import { createResource, For, Show, type JSX } from "solid-js"
import { MainContent } from "solid-gathering-shell"

import { loadMachine } from "../../../../application/pachislot/formulas"
import { localDayOf } from "../../../../core/calendar/calendar"
import type { PachislotMachineDetail } from "../../../../core/catalog/catalog"
import { lineageOf } from "../../../../core/formula/lineage"
import type { Formula } from "../../../../core/pachislot/formula"
import { hangingOn } from "../../../../core/pachislot/hanging"
import { useApp } from "../../../context"
import { EmptyState, Loaded } from "../../../primitives/states"
import { TreeLines, TreeStem } from "../../../primitives/tree-lines"
import { useMoves } from "../../../navigation/moves"
import type { Place } from "../../../navigation/place"
import { formulaIdLabel } from "../../../wording/catalog"
import { slashDay } from "../../../wording/dates"
import { formulaChoiceText } from "../../../wording/pachislot/formula"
import { ViewHeader } from "../../shell/ViewHeader"
import { missingUndelivered } from "../../catalog/undelivered"
import { HypothesesLink } from "./HypothesesLink"
import { KindMark } from "./KindMark"
import { Renew } from "./Renew"
import { trailTo } from "./trail"

/** How many hypotheses hang under a formula, as the list of all of them has them. */
const hungOn = (found: PachislotMachineDetail, formula: Formula): number => {
  const { prominent, rest } = hangingOn(found, formula.id)
  return prominent.length + rest.length
}

/**
 * A machine's 更新履歴: its formulas as the lineage of their forks, each
 * under the one it was remade from, oldest first, with the day it was
 * registered, and its id below it.
 * A formula is never edited, so this is how a machine's formulas came to
 * be what they are, and where one is made anew or a hypothesis hung on it.
 * Pressing one opens it. Its hypotheses are people's
 * guesses and no part of how the analysis came along, so only how many hang
 * under it is said, which is also the way to those left under an old one.
 */
export function LineageView(props: { readonly place: Place; readonly machineId: string }): JSX.Element {
  const app = useApp()
  const moves = useMoves()
  const [detail] = createResource(
    () => ({ machineId: props.machineId, revision: app.revision() }),
    (source) => loadMachine(app.services.catalog, source.machineId),
  )
  const trail = () => {
    const found = detail()
    return found?.ok === true ? [...trailTo(moves, "machine", found.value.machine, undefined), { label: "更新履歴" }] : undefined
  }
  return (
    <MainContent header={<ViewHeader place={props.place} title="更新履歴" trail={trail()} />}>
      <div class="max-w-5xl">
        <Loaded outcome={missingUndelivered(detail, app.delivery.state())}>
          {(found) => {
            const formulas = found.formulas.map((listing) => listing.formula)
            return (
              <div class="flex flex-col gap-3 p-4">
                <p class="text-sm text-text-muted">算出条件は直さずに作り直して増えていきます。更新したものは、元の算出条件の下に並びます。</p>
                <Show when={formulas.length > 0} fallback={<EmptyState title="算出条件はまだありません" />}>
                  <ul class="flex flex-col">
                    <For each={lineageOf(formulas)}>
                      {(row) => (
                        <li>
                          <div class="flex items-stretch rounded px-3 hover:bg-surface-3/60">
                            <TreeLines depth={row.depth} through={row.through} last={row.last} />
                            <div class="relative flex min-w-0 flex-1 items-center gap-2 py-2 pl-1">
                              <TreeStem shown={row.forked} />
                              <KindMark kind={row.formula.kind} />
                              <div class="flex min-w-0 flex-1 flex-col items-start">
                                <button
                                  type="button"
                                  onClick={() => moves.go({ kind: "pachislot-formula", machineId: found.machine.id, formulaId: row.formula.id })}
                                  class="flex max-w-full flex-col text-left before:absolute before:inset-0"
                                >
                                  <span class="max-w-full break-words text-text-primary">{formulaChoiceText(row.formula)}</span>
                                  <span class="text-[11px] tabular-nums text-text-muted">{formulaIdLabel(row.formula.id)}</span>
                                </button>
                                <Show when={hungOn(found, row.formula) > 0}>
                                  <HypothesesLink
                                    count={hungOn(found, row.formula)}
                                    onOpen={() => moves.go({ kind: "pachislot-hypotheses", machineId: found.machine.id, formulaId: row.formula.id })}
                                  />
                                </Show>
                              </div>
                              <div class="flex shrink-0 flex-col items-end gap-1">
                                <span class="text-xs tabular-nums text-text-muted">{slashDay(localDayOf(new Date(row.formula.createdAt)))}</span>
                                <div class="relative">
                                  <Renew found={found} of={row.formula} />
                                </div>
                              </div>
                            </div>
                          </div>
                        </li>
                      )}
                    </For>
                  </ul>
                </Show>
              </div>
            )
          }}
        </Loaded>
      </div>
    </MainContent>
  )
}
