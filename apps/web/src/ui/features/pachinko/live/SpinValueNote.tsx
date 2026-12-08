import type { JSX } from "solid-js"

import { seal } from "../../../../mummer"
import { InfoNote } from "../../../primitives/popover"
import { formatCount, theoreticalFigureText } from "../../../wording/numbers"

/**
 * The small i by a live play's theoretical value a spin: what it is (回転単価,
 * as measured so far), and that value over an hour (期待時給) at the pace its
 * formula says a cabinet plays, or 200 an hour where it says none
 * (`paceOf`). Dashes until the play has a value.
 */
export function SpinValueNote(props: { readonly yenPerSpin: number | undefined; readonly spinsPerHour: number }): JSX.Element {
  return (
    <InfoNote label="期待値（1回転）について">
      <p>
        回転単価です（現在まで）。
        <br />
        時速が1時間{formatCount(props.spinsPerHour)}回転だと、
        <br />
        期待時給<span class="ml-1 text-base tabular-nums">{theoreticalFigureText(seal.play(props.yenPerSpin === undefined ? undefined : props.yenPerSpin * props.spinsPerHour))}</span>
      </p>
    </InfoNote>
  )
}
