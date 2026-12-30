import type { JSX } from "solid-js"

import { Select } from "../../primitives/select"
import { TextField } from "../../primitives/text-field"
import type { YenTallyEditing } from "./yen-tally-editing"
import { HOUR_CHOICES, hoursOfMinutes, MINUTE_CHOICES, minutesToldIn } from "./yen-tally-form"

/** The day a play is said to have been played, and how long it lasted, in hours and five minutes. */
export function DayAndHours(props: { readonly editing: YenTallyEditing }): JSX.Element {
  const editing = props.editing
  return (
    <div class="flex items-end gap-3">
      <div class="w-40">
        <TextField label="日付" type="date" value={editing.form().date} onChange={editing.set("date")} error={editing.problemOf("date")}
          invalid={editing.nudged("date")}
          onFocus={editing.nudge.settle} required />
      </div>
      <div class="flex items-end gap-1">
        <div class="w-[5.25rem]">
          <Select
            label="稼働時間"
            options={HOUR_CHOICES.map((hours) => ({ value: String(hours), label: `${hours}時間` }))}
            value={((minutes) => (minutes === undefined ? undefined : String(Math.floor(minutes / 60))))(minutesToldIn(editing.form()))}
            onChange={(hours) => editing.set("hours")(hoursOfMinutes(Number(hours) * 60 + ((minutesToldIn(editing.form()) ?? 0) % 60)))}
            placeholder="-時間"
            invalid={editing.lacked("hours")}
            onFocus={editing.weighNudge.settle}
          />
        </div>
        <div class="w-[4.5rem]">
          <Select
            label="稼働時間の分"
            labelHidden
            options={MINUTE_CHOICES.map((minutes) => ({ value: String(minutes), label: `${minutes}分` }))}
            value={((minutes) => (minutes === undefined ? undefined : String(minutes % 60)))(minutesToldIn(editing.form()))}
            onChange={(minutes) => editing.set("hours")(hoursOfMinutes(Math.floor((minutesToldIn(editing.form()) ?? 0) / 60) * 60 + Number(minutes)))}
            placeholder="-分"
            invalid={editing.lacked("hours")}
            onFocus={editing.weighNudge.settle}
          />
        </div>
      </div>
    </div>
  )
}
