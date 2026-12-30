import { createMemo, createSignal, type JSX } from "solid-js"

import type { Figures } from "../../../../core/pachinko/figures"
import { sheetBordersOf, sheetValueOf, type SheetBorders, type SheetValue } from "../../../../core/pachinko/theoretical-value"
import { statedExchangeOf, tokensRentedFor } from "../../../../core/parlor/terms"
import { tidyTyped } from "../../../../core/text/tidy"
import { Button } from "../../../primitives/button"
import { PanelDialog } from "../../../primitives/dialog"
import { TextField } from "../../../primitives/text-field"
import { useStartPachinkoTerms, useStartForm } from "../../live/start-form"
import { cornerOf, positiveOf, shareOf, shownPerformanceOf, USUAL_PLAY } from "./sheet-typed"
import { ValueFigures } from "./ValueFigures"

/** The balls ¥1,000 rents and ¥100 takes where the start form says nothing: a 4-yen corner exchanging at 28. */
const USUAL_CORNER = { rentedPerThousand: "250", exchangedPerHundred: "28" } as const

/**
 * 期待値算出: a formula's theoretical value at a corner and a play the
 * person types in, as a button that lays the sheet over the screen, open
 * as the address says, with the formula's use at its foot. The
 * corner starts as the start form's terms where they read, the play at
 * 1,000 spins, 65% of them with own balls, and at the cash border as
 * the corner stands while no spin performance is typed; and every
 * figure is worked out as soon as what it needs reads; until then it
 * keeps its shape in dashes. Going on to the start form takes the
 * rental and exchange typed here with it, each where it reads.
 */
export function ValueSheet(props: {
  readonly figures: Figures
  readonly open: boolean
  readonly onOpen: () => void
  readonly onClosed: () => void
  readonly onUse: () => void
}): JSX.Element {
  const start = useStartForm()
  const startTerms = useStartPachinkoTerms()
  const terms = startTerms()
  const [rented, setRented] = createSignal(terms === undefined ? USUAL_CORNER.rentedPerThousand : String(tokensRentedFor(terms, 1000)))
  const [exchanged, setExchanged] = createSignal(terms === undefined ? USUAL_CORNER.exchangedPerHundred : statedExchangeOf("pachinko", terms.exchange))
  const [ownShare, setOwnShare] = createSignal<string>(USUAL_PLAY.ownShare)
  const [regularSpins, setRegularSpins] = createSignal<string>(USUAL_PLAY.regularSpins)
  const [spinPerformance, setSpinPerformance] = createSignal("")
  const [spinsPerHour, setSpinsPerHour] = createSignal(props.figures.spinsPerHour === undefined ? USUAL_PLAY.spinsPerHour : String(props.figures.spinsPerHour))
  const carryCorner = (): void => {
    const typed = start.form().terms.pachinko
    const carried = {
      ...typed,
      rentalTokens: positiveOf(rented()) === undefined ? typed.rentalTokens : rented(),
      exchange: positiveOf(exchanged()) === undefined ? typed.exchange : exchanged(),
    }
    start.update({ terms: { ...start.form().terms, pachinko: carried } })
  }
  const corner = createMemo(() => cornerOf(rented(), exchanged(), ownShare()))
  const borders = createMemo((): SheetBorders | undefined => ((found) => (found === undefined ? undefined : sheetBordersOf(props.figures, found)))(corner()))
  const value = createMemo((): SheetValue | undefined => {
    const found = corner()
    const performance = tidyTyped(spinPerformance()) === "" ? shownPerformanceOf(borders()) : positiveOf(spinPerformance())
    const spins = positiveOf(regularSpins())
    return found === undefined || performance === undefined || spins === undefined
      ? undefined
      : sheetValueOf(props.figures, found, { spinPerformance: performance, regularSpins: spins, spinsPerHour: positiveOf(spinsPerHour()) })
  })
  return (
    <>
      <Button variant="semipro" onClick={props.onOpen}>
        期待値算出
      </Button>
      <PanelDialog open={props.open} title="期待値算出" onClosed={props.onClosed}>
        <div class="grid grid-cols-2 gap-x-3 gap-y-2">
          <TextField label="貸玉(千円)" value={rented()} onChange={setRented} inputMode="numeric" suffix="玉" invalid={positiveOf(rented()) === undefined} compact />
          <TextField label="交換(100円)" value={exchanged()} onChange={setExchanged} inputMode="decimal" suffix="玉" invalid={positiveOf(exchanged()) === undefined} compact />
          <TextField label="持ち玉比率" value={ownShare()} onChange={setOwnShare} inputMode="decimal" suffix="%" invalid={shareOf(ownShare()) === undefined} compact />
          <TextField label="通常回転" value={regularSpins()} onChange={setRegularSpins} inputMode="numeric" suffix="回転" invalid={positiveOf(regularSpins()) === undefined} compact />
          <TextField
            label="回転率"
            value={spinPerformance()}
            onChange={setSpinPerformance}
            inputMode="decimal"
            suffix="回転/千円"
            placeholder={((shown) => (shown === undefined ? "" : shown.toFixed(1)))(shownPerformanceOf(borders()))}
            invalid={tidyTyped(spinPerformance()) !== "" && positiveOf(spinPerformance()) === undefined}
            compact
            focusedOnShow
          />
          <TextField label="1時間の回転数" value={spinsPerHour()} onChange={setSpinsPerHour} inputMode="numeric" suffix="回転" compact />
        </div>
        <ValueFigures value={value()} borders={borders()} />
        <div class="flex justify-end">
          <Button
            variant="amateur"
            onClick={() => {
              carryCorner()
              props.onUse()
            }}
          >
            ライブ計測の開始設定へ
          </Button>
        </div>
      </PanelDialog>
    </>
  )
}
