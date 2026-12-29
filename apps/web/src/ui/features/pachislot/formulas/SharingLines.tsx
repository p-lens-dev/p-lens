import { Show, type JSX } from "solid-js"

import type { RegistrationKind } from "../../../../core/catalog/quota"
import { quotaStandingText, REGISTER_OFFLINE } from "../../../wording/catalog"
import { describeError } from "../../../wording/errors"
import { Resending } from "./Resending"
import type { Sharing } from "./sharing"

/** What is said over the button a formula is shared with: that it goes again, what was refused, and how many more may be sent. */
export function SharingLines(props: { readonly sharing: Sharing; readonly kind: RegistrationKind | "hypothesis" }): JSX.Element {
  return (
    <>
      <Show when={props.sharing.sending() === "resending"}>
        <Resending />
      </Show>
      <Show when={props.sharing.failure()} keyed>
        {(error) => <p role="alert" class="text-sm text-negative">{describeError(error)}</p>}
      </Show>
      <Show when={props.sharing.standing()} keyed>
        {(where) => <p class="text-xs text-text-muted">{quotaStandingText(props.kind, where)}</p>}
      </Show>
      <Show when={props.sharing.unreached()}>
        <p class="text-xs text-text-muted">{REGISTER_OFFLINE}</p>
      </Show>
    </>
  )
}
