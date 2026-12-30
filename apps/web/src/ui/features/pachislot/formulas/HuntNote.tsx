import type { JSX } from "solid-js"

import type { Basis } from "../../../../core/pachislot/formula"
import { atModesOf } from "../../../../core/pachislot/at-modes"
import { atEndingsOf, huntsJustAfterMissed } from "../../../../core/pachislot/path"
import type { Prior } from "../../../../core/pachislot/prior"
import { isAfterReset } from "../../../../core/pachislot/setting-change"
import { priorName } from "../../../wording/pachislot/formula"
import { missedName, triggerWordsOf } from "../../../wording/pachislot/trigger"
import { sideBonusLabel, typedSince, type HuntConditions } from "./hunt-conditions"

/** What a 天井狙い table's figures are of, by what was said of the cabinet. */
export function HuntNote(props: { readonly basis: Basis; readonly prior: Prior | undefined; readonly conditions: HuntConditions }): JSX.Element {
  const labels = (): Readonly<Record<string, string>> => props.basis.spec.components.label ?? {}
  const labelOf = (among: readonly { readonly id: string; readonly label: string }[], id: string | undefined): string | undefined => among.find((each) => each.id === id)?.label
  const modeLabel = (): string | undefined => labelOf(atModesOf(props.basis.normalized, labels()), props.conditions.mode())
  const endingLabel = (): string | undefined => (isAfterReset(props.conditions.settingChange()) ? undefined : labelOf(atEndingsOf(props.basis.normalized, labels()), props.conditions.ending()))
  const side = (): string | undefined => sideBonusLabel(props.basis)
  const justAfterMissed = (): boolean => huntsJustAfterMissed(props.basis.normalized, props.conditions.misses(), typedSince(props.conditions.atToBonus()))
  return (
    <p class="text-xs text-text-muted">
      設定配分「{((weighed) => (weighed === undefined ? "--" : priorName(weighed)))(props.prior)}」のもとで、通常時は現金で打ち、次のATが終わるまでの平均です。
      {justAfterMissed() ? ((trigger) => `${trigger.name}スルーは、${missedName("cz-missed", trigger)}の直後として出しています。`)(triggerWordsOf(props.basis.normalized)) : ""}
      {((label) => (label === undefined ? "" : `前のATが${label}だった場合の値です。`))(endingLabel())}
      {((label) => (label === undefined ? "" : `モードが「${label}」と分かっている場合の値です。`))(modeLabel())}
      {((label) => (label === undefined || typedSince(props.conditions.sinceSide()) !== undefined ? "" : `${label}は、前回からのG数が分からないものとして平均の確率で入れています。`))(side())}
    </p>
  )
}
