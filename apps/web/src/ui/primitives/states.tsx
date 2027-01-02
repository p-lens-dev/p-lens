import { Match, Show, Switch, type JSX } from "solid-js"

import type { Outcome } from "../../application/errors"
import { describeError } from "../wording/errors"
import { createWait, ON_AN_EMPTY_PAGE, STAYS_TO_BE_READ, type Pace } from "./waiting"

/** What is shown while something is on its way. */
export function Loading(): JSX.Element {
  return (
    <p class="px-4 py-6 text-sm text-text-muted" role="status">
      読み込み中…
    </p>
  )
}

/**
 * An answer that may not have arrived yet, drawn in each of its three states:
 * waiting, failed with what went wrong, or ready. A wait too short to notice
 * is passed over in silence, and a sign that is shown comes down at the
 * place's `pace`: once it has been up long enough to be read, where none is
 * given. Where the screen can stand in its shape before the answer is there,
 * `meanwhile` is that, in place of silence and sign alike.
 */
export function Loaded<T>(props: {
  readonly outcome: Outcome<T> | undefined
  readonly pace?: Pace
  readonly meanwhile?: JSX.Element
  readonly children: (value: T) => JSX.Element
}): JSX.Element {
  const wait = createWait(() => props.outcome === undefined, props.pace ?? STAYS_TO_BE_READ)
  return (
    <Switch>
      <Match when={wait().type !== "over"}>{props.meanwhile ?? <Show when={wait().type === "shown"}><Loading /></Show>}</Match>
      <Match when={props.outcome?.ok === false && props.outcome.error} keyed>
        {(error) => (
          <div role="alert" class="m-4 rounded-md border border-negative/40 bg-negative/10 px-4 py-3 text-sm text-text-primary">
            {describeError(error)}
          </div>
        )}
      </Match>
      <Match when={props.outcome?.ok === true && props.outcome} keyed>
        {(ready) => props.children(ready.value)}
      </Match>
    </Switch>
  )
}

/** The sign of waiting, laid over the top of what is waited for. */
function SignOver(): JSX.Element {
  return (
    <div class="absolute inset-0 flex items-start justify-center pt-16">
      <p class="rounded-md border border-border bg-surface-2 px-3 py-1.5 text-sm text-text-secondary shadow-lg" role="status">
        読み込み中…
      </p>
    </div>
  )
}

/**
 * Something shown while a new answer for it is on its way: left where it
 * is, faded, with the sign of waiting laid over it — so a screen asked
 * anew, for another period or another month, keeps its shape rather than
 * going blank. A wait too short to notice is passed over in silence.
 */
export function Refreshing(props: { readonly loading: boolean; readonly children: JSX.Element }): JSX.Element {
  const wait = createWait(() => props.loading, STAYS_TO_BE_READ)
  return (
    <div class="relative">
      <div class="transition-opacity" classList={{ "opacity-40": wait().type === "shown" }}>
        {props.children}
      </div>
      <Show when={wait().type === "shown"}>
        <SignOver />
      </Show>
    </div>
  )
}

/**
 * A page a finger turns (`createPageTurn`), standing empty as it is turned
 * with its room kept, so that it stays scrolled where it was. Where what it
 * will say is long in coming, the sign of waiting is laid over the empty page.
 */
export function TurnedPage(props: { readonly blank: boolean; readonly children: JSX.Element }): JSX.Element {
  const wait = createWait(() => props.blank, ON_AN_EMPTY_PAGE)
  return (
    <div class="relative">
      <div classList={{ invisible: props.blank }}>{props.children}</div>
      <Show when={wait().type === "shown"}>
        <SignOver />
      </Show>
    </div>
  )
}

/** What a list or a screen says when it has nothing to show. */
export function EmptyState(props: { readonly title: string; readonly children?: JSX.Element }): JSX.Element {
  return (
    <div class="flex flex-col items-center gap-2 px-6 py-12 text-center">
      <p class="font-semibold text-text-primary">{props.title}</p>
      <div class="max-w-sm text-sm text-text-muted">{props.children}</div>
    </div>
  )
}
