import type { JSX } from "solid-js"

import type { SheetBorders, SheetValue } from "../../../../core/pachinko/theoretical-value"
import { seal } from "../../../../mummer"
import { signedAmountText, theoreticalFigureText, theoreticalFractionText } from "../../../wording/numbers"

const borderFigure = (border: number | undefined): string => (border === undefined ? "--" : border.toFixed(1))

const ballsText = (balls: number | undefined): string => (balls === undefined ? "--玉" : `${signedAmountText(seal.formula(balls))}玉`)

function Line(props: { readonly label: string; readonly children: JSX.Element }): JSX.Element {
  return (
    <div class="flex justify-between gap-2 border-t border-border py-1.5 first:border-t-0">
      <dt class="text-xs text-text-muted">{props.label}</dt>
      <dd class="text-right tabular-nums text-text-primary">{props.children}</dd>
    </div>
  )
}

/** What a play typed into 期待値算出 comes to, beside the borders at its corner, each in its shape in dashes until what it needs reads, over what the words among them mean. */
export function ValueFigures(props: { readonly value: SheetValue | undefined; readonly borders: SheetBorders | undefined }): JSX.Element {
  return (
    <>
      <div class="grid grid-cols-2 gap-3">
        <section class="flex flex-col gap-1">
          <h3 class="text-xs font-semibold text-text-primary">期待値</h3>
          <dl>
            <Line label="期待値">{theoreticalFigureText(seal.formula(props.value?.theoreticalValue))}</Line>
            <Line label="期待値（1回転）">{theoreticalFractionText(seal.formula(props.value?.yenPerSpin), 2)}</Line>
            <Line label="差玉">{ballsText(props.value?.ballsGained)}</Line>
            <Line label="期待値（時給）">{theoreticalFigureText(seal.formula(props.value?.yenPerHour))}</Line>
          </dl>
        </section>
        <section class="flex flex-col gap-1">
          <h3 class="text-xs font-semibold text-text-primary">ボーダー（回転/千円）</h3>
          <dl>
            <Line label="現金ボーダー">{borderFigure(props.borders?.cash)}</Line>
            <Line label="持ち玉比率ボーダー">{borderFigure(props.borders?.mixed)}</Line>
            <Line label="持ち玉ボーダー">{borderFigure(props.borders?.own)}</Line>
          </dl>
        </section>
      </div>
      <p class="text-xs text-text-muted">持ち玉比率は、持ち玉で打つ回転の割合です。差玉は、出玉から打った玉を引いた数です。</p>
    </>
  )
}
