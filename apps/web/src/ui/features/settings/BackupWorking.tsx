import { Match, Switch, type JSX } from "solid-js"

import type { ApplicationError } from "../../../application/errors"
import { BusyWords } from "../../primitives/busy-words"
import { describeError } from "../../wording/errors"

/** What a press among the backups is doing, or how the last one failed. */
export type Working = { readonly type: "idle" } | { readonly type: "working" } | { readonly type: "failed"; readonly error: ApplicationError }

function Failure(props: { readonly error: ApplicationError }): JSX.Element {
  return (
    <p role="alert" class="rounded-md border border-negative/40 bg-negative/10 px-3 py-2 text-sm text-text-primary">
      {describeError(props.error)}
    </p>
  )
}

/** What is said of a press while it works, and of one that failed. */
export function WorkingNote(props: { readonly working: Working; readonly busy: string }): JSX.Element {
  return (
    <Switch>
      <Match when={props.working.type === "working"}>
        <p class="text-sm text-text-muted" role="status">
          <BusyWords words={props.busy} />
        </p>
      </Match>
      <Match when={props.working.type === "failed" && props.working} keyed>
        {(failed) => <Failure error={failed.error} />}
      </Match>
    </Switch>
  )
}
