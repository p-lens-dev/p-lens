import { Show, type JSX } from "solid-js"

import { borderMarkOf, type BorderMark } from "../../../../core/pachinko/border-standing"
import { cashlessShareOf, rentedForThousand, spinPerformanceOf, type Consumption } from "../../../../core/pachinko/consumption"
import { playBordersOf, playTheoreticalValue } from "../../../../core/pachinko/theoretical-value"
import type { PlayTerms } from "../../../../core/parlor/terms"
import type { FormulaSnapshot } from "../../../../core/pachinko/snapshot"
import { missingJackpots, type LiveSummary } from "../../../../core/play-log/live"
import { amountText, formatCount, theoreticalFigureText, theoreticalFractionText } from "../../../wording/numbers"
import { seal } from "../../../../mummer"
import { StandingMark } from "./StandingMark"
import { BordersNote } from "./BordersNote"
import { SpinValueNote } from "./SpinValueNote"
import { WorkNote } from "./WorkNote"
import { paceOf } from "../../../../core/pachinko/work"
import { SpinRangeNote } from "../spin-spread/SpinRangeNote"

/** The jackpots this play records, and beside them, where the seat's count was read, what the parlor's counter should be showing: the two a person checks against each other. */
const jackpotsText = (summary: LiveSummary): string =>
  summary.counterJackpotsNow === undefined ? formatCount(summary.jackpots) : `${formatCount(summary.jackpots)} / ${formatCount(summary.counterJackpotsNow)}`

const rateOf = (perThousand: number | undefined): string => (perThousand === undefined ? "--" : perThousand.toFixed(1))

/** One figure under its name, small enough that three sit side by side on a phone: the figures must leave room for the readings under them. What it is given to note stands at its name's top right, and what it is given to wear after that, its sides kept narrow and its brackets set close (`palt`) so that a name with an i and four marks after it is not cut short on a 375px phone. What qualifies the name is set two sizes smaller, its brackets kept full width (no `palt`), so that 期待値（ここまで） with its i fits too, whatever the phone's font makes of brackets. */
function Tile(props: { readonly label: string; readonly qualifier?: string; readonly value: string; readonly unit?: string; readonly wears?: JSX.Element; readonly note?: JSX.Element }): JSX.Element {
  return (
    <div class="flex min-w-0 flex-col rounded-md border border-border px-1 py-1.5">
      <dt class="flex min-w-0 items-center gap-0.5 text-[10px] font-bold text-text-muted [font-feature-settings:'palt']">
        <span class="truncate">
          {props.label}
          <Show when={props.qualifier}>
            <span class="text-[8px] [font-feature-settings:normal]">{props.qualifier}</span>
          </Show>
        </span>
        {props.note}
        <span class="shrink-0">{props.wears}</span>
      </dt>
      <dd class="truncate text-base font-bold tabular-nums text-text-primary">
        {props.value}
        <Show when={props.unit}>
          <span class="ml-0.5 text-[10px] font-normal text-text-muted">{props.unit}</span>
        </Show>
      </dd>
    </div>
  )
}


/**
 * Where the play stands now, worked out from its log as it reads at this
 * moment: its regular games, what it has spent in cash and drawn from
 * savings — side by side, never summed — and the spin performance measured over them
 * with the player's own balls counted in; and, where the play carries a
 * formula, what it is worth at that rate — the border the play's own
 * mix of balls breaks even at, set under the spin performance on a phone,
 * the one read against the other.
 *
 * Folded, as a play is until a person unfolds it, it is the three figures
 * anyone reads first — cash spent, balls drawn, the spin performance.
 * Folded or not, the spin performance's name wears a mark after it that
 * says where the play stands against its border, and how far: graded
 * by what a spin is worth over an hour, never by the spin performance set
 * against the border (`borderMarkOf`) — a gold crown in outline, a gold six-pointed star of two triangles drawn in outline that
 * shines, a gold star in outline or a red one filled, a purple,
 * green or blue triangle above it, a yellow one pointing down at it or a
 * little under, and below it one to four red ones side by side, by
 * how far, the red star and the gold ones opening one by one, at 30,
 * 60, 90 and 120 minutes played, once 100 spins have been measured and
 * the hour's worth is sure to about ¥1,070; none where the play has no worth yet.
 * The spin performance's name is followed by a small i that says where the
 * cabinet's own likely is (`SpinRangeNote`). Unfolded, the border is there
 * to be read as well, its name followed by a small i that gives the play's
 * borders all rented, six in ten its own and all its own, and the share
 * of its balls that cost no cash (`BordersNote`); the value so far is
 * followed by a small i that gives the play's work, played on until nine
 * (`WorkNote`), and the value a spin by one that gives it over an hour
 * (`SpinValueNote`), each at the pace its formula says a cabinet plays,
 * or 200 an hour where it says none (`paceOf`). What the play is worth
 * has its tiles from the start, each holding the shape of its figure with
 * nothing in it until a reading gives one: a figure arriving changes a
 * tile, and never the lay of the screen.
 */
