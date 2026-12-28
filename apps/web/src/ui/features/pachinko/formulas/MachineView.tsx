import { createResource, createSignal, For, Show, type JSX } from "solid-js"
import { MainContent } from "solid-gathering-shell"

import type { ApplicationError } from "../../../../application/errors"
import { loadMachine } from "../../../../application/pachinko/formulas"
import { bookNameOf } from "../../../../core/catalog/catalog"
import { ranked } from "../../../../core/formula/standing"
import { basisOf } from "../../../../core/pachinko/formula"
import { SunkButton } from "../../../../sunk"
import { Button } from "../../../primitives/button"
import { useApp } from "../../../context"
import { Loaded } from "../../../primitives/states"
import { useMoves } from "../../../navigation/moves"
import type { Place } from "../../../navigation/place"
import { contributorsText, MARKS_UNSENT } from "../../../wording/catalog"
import { describeError } from "../../../wording/errors"
import { useBookFavorites } from "../../live/book-favorites"
import { useStartBallValue } from "../../live/start-form"
import { ViewHeader } from "../../shell/ViewHeader"
import { FormulaCard } from "./FormulaCard"
import { trailTo } from "./trail"
import { useActions } from "./use-actions"
import { missingUndelivered } from "../../catalog/undelivered"
import { useUnsentMarks } from "../../catalog/unsent-marks"
import { measure } from "../../../../core/pachinko/measure"

/**
 * Every formula of a machine, best first by verification, then adoption.
 * While `sunkShown`, ハマり台計算 is laid over it, of the best of them that
 * can be played out; where none can, the page is shown as it is.
 */
export function MachineView(props: { readonly place: Place; readonly machineId: string; readonly sunkShown: boolean }): JSX.Element {
  const app = useApp()
  const moves = useMoves()
  const actions = useActions()
  const unsent = useUnsentMarks()
  const favorites = useBookFavorites()
  const ballValue = useStartBallValue()
  const [failure, setFailure] = createSignal<ApplicationError | undefined>(undefined)
  const [detail] = createResource(
    () => ({ machineId: props.machineId, revision: app.revision() }),
    (source) => loadMachine(app.services.catalog, source.machineId),
  )
  const trail = () => {
    const found = detail()
    return found?.ok === true ? trailTo(moves, "machine", found.value.machine, undefined) : undefined
  }
  return (
    <MainContent header={<ViewHeader place={props.place} title="機種" trail={trail()} />}>
      <div class="max-w-5xl">
        <Loaded outcome={missingUndelivered(detail, app.delivery.state())}>
          {(found) => {
            const order = ranked(found.formulas, measure)
            const playedOut = order.find((listing) => basisOf(listing.formula) !== undefined)?.formula.id
            return (
              <div class="flex flex-col gap-3 p-4">
                <div class="flex items-center justify-between gap-3">
                  <h2 class="text-xs font-bold uppercase tracking-wide text-text-secondary">算出条件一覧</h2>
                  <Button variant="outline" size="small" onClick={() => moves.go({ kind: "pachinko-machine-lineage", machineId: found.machine.id })}>
                    更新履歴
                  </Button>
                </div>
                <Show when={failure()} keyed>
                  {(error) => <p role="alert" class="text-sm text-negative">{describeError(error)}</p>}
                </Show>
                <Show when={found.formulas.some((listing) => unsent().has(listing.formula.id))}>
                  <p class="text-xs text-text-muted">{MARKS_UNSENT}</p>
                </Show>
                <For each={order}>
                  {(listing) => (
                    <FormulaCard
                      listing={listing}
                      favorite={favorites.keeps(listing.formula.id)}
                      mine={actions.mine(listing.formula.id)}
                      ballValue={ballValue()}
                      onHelp={() => moves.go({ kind: "pachinko-formula", machineId: found.machine.id, formulaId: listing.formula.id })}
                      onToggleFavorite={() => favorites.press({ type: "formula", id: listing.formula.id }, setFailure)}
                      onUse={() => actions.use(listing.formula, bookNameOf(found.machine))}
                      besideFigures={
                        <SunkButton
                          formula={listing.formula}
                          ballValue={ballValue()}
                          shown={props.sunkShown && listing.formula.id === playedOut}
                          onClosed={() => moves.up({ kind: "pachinko-machine-sunk", machineId: found.machine.id })}
                        />
                      }
                    />
                  )}
                </For>
                <Show when={found.contributors.length > 0}>
                  <p class="text-xs text-text-muted">{contributorsText(found.contributors)}</p>
                </Show>
              </div>
            )
          }}
        </Loaded>
      </div>
    </MainContent>
  )
}
