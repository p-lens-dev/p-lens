import { onCleanup } from "solid-js"

import { onShownAgain } from "./shown-again"

/** How long a socket is kept open after the page goes out of sight, in milliseconds: long enough for what waits in an outbox to go (PROTOCOL.md §11). */
const RESTED_AFTER = 3_000

/** Whether the page is out of sight: another app or tab before it, or the screen off. */
export const away = (): boolean => document.visibilityState === "hidden"

/** What is done as the page comes back in sight or online, as it goes, and once it has been gone a moment. */
export interface InSight {
  readonly back: () => void
  readonly gone: () => void
  readonly rested: () => void
}

/** Runs a component's lines by whether the page is in sight, for as long as the component is there, so that a phone's radio rests while it is not. `back` must be safe to run when nothing changed. */
export const whileInSight = ({ back, gone, rested }: InSight): void => {
  const timers: { resting: ReturnType<typeof setTimeout> | undefined } = { resting: undefined }
  const returned = (): void => {
    if (away()) return
    clearTimeout(timers.resting)
    back()
  }
  const hidden = (): void => {
    if (!away()) return
    clearTimeout(timers.resting)
    gone()
    timers.resting = setTimeout(rested, RESTED_AFTER)
  }
  const stopListening = onShownAgain(returned)
  document.addEventListener("visibilitychange", hidden)
  window.addEventListener("online", returned)
  onCleanup(() => {
    stopListening()
    document.removeEventListener("visibilitychange", hidden)
    window.removeEventListener("online", returned)
    clearTimeout(timers.resting)
  })
}
