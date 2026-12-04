import { onCleanup, onMount, type JSX } from "solid-js"

/** How far before a list's end comes into sight it counts as near, so a scroll seldom reaches the end before what follows it is there. */
const AHEAD = "600px"

/**
 * The place after a list's last row, telling whether it is near the
 * screen: as it comes near, as it goes, and that it is gone once it is.
 * A pane hidden by the shell holds it out of sight.
 */
export function NearEnd(props: { readonly onNear: (near: boolean) => void }): JSX.Element {
  const held: { sentinel: HTMLDivElement | undefined } = { sentinel: undefined }
  onMount(() => {
    const sentinel = held.sentinel
    if (sentinel === undefined) return
    const watcher = new IntersectionObserver((seen) => props.onNear(seen.at(-1)?.isIntersecting === true), { rootMargin: AHEAD })
    watcher.observe(sentinel)
    onCleanup(() => {
      watcher.disconnect()
      props.onNear(false)
    })
  })
  return <div ref={(element) => (held.sentinel = element)} aria-hidden="true" />
}
