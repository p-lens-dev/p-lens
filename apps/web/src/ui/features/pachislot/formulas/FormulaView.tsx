import { createResource, createSignal, Show, type JSX } from "solid-js"
import { MainContent } from "solid-gathering-shell"

import type { ApplicationError } from "../../../../application/errors"
import { loadFormula } from "../../../../application/pachislot/formulas"
import { huntable } from "../../../../application/pachislot/hunt"
import { bookNameOf } from "../../../../core/catalog/catalog"
import type { Formula, Sampling } from "../../../../core/pachislot/formula"
import { type ChosenPrior, type Prior } from "../../../../core/pachislot/prior"
import type { PachislotFormulaDetail } from "../../../../core/catalog/catalog"
import { useApp } from "../../../context"
import { Button, NerdproLink } from "../../../primitives/button"
import { Loaded } from "../../../primitives/states"
import { useMoves } from "../../../navigation/moves"
import type { Place } from "../../../navigation/place"
import { formulaIdText, MARKS_UNSENT } from "../../../wording/catalog"
import { useUnsentMarks } from "../../catalog/unsent-marks"
import { describeError } from "../../../wording/errors"
import { formatCount } from "../../../wording/numbers"
import { formulaNoun, formulaText, kindName, UNCHECKED } from "../../../wording/pachislot/formula"
import { useBookFavorites } from "../../live/book-favorites"
import { useStartForm } from "../../live/start-form"
import { ViewHeader } from "../../shell/ViewHeader"
import { CounterList } from "./CounterList"
import { Counts } from "./Counts"
import { FiguresTable } from "./FiguresTable"
import { HuntTable } from "./HuntTable"
import { useStandingPrior } from "../use-standing-prior"
import { remadeIn } from "./remaking"
import { trailTo } from "./trail"
import { useActions } from "./use-actions"
import { ValueSheet } from "./ValueSheet"
import { missingUndelivered } from "../../catalog/undelivered"
import { distributionMeasure } from "../../../../core/pachislot/measure"
import { priorOptions } from "../prior-choice"

const samplingOf = (formula: Formula): Sampling | undefined => (formula.kind === "sampled" ? formula.sampling : undefined)

/**
 * One pachislot 算出条件: each setting level's 機械割 and bonus odds, at an
 * AT machine 天井狙い down a table, how it was made, and what people have
 * done with it. Adopting it as one's own is
 * done here, a level below where most people stop. Its 期待値算出 is laid
 * over it while `valueShown`, weighed by the prior a play of it would
 * start with; using the formula from there welcomes the device, as a
 * person come in from outside to that sheet is never greeted over it.
 * While `huntShown`, its 天井狙い table is brought into view.
 */
