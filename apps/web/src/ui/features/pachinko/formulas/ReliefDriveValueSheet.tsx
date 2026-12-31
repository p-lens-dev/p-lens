import { createMemo, createResource, createSignal, Show, type JSX } from "solid-js"

import { ownShareOf } from "../../../../application/pachinko/own-share"
import { sittingsFrom } from "../../../../application/pachinko/sittings"
import type { Basis, Formula } from "../../../../core/pachinko/formula"
import { figuresOfSitting, sittingValueOf, untypedShareOf, type PlayedUntil, type Sitting } from "../../../../core/pachinko/sitting"
import { sheetBordersOf, type SheetBorders, type SheetValue } from "../../../../core/pachinko/theoretical-value"
import { statedExchangeOf, tokensRentedFor } from "../../../../core/parlor/terms"
import { tidyTyped } from "../../../../core/text/tidy"
import { useApp } from "../../../context"
import { Button } from "../../../primitives/button"
import { PanelDialog } from "../../../primitives/dialog"
import { TextField } from "../../../primitives/text-field"
import { describeError } from "../../../wording/errors"
import { OWN_SHARE_MEASURED, OWN_SHARE_UNTIL_WIN } from "../../../wording/pachinko/own-share"
import { PLAYED_UNTIL_MEANING } from "../../../wording/pachinko/sitting"
import { useStartPachinkoTerms, useStartForm } from "../../live/start-form"
import { PlayedUntilChoice } from "./PlayedUntilChoice"
import { cornerOf, countOf, positiveOf, shareGoneBy, shareOf, shareText, shownPerformanceOf, unsaidShare, USUAL_PLAY } from "./sheet-typed"
import { ValueFigures } from "./ValueFigures"

/** The balls ¥1,000 rents and ¥100 takes where the start form says nothing: a 4-yen corner exchanging at 28. */
const USUAL_CORNER = { rentedPerThousand: "250", exchangedPerHundred: "28" } as const

/**
 * 期待値算出 of a machine with a 遊タイム, where what a play comes to turns on
 * the count it is begun at and until when it is played, not on so many
 * spins: laid over the screen as `ValueSheet` is, and going on to the start
 * form as it does. It starts at no spins, at the cash border from there
 * while no spin performance is typed.
 */
