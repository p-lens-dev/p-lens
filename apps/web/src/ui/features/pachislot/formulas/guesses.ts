import type { Basis, Formula } from "../../../../core/pachislot/formula"
import { formulaText, formulaTitle } from "../../../wording/pachislot/formula"
import { addedRows, differs, type HypothesisForm, hypothesisFormOf, partsOf, type Part, zoned } from "./hypothesis-form"
import { type EntityRow, type GateForm, hasCz, hasModes } from "./world-form"

/** Figures typed by the level as one: the one they all are, or from the first level's to the last's. */
export const spreadOf = (figures: readonly string[]): string => {
  const [first, last] = [figures.at(0) ?? "--", figures.at(-1) ?? "--"]
  return new Set(figures).size <= 1 ? first : `${first}〜${last}`
}

const sharesOf = (levels: readonly number[], shares: Readonly<Record<string, string>>): string => `${spreadOf(levels.map((level) => shares[String(level)] || "0"))}%`

const isShared = (shares: Readonly<Record<string, string>>): boolean => Object.values(shares).some((share) => share.trim() !== "")

const whereOf = (gate: GateForm): string => (gate.span === "" || gate.span === "1" ? `${gate.game}G` : `${gate.game}Gから${gate.span}G間`)

const sameGate = (left: GateForm, right: GateForm): boolean => JSON.stringify(left) === JSON.stringify(right)

/** What a zone is guessed to bring: `350G 25%`, and what it wins outright past a CZ, `350G AT直撃 5%`. */
const zoneText = (gate: GateForm, levels: readonly number[]): string =>
  [isShared(gate.trigger) || !isShared(gate.at) ? sharesOf(levels, gate.trigger) : undefined, isShared(gate.at) ? `AT直撃 ${sharesOf(levels, gate.at)}` : undefined]
    .filter((part) => part !== undefined)
    .reduce((said, part) => `${said} ${part}`, whereOf(gate))

/** The zones one row draws at otherwise than the formula it is of has them, in the order they are come to, one that formula has and this lacks said as none. */
const zonesOf = (row: EntityRow, before: EntityRow | undefined, levels: readonly number[]): readonly string[] => {
  const had = before?.gates ?? []
  const changed = row.gates.filter((gate) => !had.some((other) => sameGate(other, gate)))
  const gone = had.filter((gate) => !row.gates.some((other) => whereOf(other) === whereOf(gate)))
  return [...changed.map((gate) => ({ gate, text: zoneText(gate, levels) })), ...gone.map((gate) => ({ gate, text: `${whereOf(gate)} なし` }))]
    .toSorted((left, right) => Number(left.gate.game) - Number(right.gate.game))
    .map((zone) => zone.text)
}

const zoneGuesses = (typed: HypothesisForm, base: HypothesisForm): readonly string[] => {
  const { world } = typed.form
  return zoned(world).flatMap((row) => {
    const zones = zonesOf(row, base.form.world.rows.find((each) => each.key === row.key), world.settingLevels)
    if (zones.length === 0) return []
    return [`${hasModes(world) ? `${row.label}の` : hasCz(world) ? "CZの" : ""}ゾーン ${zones.join("・")}`]
  })
}

const namedRow = (row: EntityRow | undefined): string => `「${row?.label.trim() || "名前のない行"}」`

/** What a row says otherwise: its ceiling or its chance where that is all, else that it is changed. */
const rowGuess = (row: EntityRow | undefined, before: EntityRow | undefined, levels: readonly number[]): string => {
  if (row === undefined || before === undefined) return `${namedRow(before)}なし`
  const same = (changed: Partial<EntityRow>): boolean => JSON.stringify({ ...before, ...changed, gates: [], law: undefined }) === JSON.stringify({ ...row, gates: [], law: undefined })
  if (same({ ceiling: row.ceiling })) return `${namedRow(row)}天井 ${row.ceiling === "" ? "なし" : `${row.ceiling}G`}`
  if (row.kind !== "mode" && same({ chances: row.chances })) return `${namedRow(row)}${spreadOf(levels.map((level) => row.chances[String(level)] || "--"))}`
  return `${namedRow(row)}を変更`
}

/** What is read of a formula to say what it guesses: how it was made, its figures and what it is a hypothesis of — of one not yet registered too. */
export interface Guessing {
  readonly basis: Pick<Basis, "spec" | "conditions">
  readonly figures: Formula["figures"]
  readonly hypothesis: Formula["hypothesis"]
}

const partGuess = (typed: HypothesisForm, base: HypothesisForm, part: Part, formula: Guessing): string => {
  const { world } = typed.form
  const before = base.form.world
  switch (part.type) {
    case "row":
      return rowGuess(
        world.rows.find((row) => row.key === part.key),
        before.rows.find((row) => row.key === part.key),
        world.settingLevels,
      )
    case "counted-in":
      return world.base === before.base ? "ベース・天井の数え方を変更" : `ベース ${world.base}G`
    case "gains":
      return "ATの獲得・有利区間を変更"
    case "rates":
      return formulaText(formula.figures)
  }
}

/**
 * What a hypothesis guesses otherwise than the formula it hangs under, a
 * few words each, its zones first: `ゾーン 350G 25%`. Read each time by
 * setting the two side by side, never kept; none where they come to the
 * same.
 */
export const guessesOf = (hypothesis: Guessing, base: Guessing): readonly string[] => {
  const typed = hypothesisFormOf(hypothesis.basis)
  const before = hypothesisFormOf(base.basis)
  return [
    ...zoneGuesses(typed, before),
    ...partsOf(before)
      .filter((part) => differs(typed, before, part))
      .map((part) => partGuess(typed, before, part, hypothesis)),
    ...addedRows(typed, before).map((row) => `${namedRow(row)}を追加`),
  ]
}

/** What a hypothesis goes by beside the formula it hangs under: its name, else what it guesses otherwise, else its 機械割. */
export const hypothesisTitle = (hypothesis: Guessing, base: Guessing): string => {
  if (hypothesis.hypothesis?.name !== undefined) return hypothesis.hypothesis.name
  const guesses = guessesOf(hypothesis, base).join("・")
  return guesses === "" ? formulaTitle(hypothesis) : guesses
}
