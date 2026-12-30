import type { HuntDto } from "@p-lens/contracts/pachislot"
import { Show, type JSX } from "solid-js"

import { seal } from "../../../../mummer"
import { theoreticalFigureText } from "../../../wording/numbers"
import { aboutText, shareText, signedMedalsText, UNSEEN } from "../../../wording/pachislot/formula"
import { OutlookTile } from "./OutlookTile"

/**
 * 天井狙い at an AT machine: what playing on from where it stands until the
 * next AT is over is worth — in yen with terms, else in medals — the
 * regular games it takes, what the AT gains on average and, where bonuses
 * bring it, what they pay on the way, and how often a ceiling wins it; and
 * under them how far that goes by the machine's hypotheses (`spread`).
 */
export function HuntOutlook(props: { readonly hunt: HuntDto; readonly priced: boolean; readonly grounded: boolean; readonly spread: JSX.Element }): JSX.Element {
  const shown = (text: string, unseen: string): string => (props.grounded ? text : unseen)
  return (
    <section class="flex flex-col gap-2">
      <h3 class="text-xs font-bold uppercase tracking-wide text-text-secondary">天井狙い（AT終了まで）</h3>
      <dl class="grid grid-cols-2 gap-2 @roomy:grid-cols-4">
        <OutlookTile label="期待値" value={props.priced ? shown(theoreticalFigureText(seal.play(props.hunt.yen)), UNSEEN.yen) : shown(signedMedalsText(seal.play(props.hunt.medals)), UNSEEN.medals)} />
        <OutlookTile label="ATまで" value={shown(aboutText(props.hunt.games, "G"), UNSEEN.games)} />
        <OutlookTile label="ATの獲得" value={shown(aboutText(props.hunt.atMedals, "枚"), UNSEEN.medals)} />
        <Show when={props.hunt.triggerMedals > 0}>
          <OutlookTile label="ボーナスの獲得" value={shown(aboutText(props.hunt.triggerMedals, "枚"), UNSEEN.medals)} />
        </Show>
        <OutlookTile label="天井で当選" value={shown(shareText(props.hunt.byCeiling), UNSEEN.share)} />
      </dl>
      <Show when={props.grounded}>{props.spread}</Show>
      <p class="text-xs text-text-muted">ここから打ち続けて、次のATが終わるまでの平均です。</p>
    </section>
  )
}
