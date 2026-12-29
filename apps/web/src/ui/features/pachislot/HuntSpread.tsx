import { createResource, createSignal, For, onCleanup, Show, type Accessor, type JSX } from "solid-js"

import { huntBeside, type HuntBeside } from "../../../application/pachislot/weighing"
import type { Formula, FormulaId } from "../../../core/pachislot/formula"
import type { Beside } from "../../../core/pachislot/hanging"
import type { Weighing } from "../../../core/pachislot/weighing"
import type { PlayTerms } from "../../../core/parlor/terms"
import type { Checkpoint } from "../../../core/play-log/checkpoint"
import { seal } from "../../../mummer"
import { useApp } from "../../context"
import { Button } from "../../primitives/button"
import { Unfolding } from "../../primitives/unfolding"
import { theoreticalFigureText } from "../../wording/numbers"
import { ALIKE_FROM_HERE, signedMedalsText, weighedByText, WITHOUT_HYPOTHESIS } from "../../wording/pachislot/formula"
import { hypothesisTitle } from "./formulas/guesses"
import { placesOf } from "./hunt-spread"
import { useBeside, weighingsBeside } from "./use-beside"

/** What a play is weighed over, whichever formula weighs it. */
export interface Weighed {
  readonly weighing: Weighing
  readonly ordered: readonly Checkpoint[]
  readonly terms: PlayTerms | undefined
}

/** A play set beside the hypotheses of its machine: what each says playing on is worth, and whether they are listed one by one. */
export interface HuntSpreadState {
  readonly beside: Accessor<Beside | undefined>
  readonly told: Accessor<readonly HuntBeside[]>
  readonly listed: Accessor<boolean>
  readonly setListed: (listed: boolean) => void
}

/**
 * The hypotheses of a play's machine weighed over the play, beside the
 * formula it is weighed by. Asked only once the play's own figures are
 * there (`ready`), which nothing here holds up; the last answer stands
 * until the next, and what is asked anew stops what was being worked out.
 * Kept by the screen, not by the panel: that is drawn again with every
 * reading, and a list opened stays open.
 */
export const createHuntSpread = (weighed: Accessor<Weighed>, ready: Accessor<boolean>): HuntSpreadState => {
  const app = useApp()
  const beside = useBeside(() => weighed().weighing)
  const asking = { live: 0 }
  onCleanup(() => {
    asking.live += 1
  })
  const [told] = createResource(
    () => ((found) => (found === undefined || !ready() ? undefined : { ...weighed(), beside: found }))(beside()),
    (asked) => {
      asking.live += 1
      const mine = asking.live
      return huntBeside(app.services.pachislot, weighingsBeside(asked.weighing, asked.beside), asked.ordered, asked.terms, () => asking.live === mine)
    },
  )
  const [listed, setListed] = createSignal(false)
  return { beside, told: () => told.latest ?? [], listed, setListed }
}

/**
 * How far a play's worth goes by which hypothesis is right: each one's
 * figure as a point on one line, nothing at ¥0 marked where the line
 * crosses it, the one the figures above are worked out by standing out;
 * and, unfolded, each by name with its figure. Where all of them come to
 * the same it says so. Nothing where the machine
 * has no hypotheses.
 */
export function HuntSpread(props: {
  readonly state: HuntSpreadState
  /** The formula the play is weighed by. */
  readonly current: FormulaId
  /** Whether the play has terms to put its worth in yen; in medals where not. */
  readonly priced: boolean
  /** Take one of them for the play, where the screen lets it be chosen. */
  readonly onUse?: ((id: FormulaId) => void) | undefined
}): JSX.Element {
  const worthOf = (id: FormulaId): number | undefined => ((found) => (found === undefined ? undefined : props.priced ? found.hunt.yen : found.hunt.medals))(props.state.told().find((each) => each.id === id))
  const figure = (worth: number): string => (props.priced ? theoreticalFigureText(seal.play(worth)) : signedMedalsText(seal.play(worth)))
  const nameOf = (formula: Formula, base: Formula): string => (formula.id === base.id ? WITHOUT_HYPOTHESIS : hypothesisTitle(formula, base))
  return (
    <Show when={props.state.beside()} keyed>
      {(beside) => {
        const formulas = [beside.base, ...beside.hypotheses]
        const worths = () => formulas.flatMap((formula) => ((worth) => (worth === undefined ? [] : [{ formula, worth }]))(worthOf(formula.id)))
        const places = () => placesOf(worths().map((each) => each.worth))
        /** Whether every one of them says the same here, as at a seat with no zone ahead that any of them sets apart. */
        const alike = (): boolean => worths().length === formulas.length && new Set(worths().map((each) => figure(each.worth))).size === 1
        const current = (): Formula | undefined => formulas.find((formula) => formula.id === props.current)
        return (
          <div class="flex flex-col gap-2 rounded-lg border border-border px-3 py-2">
            <div class="flex items-center justify-between gap-2">
              <h4 class="text-xs font-bold text-text-muted">仮説条件による違い</h4>
              <Button variant="outline" size="small" aria-expanded={props.state.listed()} onClick={() => props.state.setListed(!props.state.listed())}>
                {props.state.listed() ? "閉じる" : "見くらべる"}
              </Button>
            </div>
            <div class="flex h-10 flex-col justify-between">
              <Show when={!alike()} fallback={<p class="my-auto text-sm text-text-primary">{ALIKE_FROM_HERE}</p>}>
                <Show when={places()} keyed>
                  {(line) => (
                    <>
                      <div class="relative mx-1.5 h-5">
                        <span class="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-surface-3" />
                        <Show when={line.zero > 0 && line.zero < 100}>
                          <span class="absolute top-0 h-5 w-px bg-text-muted" style={{ left: `${String(line.zero)}%` }} />
                        </Show>
                        <For each={worths()}>
                          {(each, at) => (
                            <span
                              class="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full"
                              classList={{ "z-10 size-3.5 bg-accent": each.formula.id === props.current, "size-2.5 bg-text-muted": each.formula.id !== props.current }}
                              style={{ left: `${String(line.points[at()] ?? 0)}%` }}
                            />
                          )}
                        </For>
                      </div>
                      <div class="flex justify-between text-xs tabular-nums text-text-secondary">
                        <span>{figure(line.from)}</span>
                        <span>{figure(line.to)}</span>
                      </div>
                    </>
                  )}
                </Show>
              </Show>
            </div>
            <Show when={current()} keyed>
              {(formula) => <p class="text-xs text-text-secondary">{weighedByText(formula.id === beside.base.id ? undefined : nameOf(formula, beside.base))}</p>}
            </Show>
            <Unfolding open={props.state.listed()} gap="-mt-2">
              <ul class="flex flex-col">
                <For each={formulas}>
                  {(formula) => (
                    <li class="flex min-h-11 items-center gap-2 border-t border-border py-1 text-sm">
                      <span class="min-w-0 flex-1 text-text-primary" classList={{ "font-bold": formula.id === props.current }}>
                        {nameOf(formula, beside.base)}
                      </span>
                      <span class="shrink-0 tabular-nums text-text-primary" classList={{ "font-bold": formula.id === props.current }}>
                        {((worth) => (worth === undefined ? "--" : figure(worth)))(worthOf(formula.id))}
                      </span>
                      <Show when={props.onUse} keyed>
                        {(use) => (
                          <Button variant="outline" size="small" class="shrink-0" onClick={() => use(formula.id)}>
                            使う
                          </Button>
                        )}
                      </Show>
                    </li>
                  )}
                </For>
              </ul>
            </Unfolding>
          </div>
        )
      }}
    </Show>
  )
}
