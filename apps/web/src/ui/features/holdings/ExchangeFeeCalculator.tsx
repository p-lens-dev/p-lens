import { createSignal, untrack, type JSX } from "solid-js"

import type { PlayGameKind } from "../../../core/play/play"
import { Button } from "../../primitives/button"
import { createNudge } from "../../primitives/nudge"
import { ChipPopover } from "../../primitives/popover"
import { TextField } from "../../primitives/text-field"
import { exchangeLessFeeTyped, USUAL_EXCHANGE_FEE, type FeeForm } from "../live/start-terms"

/**
 * The exchange fee calculator beside a pool's exchange: the exchange a
 * board states and the fee its broker takes, and the exchange they come
 * to, put into the form on its button. It opens on the exchange the form
 * holds and the usual fee, and counts in the tokens of the game the pool
 * keeps.
 */
export function ExchangeFeeCalculator(props: { readonly game: PlayGameKind; readonly unit: string; readonly exchange: string; readonly onEnter: (exchange: string) => void }): JSX.Element {
  return (
    <ChipPopover label="交換手数料を加味">
      {(close) => {
        const [form, setForm] = createSignal<FeeForm>({ exchange: untrack(() => props.exchange), fee: USUAL_EXCHANGE_FEE })
        const less = (): ReturnType<typeof exchangeLessFeeTyped> => exchangeLessFeeTyped(form(), props.game)
        const [exchangeNudge, feeNudge] = [createNudge(), createNudge()]
        const enter = (): void => {
          const found = less()
          if (found.ok) {
            props.onEnter(found.value)
            close()
            return
          }
          if (found.error.includes("exchange")) exchangeNudge.nudge()
          if (found.error.includes("fee")) feeNudge.nudge()
        }
        return (
          <div class="flex flex-col gap-3">
            <div class="grid grid-cols-[5.25rem_5.25rem] justify-end gap-x-1.5">
              <TextField label="交換(100円)" value={form().exchange} onChange={(exchange) => setForm({ ...form(), exchange })} inputMode="decimal" suffix={props.unit} invalid={exchangeNudge.red()} onFocus={exchangeNudge.settle} compact />
              <TextField label="手数料" value={form().fee} onChange={(fee) => setForm({ ...form(), fee })} inputMode="decimal" suffix="%" invalid={feeNudge.red()} onFocus={feeNudge.settle} compact />
            </div>
            <div class="flex items-center gap-2">
              <p class="flex-1 whitespace-nowrap tabular-nums text-text-primary">
                手数料込み <span class="inline-block min-w-[9ch] text-right">{((found) => (found.ok ? found.value : "--"))(less())}</span>
                {props.unit}
              </p>
              <Button size="small" onClick={enter}>
                上書き入力
              </Button>
            </div>
          </div>
        )
      }}
    </ChipPopover>
  )
}
