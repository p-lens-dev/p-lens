import { Show, type JSX } from "solid-js"

import { shownNameOf } from "../../../core/catalog/catalog"
import { useApp } from "../../context"
import { CloseIcon } from "../../primitives/icons"
import { redRing } from "../../primitives/nudge"
import type { Moves } from "../../navigation/moves"
import type { Place } from "../../navigation/place"
import { ViewHeader } from "../shell/ViewHeader"

/** What choosing a tally's machine shows the machine search by: a step below the tally's form, on the same screen as it, so that the form is kept as it was typed. */
export interface MachineChoosing {
  /** Whether the machine search is shown, in place of the form. */
  readonly shown: () => boolean
  /** What is searched for, kept in the address. */
  readonly query: () => string
  readonly open: () => void
  readonly onQuery: (query: string) => void
  /** Back up to the form, a machine chosen or none. */
  readonly close: () => void
}

/** Choosing the machine of a tally by the search at `machines`, a step below its form. */
export const machineChoosingAt = (moves: Moves, machines: Place, shown: () => boolean, query: () => string): MachineChoosing => ({
  shown,
  query,
  open: () => moves.go(machines),
  onQuery: (typed) => moves.refine(machines, typed),
  close: () => moves.up(machines),
})

/** The header of a tally's screen: its form's title, or, while its machine is being chosen, 機種選択 below it. */
export function TallyHeader(props: { readonly place: Place; readonly machines: Place; readonly title: string; readonly choosing: MachineChoosing }): JSX.Element {
  return (
    <Show when={props.choosing.shown()} fallback={<ViewHeader place={props.place} title={props.title} />}>
      <ViewHeader place={props.machines} title="機種選択" trail={[{ label: props.title, onSelect: props.choosing.close }, { label: "機種選択" }]} />
    </Show>
  )
}

/**
 * A tally's machine, as a field that only opens the machine search: it
 * shows the machine named, as the halls call it, or what stands for none.
 * Where the tally may name none, a cross beside it lets the machine go.
 */
export function ChosenMachineField(props: {
  /** The machine as the tally names it: none, the empty text. */
  readonly machine: string
  readonly placeholder: string
  readonly invalid: boolean
  readonly choosing: MachineChoosing
  readonly onFocus?: (() => void) | undefined
  readonly onClear?: (() => void) | undefined
  /** Set at the end of the label's row: something small that goes with the machine, as a cabinet's number does. */
  readonly beside?: JSX.Element
}): JSX.Element {
  const app = useApp()
  return (
    <div class="flex flex-col gap-1.5">
      <div class="flex items-center justify-between gap-2">
        <span class="text-xs font-bold uppercase tracking-wide text-text-secondary" id="tally-machine-label">
          機種
        </span>
        {props.beside}
      </div>
      <div class="flex min-w-0 items-center gap-1">
        <button
          type="button"
          aria-labelledby="tally-machine-label"
          aria-invalid={props.invalid}
          onClick={() => props.choosing.open()}
          onFocus={() => props.onFocus?.()}
          classList={redRing(props.invalid)}
          class="flex h-10 min-w-0 flex-1 items-center justify-between gap-2 rounded-[3px] bg-surface-input px-3 text-left focus:outline-2 focus:outline-offset-0 focus:outline-focus-ring"
        >
          <Show when={props.machine === "" ? undefined : props.machine} keyed fallback={<span class="text-text-placeholder">{props.placeholder}</span>}>
            {(name) => <span class="truncate text-text-primary">{shownNameOf(app.machineNames(), name)}</span>}
          </Show>
          <span class="text-text-muted" aria-hidden="true">
            ›
          </span>
        </button>
        <Show when={props.onClear !== undefined && props.machine !== ""}>
          <button
            type="button"
            onClick={() => props.onClear?.()}
            class="flex h-10 w-5 shrink-0 items-center justify-center rounded-[3px] text-text-secondary hover:bg-surface-3 hover:text-text-primary focus-visible:outline-2 focus-visible:outline-focus-ring [&_svg]:size-4"
          >
            <CloseIcon label="機種を指定しないにする" />
          </button>
        </Show>
      </div>
    </div>
  )
}
