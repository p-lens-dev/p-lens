import { createSignal, Show, type JSX } from "solid-js"
import { identityKey } from "../../../core/parlor/parlor"
import { Combobox } from "../../primitives/combobox"
import { parlorChoiceText } from "../../wording/parlor"
import { TYPED_PARLOR_REFUSED } from "../../wording/typed-parlor"
import { ReportMovedNote } from "../parlor-offers/ReportMovedNote"
import type { YenTallyEditing } from "./yen-tally-editing"
import { seal } from "../../../mummer"
import { ALL_PARLORS_FOUND_UP_TO } from "../../../core/parlor/search"
import { HALF_ON_A_WIDE_SCREEN } from "./half-width"
import { ParlorButton } from "./ParlorButton"
import { Whereabouts } from "./Whereabouts"

/** The parlor a play was at, chosen and never typed, with the way to submit one the list lacks. */
export function ParlorField(props: { readonly editing: YenTallyEditing }): JSX.Element {
  const editing = props.editing
  const [searching, setSearching] = createSignal(false)
  /** A typed name is refused once the field is left with it, and not while it is still a search. */
  const refused = (): boolean => editing.typedOnly() && !searching()
  return (
    <div class={`flex flex-col gap-1.5 ${HALF_ON_A_WIDE_SCREEN}`}>
      <div class="flex min-w-0 items-end gap-2">
        <div class="min-w-0 flex-1">
          <Combobox
            label="店舗"
            placeholder="指定しない"
            options={editing.offers().map((offer) => ({ value: identityKey(offer.parlor.identity), label: parlorChoiceText(seal.parlor(offer.name)), note: offer.note, foundFirst: offer.foundFirst }))}
            value={editing.form().parlorKey === "" ? undefined : editing.form().parlorKey}
            onChange={(key) => editing.chooseParlor(key ?? "")}
            allFoundUpTo={ALL_PARLORS_FOUND_UP_TO}
            matches={(key, typed) => editing.offerOf().get(key)?.matches(typed) ?? false}
            invalid={refused() || editing.nudged("parlor")}
            onFocus={editing.parlorFocused}
            onTyped={editing.setParlorTyped}
            onSearching={setSearching}
          />
        </div>
        <ParlorButton editing={editing} />
      </div>
      <ReportMovedNote gameKind={editing.form().gameKind} moved={editing.reportMoved()} onApply={editing.applyReportMoved} />
      <Whereabouts editing={editing} />
      <Show when={refused()}>
        <p role="alert" class="text-xs text-negative">
          {TYPED_PARLOR_REFUSED}
        </p>
      </Show>
    </div>
  )
}
