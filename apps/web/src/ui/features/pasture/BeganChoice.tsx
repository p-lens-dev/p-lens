import type { JSX } from "solid-js"

import { parseIsoDate } from "../../../core/calendar/calendar"
import { useApp } from "../../context"
import { Button } from "../../primitives/button"
import { TextField } from "../../primitives/text-field"
import { beginPasture, pastureBegan } from "./shown"
import { BEGAN_LABEL, BEGAN_NOTE, CLEAR_BEGAN, DEVICE_ONLY } from "./wording"

/** The day every pasture on this device begins on, which may be yet to come, or none, where each book's own beginning stands. */
export function BeganChoice(): JSX.Element {
  const app = useApp()
  const preferences = app.services.preferences
  const chooseBegan = (written: string): void => ((found) => (found.ok ? beginPasture(preferences, found.value) : undefined))(parseIsoDate(written))
  return (
    <section class="flex flex-col items-start gap-3">
      <div class="flex items-end gap-3">
        <div class="w-44">
          <TextField label={BEGAN_LABEL} type="date" value={pastureBegan(preferences) ?? ""} onChange={chooseBegan} />
        </div>
        <Button variant="outline" onClick={() => beginPasture(preferences, undefined)}>
          {CLEAR_BEGAN}
        </Button>
      </div>
      <p class="text-sm text-text-muted">{BEGAN_NOTE}</p>
      <p class="text-xs text-text-muted">{DEVICE_ONLY}</p>
    </section>
  )
}
