import type { JSX } from "solid-js"

import { isZero } from "../../../core/decimal/decimal"
import type { Group } from "../../../core/report/breakdown"
import { inferredShareText, NOT_TALLIED } from "../../wording/breakdown"
import { Figure } from "../tallies/Figure"

/** What a month's tallies were worth, beside what they made, with how much of it was inferred where any was. */
export function MonthWorth(props: { readonly total: Group; readonly theoreticalKept: boolean }): JSX.Element {
  return (
    <Figure
      label="期待値"
      value={props.total.theoretical}
      kind="theoretical"
      instead={props.theoreticalKept ? undefined : NOT_TALLIED}
      {...(props.theoreticalKept && !isZero(props.total.inferred) ? { captions: [inferredShareText(props.total.inferred)] } : {})}
    />
  )
}
