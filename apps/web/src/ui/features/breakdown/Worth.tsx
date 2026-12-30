import { Show, type JSX } from "solid-js"

import { isZero, type Decimal } from "../../../core/decimal/decimal"
import type { Group } from "../../../core/report/breakdown"
import { averageOf, type Overall } from "../../../core/report/overall"
import { seal } from "../../../mummer"
import { theoreticalLook } from "../../theme/emphasis"
import { GROUP_FIGURES, inferredShareText, NOT_TALLIED } from "../../wording/breakdown"
import { formatTheoreticalYen, toneOf } from "../../wording/numbers"
import { FigureTile, worth, type Drawn } from "./FigureTile"
import { GroupFigure } from "./GroupFigure"
import { Total } from "./Totals"

/** All a breakdown says of theoretical values, a part to each place one stands in. */
interface Worthy {
  readonly overall: Overall
  readonly theoreticalKept: boolean
}

const theoretical = (kept: boolean, value: Decimal | undefined): Drawn => (kept ? worth(value) : { value: NOT_TALLIED })

/** What a group's tallies were worth, in its card. */
export function GroupWorth(props: { readonly group: Group; readonly theoreticalKept: boolean }): JSX.Element {
  return (
    <GroupFigure label={GROUP_FIGURES.theoretical}>
      <Show when={props.theoreticalKept} fallback={<span class="text-text-muted">{NOT_TALLIED}</span>}>
        <span class={theoreticalLook(toneOf(seal.tally(props.group.theoretical)))}>{formatTheoreticalYen(seal.tally(props.group.theoretical))}</span>
      </Show>
    </GroupFigure>
  )
}

/** What a period's tallies were worth, on its line under 収支. */
export function WorthTotal(props: Worthy): JSX.Element {
  return (
    <Total
      label="通算期待値"
      {...theoretical(props.theoreticalKept, props.overall.theoretical)}
      note={props.theoreticalKept && !isZero(props.overall.inferred) ? inferredShareText(props.overall.inferred) : undefined}
    />
  )
}

/** What a period's tallies were worth on average, a tally and a day, a tile to each. */
export function WorthAverages(props: Worthy): JSX.Element {
  return (
    <>
      <FigureTile label="平均期待値（1台）" {...theoretical(props.theoreticalKept, averageOf(props.overall.theoretical, props.overall.plays))} />
      <FigureTile label="平均期待値（1日）" {...theoretical(props.theoreticalKept, averageOf(props.overall.theoretical, props.overall.days.length))} />
    </>
  )
}
