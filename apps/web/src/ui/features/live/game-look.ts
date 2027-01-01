import type { JSX } from "solid-js"

/** What the form a play followed live is recorded with is worded and drawn with by its game: each game says its own, beside its own screen. */
export interface GameLook {
  /** The game, after the rental rate it was played at. */
  readonly game: string
  /** What its counter stood at as the play finished. */
  readonly counter: string
  /** The tokens drawn from savings. */
  readonly savingsDrawn: string
  /** The tokens the play was begun with, brought from the play before. */
  readonly carriedIn: string
  /** The tokens handed between players. */
  readonly handed: string
  /** The tokens in hand as the play finished, which are what it leaves. */
  readonly left: string
  /** What the button that counts those left by the box wears. */
  readonly boxIcon: () => JSX.Element
}
