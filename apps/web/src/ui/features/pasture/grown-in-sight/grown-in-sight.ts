import { createEffect, createMemo, createSignal, on, onCleanup, type Accessor } from "solid-js"

import type { PastureGround } from "../../../../application/pasture"
import type { IsoDate } from "../../../../core/calendar/calendar"
import { unplayedGrowthMoment } from "../../../../core/pasture/pasture"
import { toast } from "../../../primitives/toast"
import { GREW_TODAY } from "./wording"

/** Waits for today to grow, and says so at that moment; no longer waited for once the pasture is closed or read again. */
const untilGrown = (today: IsoDate, grown: (day: IsoDate) => void): void => {
  const timer = setTimeout(() => grown(today), Math.max(0, unplayedGrowthMoment(today).getTime() - Date.now()))
  onCleanup(() => clearTimeout(timer))
}

/**
 * A small surprise for whoever is sitting the evening out over the
 * pasture: today, not played, growing while anything of the pasture is
 * open — its grid, its list or a day of it, on a phone the day before the
 * pasture's own pane — turns from 育ち中 to grass at its moment, and a
 * toast says so for as long as a toast is ever shown on its own. Nothing
 * is written or kept, and the pasture as read is what it shows otherwise.
 */
export const grownInSight = (loaded: Accessor<PastureGround | undefined>): Accessor<PastureGround | undefined> => {
  const [grown, setGrown] = createSignal<IsoDate | undefined>(undefined)
  const grew = (day: IsoDate): void => {
    setGrown(day)
    toast({ title: GREW_TODAY, stays: "read" })
  }
  createEffect(on(loaded, (found) => (found === undefined || found.ground.todayGrown ? undefined : untilGrown(found.ground.today, grew))))
  return createMemo(() => ((found) => (found !== undefined && grown() === found.ground.today ? { ...found, ground: { ...found.ground, todayGrown: true } } : found))(loaded()))
}