export function ReliefDriveValueSheet(props: {
  readonly formula: Formula
  readonly basis: Basis
  readonly reliefDrive: number
  readonly open: boolean
  readonly onOpen: () => void
  readonly onClosed: () => void
  readonly onUse: () => void
}): JSX.Element {
  const app = useApp()
  const start = useStartForm()
  const startTerms = useStartPachinkoTerms()
  const terms = startTerms()
  const [rented, setRented] = createSignal(terms === undefined ? USUAL_CORNER.rentedPerThousand : String(tokensRentedFor(terms, 1000)))
  const [exchanged, setExchanged] = createSignal(terms === undefined ? USUAL_CORNER.exchangedPerHundred : statedExchangeOf("pachinko", terms.exchange))
  const [ownShare, setOwnShare] = createSignal("")
  const [measured] = createResource(
    () => (props.open ? props.formula : undefined),
    (formula) => ownShareOf(app.services.pachinko, formula),
  )
  const [initialSpins, setInitialSpins] = createSignal("0")
  const [playedUntil, setPlayedUntil] = createSignal<PlayedUntil>("relief-drive")
  const [spinPerformance, setSpinPerformance] = createSignal("")
  const [spinsPerHour, setSpinsPerHour] = createSignal(props.formula.figures.spinsPerHour === undefined ? USUAL_PLAY.spinsPerHour : String(props.formula.figures.spinsPerHour))
  const carryCorner = (): void => {
    const typed = start.form().terms.pachinko
    const carried = {
      ...typed,
      rentalTokens: positiveOf(rented()) === undefined ? typed.rentalTokens : rented(),
      exchange: positiveOf(exchanged()) === undefined ? typed.exchange : exchanged(),
    }
    start.update({ terms: { ...start.form().terms, pachinko: carried } })
  }
  const untyped = (): number | undefined => untypedShareOf(playedUntil(), measured())
  const corner = createMemo(() => cornerOf(rented(), exchanged(), shareGoneBy(ownShare(), untyped())))
  const [sittings] = createResource(
    () => ((count) => (!props.open || count === undefined ? undefined : { basis: props.basis, reliefDrive: props.reliefDrive, count }))(countOf(initialSpins())),
    ({ basis, reliefDrive, count }) => sittingsFrom(app.services.pachinko, basis, reliefDrive, [0, count]),
  )
  const sat = createMemo((): readonly Sitting[] => ((found) => (countOf(initialSpins()) === undefined || found?.ok !== true ? [] : found.value[playedUntil()]))(sittings.latest))
  const bordersFrom = (sitting: Sitting | undefined): SheetBorders | undefined => ((at) => (at === undefined || sitting === undefined || sitting.spins === 0 ? undefined : sheetBordersOf(figuresOfSitting(sitting), at)))(corner())
  const shownPerformance = (): number | undefined => shownPerformanceOf(bordersFrom(sat()[0]))
  const value = createMemo((): SheetValue | undefined => {
    const [at, sitting] = [corner(), sat()[1]]
    const performance = tidyTyped(spinPerformance()) === "" ? shownPerformance() : positiveOf(spinPerformance())
    return at === undefined || sitting === undefined || performance === undefined ? undefined : sittingValueOf(sitting, at, { spinPerformance: performance, spinsPerHour: positiveOf(spinsPerHour()) })
  })
  const failure = () => ((found) => (found?.ok === false ? found.error : undefined))(sittings.latest)
  return (
    <>
      <Button variant="semipro" onClick={props.onOpen}>
        期待値算出
      </Button>
      <PanelDialog open={props.open} title="期待値算出" onClosed={props.onClosed}>
        <div class="grid grid-cols-2 gap-x-3 gap-y-2">
          <TextField label="貸玉(千円)" value={rented()} onChange={setRented} inputMode="numeric" suffix="玉" invalid={positiveOf(rented()) === undefined} compact />
          <TextField label="交換(100円)" value={exchanged()} onChange={setExchanged} inputMode="decimal" suffix="玉" invalid={positiveOf(exchanged()) === undefined} compact />
          <TextField label="持ち玉比率" value={ownShare()} onChange={setOwnShare} inputMode="decimal" suffix="%" placeholder={shareText(untyped())} invalid={!unsaidShare(ownShare()) && shareOf(ownShare()) === undefined} compact />
          <TextField label="打ち始め" value={initialSpins()} onChange={setInitialSpins} inputMode="numeric" suffix="回転" invalid={countOf(initialSpins()) === undefined} compact />
          <TextField
            label="回転率"
            value={spinPerformance()}
            onChange={setSpinPerformance}
            inputMode="decimal"
            suffix="回転/千円"
            placeholder={((shown) => (shown === undefined ? "" : shown.toFixed(1)))(shownPerformance())}
            invalid={tidyTyped(spinPerformance()) !== "" && positiveOf(spinPerformance()) === undefined}
            compact
            focusedOnShow
          />
          <TextField label="1時間の回転数" value={spinsPerHour()} onChange={setSpinsPerHour} inputMode="numeric" suffix="回転" compact />
        </div>
        <Show when={unsaidShare(ownShare())}>
          <p class="text-xs text-text-muted">{playedUntil() === "first-win" ? OWN_SHARE_UNTIL_WIN : OWN_SHARE_MEASURED}</p>
        </Show>
        <PlayedUntilChoice value={playedUntil()} onChange={setPlayedUntil} />
        <p class="text-xs text-text-muted">{PLAYED_UNTIL_MEANING[playedUntil()]}</p>
        <Show when={failure()} keyed>
          {(error) => <p role="alert" class="text-sm text-negative">{describeError(error)}</p>}
        </Show>
        <ValueFigures value={value()} borders={bordersFrom(sat()[1])} />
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
