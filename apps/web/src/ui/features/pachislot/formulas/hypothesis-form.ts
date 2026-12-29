import type { Basis } from "../../../../core/pachislot/formula"
import type { Result } from "../../../../core/result/result"
import {
  EMPTY_GATE,
  type EntityRow,
  type FormProblem,
  type GateForm,
  type ManualForm,
  type ReadWorld,
  manualFormOf,
  readManualForm,
  readWorldForm,
  statesRate,
  takesGates,
  type WorldForm,
} from "./world-form"

/**
 * A 仮説条件 being made: the formula it is of, whole, as the form a formula
 * is typed in, and what is typed over it. What is left alone stays the
 * formula's, so the hypothesis is whole by the time it is sent.
 */
export interface HypothesisForm {
  /** Whether its 機械割 is stated, typed as the 解析値 are, or worked out from them. */
  readonly manual: boolean
  readonly form: ManualForm
}

export const hypothesisFormOf = (basis: Pick<Basis, "spec" | "conditions">): HypothesisForm => ({
  manual: statesRate(basis.spec, basis.conditions),
  form: manualFormOf(basis.spec, basis.conditions),
})

export const withWorld = (typed: HypothesisForm, world: WorldForm): HypothesisForm => ({ ...typed, form: { ...typed.form, world } })

const isEmptyZone = (gate: GateForm): boolean => [gate.game, gate.span, ...Object.values(gate.trigger), ...Object.values(gate.at)].every((text) => text.trim() === "")

/** The rows zones are drawn on. */
export const zoned = (world: WorldForm): readonly EntityRow[] => world.rows.filter((row) => takesGates(world, row))

/** The form as it opens: where one thing alone draws at zones and has none, an empty zone to type in — most guesses are one. */
export const opened = (typed: HypothesisForm): HypothesisForm => {
  const { world } = typed.form
  const [only, ...others] = zoned(world)
  if (only === undefined || others.length > 0 || only.gates.length > 0) return typed
  return withWorld(typed, { ...world, rows: world.rows.map((row) => (row.key === only.key ? { ...row, gates: [EMPTY_GATE] } : row)) })
}

/** What is typed read into the world the engine solves, a zone nothing was typed in passed over. */
export const readHypothesisForm = (typed: HypothesisForm): Result<ReadWorld, readonly FormProblem[]> => {
  const { world } = typed.form
  const typedOnly = { ...world, rows: world.rows.map((row) => ({ ...row, gates: row.gates.filter((gate) => !isEmptyZone(gate)) })) }
  return typed.manual ? readManualForm({ ...typed.form, world: typedOnly }) : readWorldForm(typedOnly)
}

/** Whether what is typed comes to anything the formula it is of does not say. */
export const supposesOtherwise = (typed: HypothesisForm, base: HypothesisForm): boolean => JSON.stringify(readHypothesisForm(typed)) !== JSON.stringify(readHypothesisForm(base))

/**
 * A part of the formula a guess may be made of: a row of it, or what is the
 * machine's own — how its games and ceilings are counted, what its AT gains
 * and its 機械割.
 */
export type Part = { readonly type: "row"; readonly key: string } | { readonly type: "counted-in" } | { readonly type: "gains" } | { readonly type: "rates" }

export const samePart = (left: Part, right: Part): boolean => left.type === right.type && (left.type !== "row" || (right.type === "row" && left.key === right.key))

const rowWith = (form: HypothesisForm, key: string): EntityRow | undefined => form.form.world.rows.find((row) => row.key === key)

const atOf = (form: HypothesisForm): EntityRow | undefined => form.form.world.rows.find((row) => row.kind === "at")

/** The parts of the formula it is of that may be guessed at otherwise, as that formula has them. */
export const partsOf = (base: HypothesisForm): readonly Part[] => [
  ...base.form.world.rows.map((row): Part => ({ type: "row", key: row.key })),
  ...(atOf(base) === undefined ? [] : ([{ type: "gains" }, { type: "counted-in" }] as const)),
  ...(base.manual ? ([{ type: "rates" }] as const) : []),
]

/** What a part says, its zones apart: those are typed on their own. */
const saidOf = (form: HypothesisForm, part: Part): unknown => {
  const { world, rates } = form.form
  switch (part.type) {
    case "row":
      return ((row) => (row === undefined ? undefined : { ...row, gates: [], law: undefined }))(rowWith(form, part.key))
    case "counted-in":
      return [world.base, world.bases, world.lcdRate, world.unitName, world.unitGames]
    case "gains":
      return [atOf(form)?.law, world.cap]
    case "rates":
      return rates
  }
}

/** Whether a part stands otherwise than the formula it is of has it. */
export const differs = (typed: HypothesisForm, base: HypothesisForm, part: Part): boolean => JSON.stringify(saidOf(typed, part)) !== JSON.stringify(saidOf(base, part))

/** The rows added to the formula it is of. */
export const addedRows = (typed: HypothesisForm, base: HypothesisForm): readonly EntityRow[] => typed.form.world.rows.filter((row) => rowWith(base, row.key) === undefined)

/** A row put back where the formula it is of has it, one taken away too, with the zones and the gains typed since kept. */
const rowRestored = (typed: HypothesisForm, base: HypothesisForm, key: string): WorldForm => {
  const { world } = typed.form
  const kept = base.form.world.rows.flatMap((row): readonly EntityRow[] => {
    const current = rowWith(typed, row.key)
    if (row.key !== key) return current === undefined ? [] : [current]
    return [current === undefined ? row : { ...row, gates: current.gates, law: current.law }]
  })
  return { ...world, rows: [...kept, ...addedRows(typed, base)] }
}

/** A part put back as the formula it is of has it. */
export const restored = (typed: HypothesisForm, base: HypothesisForm, part: Part): HypothesisForm => {
  const { world } = typed.form
  const before = base.form.world
  switch (part.type) {
    case "row":
      return withWorld(typed, rowRestored(typed, base, part.key))
    case "counted-in":
      return withWorld(typed, { ...world, base: before.base, bases: before.bases, lcdRate: before.lcdRate, unitName: before.unitName, unitGames: before.unitGames })
    case "gains":
      return withWorld(typed, { ...world, cap: before.cap, rows: world.rows.map((row) => (row.kind === "at" ? { ...row, law: atOf(base)?.law ?? row.law } : row)) })
    case "rates":
      return { ...typed, form: { ...typed.form, rates: base.form.rates } }
  }
}
