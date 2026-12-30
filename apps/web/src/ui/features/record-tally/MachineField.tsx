import type { JSX } from "solid-js"

import { InlineNumberInput } from "../../primitives/inline-number-input"
import type { YenTallyEditing } from "./yen-tally-editing"
import { ChosenMachineField, type MachineChoosing } from "./MachineChoosing"
import { seal } from "../../../mummer"
import { cabinetFieldMasked } from "../../wording/cabinet"
import { HALF_ON_A_WIDE_SCREEN } from "./half-width"

/** The cabinet's number, typed where it stands beside the machine's name: pressed, it takes the keyboard at once. */
function CabinetNumberInput(props: { readonly editing: YenTallyEditing }): JSX.Element {
  const editing = props.editing
  return (
    <div class="flex h-6 shrink-0 items-center gap-1 text-xs font-bold text-text-primary">
      <InlineNumberInput label="台番号" value={editing.form().cabinetNumber} onInput={editing.set("cabinetNumber")} masked={cabinetFieldMasked(seal.cabinet(editing.form().cabinetNumber))} />
      番台
    </div>
  )
}

/**
 * The machine a play was on, one of the catalog's of its game or none, with
 * its cabinet's number beside it: chosen on the machine search a step below
 * the form, which knows the game chosen.
 */
export function MachineField(props: { readonly editing: YenTallyEditing; readonly choosing: MachineChoosing }): JSX.Element {
  const editing = props.editing
  return (
    <div class={HALF_ON_A_WIDE_SCREEN}>
      <ChosenMachineField
        machine={editing.form().machine}
        placeholder="指定しない"
        invalid={editing.lacked("machine")}
        choosing={props.choosing}
        onFocus={() => {
          editing.nudge.settle()
          editing.weighNudge.settle()
        }}
        onClear={() => editing.set("machine")("")}
        beside={<CabinetNumberInput editing={editing} />}
      />
    </div>
  )
}
