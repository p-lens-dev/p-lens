import { For, type JSX } from "solid-js"

import { BORDER_GRADES, gateOf, SPINS_BEFORE_GATES, type BorderGrade, type BorderMark } from "../../../../core/pachinko/border-standing"
import { CrownIcon, HexagramIcon, StarIcon, StarOutlineIcon, TrianglesDownIcon, TriangleUpIcon } from "../../../primitives/icons"
import { borderMarkSays, gateMinutesText, NO_GATE, gateSpinsText, gateWobbleText, gradeFloorText } from "../../../wording/pachinko/play"

const DRAWN = "[&_svg]:inline [&_svg]:h-3.5 [&_svg]:w-auto [&_svg]:align-[-0.15em]"

const MARKS: Readonly<Record<BorderGrade, { readonly shape: () => JSX.Element; readonly look: string }>> = {
  crowned: { shape: () => <CrownIcon />, look: `text-mark-gold ${DRAWN}` },
  shining: { shape: () => <HexagramIcon />, look: `text-mark-gold motion-safe:animate-[shine_2.4s_ease-in-out_3] ${DRAWN}` },
  outstanding: { shape: () => <StarOutlineIcon />, look: `text-mark-gold ${DRAWN}` },
  excellent: { shape: () => <StarIcon />, look: `text-mark-red ${DRAWN}` },
  strong: { shape: () => <TriangleUpIcon />, look: `text-mark-purple ${DRAWN}` },
  professional: { shape: () => <TriangleUpIcon />, look: `text-mark-green ${DRAWN}` },
  modest: { shape: () => <TriangleUpIcon />, look: `text-mark-blue ${DRAWN}` },
  near: { shape: () => <TrianglesDownIcon count={1} />, look: `text-mark-yellow ${DRAWN}` },
  short: { shape: () => <TrianglesDownIcon count={1} />, look: `text-mark-red ${DRAWN}` },
  shorter: { shape: () => <TrianglesDownIcon count={2} />, look: `text-mark-red ${DRAWN}` },
  deep: { shape: () => <TrianglesDownIcon count={3} />, look: `text-mark-red ${DRAWN}` },
  deepest: { shape: () => <TrianglesDownIcon count={4} />, look: `text-mark-red ${DRAWN}` },
}

/** A mark that says where the play stands against its border and how far, by its shape and colour and, for whoever cannot see them, in words. */
export function StandingMark(props: { readonly mark: BorderMark }): JSX.Element {
  return (
    <span role="img" aria-label={borderMarkSays(props.mark)} title={borderMarkSays(props.mark)} class={`ml-0.5 align-middle text-xs ${MARKS[props.mark.grade].look}`}>
      {MARKS[props.mark.grade].shape()}
    </span>
  )
}

/**
 * Every mark a play's spin performance can wear, the best first, as a
 * table: the mark, the hour's worth it stands for, and for the best four
 * the minutes played and the wobble in the hour's worth they wait for,
 * with the spins they wait for as well said under it.
 */
export function StandingMarksLegend(): JSX.Element {
  return (
    <div class="flex flex-col gap-1">
      <table class="w-full text-xs">
        <thead>
          <tr class="border-b border-border text-left text-text-muted">
            <th scope="col" class="w-12 py-1 font-normal">記号</th>
            <th scope="col" class="py-1 font-normal">時給換算</th>
            <th scope="col" class="py-1 font-normal">経過時間</th>
            <th scope="col" class="py-1 font-normal">時給のブレ</th>
          </tr>
        </thead>
        <tbody>
          <For each={BORDER_GRADES}>
            {(grade: BorderGrade) => (
              <tr class="border-b border-border/50 last:border-b-0">
                <td class="py-1">
                  <StandingMark mark={{ standing: BORDER_GRADES.indexOf(grade) < BORDER_GRADES.indexOf("near") ? "above" : "below", grade }} />
                </td>
                <td class="py-1 tabular-nums">{gradeFloorText(grade)}</td>
                <td class="py-1 tabular-nums">{((gate) => (gate === undefined ? NO_GATE : gateMinutesText(gate.minutes)))(gateOf(grade))}</td>
                <td class="py-1 tabular-nums">{((gate) => (gate === undefined ? NO_GATE : gateWobbleText(gate.wobble)))(gateOf(grade))}</td>
              </tr>
            )}
          </For>
        </tbody>
      </table>
      <p class="text-xs text-text-muted">{gateSpinsText(SPINS_BEFORE_GATES)}</p>
    </div>
  )
}
