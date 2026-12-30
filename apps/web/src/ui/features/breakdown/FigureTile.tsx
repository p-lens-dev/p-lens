import { Show, type JSX } from "solid-js"

import type { Decimal } from "../../../core/decimal/decimal"
import { seal } from "../../../mummer"
import { actualLook, theoreticalLook } from "../../theme/emphasis"
import { formatSignedYen, formatTheoreticalYen, toneOf } from "../../wording/numbers"

/** One figure under its name; `--` where there is none to show. */
export function FigureTile(props: { readonly label: string; readonly value: string; readonly look?: string; readonly note?: string | undefined }): JSX.Element {
  return (
    <div class="flex min-w-0 flex-col gap-0.5 rounded-md bg-surface-1 px-3 py-2">
      <dt class="text-xs text-text-muted">{props.label}</dt>
      <dd class={`text-base font-semibold tabular-nums ${props.look ?? "text-text-primary"}`}>{props.value}</dd>
      <Show when={props.note}>{(note) => <dd class="text-xs tabular-nums text-text-muted">{note()}</dd>}</Show>
    </div>
  )
}

/** A figure as a tile shows it, and the class it is drawn in. */
export type Drawn = { readonly value: string; readonly look?: string }

/** A result as a tile shows it, coloured by which way it went while results are emphasised; `--` where there is none. */
export const result = (value: Decimal | undefined): Drawn =>
  value === undefined ? { value: "--" } : { value: formatSignedYen(seal.tally(value)), look: actualLook(toneOf(seal.tally(value))) }

/** A theoretical value as a tile shows it: marked either way, `±¥0` for nothing, and coloured by which way while theoretical values are emphasised; `--` where there is none. */
export const worth = (value: Decimal | undefined): Drawn =>
  value === undefined ? { value: "--" } : { value: formatTheoreticalYen(seal.tally(value)), look: theoreticalLook(toneOf(seal.tally(value))) }
