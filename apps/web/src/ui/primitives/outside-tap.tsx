import { onCleanup, onMount, type JSX } from "solid-js"

/** Where an open bubble is drawn: a popover's, a select's list, a combobox's, a menu's. */
const BUBBLE = "[data-popper-positioner]"

/** Marks a layer of the page's own that stands above the screen, over or beside a bubble, as the toasts do: a press on it is never one outside a bubble. */
export const STANDS_ABOVE = "data-stands-above"

/** What a press is never outside a bubble on: a bubble, a layer standing above the rest — Kobalte's toasts, or one marked `STANDS_ABOVE` — or whatever has a bubble open, its own opener. */
const NEVER_OUTSIDE = `${BUBBLE}, [data-kb-top-layer], [${STANDS_ABOVE}], [aria-expanded="true"]`

/** Whether a press began outside every bubble open on screen, while one is. */
const pressedOutside = (target: EventTarget | null): boolean =>
  document.querySelector(BUBBLE) !== null && target instanceof Element && target.closest(NEVER_OUTSIDE) === null

/**
 * Puts every bubble away on a press outside it, and does nothing else with
 * that press, on every screen: put on the page once. Kobalte closes a
 * bubble on a finger's press only at its click, which reaches what the
 * finger was on first, so a tap meant to put a bubble away pressed a
 * button lying beside it — the +125 of a draw from savings, beside the
 * bonus list and over the 過出玉 bubble. Here the click of a press begun
 * outside every bubble is kept from what it landed on and handed to the
 * document alone, where the bubbles' own dismissal hears it.
 */
export function OutsideTap(): JSX.Element {
  const held: { swallowing: boolean } = { swallowing: false }
  const pressed = (event: PointerEvent): void => {
    held.swallowing = pressedOutside(event.target)
  }
  const letGo = (): void => {
    held.swallowing = false
  }
  const clicked = (event: MouseEvent): void => {
    if (!held.swallowing || event.detail === 0) return
    held.swallowing = false
    event.stopPropagation()
    event.preventDefault()
    document.dispatchEvent(new MouseEvent("click"))
  }
  onMount(() => {
    window.addEventListener("pointerdown", pressed, true)
    window.addEventListener("pointercancel", letGo, true)
    window.addEventListener("click", clicked, true)
  })
  onCleanup(() => {
    window.removeEventListener("pointerdown", pressed, true)
    window.removeEventListener("pointercancel", letGo, true)
    window.removeEventListener("click", clicked, true)
  })
  return undefined
}
