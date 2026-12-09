import { type JSX } from "solid-js"

import { cn } from "./cn"

/** How a chip looks: a small rounded button of a few words beside what it works on. */
export const CHIP = "inline-flex h-6 shrink-0 items-center rounded-full border border-border px-2.5 text-xs text-text-secondary hover:border-text-secondary hover:text-text-primary focus-visible:outline-2 focus-visible:outline-focus-ring"

/** A chip that is on or off, as what it opens under it is open or a choice it says is made: coloured while on, as a marked button is. */
export function ChipButton(props: { readonly label: string; readonly pressed: boolean; readonly onPress: () => void }): JSX.Element {
  return (
    <button type="button" aria-pressed={props.pressed} aria-expanded={props.pressed} onClick={() => props.onPress()} class={cn(CHIP, props.pressed && "border-accent bg-accent/30 text-text-primary hover:border-accent")}>
      {props.label}
    </button>
  )
}
