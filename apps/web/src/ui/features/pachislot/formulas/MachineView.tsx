import { createResource, createSignal, For, Show, type JSX } from "solid-js"
import { MainContent } from "solid-gathering-shell"

import type { ApplicationError } from "../../../../application/errors"
import { loadMachine } from "../../../../application/pachislot/formulas"
import { bookNameOf, type PachislotMachineDetail } from "../../../../core/catalog/catalog"
import { type FormulaListing, ranked } from "../../../../core/formula/standing"
import type { Formula, FormulaId } from "../../../../core/pachislot/formula"
import { contendingIn, hangingOn } from "../../../../core/pachislot/hanging"
import { playable } from "../../../../core/pachislot/selecting"
import { huntable } from "../../../../application/pachislot/hunt"
import { useApp } from "../../../context"
import { Button } from "../../../primitives/button"
import { EmptyState, Loaded } from "../../../primitives/states"
import { useMoves } from "../../../navigation/moves"
import type { Place } from "../../../navigation/place"
import { contributorsText, MARKS_UNSENT } from "../../../wording/catalog"
import { describeError } from "../../../wording/errors"
import { useBookFavorites } from "../../live/book-favorites"
import { ViewHeader } from "../../shell/ViewHeader"
import { FormulaCard, SettingDistributionCard } from "./Cards"
import { HypothesesLink } from "./HypothesesLink"
import { HypothesisComparison } from "./HypothesisComparison"
import { HypothesisRow } from "./HypothesisRow"
import { trailTo } from "./trail"
import { useActions } from "./use-actions"
import { useHypothesisRows } from "./use-hypothesis-rows"
import { useStandingPrior } from "../use-standing-prior"
import { missingUndelivered } from "../../catalog/undelivered"
import { useUnsentMarks } from "../../catalog/unsent-marks"
import { distributionMeasure, measure } from "../../../../core/pachislot/measure"

const SECTION_TITLE = "text-xs font-bold uppercase tracking-wide text-text-secondary"

/**
 * A pachislot machine: its best formula with its hypotheses, a line each,
 * under it; its other formulas folded, each with its own; and its 設定配分,
 * best first — the prior a play's setting level is inferred against.
 */
