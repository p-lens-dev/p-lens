import type { ProbabilityDto } from "@p-lens/contracts/pachinko"

import type { IsoDate } from "../calendar/calendar"
import type * as Pachinko from "../pachinko"
import type { MachineId } from "../machine/machine"
import type { FormulaListing } from "../formula/standing"
import { writableText } from "../journal/entry"
import type * as Pachislot from "../pachislot"

/**
 * The shared catalog as the screens take it: one catalog for both games, a
 * machine saying which game it is and everything hung on it in that game's
 * shape.
 */

/** Which game a machine is: a component of the machine, deciding the shape of all hung on it. */
export type GameKind = "pachinko" | "pachislot"

/** One of a pachinko machine's bonuses, as a formula of it states them. */
export type MachineBonus = Pachinko.Bonus

/**
 * A machine as a search finds it: the name it goes by in a parlor, the
 * model name it was approved under where that is known, the other words it
 * is searched by, and a pachinko machine's 大当り確率 as its spec sheet
 * writes it — and, apart from it, what its formulas' bases say: the
 * hardest alone where they lie close, as setting levels do, and else the
 * likeliest and the hardest, for a machine whose versions differ in it has
 * no one chance of its own. A formula typed in by hand says none, and a
 * pachislot machine has none.
 */
export interface MachineSummary {
  readonly id: MachineId
  readonly gameKind: GameKind
  readonly name: string
  readonly modelName: string | undefined
  /** The other model names the same machine was approved under, by the same spec: found, shown and matched against a book, never written into one. */
  readonly otherModelNames: readonly string[]
  readonly keywords: readonly string[]
  readonly hitChance: string | undefined
  readonly formulaHitChances: readonly ProbabilityDto[]
  readonly releasedOn: IsoDate
  readonly formulaCount: number
  /** When its newest formula was registered, an ISO time; none where it has none. */
  readonly formulaUpdatedAt: string | undefined
  /** A pachislot machine's: the most any of its formulas' counters tell setting levels apart (`discriminationOf`); none for pachinko, or where it has no formula. */
  readonly discrimination: number | undefined
}

/**
 * The name a machine goes into a book under: its model name, the one name
 * it has that is nobody's choice of words and that a serious player would
 * know it by — or, for a machine registered before one was asked of every
 * machine, the name the halls call it. The halls' name is what a machine
 * is found and chosen by; this is what is kept of the choice. It is
 * written as a book can hold it, `P STEINS;GATE0` as `P STEINS；GATE0`,
 * so a name is the same wherever it is matched against a book.
 */
export const bookNameOf = (machine: Pick<MachineSummary, "name" | "modelName">): string => writableText(machine.modelName ?? machine.name)

/**
 * The catalog's machines by the name each goes into a book under: what a
 * screen needs to say a book's machine the way the halls do. A book keeps
 * the model name and nothing else does — every screen shows the halls'
 * name, and only a tally's own details say the model name beside it.
 */
export type MachineNames = ReadonlyMap<string, Pick<MachineSummary, "name" | "modelName" | "otherModelNames">>

/** The names a book may know a machine by: the one it goes into a book under, and its other model names, which a book written elsewhere may hold. */
const bookNamesOf = (machine: Pick<MachineSummary, "name" | "modelName" | "otherModelNames">): readonly string[] => [bookNameOf(machine), ...machine.otherModelNames.map(writableText)]

export const machineNamesOf = (machines: readonly Pick<MachineSummary, "name" | "modelName" | "otherModelNames">[]): MachineNames =>
  new Map(machines.flatMap((machine) => bookNamesOf(machine).map((name) => [name, machine] as const)))

/** What a machine a book names is shown as: the name the halls call it, or, the catalog knowing no machine under what the book says, what the book says. */
export const shownNameOf = (names: MachineNames, bookName: string): string => names.get(bookName)?.name ?? bookName

