import type { JSX } from "solid-js"

import { DetailButton } from "../../primitives/detail-button"
import { AtIcon } from "../../primitives/icons"
import { TextField } from "../../primitives/text-field"

/**
 * The games from the last AT to the last bonus that started the data
 * counter again short of it, behind a small [AT] button beside the
 * counter, for a machine where a bonus that misses the AT does: added up
 * from the counter's history, where few seats need it. Left empty, no such
 * bonus came since the AT and the counter is the games since it. The
 * button is marked while a count is typed, so that it is seen to be in
 * effect, and red where the count cannot be taken.
 */
export function AtToBonusButton(props: {
  readonly value: string
  readonly error: string | undefined
  readonly invalid: boolean
  readonly placement: "top-end" | "bottom-end"
  readonly onChange: (value: string) => void
  readonly onFocus?: () => void
}): JSX.Element {
  const typed = (): boolean => props.value.trim() !== ""
  return (
    <DetailButton
      says={typed() ? `ATから前回ボーナスまで（${props.value}G）` : "ATから前回ボーナスまで"}
      face={<AtIcon />}
      marked={typed()}
      invalid={props.invalid}
      placement={props.placement}
      fitted
      {...(props.onFocus === undefined ? {} : { onOpen: props.onFocus })}
    >
      <div class="w-44">
        <TextField
          label="ATから前回ボーナスまで"
          value={props.value}
          onChange={props.onChange}
          inputMode="numeric"
          suffix="G"
          placeholder="0"
          error={props.error}
          invalid={props.invalid}
          {...(props.onFocus === undefined ? {} : { onFocus: props.onFocus })}
          compact
        />
      </div>
    </DetailButton>
  )
}
