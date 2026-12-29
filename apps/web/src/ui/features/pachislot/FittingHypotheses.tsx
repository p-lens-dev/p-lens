import { createResource, For, onCleanup, Show, type JSX } from "solid-js"

import { evidenceBeside, type EvidenceBeside } from "../../../application/pachislot/weighing"
import type { Formula } from "../../../core/pachislot/formula"
import { fitsOf, stretchOf, tellsNothing } from "../../../core/pachislot/fitting"
import { pathOf } from "../../../core/pachislot/path"
import type { Weighing } from "../../../core/pachislot/weighing"
import type { Checkpoint } from "../../../core/play-log/checkpoint"
import { useApp } from "../../context"
import { COULD_NOT_HAVE_GONE_SO, fittingText, NO_HYPOTHESIS, TELLS_NOTHING } from "../../wording/pachislot/formula"
import { hypothesisTitle } from "./formulas/guesses"
import { useBeside, weighingsBeside } from "./use-beside"

/** One formula the play was set against, and how near the best it came. */
interface Fit {
  readonly formula: Formula
  readonly fit: number
}

/**
 * How well each hypothesis of the machine fits the play about to be
 * recorded, the likeliest first, a bar each: only read, with nothing to
 * press, and nothing of it is kept or sent. A play that won nothing is
 * weighed as one that did. Nothing where the machine has no hypotheses, or
 * no game of it was played.
 */
export function FittingHypotheses(props: { readonly weighing: Weighing; readonly ordered: readonly Checkpoint[] }): JSX.Element {
  const app = useApp()
  const beside = useBeside(() => props.weighing)
  const asking = { live: 0 }
  onCleanup(() => {
    asking.live += 1
  })
  const [told] = createResource(
    () => ((found) => (found === undefined ? undefined : { beside: found, weighing: props.weighing, ordered: props.ordered }))(beside()),
    (asked): Promise<readonly EvidenceBeside[]> => {
      asking.live += 1
      const mine = asking.live
      return evidenceBeside(app.services.pachislot, weighingsBeside(asked.weighing, asked.beside), asked.ordered, () => asking.live === mine)
    },
  )
  const fits = (): readonly Fit[] => {
    const found = beside()
    const evidences = told.latest ?? []
    if (found === undefined) return []
    const shares = fitsOf(evidences.map((each) => each.logEvidence))
    return [found.base, ...found.hypotheses].flatMap((formula) => ((at) => (at === -1 ? [] : [{ formula, fit: shares[at] ?? 0 }]))(evidences.findIndex((each) => each.id === formula.id))).toSorted((left, right) => right.fit - left.fit)
  }
  const nameOf = (formula: Formula): string => ((base) => (base === undefined || formula.id === base.id ? NO_HYPOTHESIS : hypothesisTitle(formula, base)))(beside()?.base)
  return (
    <Show when={fits().length > 1}>
      <section class="flex flex-col gap-2 rounded-lg border border-border px-3 py-2 @roomy:max-w-xl">
        <h3 class="text-xs font-bold text-text-secondary">この稼働に合う仮説条件</h3>
        <Show when={!tellsNothing(fits().map((each) => each.fit))} fallback={<p class="text-sm text-text-primary">{TELLS_NOTHING}</p>}>
          <ol class="flex flex-col gap-1.5">
            <For each={fits()}>
              {(each) => (
                <li class="grid grid-cols-[minmax(0,3fr)_minmax(0,2fr)] items-center gap-2 text-sm">
                  <span class="text-text-primary">{nameOf(each.formula)}</span>
                  <Show when={each.fit > 0} fallback={<span class="text-xs text-text-muted">{COULD_NOT_HAVE_GONE_SO}</span>}>
                    <span class="h-3 overflow-hidden rounded-sm bg-surface-3">
                      <span class="block h-full rounded-sm bg-accent" style={{ width: `${String(each.fit * 100)}%` }} />
                    </span>
                  </Show>
                </li>
              )}
            </For>
          </ol>
        </Show>
        <p class="text-xs text-text-secondary">{fittingText(stretchOf(pathOf(props.ordered)))}</p>
      </section>
    </Show>
  )
}
