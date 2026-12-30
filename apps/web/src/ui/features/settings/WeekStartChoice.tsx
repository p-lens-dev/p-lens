import { For, type JSX } from "solid-js"

import { ToggleGroup, ToggleGroupItem } from "../../primitives/toggle-group"
import { chooseWeekStart, WEEK_STARTS, weekStart, type WeekStart } from "../../theme/week-start"

const WEEK_START_NAMES: Readonly<Record<WeekStart, string>> = { sunday: "日曜", monday: "月曜" }

/** The day the calendars' weeks begin on, Sunday until changed. */
export function WeekStartChoice(): JSX.Element {
  return (
    <section class="flex flex-col gap-2">
      <h2 class="text-xs font-bold uppercase tracking-wide text-text-muted">週の開始曜日</h2>
      <ToggleGroup
        value={weekStart()}
        onChange={(value: string | null) => {
          const chosen = WEEK_STARTS.find((start) => start === value)
          if (chosen !== undefined) chooseWeekStart(chosen)
        }}
        aria-label="週の開始曜日"
      >
        <For each={WEEK_STARTS}>{(start) => <ToggleGroupItem value={start}>{WEEK_START_NAMES[start]}</ToggleGroupItem>}</For>
      </ToggleGroup>
      <p class="text-xs text-text-muted">カレンダーの並びに反映されます。</p>
    </section>
  )
}
