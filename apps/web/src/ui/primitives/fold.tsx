import type { JSX } from "solid-js"

/** One thing the screens do not show, folded under a heading that says it in a line, opened by whoever wants the rest. */
export function Fold(props: { readonly title: string; readonly children: JSX.Element }): JSX.Element {
  return (
    <details class="group border-b border-border py-2">
      <summary class="cursor-pointer list-none py-1 text-sm font-semibold text-text-primary marker:hidden hover:text-accent">
        <span class="mr-1.5 inline-block text-text-muted transition-transform group-open:rotate-90">›</span>
        {props.title}
      </summary>
      <div class="flex flex-col gap-2 pb-2 pl-4 pt-1 text-sm leading-relaxed text-text-secondary">{props.children}</div>
    </details>
  )
}
