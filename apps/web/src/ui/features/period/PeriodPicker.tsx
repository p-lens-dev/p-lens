import { Show, type JSX } from "solid-js"

import { parseIsoDate, type IsoDate } from "../../../core/calendar/calendar"
import { Button } from "../../primitives/button"
import { MoreAfterIcon, MoreBeforeIcon } from "../../primitives/icons"
import type { Swiped } from "../../primitives/swipe"
import { TextField } from "../../primitives/text-field"
import { ToggleGroup, ToggleGroupItem } from "../../primitives/toggle-group"
import { EARLIER_PERIOD, LATER_PERIOD, widenedNote } from "../../wording/breakdown"
import { EVERY_DAY, queryOf, rangeOf, sameRange, shortcutsOn, widenedFor, type DateRange } from "./periods"

/** An arrow beside the fields, as tall as they are and narrow, so that it stands between them and what is next to them without spreading the row. */
function Arrow(props: { readonly way: Swiped; readonly onTurned: (way: Swiped) => void }): JSX.Element {
  return (
    <Button type="button" variant="ghost" size="icon" class="h-10 w-7 shrink-0" aria-label={props.way === "earlier" ? EARLIER_PERIOD : LATER_PERIOD} onClick={() => props.onTurned(props.way)}>
      {props.way === "earlier" ? <MoreBeforeIcon /> : <MoreAfterIcon />}
    </Button>
  )
}

const dayTyped = (text: string): IsoDate | undefined => ((read) => (read.ok ? read.value : undefined))(parseIsoDate(text))

/**
 * The period a view is asked about, chosen as two days: the first and the
 * last, each a date field, either left empty for no end on that side.
 * Before them the ranges offered by name — 本日, 今月, 今年 — which do
 * nothing but fill the two fields in; one is marked while the fields say
 * exactly its days, and pressed again it empties them, which is every day
 * there is. The period is the address's query and nothing is
 * kept here: the fields show what the address says, and a change is told
 * as the query it makes. A grouping by month or by year sums whole months
 * or years (`queryFor`), and a line says which days where they are more
 * than the days typed. Where the view can turn the period, an arrow stands
 * either side of the two fields. It is laid out by the row it is put in — the
 * names, the fields and then the line, which takes a row of its own under
 * everything beside them, put after it in the row or not — so whatever
 * stands in that row stays level with the fields.
 */
export function PeriodPicker(props: {
  readonly query: string
  /** The business day, which 本日 and the ranges around it are counted from. */
  readonly today: IsoDate
  /** A day typed into a field: the address is changed where it stands. */
  readonly onTyped: (query: string) => void
  /** A range pressed by name: a step of its own, which back undoes. */
  readonly onPressed: (query: string) => void
  /** How the tallies are grouped, where they are: by month or by year, the days summed are whole months or years, and are said where they are more than the days typed. */
  readonly by?: string | undefined
  /** Turns to the period beside this one; no arrows where there is none. */
  readonly onTurned?: ((way: Swiped) => void) | undefined
}): JSX.Element {
  const range = (): DateRange | undefined => rangeOf(props.query)
  const held = (): DateRange => range() ?? EVERY_DAY
  const pressed = (): string | null => ((now) => (now === undefined ? undefined : shortcutsOn(props.today).find((shortcut) => sameRange(shortcut.range, now))?.id))(range()) ?? null
  const note = (): string | undefined => ((wide) => (wide === undefined ? undefined : widenedNote(wide.span, wide.range.from, wide.range.to)))(props.by === undefined ? undefined : widenedFor(props.by, props.query))
  return (
    <>
      <ToggleGroup class="w-[8.5rem] flex-nowrap" value={pressed()} onChange={(id: string | null) => props.onPressed(queryOf(shortcutsOn(props.today).find((candidate) => candidate.id === id)?.range ?? EVERY_DAY))} aria-label="期間">
        {shortcutsOn(props.today).map((shortcut) => (
          <ToggleGroupItem class="flex-1 px-1.5" value={shortcut.id}>
            {shortcut.label}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      <div class="flex min-w-0 items-end gap-1">
        <Show when={props.onTurned} keyed>{(turned) => <Arrow way="earlier" onTurned={turned} />}</Show>
        <div class="flex min-w-0 items-end gap-3">
          <div class="w-[8.5rem] min-w-0">
            <TextField label="開始日" type="date" value={held().from ?? ""} onChange={(text) => props.onTyped(queryOf({ ...held(), from: dayTyped(text) }))} />
          </div>
          <div class="w-[8.5rem] min-w-0">
            <TextField label="終了日" type="date" value={held().to ?? ""} onChange={(text) => props.onTyped(queryOf({ ...held(), to: dayTyped(text) }))} />
          </div>
        </div>
        <Show when={props.onTurned} keyed>{(turned) => <Arrow way="later" onTurned={turned} />}</Show>
      </div>
      <Show when={note()} keyed>
        {(words) => <p class="order-last -mt-1.5 w-full text-xs text-text-muted">{words}</p>}
      </Show>
    </>
  )
}
