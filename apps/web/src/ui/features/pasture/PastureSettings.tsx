import type { JSX } from "solid-js"
import { MainContent } from "solid-gathering-shell"

import { parseIsoDate } from "../../../core/calendar/calendar"
import { useApp } from "../../context"
import type { Place } from "../../navigation/place"
import { Button } from "../../primitives/button"
import { TextField } from "../../primitives/text-field"
import { ViewHeader } from "../shell/ViewHeader"
import { beginPasture, pastureBegan, pastureShown, showPasture } from "./shown"
import { BEGAN_LABEL, BEGAN_NOTE, CLEAR_BEGAN, DEVICE_ONLY, HIDE, PASTURE, SHOW, SHOWN_NOTE } from "./wording"

/**
 * The pasture's settings, on this device alone: whether it is among a
 * book's views — shown until a person hides it — and the day every pasture
 * begins on, which may be yet to come, or none, where each book's own
 * beginning stands.
 */
export function PastureSettings(props: { readonly place: Place }): JSX.Element {
  const app = useApp()
  const preferences = app.services.preferences
  const chooseBegan = (written: string): void => ((found) => (found.ok ? beginPasture(preferences, found.value) : undefined))(parseIsoDate(written))
  return (
    <MainContent header={<ViewHeader place={props.place} title={PASTURE} />}>
      <div class="flex max-w-5xl flex-col gap-6 p-4">
        <section class="flex flex-col items-start gap-3">
          <p class="text-sm text-text-muted">{SHOWN_NOTE}</p>
          <Button variant="outline" onClick={() => showPasture(preferences, !pastureShown(preferences))}>
            {pastureShown(preferences) ? HIDE : SHOW}
          </Button>
          <p class="text-xs text-text-muted">{DEVICE_ONLY}</p>
        </section>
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
      </div>
    </MainContent>
  )
}
