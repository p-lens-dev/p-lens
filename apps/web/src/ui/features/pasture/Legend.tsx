import { For, Show, type JSX } from "solid-js"

import { daysSaidOf, GROWTHS, type Pasture } from "../../../core/pasture/pasture"
import { daysText, legendWord } from "./wording"
import { GROWTH_CLASS } from "./growth-class"

/** What each growth looks like and how many days of the days shown grew it — but for days played, which are not counted, so that the pasture is never a tally of them, and today still growing, which is always said, so that its colour is known before it is seen; bare ground only where there is any. */
export function Legend(props: { readonly counts: Pasture["counts"]; readonly beganChosen: boolean }): JSX.Element {
  return (
    <ul class="flex flex-wrap gap-x-4 gap-y-1 text-xs text-text-secondary">
      <For each={GROWTHS.filter((growth) => growth !== "bare" || props.counts.bare > 0)}>
        {(growth) => (
          <li class="flex items-center gap-1.5">
            <span class={`size-3 rounded-[2px] ${GROWTH_CLASS[growth]}`} />
            {legendWord(growth, props.beganChosen)}
            <Show when={growth !== "played" && growth !== "growing"}>
              <span class="tabular-nums text-text-muted">{daysText(daysSaidOf(growth, props.counts))}</span>
            </Show>
          </li>
        )}
      </For>
    </ul>
  )
}
