import type { JSX } from "solid-js"

import type { Measured } from "../../../../core/pachinko/consumption"
import { measuredSpinRangeOf } from "../../../../core/pachinko/spin-spread/spin-spread"
import type { PlayTheoreticalValue } from "../../../../core/pachinko/theoretical-value"
import { minutesUntilPlayedUntil, PLAYED_UNTIL_HOUR, workOf, type Work } from "../../../../core/pachinko/work"
import type { PlayTerms } from "../../../../core/parlor/terms"
import { seal } from "../../../../mummer"
import { useApp } from "../../../context"
import { InfoNote } from "../../../primitives/popover"
import { theoreticalFigureText } from "../../../wording/numbers"

/**
 * What the note says, worked out as it opens: the minutes left to nine are
 * read off the clock then, and the note is opened anew to read them again.
 */
function WorkLines(props: {
  readonly value: PlayTheoreticalValue | undefined
  readonly spinsPerHour: number
  readonly measured: Measured | undefined
  readonly terms: PlayTerms | undefined
}): JSX.Element {
  const app = useApp()
  const minutesLeft = minutesUntilPlayedUntil(new Date(app.services.now()), app.services.preferences.businessDayTurn())
  const work = (): Work | undefined =>
    props.value === undefined ? undefined : workOf(props.value, props.spinsPerHour, minutesLeft, measuredSpinRangeOf(props.measured, props.terms))
  return (
    <p>
      仕事量です。
      <br />
      {PLAYED_UNTIL_HOUR}:00まで打つと、
      <br />
      期待値は<span class="mx-1 text-base tabular-nums">{theoreticalFigureText(seal.play(work()?.value))}</span>
      <br />
      <span class="text-xs text-text-muted tabular-nums">
        （{work()?.range?.coveragePercent ?? "--"}%の確率で{theoreticalFigureText(seal.play(work()?.range?.low))}〜{theoreticalFigureText(seal.play(work()?.range?.high))}の範囲内）
      </span>
    </p>
  )
}

/**
 * The small i by a live play's theoretical value so far: its work (仕事量),
 * what the play comes to if played on until nine in the evening at the pace
 * its formula says (200 an hour where it says none), with ten minutes' rest
 * in every two hours, and the range that is likely in by the cabinet's
 * likely spin performance (`workOf`). Dashes until the play has a value.
 */
export function WorkNote(props: {
  readonly value: PlayTheoreticalValue | undefined
  readonly spinsPerHour: number
  readonly measured: Measured | undefined
  readonly terms: PlayTerms | undefined
}): JSX.Element {
  return (
    <InfoNote label="期待値（ここまで）について">
      <WorkLines value={props.value} spinsPerHour={props.spinsPerHour} measured={props.measured} terms={props.terms} />
    </InfoNote>
  )
}
