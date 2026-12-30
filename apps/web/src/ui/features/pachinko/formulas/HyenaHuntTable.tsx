import type { PlayDto } from "@p-lens/contracts/pachinko"
import { createMemo, createSignal, type JSX } from "solid-js"

import type { Figures } from "../../../../core/pachinko/figures"
import type { Basis } from "../../../../core/pachinko/formula"
import { assumedHuntPerformance } from "../../../../core/pachinko/hyena-hunt"
import { tokensRentedFor, tokenValueOf } from "../../../../core/parlor/terms"
import { tidyTyped } from "../../../../core/text/tidy"
import { createNudge } from "../../../primitives/nudge"
import { TextField } from "../../../primitives/text-field"
import { useStartPachinkoTerms } from "../../live/start-form"
import { HyenaHuntRows } from "./HyenaHuntRows"

/** The corner a table is first reckoned at where the start form says nothing: 250 balls to ¥1,000, exchanging at 28 to ¥100, as the 期待値算出 sheet's. */
const USUAL_CORNER = { rentedPerThousand: 250, ballValue: 100 / 28 } as const

const positiveOf = (text: string): number | undefined => {
  const value = Number(tidyTyped(text))
  return tidyTyped(text) !== "" && Number.isFinite(value) && value > 0 ? value : undefined
}

/**
 * 遊タイム狙い at every count, for a machine with a 遊タイム: what sitting down at
 * each comes to on average, solved exactly, so where hyena hunting starts to pay
 * shows at a glance. It is reckoned from the first, on the start form's
 * corner or the usual one, at a spin rate a little under the own-ball
 * border while none is typed; what does not read is marked where its
 * sampling is pressed. `brought` is a place asking for the table.
 */
export function HyenaHuntTable(props: { readonly basis: Basis; readonly figures: Figures; readonly reliefDrive: number; readonly brought: boolean }): JSX.Element {
  const startTerms = useStartPachinkoTerms()
  const [rate, setRate] = createSignal("")
  const [value, setValue] = createSignal("")
  const unready = createNudge()
  const startBallValue = (): number => ((terms) => (terms === undefined ? USUAL_CORNER.ballValue : tokenValueOf(terms)))(startTerms())
  const assumedRate = createMemo((): number => ((terms) => assumedHuntPerformance(props.figures, terms === undefined ? USUAL_CORNER.rentedPerThousand : tokensRentedFor(terms, 1000)))(startTerms()))
  const typedOr = (text: string, assumed: number): number | undefined => (tidyTyped(text) === "" ? assumed : positiveOf(text))
  const exchange = (): number | undefined => typedOr(value(), startBallValue())
  const play = createMemo((): PlayDto | undefined => {
    const spins = typedOr(rate(), assumedRate())
    const ballValue = exchange()
    return spins === undefined || ballValue === undefined ? undefined : { spinPerformance: spins, ballValue }
  })
  return (
    <HyenaHuntRows
      basis={props.basis}
      reliefDrive={props.reliefDrive}
      play={play()}
      brought={props.brought}
      onUnready={unready.nudge}
      fields={
        <div class="grid max-w-sm grid-cols-2 gap-3">
          <TextField label="回転率" value={rate()} onChange={setRate} inputMode="decimal" suffix="回/千円" placeholder={assumedRate().toFixed(1)} invalid={unready.red() && typedOr(rate(), assumedRate()) === undefined} onFocus={unready.settle} />
          <TextField
            label="交換率"
            value={value()}
            onChange={setValue}
            inputMode="decimal"
            suffix="円/玉"
            placeholder={String(Number(startBallValue().toFixed(2)))}
            invalid={unready.red() && exchange() === undefined}
            onFocus={unready.settle}
          />
        </div>
      }
    />
  )
}
