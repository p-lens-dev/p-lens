import type { JSX } from "solid-js"

import { seal } from "../../mummer"
import { formatDay } from "../../ui/wording/dates"
import { parlorNameText } from "../../ui/wording/parlor"
import type { DaySeen } from "../port/sample-maker"

/** Which day is going by, and where it was played. */
export function DayLine(props: { readonly day: DaySeen }): JSX.Element {
  return (
    <p class="text-xs text-text-muted">
      {formatDay(props.day.date)}・{parlorNameText(seal.parlor(props.day.parlor))}
    </p>
  )
}
