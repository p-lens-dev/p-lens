import type { BenchDto, ChancePlaceDto, GoalDto, LabFiguresDto, LandingDto, SpecDto, WorkBackDto, WorkBackRequest, WrittenDto } from "@p-lens/contracts/pachinko"

import { labelsOf } from "../../core/pachinko/world"
import { collect, Err, mapOk, Ok, type Result } from "../../core/result/result"

/** A chance of the machine: where it is among them, and what it goes by. */
export interface Chance {
  readonly at: number
  readonly name: string
  readonly oneIn: number
  /** Whether it is drawn on a spin, and is not a 継続率 the spec writes as it is. */
  readonly drawn: boolean
}

/** A mode a 継続率 is said of, and the chance it turns on: none where no chance tells it. */
export interface ContinuedMode {
  readonly at: number
  /** The mode as the spec names it, for finding it again. */
  readonly id: string
  readonly label: string
  readonly rate: number
  readonly chance: Chance | undefined
}

/** A formula's machine laid out to be moved, and what it comes to as it is. */
export interface Bench {
  readonly chances: readonly Chance[]
  readonly modes: readonly ContinuedMode[]
  readonly landing: LandingDto
}

const nameOf = (labels: ReadonlyMap<string, string>, { component, entity }: ChancePlaceDto): string => {
  if (component === "regularGame") return "通常時の大当り"
  const place = labels.get(entity) ?? "通常時"
  return component === "earlyEnd" ? `${place}の途中終了` : place
}

/** What the lab laid out, by the names the spec gives its modes. */
export const benchOf = (spec: SpecDto, laid: BenchDto): Bench => {
  const labels = labelsOf(spec)
  const chances = laid.chances.map((places, at) => ({
    at,
    name: places.map((place) => nameOf(labels, place)).join("・"),
    oneIn: laid.landing.oneIns[at] ?? Number.NaN,
    drawn: places.some((place) => place.component !== "rushing"),
  }))
  return {
    chances,
    modes: laid.modes.map(({ mode, chance }, at) => ({
      at,
      id: mode,
      label: labels.get(mode) ?? mode,
      rate: laid.landing.rates[at] ?? Number.NaN,
      chance: chances.find((each) => each.at === chance),
    })),
    landing: laid.landing,
  }
}

/** What is typed, by where the mode or the chance is; what is left empty stays as the formula has it. */
export interface Typed {
  readonly rates: Readonly<Record<number, string>>
  readonly oneIns: Readonly<Record<number, string>>
}

export const NOTHING_TYPED: Typed = { rates: {}, oneIns: {} }

/** The most 継続率 worked back at once, as the lab takes them. */
export const MOST_RATES = 4

export type Problem =
  | { readonly type: "no-rate"; readonly mode: number }
  | { readonly type: "no-chance"; readonly chance: number }
  /** One chance told twice: by two modes' 継続率, or by one and typed itself. */
  | { readonly type: "told-twice"; readonly name: string }
  | { readonly type: "too-many-rates" }

/** What is asked of the lab: every chance at what it is set at, and the 継続率 to work back. */
export type Question = Pick<WorkBackRequest, "oneIns" | "goals">

/** What is typed in a field, where anything is. */
export const filledIn = (typed: Readonly<Record<number, string>>, at: number): string | undefined => ((text) => (text === "" ? undefined : text))((typed[at] ?? "").trim())

/** Half of one step of the last digit written, in percent: 0.5 of `80`, 0.05 of `79.4`. */
const halfStepOf = (text: string): number => 0.5 / 10 ** (text.split(".")[1]?.length ?? 0)

const goalOf = (mode: number, text: string): Result<GoalDto, Problem> => {
  const percent = Number(text)
  const half = Math.min(halfStepOf(text), percent / 2, (100 - percent) / 2)
  return percent > 0 && percent < 100 ? Ok({ mode, low: (percent - half) / 100, rate: percent / 100, high: (percent + half) / 100 }) : Err({ type: "no-rate", mode })
}

const oneInOf = (chance: Chance, text: string | undefined): Result<number, Problem> => {
  const oneIn = text === undefined ? chance.oneIn : Number(text)
  return Number.isFinite(oneIn) && oneIn >= 1 ? Ok(oneIn) : Err({ type: "no-chance", chance: chance.at })
}

/** What is typed as a question for the lab, or the first thing in it that is not one. */
export const questionOf = (bench: Bench, typed: Typed): Result<Question, Problem> => {
  const told = bench.modes.flatMap(({ at, chance }) => {
    const text = filledIn(typed.rates, at)
    return chance === undefined || text === undefined ? [] : [{ at, chance, text }]
  })
  const goals = collect(told.map(({ at, text }) => goalOf(at, text)))
  if (!goals.ok) return goals
  const oneIns = collect(bench.chances.map((chance) => oneInOf(chance, filledIn(typed.oneIns, chance.at))))
  if (!oneIns.ok) return oneIns
  const twice = bench.chances.find((chance) => {
    const rates = told.filter((each) => each.chance.at === chance.at).length
    return rates > 1 || (rates === 1 && filledIn(typed.oneIns, chance.at) !== undefined)
  })
  if (twice !== undefined) return Err({ type: "told-twice", name: twice.name })
  return told.length > MOST_RATES ? Err({ type: "too-many-rates" }) : mapOk(oneIns, (set) => ({ oneIns: set, goals: goals.value }))
}

export type Reached = Extract<WorkBackDto, { readonly type: "reached" }>

/** The least and the most of a figure over what the 継続率's last digits leave open; none where no 継続率 was asked for, or an end cannot be reached. */
export const spanOf = ({ landing, ends }: Reached, goals: number, read: (figures: LabFiguresDto) => number): { readonly low: number; readonly high: number } | undefined => {
  if (goals === 0 || ends === undefined) return undefined
  const reads = [landing.figures, ...ends].map(read)
  return { low: Math.min(...reads), high: Math.max(...reads) }
}

/** A spec's components with one chance written otherwise. */
const written = (components: SpecDto["components"], { place: { component, entity }, chance }: WrittenDto): SpecDto["components"] => {
  if (component === "untilHitChance") return { ...components, untilHitChance: { ...components.untilHitChance, [entity]: chance } }
  if (component === "rushing") {
    const held = components.rushing?.[entity]
    return held === undefined ? components : { ...components, rushing: { ...components.rushing, [entity]: { ...held, continuationRate: chance } } }
  }
  const held = components[component]?.[entity]
  return held === undefined ? components : { ...components, [component]: { ...components[component], [entity]: { ...held, chance } } }
}

/** A formula's spec with the chances the lab moved written in it, and everything else as it was. */
export const movedSpec = (spec: SpecDto, chances: readonly WrittenDto[]): SpecDto => ({ ...spec, components: chances.reduce(written, spec.components) })
