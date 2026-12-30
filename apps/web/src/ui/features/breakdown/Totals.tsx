import { Show, type JSX } from "solid-js"

/** One total on a line of its own, its name at the left and the figure at the right, as a trial balance lists them. */
export function Total(props: { readonly label: string; readonly value: string; readonly look?: string; readonly note?: string | undefined; readonly minor?: boolean }): JSX.Element {
  return (
    <div class={`flex items-baseline justify-between gap-3 border-b border-border last:border-b-0 ${props.minor === true ? "py-1 pl-3" : "py-1.5"}`}>
      <dt class={props.minor === true ? "text-xs text-text-muted" : "text-sm text-text-secondary"}>{props.label}</dt>
      <dd class="flex flex-col items-end">
        <span class={`text-sm font-semibold tabular-nums ${props.look ?? "text-text-primary"}`}>{props.value}</span>
        <Show when={props.note}>{(note) => <span class="text-xs tabular-nums text-text-muted">{note()}</span>}</Show>
      </dd>
    </div>
  )
}

/** Totals of one kind under their head, a line to each. */
export function Totals(props: { readonly head: string; readonly children: JSX.Element }): JSX.Element {
  return (
    <section aria-label={props.head} class="flex flex-col gap-1">
      <h2 class="text-xs font-semibold text-text-muted">{props.head}</h2>
      <dl class="rounded-md bg-surface-1 px-3">{props.children}</dl>
    </section>
  )
}
