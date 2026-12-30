import { createMemo, For, type JSX } from "solid-js"

import type { SettingLevelFigures } from "../../../../core/pachislot/figures"
import type { Prior } from "../../../../core/pachislot/prior"
import { priorPayoutRateOf, sheetValueOf, type SheetCorner, type SheetPlay, type SheetValue } from "../../../../core/pachislot/theoretical-value"
import { seal } from "../../../../mummer"
import { theoreticalFigureText } from "../../../wording/numbers"
import { payoutRateText, priorName, signedMedalsText, UNSEEN } from "../../../wording/pachislot/formula"

/** One line of the sheet's table: a setting level, or the prior's spread of them, at its 機械割; none while the prior is not yet known or shares out nothing. */
interface Line {
  readonly label: string
  readonly payoutRate: number | undefined
}

const medalsText = (medals: number | undefined): string => (medals === undefined ? UNSEEN.medals : signedMedalsText(seal.formula(medals)))

/** What a play typed into 期待値算出 comes to at each setting level, and at the prior it would be weighed by, each in its shape in dashes until what it needs reads, over what the words among them mean. */
export function ValueTable(props: { readonly figures: readonly SettingLevelFigures[]; readonly prior: Prior | undefined; readonly corner: SheetCorner | undefined; readonly play: SheetPlay | undefined }): JSX.Element {
  const priorRate = createMemo(() => (props.prior === undefined ? undefined : priorPayoutRateOf(props.figures, props.prior)))
  const lines = createMemo((): readonly Line[] => [
    ...props.figures.map((figures) => ({ label: String(figures.settingLevel), payoutRate: figures.payoutRate })),
    { label: "配分", payoutRate: priorRate() },
  ])
  const valueAt = (payoutRate: number | undefined): SheetValue | undefined =>
    payoutRate === undefined || props.corner === undefined || props.play === undefined ? undefined : sheetValueOf(payoutRate, props.corner, props.play)
  return (
    <>
      <table class="w-full text-right text-sm tabular-nums">
        <thead>
          <tr class="text-xs text-text-muted">
            <th scope="col" class="py-1 text-left font-normal">設定</th>
            <th scope="col" class="py-1 font-normal">機械割</th>
            <th scope="col" class="py-1 font-normal">差枚</th>
            <th scope="col" class="py-1 font-normal">期待値</th>
            <th scope="col" class="py-1 font-normal">時給</th>
          </tr>
        </thead>
        <tbody>
          <For each={lines()}>
            {(line) => (
              <tr class="border-t border-border text-text-primary">
                <th scope="row" class="py-1.5 text-left font-normal">{line.label}</th>
                <td class="py-1.5">{line.payoutRate === undefined ? UNSEEN.payoutRate : payoutRateText(line.payoutRate)}</td>
                <td class="py-1.5">{medalsText(valueAt(line.payoutRate)?.medalsGained)}</td>
                <td class="py-1.5">{theoreticalFigureText(seal.formula(valueAt(line.payoutRate)?.theoreticalValue))}</td>
                <td class="py-1.5">{theoreticalFigureText(seal.formula(valueAt(line.payoutRate)?.yenPerHour))}</td>
              </tr>
            )}
          </For>
        </tbody>
      </table>
      <p class="text-xs text-text-muted">配分は「<span class="font-bold text-text-primary">{props.prior === undefined ? "--" : priorName(props.prior)}</span>」で重み付けした値です。</p>
      <p class="text-xs text-text-muted">持ちメダル比率は、持ちメダルで打つゲームの割合です。差枚は、出たメダルから打ったメダルを引いた数です。</p>
    </>
  )
}
