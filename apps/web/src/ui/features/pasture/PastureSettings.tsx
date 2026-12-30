import type { JSX } from "solid-js"
import { MainContent } from "solid-gathering-shell"

import { useApp } from "../../context"
import type { Place } from "../../navigation/place"
import { Button } from "../../primitives/button"
import { ViewHeader } from "../shell/ViewHeader"
import { pastureShown, showPasture } from "./shown"
import { DEVICE_ONLY, HIDE, PASTURE, SHOW, SHOWN_NOTE } from "./wording"
import { BeganChoice } from "./BeganChoice"

/**
 * The pasture's settings, on this device alone: whether it is among a
 * book's views — shown until a person hides it — and the day every pasture
 * begins on, which may be yet to come, or none, where each book's own
 * beginning stands.
 */
export function PastureSettings(props: { readonly place: Place }): JSX.Element {
  const app = useApp()
  const preferences = app.services.preferences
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
        <BeganChoice />
      </div>
    </MainContent>
  )
}
