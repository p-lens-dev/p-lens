import { Show, type JSX } from "solid-js"

import { shownNameOf } from "../../../../core/catalog/catalog"
import { useApp } from "../../../context"
import { redRing } from "../../../primitives/nudge"
import type { PachislotMachineChoice } from "../../live/start-form"
import { RegisterMachineButton } from "./RegisterMachineButton"

/**
 * The machine, as a field that only opens the pachislot machine search: it
 * shows what was chosen there, and choosing again starts from it.
 * A machine not listed is registered with the plus beside it, by making
 * its first formula.
 */
export function MachineField(props: {
  readonly machine: PachislotMachineChoice
  readonly invalid: boolean
  readonly onOpen: () => void
  readonly onFocus: () => void
  /** Off to register a machine the catalog does not have. */
  readonly onRegister: () => void
}): JSX.Element {
  const app = useApp()
  return (
    <div class="flex min-w-0 items-end gap-1">
      <div class="flex min-w-0 flex-1 flex-col gap-1.5">
        <span class="text-xs font-bold uppercase tracking-wide text-text-secondary" id="pachislot-machine-field-label">
          機種
        </span>
        <button
          type="button"
          aria-labelledby="pachislot-machine-field-label"
          aria-invalid={props.invalid}
          onClick={() => props.onOpen()}
          onFocus={() => props.onFocus()}
          classList={redRing(props.invalid)}
          class="flex h-10 items-center justify-between gap-2 rounded-[3px] bg-surface-input px-3 text-left focus:outline-2 focus:outline-offset-0 focus:outline-focus-ring"
        >
          <Show when={props.machine.type === "catalog" ? props.machine.name : undefined} keyed fallback={<span class="text-text-placeholder">機種選択</span>}>
            {(name) => <span class="truncate text-text-primary">{shownNameOf(app.machineNames(), name)}</span>}
          </Show>
          <span class="text-text-muted" aria-hidden="true">
            ›
          </span>
        </button>
      </div>
      <RegisterMachineButton onRegister={props.onRegister} />
    </div>
  )
}