/** The model name of a machine a book names, where the catalog knows the machine and its model name: the other model name the book wrote, where it wrote one. */
export const modelNameOf = (names: MachineNames, bookName: string): string | undefined => {
  const machine = names.get(bookName)
  return machine?.otherModelNames.find((name) => writableText(name) === bookName) ?? machine?.modelName
}

/** A pachinko machine and every formula of it, each with what people have done with it, and the handles they were signed with. */
export interface PachinkoMachineDetail {
  readonly machine: MachineSummary
  readonly formulas: readonly FormulaListing<Pachinko.Formula>[]
  readonly contributors: readonly string[]
}

/**
 * A pachislot machine with every formula and every 設定配分 of it, each with
 * what people have done with it, and the handles its formulas were signed
 * with. Its hypotheses stand apart from its formulas, so that nothing
 * ranking or counting those takes one for them.
 */
export interface PachislotMachineDetail {
  readonly machine: MachineSummary
  readonly formulas: readonly FormulaListing<Pachislot.Formula>[]
  readonly hypotheses: readonly FormulaListing<Pachislot.Formula>[]
  readonly distributions: readonly FormulaListing<Pachislot.SettingDistribution>[]
  readonly contributors: readonly string[]
}

/** A machine as the catalog holds it, in its game's shape. */
export type MachineEntry = ({ readonly gameKind: "pachinko" } & PachinkoMachineDetail) | ({ readonly gameKind: "pachislot" } & PachislotMachineDetail)

export interface PachinkoFormulaDetail {
  readonly machine: MachineSummary
  readonly listing: FormulaListing<Pachinko.Formula>
}

/** A pachislot formula with its machine, and the machine's 設定配分 a play of it would weigh it by. */
export interface PachislotFormulaDetail {
  readonly machine: MachineSummary
  readonly listing: FormulaListing<Pachislot.Formula>
  readonly distributions: readonly FormulaListing<Pachislot.SettingDistribution>[]
}

/** A machine about to be registered, with its first formula. */
export interface NewMachine {
  readonly name: string
  readonly modelName: string | undefined
  readonly keywords: readonly string[]
  readonly releasedOn: IsoDate
}

/** A pachinko formula about to be made: everything but its id, machine and time. */
export type NewPachinkoFormula = {
  readonly figures: Pachinko.Figures
  readonly bonuses: readonly MachineBonus[]
  readonly derivedFrom: Pachinko.FormulaId | undefined
  /** The handle its sender signs it with, none where they leave it empty: shown among its machine's contributors, never beside it. */
  readonly contributorName: string | undefined
} & Pachinko.NewFormulaMaking

/** A pachislot formula about to be made. */
export type NewPachislotFormula = {
  readonly figures: readonly Pachislot.SettingLevelFigures[]
  readonly derivedFrom: Pachislot.FormulaId | undefined
  readonly hypothesis: Pachislot.Hypothesis | undefined
  /** The handle its sender signs it with, none where they leave it empty: shown among its machine's contributors, never beside it. */
  readonly contributorName: string | undefined
} & Pachislot.NewFormulaMaking

/** A hypothesis about to come over to a new formula of its machine, solved over it: which it was, and its name. */
export type CarriedHypothesis = {
  readonly figures: readonly Pachislot.SettingLevelFigures[]
  readonly derivedFrom: Pachislot.FormulaId
  readonly name: string | undefined
} & Pachislot.NewFormulaMaking

/** A 設定配分 about to be registered. */
export interface NewSettingDistribution {
  readonly label: string
  readonly shares: readonly Pachislot.SettingLevelShare[]
  readonly derivedFrom: Pachislot.SettingDistributionId | undefined
}

/** A formula of a game, as sent: the machine it is for decides which. */
export type NewFormula = { readonly gameKind: "pachinko"; readonly formula: NewPachinkoFormula } | { readonly gameKind: "pachislot"; readonly formula: NewPachislotFormula }

/** What a mark or a use is on: a formula, or a 設定配分. */
export type CatalogTarget = { readonly type: "formula"; readonly id: string } | { readonly type: "distribution"; readonly id: string }
