import type { ConditionsDto, ProbabilityDto, SpecDto } from "@p-lens/contracts/pachinko"

import { mapOk, type Result } from "../../../../core/result/result"
import { chanceTyped, mayBeQueued, readBasisForm, type BasisForm, type FormProblem, type ModeForm } from "./formula-form"

/** The 残保留 play goes on to when a mode runs out, one after another, whose chance is their own to write. */
export const leftoverOf = (modes: readonly ModeForm[], key: string): readonly ModeForm[] => {
  const after = (from: string, met: readonly ModeForm[]): readonly ModeForm[] => {
    const next = modes.find((mode) => mode.key === modes.find((each) => each.key === from)?.onMiss)
    return next === undefined || next.key === key || met.includes(next) || !mayBeQueued(next.kind) || !next.queued ? met : after(next.key, [...met, next])
  }
  return after(key, [])
}

/** Whether a mode's 残保留 is likelier drawn at the mode's own chance: until one of them is typed otherwise. */
export const leftoverStartsAlike = (modes: readonly ModeForm[], key: string): boolean => {
  const own = modes.find((mode) => mode.key === key)?.chance.trim() ?? ""
  return leftoverOf(modes, key).every(({ chance }) => chance.trim() === "" || chance.trim() === own)
}

const withChances = (form: BasisForm, chanceOf: (mode: ModeForm) => string): BasisForm => ({ ...form, modes: form.modes.map((mode) => ((chance) => (chance === mode.chance ? mode : { ...mode, chance }))(chanceOf(mode))) })

/** Chances nobody has typed in the form, to stand in until there are ones: each its own, so that no two are taken for one. */
const standIns = (form: BasisForm): readonly string[] => {
  const typed = new Set([form.regularOneIn, ...form.modes.map((mode) => mode.chance)].map((text) => Number(text)))
  return Array.from({ length: 2 * form.modes.length + 2 }, (_, index) => 50 + (index + 1) / 100)
    .filter((oneIn) => !typed.has(oneIn))
    .map((oneIn) => oneIn.toFixed(2))
}

/** The keys a chance worked back is for: the mode's, and its 残保留's where they are drawn alike. */
const takers = (form: BasisForm, key: string, alike: boolean): ReadonlySet<string> => new Set([key, ...(alike ? leftoverOf(form.modes, key).map((mode) => mode.key) : [])])

export interface UnfinishedBasis {
  readonly machine: { readonly spec: SpecDto; readonly conditions: ConditionsDto }
  /** Whether only the chance worked back is wanting. */
  readonly bordered: boolean
}

/**
 * The form as a machine whose one mode's chance is still to be worked back:
 * something stands in for that chance, and for any other ST's not typed
 * yet, which a mode's own 継続率 does not turn on but a border does.
 */
export const readUnfinished = (form: BasisForm, key: string, alike: boolean): Result<UnfinishedBasis, readonly FormProblem[]> => {
  const taking = takers(form, key, alike)
  const [own = "", ...others] = standIns(form)
  const wanting = (mode: ModeForm): boolean => !taking.has(mode.key) && mode.kind === "special-time" && mode.chance.trim() === ""
  const wanted = form.modes.filter(wanting).map((mode) => mode.key)
  const standing = withChances(form, (mode) => (taking.has(mode.key) ? own : wanting(mode) ? (others[wanted.indexOf(mode.key)] ?? "") : mode.chance))
  return mapOk(readBasisForm(standing), ({ spec, conditions }) => ({ machine: { spec, conditions }, bordered: wanted.length === 0 }))
}

/** The form with the chance worked back typed in for the mode, and for its 残保留 where they are drawn alike. */
export const withWorkedBack = (form: BasisForm, key: string, alike: boolean, chance: ProbabilityDto): BasisForm => {
  const taking = takers(form, key, alike)
  return withChances(form, (mode) => (taking.has(mode.key) ? chanceTyped(chance) : mode.chance))
}
