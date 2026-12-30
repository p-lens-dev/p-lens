import { For, type JSX } from "solid-js"

import type { PlayTerms } from "../../../core/parlor/terms"
import type { TallySummary } from "../../../core/report/tallies"
import { seal } from "../../../mummer"
import { cabinetNumberText } from "../../wording/cabinet"
import { formatDay } from "../../wording/dates"
import { parlorNameText, rateText } from "../../wording/parlor"
import { POSTED_BY } from "../../wording/posted-by"
import { NO_PARLOR } from "../../wording/tallies"

const GAME_KINDS = { pachinko: "パチンコ", pachislot: "スロット" } as const

/** What a tally was, under its machine's name: the model name the book keeps it under, when, where and at which cabinet, then its game and the rate its play was on, as its play's log says it in its head. Each is said even where the tally names none: no parlor in words, the rest as dashes. */
export function Facts(props: { readonly tally: TallySummary; readonly parlorName: string | undefined; readonly modelName: string | undefined; readonly terms: PlayTerms | undefined; readonly posted: boolean }): JSX.Element {
  const facts = (): readonly (readonly [string, string])[] => [
    ["型式", props.modelName ?? "--"],
    ["日付", formatDay(props.tally.date)],
    ["店舗", props.parlorName === undefined ? NO_PARLOR : parlorNameText(seal.parlor(props.parlorName))],
    ["台番号", props.tally.cabinetNumber === undefined ? "--" : cabinetNumberText(seal.cabinet(props.tally.cabinetNumber))],
    ["種別", props.tally.gameKind === undefined ? "--" : GAME_KINDS[props.tally.gameKind]],
    ["レート", props.tally.gameKind === undefined || props.terms === undefined ? "--" : rateText(props.tally.gameKind, props.terms)],
    ...(props.posted ? [[POSTED_BY.label, POSTED_BY.value] as const] : []),
  ]
  return <FactLines facts={facts()} />
}

/** Facts, a line each: what it is, and what is said of it. */
export function FactLines(props: { readonly facts: readonly (readonly [string, string])[] }): JSX.Element {
  return (
    <dl class="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
      <For each={props.facts}>
        {([label, value]) => (
          <>
            <dt class="text-text-muted">{label}</dt>
            <dd class="break-words text-text-primary">{value}</dd>
          </>
        )}
      </For>
    </dl>
  )
}
