import { createSignal } from "solid-js"
import { useArrangement } from "solid-gathering-shell"

import type { IsoDate } from "../../../core/calendar/calendar"
import { createPageTurn, type PageTurn } from "../../primitives/page-turn"
import { toast } from "../../primitives/toast"
import type { Swiped } from "../../primitives/swipe"
import { NO_PERIOD_TO_TURN } from "../../wording/breakdown"
import { besideRange, queryOf, rangeOf, sameRange, shortcutsOn, type DateRange, type TurnedBy } from "./periods"

/** A period turned by a finger or, where there is room for them, by the arrows of its picker, and told how it was last asked for: what its picker is given. */
export interface PeriodTurn extends PageTurn {
  readonly onTyped: (query: string) => void
  readonly onPressed: (query: string) => void
  /** Turns the period as its arrows are pressed; none at a phone's width, where a finger does. */
  readonly onTurned: () => ((way: Swiped) => void) | undefined
}

/**
 * What a period says, turned to the one beside it: by a finger drawn across
 * it at a phone's width, and by arrows beside its days at any wider. A month or a year pressed by name, or come
 * to from elsewhere, is turned by the calendar; days typed are turned by as
 * many days, even where they happen to be a whole month, unless they are
 * the very days a name is lit for. One with an end left open stays as
 * it is, and an arrow pressed says what it wants.
 */
export const createPeriodTurn = (props: { readonly query: () => string; readonly today: () => IsoDate; readonly onChanged: (query: string) => void; readonly loading: () => boolean }): PeriodTurn => {
  const [typed, setTyped] = createSignal<string>()
  const turnedBy = (range: DateRange): TurnedBy => (typed() === props.query() && !shortcutsOn(props.today()).some((shortcut) => sameRange(shortcut.range, range)) ? "days" : "calendar")
  const onTyped = (query: string): void => {
    setTyped(query)
    props.onChanged(query)
  }
  const onPressed = (query: string): void => {
    setTyped(undefined)
    props.onChanged(query)
  }
  const turned = (way: Swiped): boolean => {
    const range = rangeOf(props.query())
    if (range === undefined) return false
    const by = turnedBy(range)
    const beside = besideRange(range, way, by)
    if (beside === undefined) return false
    const changed = by === "days" ? onTyped : onPressed
    changed(queryOf(beside))
    return true
  }
  const arrangement = useArrangement()
  const pressedOn = (way: Swiped): void => {
    if (!turned(way)) toast({ title: NO_PERIOD_TO_TURN })
  }
  return { ...createPageTurn({ turned, loading: props.loading }), onTyped, onPressed, onTurned: () => (arrangement() === "narrow" ? undefined : pressedOn) }
}
