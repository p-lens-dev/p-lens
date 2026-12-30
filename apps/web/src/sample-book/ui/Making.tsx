import { Index, Show, type JSX } from "solid-js"

import { decimal } from "../../core/decimal/decimal"
import { seal } from "../../mummer"
import { actualLook, theoreticalLook } from "../../ui/theme/emphasis"
import { formatSignedYen, toneOf } from "../../ui/wording/numbers"
import type { DaysMade } from "../port/sample-maker"
import { DayLine } from "./DayLine"
import { makingText, moreMachinesText, ofDaysText, RESULT_LABEL, THEORETICAL_LABEL } from "./making-wording"

const LOOKS = { actual: actualLook, theoretical: theoreticalLook } as const

const yenOf = (value: number): ReturnType<typeof decimal> => decimal(BigInt(Math.round(value)), 0)

/** What days came to or were worth, in yen, under its name. */
export function SignedYen(props: { readonly label: string; readonly value: number; readonly kind: keyof typeof LOOKS }): JSX.Element {
  return (
    <div class="flex items-baseline justify-between gap-3">
      <dt class="text-xs text-text-muted">{props.label}</dt>
      <dd class={`text-lg font-semibold tabular-nums ${LOOKS[props.kind](toneOf(seal.tally(yenOf(props.value))))}`}>{formatSignedYen(seal.tally(yenOf(props.value)))}</dd>
    </div>
  )
}

/** Lines a day's machines are shown in as it goes by, which the space below the bar holds: more machines than that and the last line counts the rest, so the dialog never grows or shrinks from one day to the next. */
const MACHINE_LINES = 5

/** A day's machines as they are shown going by: every one where they fit, else all but a line's worth and how many more there were. */
const shownMachinesOf = (machines: readonly string[]): { readonly named: readonly string[]; readonly more: number } =>
  machines.length <= MACHINE_LINES ? { named: machines, more: 0 } : { named: machines.slice(0, MACHINE_LINES - 1), more: machines.length - (MACHINE_LINES - 1) }

/** A day being made: its number racing up against them all, the day, where it was played and at which machines, and what the book has come to so far. */
export function Making(props: { readonly made: DaysMade }): JSX.Element {
  return (
    <div class="flex flex-col gap-3">
      <p class="flex items-baseline gap-2">
        <span class="text-4xl font-bold tabular-nums text-text-primary">{props.made.done}</span>
        <span class="text-sm text-text-secondary">{makingText}</span>
        <span class="ml-auto text-xs tabular-nums text-text-muted">{ofDaysText(props.made.of)}</span>
      </p>
      <div class="h-2 w-full overflow-hidden rounded-full bg-surface-3" aria-hidden="true">
        <div
          class="h-full rounded-full bg-accent"
          style={{
            width: `${String((props.made.done / Math.max(1, props.made.of)) * 100)}%`,
          }}
        />
      </div>
      <div class="flex min-h-[8.5rem] flex-col gap-1">
        <Show when={props.made.day} keyed>
          {(day) => {
            const shown = shownMachinesOf(day.machines)
            return (
              <>
                <DayLine day={day} />
                <ul class="flex flex-col gap-0.5 text-sm text-text-primary">
                  <Index each={shown.named}>{(machine) => <li class="truncate">{machine()}</li>}</Index>
                  <Show when={shown.more > 0}>
                    <li class="text-text-muted">{moreMachinesText(shown.more)}</li>
                  </Show>
                </ul>
              </>
            )
          }}
        </Show>
      </div>
      <dl class="flex flex-col gap-1 border-t border-border pt-2">
        <SignedYen kind="actual" label={RESULT_LABEL} value={props.made.tallied.result} />
        <SignedYen kind="theoretical" label={THEORETICAL_LABEL} value={props.made.tallied.theoreticalValue} />
      </dl>
    </div>
  )
}
