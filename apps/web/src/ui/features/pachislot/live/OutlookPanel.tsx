import { Show, type JSX } from "solid-js"

import type { PlayOutlook } from "../../../../application/pachislot/weighing"
import { OUTLAY_LIKELY } from "../../../wording/fields"
import { theoreticalFigureText } from "../../../wording/numbers"
import { diagnosisText, medalsPerGameText, payoutRateText, UNSEEN } from "../../../wording/pachislot/formula"
import { HuntOutlook } from "./HuntOutlook"
import { OutlookTile } from "./OutlookTile"
import { SettingLevelOdds } from "./SettingLevelOdds"
import { seal } from "../../../../mummer"

/**
 * How a cabinet looks by what has been seen at it: the odds of each setting
 * level, then the theoretical value of a game, an hour and the games played
 * so far under them, and at an AT machine what playing on to the next AT
 * is worth. Yen is shown only where the play has terms to price it by. A
 * cabinet whose figures rest on nothing has dashes for all of them. Where
 * the player has diagnosed the cabinet's setting level, the odds are still
 * inferred and shown, and the figures after them are that level's, which
 * is said in bold above them.
 */
export function OutlookPanel(props: { readonly outlook: PlayOutlook; readonly prior: string; readonly spread: JSX.Element }): JSX.Element {
  const valued = (): boolean => props.outlook.grounded || props.outlook.diagnosedSettingLevel !== undefined
  return (
    <div class="flex flex-col gap-3">
      <SettingLevelOdds settingLevels={props.outlook.settingLevels} prior={props.prior} grounded={props.outlook.grounded} />
      <Show when={props.outlook.diagnosedSettingLevel} keyed>
        {(level) => (
          <p class="rounded-md border border-border px-3 py-2 text-xs text-text-secondary">
            期待値は、設定の自己診断「<span class="font-bold text-text-primary">{diagnosisText(level)}</span>」で計算しています。
          </p>
        )}
      </Show>
      <dl class="grid grid-cols-2 gap-2 @roomy:grid-cols-4">
        <OutlookTile label="期待機械割" value={valued() ? payoutRateText(props.outlook.payoutRate) : UNSEEN.payoutRate} />
        <Show when={props.outlook.netPerGame !== undefined}>
          <OutlookTile label="1Gあたり" value={valued() ? medalsPerGameText(props.outlook.netPerGame ?? 0) : UNSEEN.medalsPerGame} />
        </Show>
        <Show when={props.outlook.theoreticalValuePerHour !== undefined}>
          <OutlookTile label="期待値（時給）" value={valued() ? theoreticalFigureText(seal.play(props.outlook.theoreticalValuePerHour ?? 0)) : UNSEEN.yen} />
        </Show>
        <Show when={props.outlook.theoreticalValue !== undefined}>
          <OutlookTile label="期待値（ここまで）" value={valued() ? theoreticalFigureText(seal.play(props.outlook.theoreticalValue ?? 0)) : UNSEEN.yen} />
        </Show>
      </dl>
      <Show when={props.outlook.outlayLikely && valued()}>
        <p class="text-xs text-text-muted">{OUTLAY_LIKELY}</p>
      </Show>
      <Show when={props.outlook.hunt} keyed>
        {(hunt) => <HuntOutlook hunt={hunt} priced={props.outlook.priced} grounded={valued()} spread={props.spread} />}
      </Show>
      <Show when={!props.outlook.priced}>
        <p class="text-xs text-text-muted">貸枚のレートと交換率を入れると、期待値が円で出ます。</p>
      </Show>
    </div>
  )
}
