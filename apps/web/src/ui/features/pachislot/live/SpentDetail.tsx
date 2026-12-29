import type { JSX } from "solid-js"

import { DetailButton } from "../../../primitives/detail-button"
import { BanknoteIcon } from "../../../primitives/icons"
import { TextField } from "../../../primitives/text-field"

/** What was spent on a play and what it holds, as a reading's form has them typed: the cash and the medals drawn from savings so far, and the medals in hand, `heldCarried` where they are the last count carried over and not counted again. */
interface SpentTyped {
  readonly outlay: string
  readonly replay: string
  readonly held: string
  readonly heldCarried: boolean
}

const UNTYPED = "投資・貯メダル・持ちメダルを入力する"

/** What the button holds, said for whoever cannot see it marked. */
const saysOf = (typed: SpentTyped): string => {
  const said = [
    ...(typed.outlay.trim() === "" ? [] : [`投資 ${typed.outlay}円`]),
    ...(typed.replay.trim() === "" ? [] : [`貯メダル ${typed.replay}枚`]),
    ...(typed.held.trim() === "" ? [] : [`持ちメダル ${typed.held}枚`]),
  ]
  return said.length === 0 ? UNTYPED : said.join("、")
}

/**
 * The cash put in, the medals drawn from savings and the medals in hand
 * behind a reading's banknote: a play is followed by its games alone, and
 * what it cost may as well be said as it is recorded, so the counter has
 * the row to itself. The button is marked once any of them is said — a
 * hand carried over from the reading before is not — and unmarked the
 * play's value is told from its games.
 */
export function SpentDetail(props: {
  readonly typed: SpentTyped
  readonly errorOf: (field: "outlay" | "replay" | "held") => string | undefined
  readonly invalid: (field: "outlay" | "replay" | "held") => boolean
  readonly onTyped: (change: Partial<SpentTyped>) => void
  readonly onFocus: () => void
}): JSX.Element {
  const marked = (): boolean => props.typed.outlay.trim() !== "" || props.typed.replay.trim() !== "" || (props.typed.held.trim() !== "" && !props.typed.heldCarried)
  return (
    <DetailButton label="投資" face={<BanknoteIcon />} says={saysOf(props.typed)} marked={marked()} invalid={props.invalid("outlay") || props.invalid("replay") || props.invalid("held")} placement="top-end" fitted onOpen={props.onFocus}>
      <div class="grid grid-cols-[repeat(3,6.5rem)] items-start gap-1.5">
        <TextField label="投資" value={props.typed.outlay} onChange={(outlay) => props.onTyped({ outlay })} inputMode="numeric" suffix="円" error={props.errorOf("outlay")} invalid={props.invalid("outlay")} onFocus={props.onFocus} compact />
        <TextField label="貯メダル" value={props.typed.replay} onChange={(replay) => props.onTyped({ replay })} inputMode="numeric" suffix="枚" error={props.errorOf("replay")} invalid={props.invalid("replay")} onFocus={props.onFocus} compact />
        <TextField label="持ちメダル" value={props.typed.held} onChange={(held) => props.onTyped({ held, heldCarried: false })} inputMode="numeric" suffix="枚" error={props.errorOf("held")} invalid={props.invalid("held")} onFocus={props.onFocus} compact />
      </div>
    </DetailButton>
  )
}
