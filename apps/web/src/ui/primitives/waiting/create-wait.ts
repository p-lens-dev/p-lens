import { createEffect, createSignal, on, onCleanup, type Accessor } from "solid-js"

import type { Pace } from "./pace"
import { waitAfter, type Wait, type WaitEvent } from "./wait"

/**
 * A wait as the screen should show it, followed from whether something is
 * still waited for, at the pace given: nothing for a wait too short to
 * notice, then a sign, taken down as the pace says once the answer is there.
 */
export const createWait = (waiting: Accessor<boolean>, pace: Pace): Accessor<Wait> => {
  const [wait, setWait] = createSignal<Wait>(waiting() ? { type: "quiet" } : { type: "over" })
  const timers: { quiet: ReturnType<typeof setTimeout> | undefined; shown: ReturnType<typeof setTimeout> | undefined } = { quiet: undefined, shown: undefined }
  const happened = (event: WaitEvent): void => {
    setWait((current) => waitAfter(current, event))
  }
  const holdSign = (): void => {
    if (pace.shownFor === 0) happened("shown-long-enough")
    else timers.shown = setTimeout(() => happened("shown-long-enough"), pace.shownFor)
  }
  const showSoon = (): void => {
    clearTimeout(timers.quiet)
    timers.quiet = setTimeout(() => {
      happened("quiet-over")
      holdSign()
    }, pace.quietFor)
  }
  createEffect(
    on(waiting, (still) => {
      if (!still) {
        clearTimeout(timers.quiet)
        happened("answered")
        return
      }
      happened("began")
      if (wait().type === "quiet") showSoon()
    }),
  )
  onCleanup(() => {
    clearTimeout(timers.quiet)
    clearTimeout(timers.shown)
  })
  return wait
}