export function FormulaView(props: { readonly place: Place; readonly machineId: string; readonly formulaId: string; readonly valueShown: boolean; readonly huntShown: boolean }): JSX.Element {
  const app = useApp()
  const moves = useMoves()
  const start = useStartForm()
  const actions = useActions()
  const unsent = useUnsentMarks()
  const favorites = useBookFavorites()
  const [failure, setFailure] = createSignal<ApplicationError | undefined>(undefined)
  const [detail] = createResource(
    () => ({ machineId: props.machineId, formulaId: props.formulaId, revision: app.revision() }),
    (source) => loadFormula(app.services.catalog, source.machineId, source.formulaId),
  )
  const trail = () => {
    const found = detail()
    return found?.ok === true ? trailTo(moves, "formula", found.value.machine, found.value.listing.formula) : undefined
  }
  /** What is on screen, a formula or a hypothesis, once it is read. */
  const noun = (): string => ((found) => (found?.ok === true ? formulaNoun(found.value.listing.formula) : "算出条件"))(detail())
  const valuePlace = (): Place => ({ kind: "pachislot-formula-value", machineId: props.machineId, formulaId: props.formulaId })
  /** A prior chosen on this screen, by its 天井狙い table, which stays on the screen alone. */
  const [chosenHere, setChosenHere] = createSignal<ChosenPrior | undefined>(undefined)
  const standingPrior = useStandingPrior()
  /** The prior the formula's figures are weighed by, its 天井狙い and its 期待値算出 alike. */
  const priorOf = (found: PachislotFormulaDetail): Prior | undefined => standingPrior(found, chosenHere())
  return (
    <MainContent header={<ViewHeader place={props.place} title={noun()} trail={trail()} />}>
      <div class="max-w-5xl">
        <Loaded outcome={missingUndelivered(detail, app.delivery.state())}>
          {(found) => {
            const listing = () => found.listing
            const formula = () => found.listing.formula
            return (
              <div class="flex flex-col gap-5 p-4">
                <Show when={formula().hypothesis} keyed>
                  {(hypothesis) => (
                    <div class="flex flex-col gap-1">
                      <h2 class="text-lg font-bold text-text-primary">{hypothesis.name ?? formulaText(formula().figures)}</h2>
                      <p class="text-sm text-text-secondary">算出条件と違うと思うところを、だれかの予想で入れた数字です。公表値ではありません。</p>
                    </div>
                  )}
                </Show>
                <FiguresTable figures={formula().figures} sampling={samplingOf(formula())} />
                <CounterList formula={formula()} />
                <Show when={huntable(formula())}>
                  <HuntTable basis={formula().basis} prior={priorOf(found)} priors={priorOptions(found.distributions, distributionMeasure)} onChoosePrior={setChosenHere} brought={props.huntShown} />
                </Show>
                <dl class="flex flex-wrap gap-x-6 gap-y-1 text-sm">
                  <div class="flex gap-2"><dt class="text-text-muted">種類</dt><dd class="text-text-primary">{kindName(formula().kind)}</dd></div>
                  <Show when={formula().unchecked}>
                    <div class="flex gap-2"><dt class="text-text-muted">共有カタログ</dt><dd class="text-text-primary">{UNCHECKED}</dd></div>
                  </Show>
                  <Show when={samplingOf(formula())} keyed>
                    {(sampling) => (
                      <>
                        <div class="flex gap-2"><dt class="text-text-muted">試行</dt><dd class="tabular-nums text-text-primary">設定ごとに {formatCount(sampling.gamesPerSettingLevel)}G（±は95%）</dd></div>
                        <div class="flex gap-2"><dt class="text-text-muted">シード</dt><dd class="tabular-nums text-text-primary">{sampling.seed}</dd></div>
                      </>
                    )}
                  </Show>
                  <div class="flex gap-2"><dt class="text-text-muted">ID</dt><dd class="tabular-nums text-text-primary">{formulaIdText(formula().id)}</dd></div>
                </dl>
                <div class="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                  <Counts standing={listing().standing} mine={actions.mine(formula().id)} favorite={favorites.keeps(formula().id)} verifiable favoritesShown />
                </div>
                <Show when={failure()} keyed>
                  {(error) => <p role="alert" class="text-sm text-negative">{describeError(error)}</p>}
                </Show>
                <div class="flex flex-wrap gap-2">
                  <Button variant="amateur" onClick={() => actions.useFormula(formula(), bookNameOf(found.machine))}>
                    これを使う
                  </Button>
                  <ValueSheet
                    formula={formula()}
                    prior={priorOf(found)}
                    open={props.valueShown}
                    onOpen={() => moves.go(valuePlace())}
                    onClosed={() => moves.up(valuePlace())}
                    onUse={() => {
                      app.services.welcome.setWelcomed()
                      actions.useFormula(formula(), bookNameOf(found.machine))
                    }}
                  />
                </div>
                <div class="flex flex-wrap gap-2">
                  <Button
                    variant={actions.mine(formula().id).adopted ? "primary" : "secondary"}
                    aria-pressed={actions.mine(formula().id).adopted}
                    onClick={() => actions.toggle("formula", listing(), "adoption", setFailure)}
                  >
                    {actions.mine(formula().id).adopted ? "イチオシ中" : "イチオシにする"}
                  </Button>
                  <Button variant={actions.mine(formula().id).rejected ? "primary" : "secondary"} aria-pressed={actions.mine(formula().id).rejected} onClick={() => actions.toggle("formula", listing(), "rejection", setFailure)}>
                    {actions.mine(formula().id).rejected ? "非推奨中" : "非推奨にする"}
                  </Button>
                  <Show when={formula().hypothesis !== undefined}>
                    <Button
                      variant={favorites.keeps(formula().id) ? "primary" : "secondary"}
                      aria-pressed={favorites.keeps(formula().id)}
                      onClick={() => favorites.press({ type: "formula", id: formula().id }, setFailure)}
                    >
                      {favorites.keeps(formula().id) ? "お気に入り中" : "お気に入りにする"}
                    </Button>
                  </Show>
                </div>
                <p class="text-xs text-text-muted">イチオシは1機種につき1つ。人にすすめるならこれ、という{noun()}に付けてください。すすめられないものは非推奨に。どちらも共有され、順位に効きます。</p>
                <Show when={unsent().has(formula().id)}>
                  <p class="text-xs text-text-muted">{MARKS_UNSENT}</p>
                </Show>
                <div class="flex flex-wrap items-center gap-x-4 gap-y-2">
                  <Show
                    when={formula().hypothesis === undefined}
                    fallback={
                      <Button variant="nerdpro" onClick={() => moves.go({ kind: "pachislot-hypothesis-new", machineId: found.machine.id, from: formula().id })}>
                        これを元に仮説条件を作る
                      </Button>
                    }
                  >
                    <Button
                      variant="nerdpro"
                      onClick={() => {
                        start.updatePachislot({ machine: { type: "catalog", machineId: found.machine.id, name: bookNameOf(found.machine) }, remakeFrom: formula().id })
                        moves.go({ kind: "pachislot-formula-new", tab: remadeIn(formula()) })
                      }}
                    >
                      算出条件を作り直す
                    </Button>
                  </Show>
                  <NerdproLink class="text-sm" onClick={() => moves.go({ kind: "pachislot-formula-grounds", machineId: found.machine.id, formulaId: formula().id })}>
                    計算根拠を見る ›
                  </NerdproLink>
                </div>
              </div>
            )
          }}
        </Loaded>
      </div>
    </MainContent>
  )
}
