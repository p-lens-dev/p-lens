import type { JSX } from "solid-js"

import { TextField } from "../../../primitives/text-field"
import type { TermsField, TermsForm } from "../../live/start-terms"

/** How a name over one of the terms is written: a size under the app's small one and never broken, so that six characters stay on one line over a cell a quarter of the narrowest phone wide. */
export const TERM_NAME = "whitespace-nowrap text-[11px] font-bold leading-4 tracking-wide text-text-secondary"

/** One of a corner's numbers under its own short name. The name is drawn here, in the terms' own size, and the field keeps it only for a screen reader. */
export function TermField(props: {
  readonly label: string
  readonly field: TermsField
  readonly suffix: string
  readonly inputMode?: "numeric" | "decimal"
  readonly form: TermsForm
  readonly invalid: readonly TermsField[]
  readonly onChange: (field: TermsField, text: string) => void
  readonly onFocus: () => void
}): JSX.Element {
  return (
    <div class="flex min-w-0 flex-col gap-1.5">
      <span aria-hidden="true" class={TERM_NAME}>
        {props.label}
      </span>
      <TextField
        label={props.label}
        labelHidden
        value={props.form[props.field]}
        onChange={(text) => props.onChange(props.field, text)}
        inputMode={props.inputMode ?? "numeric"}
        suffix={props.suffix}
        invalid={props.invalid.includes(props.field)}
        onFocus={props.onFocus}
        required
        compact
      />
    </div>
  )
}
