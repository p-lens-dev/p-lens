import type { JSX } from "solid-js"

/** One figure of a group's card: its name, then the figure set to the right of its column, on one line whatever it says. */
export function GroupFigure(props: { readonly label: string; readonly spaced?: boolean; readonly children: JSX.Element }): JSX.Element {
  return (
    <>
      <dt class="whitespace-nowrap text-xs text-text-muted" classList={{ "pl-5": props.spaced === true }}>
        {props.label}
      </dt>
      <dd class="min-w-0 whitespace-nowrap text-right tabular-nums text-text-primary">{props.children}</dd>
    </>
  )
}
