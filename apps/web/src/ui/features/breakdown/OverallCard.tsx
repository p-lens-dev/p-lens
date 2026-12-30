import type { JSX } from "solid-js"

import { apportioned, ZERO, type Decimal } from "../../../core/decimal/decimal"
import { averageOf, daysWonOf, prizesOf, shareOf, type Overall } from "../../../core/report/overall"
import { NOT_TALLIED, playTimeText, TOTALS_HEADS } from "../../wording/breakdown"
import { formatCount, formatYen } from "../../wording/numbers"
import { seal } from "../../../mummer"
import { FigureTile, result } from "./FigureTile"
import { Total, Totals } from "./Totals"
import { WorthAverages, WorthTotal } from "./Worth"


/** A share as a percentage to a tenth, with what it is of; `--` where there is nothing to take a share of. */
const rateText = (part: number, whole: number): { readonly value: string; readonly note: string | undefined } =>
  ((share) => (share === undefined ? { value: "--", note: undefined } : { value: `${(share * 100).toFixed(1)}%`, note: `${formatCount(part)} / ${formatCount(whole)}` }))(shareOf(part, whole))

/**
 * A period's tallies taken as one, 総合: first what is only added up,
 * listed a line to each as a trial balance is, under three heads — 稼働,
 * how many were played, on how many days and for how long; 収支, what they
 * took in, the part of it renting and replaying tokens cost, what they
 * gave back, made and were worth; and 現金と景品, the cash they took, the
 * savings they drew on, and 景品等合計, what was taken home, with the
 * special and odd prizes and the part of a yen in it — then what is
 * worked out from those, a tile to each: what they made and were worth on
 * average a tally and a day, and how often a tally, and a day, came out
 * ahead. Where the books keep no theoretical value, or no play time,
 * there is none to sum.
 */
export function OverallCard(props: { readonly overall: Overall; readonly theoreticalKept: boolean }): JSX.Element {
  const days = (): number => props.overall.days.length
  const won = () => rateText(props.overall.playsWon, props.overall.plays)
  const wonDays = () => rateText(daysWonOf(props.overall), days())
  /** 景品等合計's parts in whole yen, rounded so that they add up to it as it is shown. */
  const prizeParts = (): readonly Decimal[] => apportioned([props.overall.specialPrizes, props.overall.oddPrizes, props.overall.translationAdjustment], 0)
  return (
    <div class="flex flex-col gap-3">
      <div class="flex flex-col gap-3 @3xl:grid @3xl:grid-cols-3 @3xl:items-start @3xl:gap-x-4">
        <Totals head={TOTALS_HEADS.played}>
          <Total label="プレイ台数" value={`${formatCount(props.overall.plays)}台`} />
          <Total label="プレイ日数" value={`${formatCount(days())}日`} />
          <Total label="通算時間" value={((seconds) => (seconds === undefined ? NOT_TALLIED : playTimeText(seconds)))(props.overall.playSeconds)} />
        </Totals>
        <Totals head={TOTALS_HEADS.result}>
          <Total label="通算投資" value={formatYen(seal.tally(props.overall.spent))} />
          <Total label="うち貸玉差額" value={formatYen(seal.tally(props.overall.rentalSpread))} minor />
          <Total label="うち再プレイ手数料" value={formatYen(seal.tally(props.overall.replayFee))} minor />
          <Total label="通算回収" value={formatYen(seal.tally(props.overall.returned))} />
          <Total label="通算収支" {...result(props.overall.actual)} />
          <WorthTotal overall={props.overall} theoreticalKept={props.theoreticalKept} />
        </Totals>
        <Totals head={TOTALS_HEADS.money}>
          <Total label="現金投資" value={formatYen(seal.tally(props.overall.cash))} />
          <Total label="貯玉投資" value={formatYen(seal.tally(props.overall.savingsDrawn))} />
          <Total label="景品等合計" value={formatYen(seal.tally(prizesOf(props.overall)))} />
          <Total label="うち特殊景品" value={formatYen(seal.tally(prizeParts()[0] ?? ZERO))} minor />
          <Total label="うち端玉景品等" value={formatYen(seal.tally(prizeParts()[1] ?? ZERO))} minor />
          <Total label="うち換算調整勘定" value={formatYen(seal.tally(prizeParts()[2] ?? ZERO))} minor />
        </Totals>
      </div>
      <dl class="grid grid-cols-2 gap-1.5 @roomy:grid-cols-4">
        <FigureTile label="平均収支（1台）" {...result(averageOf(props.overall.actual, props.overall.plays))} />
        <FigureTile label="平均収支（1日）" {...result(averageOf(props.overall.actual, days()))} />
        <WorthAverages overall={props.overall} theoreticalKept={props.theoreticalKept} />
        <FigureTile label="勝率（台）" {...won()} />
        <FigureTile label="勝率（日）" {...wonDays()} />
      </dl>
    </div>
  )
}
