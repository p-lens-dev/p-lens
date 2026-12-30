import type { JSX } from "solid-js"

/** One figure of how a cabinet looks, under what it is. */
export function OutlookTile(props: { readonly label: string; readonly value: string }): JSX.Element {
  return (
    <div class="flex flex-col gap-0.5 rounded-lg border border-border px-3 py-2">
      <dt class="text-xs font-bold text-text-muted">{props.label}</dt>
      <dd class="text-xl font-bold tabular-nums text-text-primary">{props.value}</dd>
    </div>
  )
}
