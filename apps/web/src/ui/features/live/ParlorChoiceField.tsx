import { createSignal, Show, type JSX } from "solid-js"

import { identityKey } from "../../../core/parlor/parlor"
import { Combobox } from "../../primitives/combobox"
import { PlusIcon, QuestionIcon } from "../../primitives/icons"
import { leaveFor, stayWhileOffline } from "../../primitives/leaving"
import { locateFailedText, PARLOR_DETAIL_OFFLINE, parlorChoiceText, SHOW_LISTED_PARLOR, SUBMIT_PARLOR, SURVEY_OFFLINE, TYPED_PARLOR_REFUSED } from "../../wording/parlor"
import type { ParlorChoice } from "./parlor-choice"
import { seal } from "../../../mummer"

const ROUND_BUTTON = "mb-1 flex size-8 shrink-0 items-center justify-center rounded-full border-[1.333px] border-current text-text-secondary hover:text-text-primary [&_svg]:size-4"

const LISTED_PARLOR_BUTTON = "mb-1 flex size-8 shrink-0 items-center justify-center rounded-full text-listed-parlor hover:text-listed-parlor-hover [&_svg]:size-8"

/** The parlor a play started at none may still be said to have been at, chosen and never typed, with the way to submit one the list lacks: it stands where a play at a parlor has its name. */
export function ParlorChoiceField(props: { readonly parlor: ParlorChoice }): JSX.Element {
  const parlor = props.parlor
  const [searching, setSearching] = createSignal(false)
  /** A typed name is refused once the field is left with it, and not while it is still a search. */
  const refused = (): boolean => parlor.typedOnly() && !searching()
  return (
    <div class="flex flex-col gap-1.5 @roomy:max-w-xl">
      <div class="flex min-w-0 items-end gap-2">
        <div class="min-w-0 flex-1">
          <Combobox
            label="店舗"
            placeholder="指定しない"
            options={parlor.offers().map((offer) => ({ value: identityKey(offer.parlor.identity), label: parlorChoiceText(seal.parlor(offer.name)), note: offer.note, foundFirst: offer.foundFirst }))}
            value={parlor.key() === "" ? undefined : parlor.key()}
            onChange={(key) => parlor.choose(key ?? "")}
            matches={(key, typed) => parlor.offerOf().get(key)?.matches(typed) ?? false}
            invalid={refused()}
            onTyped={parlor.setTyped}
            onSearching={setSearching}
          />
        </div>
        <Show
          when={parlor.lookingUp()}
          keyed
          fallback={
            <button type="button" aria-label={SUBMIT_PARLOR} title={SUBMIT_PARLOR} tabIndex={-1} onMouseDown={(event) => event.preventDefault()} onClick={() => parlor.submitParlor()} class={ROUND_BUTTON}>
              <PlusIcon />
            </button>
          }
        >
          {(address) => (
            <button type="button" aria-label={SHOW_LISTED_PARLOR} title={SHOW_LISTED_PARLOR} tabIndex={-1} onMouseDown={(event) => event.preventDefault()} onClick={() => leaveFor(address, PARLOR_DETAIL_OFFLINE)} class={LISTED_PARLOR_BUTTON}>
              <QuestionIcon />
            </button>
          )}
        </Show>
      </div>
      <Show when={parlor.locateFailure()} keyed>
        {(error) => <p class="text-xs text-text-muted">{locateFailedText(error)}</p>}
      </Show>
      <Show when={parlor.locating()} keyed>
        {(address) => (
          <a href={address} onClick={(event) => stayWhileOffline(event, SURVEY_OFFLINE)} class="animate-[emerge_1.6s_ease-out] text-xs text-text-secondary underline underline-offset-2 hover:text-text-primary">
            {parlor.locateRequest()}
          </a>
        )}
      </Show>
      <Show when={refused()}>
        <p role="alert" class="text-xs text-negative">
          {TYPED_PARLOR_REFUSED}
        </p>
      </Show>
    </div>
  )
}