export function MachineView(props: { readonly place: Place; readonly machineId: string }): JSX.Element {
  const app = useApp()
  const moves = useMoves()
  const actions = useActions()
  const unsent = useUnsentMarks()
  const favorites = useBookFavorites()
  /** Whether the formulas beside the best are unfolded, once the person has said so; until then they are where a book keeps one of them. */
  const [othersOpen, setOthersOpen] = createSignal<boolean | undefined>(undefined)
  /** The formula whose hypotheses are unfolded side by side; kept by the screen, for the machine read anew not to fold them. */
  const [compared, setCompared] = createSignal<FormulaId | undefined>(undefined)
  const standingPrior = useStandingPrior()
  const [failure, setFailure] = createSignal<ApplicationError | undefined>(undefined)
  const [detail] = createResource(
    () => ({ machineId: props.machineId, revision: app.revision() }),
    (source) => loadMachine(app.services.catalog, source.machineId),
  )
  const rowOf = useHypothesisRows()
  const trail = () => {
    const found = detail()
    return found?.ok === true ? trailTo(moves, "machine", found.value.machine, undefined) : undefined
  }
  const Hypotheses = (props: { readonly of: Formula; readonly found: PachislotMachineDetail }): JSX.Element => {
    const hanging = hangingOn(props.found, props.of.id)
    const hunted = [props.of, ...hanging.prominent.map((listing) => listing.formula)].filter(huntable)
    const comparing = (): boolean => compared() === props.of.id
    return (
      <Show when={hanging.prominent.length > 0}>
        <section class="mt-1 flex flex-col">
          <div class="flex min-h-9 items-center justify-between gap-2">
            <h4 class={`flex h-6 items-center ${SECTION_TITLE}`}>
              <Show when={hanging.rest.length > 0} fallback="仮説条件">
                <HypothesesLink
                  count={hanging.prominent.length + hanging.rest.length}
                  onOpen={() => moves.go({ kind: "pachislot-hypotheses", machineId: props.found.machine.id, formulaId: props.of.id })}
                />
              </Show>
            </h4>
            <Show when={huntable(props.of) && hunted.length > 1}>
              <Button variant="outline" size="small" aria-expanded={comparing()} onClick={() => setCompared(comparing() ? undefined : props.of.id)}>
                {comparing() ? "閉じる" : "見くらべる"}
              </Button>
            </Show>
          </div>
          <Show when={comparing()}>
            <HypothesisComparison base={props.of} hypotheses={hunted.slice(1)} prior={standingPrior(props.found)} onUse={(formula) => actions.useFormula(formula, bookNameOf(props.found.machine))} />
          </Show>
          <ul class="flex flex-col">
            <For each={hanging.prominent}>{(listing) => <HypothesisRow {...rowOf(listing, props.found)} base={props.of} favoritesShown={false} />}</For>
          </ul>
        </section>
      </Show>
    )
  }
  const Card = (props: { readonly listing: FormulaListing<Formula>; readonly found: PachislotMachineDetail; readonly best: boolean }): JSX.Element => (
    <FormulaCard
      listing={props.listing}
      favorite={favorites.keeps(props.listing.formula.id)}
      mine={actions.mine(props.listing.formula.id)}
      hypotheses={<Hypotheses of={props.listing.formula} found={props.found} />}
      passedOver={props.best && contendingIn(props.found).length > 0}
      onHelp={() => moves.go({ kind: "pachislot-formula", machineId: props.found.machine.id, formulaId: props.listing.formula.id })}
      onToggleFavorite={() => favorites.press({ type: "formula", id: props.listing.formula.id }, setFailure)}
      onUse={() => actions.useFormula(props.listing.formula, bookNameOf(props.found.machine))}
    />
  )
  const Formulas = (props: { readonly found: PachislotMachineDetail }): JSX.Element => {
    const [best, ...others] = ranked(props.found.formulas, measure)
    const keepsOne = (): boolean => others.some((listing) => favorites.keeps(listing.formula.id))
    return (
      <>
        <Show when={best} keyed>
          {(listing) => <Card listing={listing} found={props.found} best />}
        </Show>
        <Show when={others.length > 0}>
          <details class="rounded-lg border border-border not-open:border-text-secondary/80 px-4" open={othersOpen() ?? keepsOne()}>
            <summary
              class="cursor-pointer py-3 text-sm font-semibold text-text-secondary"
              onClick={(event) => {
                event.preventDefault()
                setOthersOpen(!(othersOpen() ?? keepsOne()))
              }}
            >
              ほかの算出条件（{others.length}）
            </summary>
            <div class="-mx-2 flex flex-col gap-3 pb-3">
              <For each={others}>{(listing) => <Card listing={listing} found={props.found} best={false} />}</For>
            </div>
          </details>
        </Show>
      </>
    )
  }
  return (
    <MainContent header={<ViewHeader place={props.place} title="機種" trail={trail()} />}>
      <div class="max-w-5xl">
        <Loaded outcome={missingUndelivered(detail, app.delivery.state())}>
          {(found) => (
            <div class="flex flex-col gap-6 p-4">
              <Show when={failure()} keyed>
                {(error) => <p role="alert" class="text-sm text-negative">{describeError(error)}</p>}
              </Show>
              <Show when={[...playable(found), ...found.distributions].some((listing) => unsent().has(listing.formula.id))}>
                <p class="text-xs text-text-muted">{MARKS_UNSENT}</p>
              </Show>
              <section class="flex flex-col gap-3">
                <div class="flex items-center justify-between gap-3">
                  <h2 class={SECTION_TITLE}>算出条件一覧</h2>
                  <Button variant="outline" size="small" onClick={() => moves.go({ kind: "pachislot-machine-lineage", machineId: found.machine.id })}>
                    更新履歴
                  </Button>
                </div>
                <Formulas found={found} />
              </section>
              <Show when={found.contributors.length > 0}>
                <p class="text-xs text-text-muted">{contributorsText(found.contributors)}</p>
              </Show>
              <section class="flex flex-col gap-3">
                <div class="flex items-center justify-between gap-3">
                  <h2 class={SECTION_TITLE}>設定配分一覧</h2>
                  <Button variant="semipro" size="small" onClick={() => moves.go({ kind: "pachislot-distribution-new", machineId: found.machine.id })}>
                    設定配分を作る
                  </Button>
                </div>
                <p class="text-sm text-text-muted">店が設定をどう使っているかの見立てです。何も選ばなければ、全設定が均等として推測します。</p>
                <Show when={found.distributions.length > 0} fallback={<EmptyState title="設定配分はまだありません">平日・イベント日など、見立てを登録できます。</EmptyState>}>
                  <For each={ranked(found.distributions, distributionMeasure)}>
                    {(listing) => (
                      <SettingDistributionCard
                        listing={listing}
                        favorite={favorites.keeps(listing.formula.id)}
                        mine={actions.mine(listing.formula.id)}
                        onToggleFavorite={() => favorites.press({ type: "distribution", id: listing.formula.id }, setFailure)}
                        onToggleAdoption={() => actions.toggle("distribution", listing, "adoption", setFailure)}
                        onUse={() => actions.useDistribution(listing.formula, bookNameOf(found.machine))}
                      />
                    )}
                  </For>
                </Show>
              </section>
            </div>
          )}
        </Loaded>
      </div>
    </MainContent>
  )
}
