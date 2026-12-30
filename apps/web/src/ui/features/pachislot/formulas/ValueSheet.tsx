import { createMemo, createSignal, type JSX } from "solid-js"

import type { Formula } from "../../../../core/pachislot/formula"
import type { Prior } from "../../../../core/pachislot/prior"
import type { SheetPlay } from "../../../../core/pachislot/theoretical-value"
import { statedExchangeOf, tokensRentedFor } from "../../../../core/parlor/terms"
import { Button } from "../../../primitives/button"
import { PanelDialog } from "../../../primitives/dialog"
import { TextField } from "../../../primitives/text-field"
import { useStartPachislotTerms, useStartForm } from "../../live/start-form"
import { cornerOf, positiveOf, shareOf, USUAL_PLAY } from "./sheet-typed"
import { ValueTable } from "./ValueTable"

/** The medals ¥1,000 rents and ¥100 takes where the start form says nothing: the usual 46 rented and 5.6 exchanged, as wherever the app opens on a corner. */
const USUAL_CORNER = { rentedPerThousand: "46", exchangedPerHundred: "5.6" } as const

/**
 * 期待値算出 at a pachislot formula: what a play typed in comes to at each
 * setting level, and at the prior a play of it would be weighed by, as a
 * button that lays the sheet over the screen, open as the address says,
 * with the formula's use at its foot. The corner starts as the start
 * form's terms where they read, the play at 3,000 games, 65% of them with
 * own medals, 750 an hour; a figure keeps its shape in dashes until what
 * it needs reads. Going on to the start form takes the rental and
 * exchange typed here with it, each where it reads.
 */
export function ValueSheet(props: {
  readonly formula: Formula
  readonly prior: Prior | undefined
  readonly open: boolean
  readonly onOpen: () => void
  readonly onClosed: () => void
  readonly onUse: () => void
}): JSX.Element {
  const start = useStartForm()
  const startTerms = useStartPachislotTerms()
  const terms = startTerms()
  const [rented, setRented] = createSignal(terms === undefined ? USUAL_CORNER.rentedPerThousand : String(tokensRentedFor(terms, 1000)))
  const [exchanged, setExchanged] = createSignal(terms === undefined ? USUAL_CORNER.exchangedPerHundred : statedExchangeOf("pachislot", terms.exchange))
  const [ownShare, setOwnShare] = createSignal<string>(USUAL_PLAY.ownShare)
  const [games, setGames] = createSignal<string>(USUAL_PLAY.games)
  const [gamesPerHour, setGamesPerHour] = createSignal<string>(USUAL_PLAY.gamesPerHour)
  const carryCorner = (): void => {
    const typed = start.form().terms.pachislot
    const carried = {
      ...typed,
      rentalTokens: positiveOf(rented()) === undefined ? typed.rentalTokens : rented(),
      exchange: positiveOf(exchanged()) === undefined ? typed.exchange : exchanged(),
    }
    start.update({ terms: { ...start.form().terms, pachislot: carried } })
  }
  const corner = createMemo(() => cornerOf(rented(), exchanged(), ownShare()))
  const play = createMemo((): SheetPlay | undefined => ((count) => (count === undefined ? undefined : { bet: props.formula.basis.normalized.bet, games: count, gamesPerHour: positiveOf(gamesPerHour()) }))(positiveOf(games())))
  return (
    <>
      <Button variant="semipro" onClick={props.onOpen}>
        期待値算出
      </Button>
      <PanelDialog open={props.open} title="期待値算出" onClosed={props.onClosed}>
        <div class="grid grid-cols-2 gap-x-3 gap-y-2">
          <TextField label="貸メダル(千円)" value={rented()} onChange={setRented} inputMode="numeric" suffix="枚" invalid={positiveOf(rented()) === undefined} compact />
          <TextField label="交換(100円)" value={exchanged()} onChange={setExchanged} inputMode="decimal" suffix="枚" invalid={positiveOf(exchanged()) === undefined} compact />
          <TextField label="持ちメダル比率" value={ownShare()} onChange={setOwnShare} inputMode="decimal" suffix="%" invalid={shareOf(ownShare()) === undefined} compact />
          <TextField label="ゲーム数" value={games()} onChange={setGames} inputMode="numeric" suffix="G" invalid={positiveOf(games()) === undefined} compact focusedOnShow />
          <TextField label="1時間のゲーム数" value={gamesPerHour()} onChange={setGamesPerHour} inputMode="numeric" suffix="G" compact />
        </div>
        <ValueTable figures={props.formula.figures} prior={props.prior} corner={corner()} play={play()} />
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
