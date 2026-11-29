import { createSignal, type Accessor } from "solid-js"

import { pressesOf, withPress, type PressAmounts } from "../../../core/live-play/presses"
import { useApp } from "../../context"

/**
 * What a press of a live play's buttons adds at its corner, and a way to
 * set it: kept on the device for good under what the corner is called
 * (`4円パチ`), so every play at a corner of that rate, any day and at any
 * parlor, starts from it. A play is no book's until it is recorded, and
 * neither is this.
 */
export const useCornerPresses = (corner: Accessor<string>): { readonly presses: Accessor<PressAmounts>; readonly set: (changed: PressAmounts) => void } => {
  const { preferences } = useApp().services
  const [written, setWritten] = createSignal(preferences.presses())
  const presses = (): PressAmounts => pressesOf(written())[corner()] ?? {}
  return {
    presses,
    set: (changed) => {
      preferences.setPresses(withPress(preferences.presses(), corner(), { ...presses(), ...changed }))
      setWritten(preferences.presses())
    },
  }
}
