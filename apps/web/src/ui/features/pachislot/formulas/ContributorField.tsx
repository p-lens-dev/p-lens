import { type JSX } from "solid-js"

import { readContributorName } from "../../../../core/catalog/contributor"
import { TextField } from "../../../primitives/text-field"
import { CONTRIBUTOR_NAME_NOTE, describeContributorNameProblem } from "../../../wording/catalog"

/** The handle a formula is signed with, for whoever cares to: what is said under it is where it shows, unless told otherwise. */
export function ContributorField(props: { readonly typed: string; readonly note?: string; readonly onChange: (typed: string) => void }): JSX.Element {
  const wording = (): string | undefined => {
    const read = readContributorName(props.typed)
    return read.ok ? undefined : describeContributorNameProblem(read.error)
  }
  return (
    <div class="flex max-w-md flex-col gap-1">
      <div class="max-w-[14em]">
        <TextField label="投稿者名（任意）" value={props.typed} onChange={props.onChange} invalid={wording() !== undefined} error={wording()} />
      </div>
      <p class="text-xs text-text-muted">{props.note ?? CONTRIBUTOR_NAME_NOTE}</p>
    </div>
  )
}
