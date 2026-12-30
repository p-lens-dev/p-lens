import { createSignal, type JSX } from "solid-js"

import { Button } from "../../../primitives/button"
import { createNudge } from "../../../primitives/nudge"
import { ChipPopover } from "../../../primitives/popover"
import { TextField } from "../../../primitives/text-field"
import { exchangeLessFeeTyped, USUAL_EXCHANGE_FEE } from "../../live/start-terms"

/**
 * The exchange fee calculator: the fee a broker takes off the exchange the
 * terms hold, and the exchange they come to, put into the terms by 上書き.
 * It opens on the usual fee, laid out and worded as a hand-typed tally's
 * rate allows for one.
 */
export function ExchangeFeeCalculator(props: { readonly exchange: string; readonly onEnter: (exchange: string) => void }): JSX.Element {
  return (
    <ChipPopover label="交換手数料を加算">
      {(close) => {
        const [fee, setFee] = createSignal(USUAL_EXCHANGE_FEE)
        const less = (): ReturnType<typeof exchangeLessFeeTyped> => exchangeLessFeeTyped({ exchange: props.exchange, fee: fee() }, "pachislot")
        const feeNudge = createNudge()
        const enter = (): void => {
          const found = less()
          if (found.ok) {
            props.onEnter(found.value)
            close()
            return
          }
          if (found.error.includes("fee")) feeNudge.nudge()
        }
        return (
          <div class="flex flex-col gap-2">
            <div class="flex justify-end">
              <div class="w-[5.25rem]">
                <TextField label="手数料" value={fee()} onChange={setFee} inputMode="decimal" suffix="%" invalid={feeNudge.red()} onFocus={feeNudge.settle} compact />
              </div>
            </div>
            <div class="flex items-center justify-end gap-2">
              <p class="text-sm tabular-nums text-text-primary">
                <span class="block text-xs text-text-secondary">手数料込み</span>
                {((found) => (found.ok ? found.value : "--"))(less())}
                枚
              </p>
              <Button size="small" onClick={enter}>
                上書き
              </Button>
            </div>
          </div>
        )
      }}
    </ChipPopover>
  )
}