export function LiveFigures(props: {
  readonly summary: LiveSummary
  /** The balls drawn from savings since the play began. */
  readonly replayed: number
  /** Minutes from the play's start to its latest line written with a time. */
  readonly minutesPlayed: number | undefined
  readonly consumption: Consumption | undefined
  readonly formula: FormulaSnapshot | undefined
  /** The person's usual over-entry at the cabinet, in balls a round: the border falls by it until a bonus says how much more they pay. */
  readonly overEntry: number | undefined
  readonly terms: PlayTerms | undefined
  readonly folded: boolean
  /** What stands above the figures the formula gives, beside a word that the exchange rate is missing where it is: a small way to more about it, out of the figures' way. */
  readonly beside: (formula: FormulaSnapshot) => JSX.Element
}): JSX.Element {
  const spinPerformance = (): number | undefined => {
    const measured = props.consumption?.measured
    return measured === undefined || props.terms === undefined ? undefined : spinPerformanceOf(measured, props.terms)
  }
  const cashlessShare = (): number | undefined => ((measured) => (measured === undefined ? undefined : cashlessShareOf(measured)))(props.consumption?.measured)
  const theoretical = () =>
    props.formula === undefined || props.consumption === undefined ? undefined : playTheoreticalValue(props.formula.figures, props.terms, props.consumption, props.overEntry)
  const mark = (): BorderMark | undefined =>
    borderMarkOf(theoretical()?.yenPerSpin, {
      spins: props.consumption?.measured?.spins ?? 0,
      balls: props.consumption?.measured?.balls ?? 0,
      rentedPerThousand: props.terms === undefined ? undefined : rentedForThousand(props.terms),
      minutes: props.minutesPlayed,
    })
  return (
    <section class="flex flex-col gap-2">
      <dl class="grid grid-cols-3 gap-1.5" classList={{ "@roomy:grid-cols-6": !props.folded }}>
        <Show when={!props.folded}>
          <Tile label="通常回転" value={formatCount(props.consumption?.regularSpins ?? props.summary.spins)} unit="回転" />
          <Tile label="カウンタ" value={formatCount(props.summary.counterNow)} unit="回転" />
          <Tile label="大当り" value={jackpotsText(props.summary)} unit="回" />
        </Show>
        <Tile label="現金投資" value={props.summary.outlay === undefined ? "--" : `¥${amountText(seal.play(props.summary.outlay))}`} />
        <Tile label="貯玉投資" value={amountText(seal.play(props.replayed))} unit="玉" />
        <Tile
          label="回転率"
          value={rateOf(spinPerformance())}
          unit="回転/千円"
          wears={
            <Show when={mark()} keyed>
              {(found) => <StandingMark mark={found} />}
            </Show>
          }
          note={<SpinRangeNote measured={props.consumption?.measured} terms={props.terms} />}
        />
      </dl>
      <Show when={props.folded ? undefined : props.formula} keyed>
        {(formula) => (
          <div class="flex flex-col gap-2">
            <div class="flex items-center gap-1 empty:hidden">
              <Show when={props.terms === undefined}>
                <p class="min-w-0 text-xs text-text-muted">交換率が入っていません</p>
              </Show>
              {props.beside(formula)}
            </div>
            <dl class="grid grid-cols-3 gap-1.5">
              <Tile
                label="期待値"
                qualifier="（ここまで）"
                value={theoreticalFigureText(seal.play(theoretical()?.theoreticalValue))}
                note={<WorkNote value={theoretical()} spinsPerHour={paceOf(formula.figures)} measured={props.consumption?.measured} terms={props.terms} />}
              />
              <Tile
                label="期待値"
                qualifier="（1回転）"
                value={theoreticalFractionText(seal.play(theoretical()?.yenPerSpin), 3)}
                note={<SpinValueNote yenPerSpin={theoretical()?.yenPerSpin} spinsPerHour={paceOf(formula.figures)} />}
              />
              <Tile
                label="実質ボーダー"
                value={rateOf(theoretical()?.border)}
                unit="回転/千円"
                note={<BordersNote borders={playBordersOf(formula.figures, props.terms, props.consumption, props.overEntry)} cashlessShare={cashlessShare()} />}
              />
            </dl>
          </div>
        )}
      </Show>
      <Show when={missingJackpots(props.summary) > 0}>
        <p role="alert" class="rounded-md border border-warning/50 bg-warning/10 px-3 py-2 text-sm text-text-primary">
          着席してから、カウンタでは大当り{props.summary.counterJackpots}回ですが、記録は{props.summary.jackpots}回です。
          {missingJackpots(props.summary)}回分の記録漏れがあるかもしれません。
        </p>
      </Show>
    </section>
  )
}
