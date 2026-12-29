import { Show, type JSX } from "solid-js"

import type { FormulaListing, MyMarks } from "../../../../core/formula/standing"
import type { Formula } from "../../../../core/pachislot/formula"
import { Button } from "../../../primitives/button"
import { HeartIcon } from "../../../primitives/icons"
import { UNCHECKED } from "../../../wording/pachislot/formula"
import { Counts } from "./Counts"
import { guessesOf, hypothesisTitle } from "./guesses"

/**
 * One hypothesis as a line of the formula it hangs under: its name, which
 * opens it, and what it guesses otherwise — that alone where nobody named
 * it — with what people have done with it, which is what sets its place in
 * the list, set to the right so that one count stands under another, and the
 * way to play by it. Everything the two share is the
 * formula's to show, and said once.
 */
export function HypothesisRow(props: {
  readonly listing: FormulaListing<Formula>
  readonly base: Formula
  /** Whether the person's own books keep it as a favourite. */
  readonly favorite: boolean
  /** What this member has done with it, as their own books say. */
  readonly mine: MyMarks
  /** Whether people's favourites are counted beside their checks and adoptions, where there is room for them. */
  readonly favoritesShown: boolean
  readonly onOpen: () => void
  readonly onUse: () => void
}): JSX.Element {
  const formula = (): Formula => props.listing.formula
  const guesses = (): string => guessesOf(formula(), props.base).join("・")
  const title = (): string => hypothesisTitle(formula(), props.base)
  const under = (): string => [title() === guesses() ? "" : guesses(), formula().unchecked ? UNCHECKED : ""].filter((part) => part !== "").join("・")
  return (
    <li class="flex min-h-12 items-center gap-2 border-t border-border py-1">
      <button type="button" onClick={() => props.onOpen()} class="group flex min-h-10 min-w-0 flex-1 flex-col justify-center text-left">
        <span class="flex max-w-full items-center gap-1 text-sm font-semibold text-text-primary">
          <span class="truncate underline-offset-2 group-hover:underline">{title()}</span>
          <Show when={props.favorite}>
            <span role="img" aria-label="お気に入り" class="shrink-0 text-negative [&_svg]:size-4">
              <HeartIcon filled />
            </span>
          </Show>
        </span>
        <span class="flex w-full items-center gap-1 text-xs">
          <Show when={under() !== ""}>
            <span class="min-w-0 truncate tabular-nums text-text-muted">{under()}</span>
          </Show>
          <span class="ml-auto flex shrink-0 items-center gap-1 [&>span]:min-w-9">
            <Counts standing={props.listing.standing} mine={props.mine} favorite={props.favorite} verifiable favoritesShown={props.favoritesShown} />
          </span>
        </span>
      </button>
      <Button variant="outline" size="small" class="shrink-0" onClick={() => props.onUse()}>
        使う
      </Button>
    </li>
  )
}
