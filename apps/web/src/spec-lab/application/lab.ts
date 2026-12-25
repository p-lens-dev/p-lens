import type { LabFiguresDto, ProbabilityDto, WorkBackDto } from "@p-lens/contracts/pachinko"

import type { Outcome } from "../../application/errors"
import { fromPachinkoEngine } from "../../application/lift"
import type { Basis } from "../../core/pachinko/formula"
import { mapOk, Ok } from "../../core/result/result"
import { benchOf, NOTHING_TYPED, questionOf, spanOf, type Bench, type Problem, type Question } from "../core/bench"
import type { SpecLab } from "../port/spec-lab"

/** A machine and the conditions it is worked out under: a formula's, or one still being made. */
export type Machine = Pick<Basis, "spec" | "conditions">

/** A formula's machine laid out to be moved, from its 期待値基礎値 under its own conditions. */
export const openBench = async (lab: SpecLab, { spec, conditions }: Machine): Promise<Outcome<Bench>> =>
  mapOk(fromPachinkoEngine(await lab.ask("layOut", { spec, conditions })), (laid) => benchOf(spec, laid))

/** What a question comes to under a formula's own conditions. */
export const workedBack = async (lab: SpecLab, { spec, conditions }: Machine, question: Question): Promise<Outcome<WorkBackDto>> =>
  fromPachinkoEngine(await lab.ask("workBack", { spec, conditions, ...question }))

/**
 * The chance a mode's 継続率 comes of: as a formula is to write it, with the
 * figures the machine then has and the span the rate's last digit leaves of
 * one read from them. Or what is wrong with the rate typed, or that no
 * chance makes it — a mode whose 継続率 no chance tells among those.
 */
export type WorkedChance =
  | { readonly type: "found"; readonly chance: ProbabilityDto; readonly figures: LabFiguresDto; readonly span: { readonly low: number; readonly high: number } | undefined }
  | { readonly type: "wrong"; readonly problem: Problem }
  | { readonly type: "unreachable" }

/** A mode's published 継続率, as typed in percent, worked back to its chance; `read` is the figure whose span is told. */
export const chanceOfRate = async (lab: SpecLab, machine: Machine, modeId: string, percent: string, read: (figures: LabFiguresDto) => number): Promise<Outcome<WorkedChance>> => {
  const bench = await openBench(lab, machine)
  if (!bench.ok) return bench
  const mode = bench.value.modes.find((each) => each.id === modeId)
  if (mode?.chance === undefined) return Ok({ type: "unreachable" })
  const question = questionOf(bench.value, { ...NOTHING_TYPED, rates: { [mode.at]: percent } })
  if (!question.ok) return Ok({ type: "wrong", problem: question.error })
  return mapOk(await workedBack(lab, machine, question.value), (answer): WorkedChance => {
    if (answer.type === "unreachable") return answer
    const chance = answer.written.find(({ place }) => place.entity === modeId && place.component !== "earlyEnd")?.chance
    return chance === undefined ? { type: "unreachable" } : { type: "found", chance, figures: answer.landing.figures, span: spanOf(answer, question.value.goals.length, read) }
  })
}
