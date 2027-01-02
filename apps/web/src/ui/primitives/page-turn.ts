import { createEffect, createMemo, createSignal, onCleanup, type Accessor } from "solid-js"
import { useArrangement } from "solid-gathering-shell"

import { createSwipe, type Swipe, type Swiped } from "./swipe"

/** How long a page stands empty at the least after a swipe turns it, in milliseconds: long enough to see that it turned, with nothing sliding. */
const BLANK_FOR = 200

/** Where a page is in being turned: lying open, just turned, or turned long enough ago to be seen and waiting on what it will say. */
type Turning = "open" | "turned" | "awaited"

/** A page turned by a finger drawn across it, and whether it stands empty as it turns. */
export interface PageTurn {
  readonly swipe: Swipe
  readonly blank: Accessor<boolean>
}

/**
 * A page that a finger drawn across turns, at a phone's width alone:
 * `turned` goes the way the finger went, and says whether there was anywhere
 * to go. It stands empty until what it will say is read (`loading`), and for
 * a moment however soon that is, so that what the page before said is never
 * seen again under the new one's name.
 */
export const createPageTurn = (props: { readonly turned: (way: Swiped) => boolean; readonly loading: () => boolean }): PageTurn => {
  const arrangement = useArrangement()
  const [turning, setTurning] = createSignal<Turning>("open")
  const blanking: { timer: ReturnType<typeof setTimeout> | undefined } = { timer: undefined }
  onCleanup(() => clearTimeout(blanking.timer))
  createEffect(() => {
    if (turning() === "awaited" && !props.loading()) setTurning("open")
  })
  const swipe = createSwipe((way) => {
    if (arrangement() !== "narrow" || !props.turned(way)) return
    clearTimeout(blanking.timer)
    setTurning("turned")
    blanking.timer = setTimeout(() => setTurning("awaited"), BLANK_FOR)
  })
  return { swipe, blank: createMemo(() => turning() !== "open") }
}
