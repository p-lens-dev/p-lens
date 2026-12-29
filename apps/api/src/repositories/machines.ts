import { comparableName, type GameKindDto, type MachineDetailDto, type MachineNamesDto, type MachineSummaryDto, type RegisteredDto } from "@p-lens/contracts"
import type * as PachislotContract from "@p-lens/contracts/pachislot"

import type { ApiError } from "../domain/errors"
import { Err, Ok, type Result } from "../domain/result"
import type { StoredFormula } from "../domain/stored-formula"
import { allRows, type Database, execute, executeAll, firstRow, unexpected } from "../infrastructure/database"
import type { Effects } from "../infrastructure/effects"
import { DISTRIBUTION_STANDING, type DistributionRow, distributionOf } from "./pachislot/distributions"
import { FORMULA_STANDING, type FormulaRow, formulaOf, insertFormula, pachinkoFormulaOf } from "./formulas"
import type { UserId } from "./users"

interface MachineRow {
  readonly id: string
  readonly game_kind: GameKindDto
  readonly name: string
  readonly model_name: string | null
  /** The other model names it was approved under, in the order given, as a JSON list. */
  readonly other_model_names: string
  readonly hit_chance: string | null
  /** The words it is searched by, in the order given, as a JSON list. */
  readonly keywords: string
  readonly released_on: string
  readonly formula_count: number
}

const otherModelNamesOf = (row: MachineRow): { readonly otherModelNames?: readonly string[] } => {
  const names = JSON.parse(row.other_model_names) as readonly string[]
  return names.length === 0 ? {} : { otherModelNames: names }
}

const summaryOf = (row: MachineRow): MachineSummaryDto => ({
  id: row.id,
  gameKind: row.game_kind,
  name: row.name,
  ...(row.model_name === null ? {} : { modelName: row.model_name }),
  ...otherModelNamesOf(row),
  keywords: JSON.parse(row.keywords) as readonly string[],
  ...(row.hit_chance === null ? {} : { hitChance: row.hit_chance }),
  releasedOn: row.released_on,
  formulaCount: row.formula_count,
})

/** What a machine is called, its other descriptions left out. */
const namesOf = (row: MachineRow): MachineNamesDto => ({
  gameKind: row.game_kind,
  name: row.name,
  ...(row.model_name === null ? {} : { modelName: row.model_name }),
  ...otherModelNamesOf(row),
  keywords: JSON.parse(row.keywords) as readonly string[],
})

/** How a machine is described as it is written down: by everything but its game, its date and who registered it. */
export interface MachineDescription {
  readonly name: string
  readonly modelName: string | undefined
  readonly otherModelNames: readonly string[]
  readonly keywords: readonly string[]
  readonly hitChance: string | undefined
}

/** A search term as a LIKE pattern that matches it anywhere, its own `%` and `_` taken literally. */
const containing = (term: string): string => `%${term.replace(/[\\%_]/g, (character) => `\\${character}`)}%`

const FORMULA_COUNT = "(SELECT COUNT(*) FROM formulas f WHERE f.machine_id = m.id AND f.hidden_at IS NULL AND f.hypothesis_of IS NULL) AS formula_count"

const KEYWORDS = "(SELECT json_group_array(keyword) FROM (SELECT k.keyword FROM machine_keywords k WHERE k.machine_id = m.id ORDER BY k.position)) AS keywords"

const OTHER_MODEL_NAMES =
  "(SELECT json_group_array(model_name) FROM (SELECT o.model_name FROM machine_other_model_names o WHERE o.machine_id = m.id ORDER BY o.position)) AS other_model_names"

/** Everything a machine is read by. */
const MACHINE = `m.id, m.game_kind, m.name, m.model_name, ${OTHER_MODEL_NAMES}, m.hit_chance, ${KEYWORDS}, m.released_on, ${FORMULA_COUNT}`

const keywordInserts = (database: Database, machineId: string, keywords: readonly string[], now: string): readonly ReturnType<Database["prepare"]>[] =>
  keywords.map((keyword, position) =>
    database.prepare("INSERT INTO machine_keywords (machine_id, position, keyword, comparable_keyword, created_at) VALUES (?1, ?2, ?3, ?4, ?5)").bind(machineId, position, keyword, comparableName(keyword), now),
  )

const otherModelNameInserts = (database: Database, machineId: string, names: readonly string[], now: string): readonly ReturnType<Database["prepare"]>[] =>
  names.map((name, position) =>
    database
      .prepare("INSERT INTO machine_other_model_names (machine_id, position, model_name, comparable_model_name, created_at) VALUES (?1, ?2, ?3, ?4, ?5)")
      .bind(machineId, position, name, comparableName(name), now),
  )

/**
 * Machines whose name or any of their model names, as compared, or any word they are
 * searched by contains the term, newest release first; of one game, where
 * one is asked for. SQLite's own LIKE, no
 * outside service. A hidden machine, and anything hidden, is never found,
 * read or delivered here.
 */
export const searchMachines = async (database: Database, term: string, gameKind: GameKindDto | undefined): Promise<Result<readonly MachineSummaryDto[], ApiError>> => {
  const wanted = comparableName(term)
  const rows = await allRows<MachineRow>(
    database
      .prepare(
        `SELECT ${MACHINE} FROM machines m
         WHERE m.hidden_at IS NULL AND (?3 IS NULL OR m.game_kind = ?3)
           AND (?1 = '' OR m.comparable_name LIKE ?2 ESCAPE '\\' OR LOWER(IFNULL(m.model_name, '')) LIKE ?2 ESCAPE '\\'
                OR EXISTS (SELECT 1 FROM machine_other_model_names o WHERE o.machine_id = m.id AND o.comparable_model_name LIKE ?2 ESCAPE '\\')
                OR EXISTS (SELECT 1 FROM machine_keywords k WHERE k.machine_id = m.id AND k.comparable_keyword LIKE ?2 ESCAPE '\\'))
         ORDER BY m.released_on DESC, m.created_at DESC, m.id DESC LIMIT 50`,
      )
      .bind(wanted, containing(wanted), gameKind ?? null),
  )
  return rows.ok ? Ok(rows.value.map(summaryOf)) : Err(unexpected(rows.error))
}

/** Every machine's names, newest release first, and nothing else of it. */
export const readNames = async (database: Database): Promise<Result<readonly MachineNamesDto[], ApiError>> => {
  const rows = await allRows<MachineRow>(database.prepare(`SELECT ${MACHINE} FROM machines m WHERE m.hidden_at IS NULL ORDER BY m.released_on DESC, m.created_at DESC, m.id DESC`))
  return rows.ok ? Ok(rows.value.map(namesOf)) : Err(unexpected(rows.error))
}

/** The game a machine is, or none where there is no such machine. */
export const gameOfMachine = async (database: Database, id: string): Promise<Result<GameKindDto | undefined, ApiError>> => {
  const found = await firstRow<{ game_kind: GameKindDto }>(database.prepare("SELECT game_kind FROM machines WHERE id = ?1 AND hidden_at IS NULL").bind(id))
  return found.ok ? Ok(found.value?.game_kind) : Err(unexpected(found.error))
}

/**
 * Whether a model name is another machine's already, as compared, as the
 * model name it goes into a book under or as one of its others: a model
 * name is one machine's, of whichever game, since a book names a machine by
 * it. A hidden machine lets its model names go as it does its name. Asked
 * before a machine is written, so the conflict is said as such; two
 * registered in the same instant are held apart by the table, which keeps
 * the model names books are written under unique.
 */
const modelNameTaken = async (database: Database, modelName: string | undefined, but: string | undefined): Promise<Result<boolean, ApiError>> => {
  if (modelName === undefined) return Ok(false)
  const found = await firstRow<{ id: string }>(
    database
      .prepare(
        `SELECT m.id FROM machines m
         WHERE m.hidden_at IS NULL AND (?2 IS NULL OR m.id <> ?2)
           AND (m.comparable_model_name = ?1 OR EXISTS (SELECT 1 FROM machine_other_model_names o WHERE o.machine_id = m.id AND o.comparable_model_name = ?1))
         LIMIT 1`,
      )
      .bind(comparableName(modelName), but ?? null),
  )
  return found.ok ? Ok(found.value !== undefined) : Err(unexpected(found.error))
}

/** Whether any of a machine's model names is another machine's already, or one of them is given twice. */
const modelNamesTaken = async (database: Database, description: MachineDescription, but: string | undefined): Promise<Result<boolean, ApiError>> => {
  const names = [...(description.modelName === undefined ? [] : [description.modelName]), ...description.otherModelNames]
  if (new Set(names.map(comparableName)).size < names.length) return Ok(true)
  const taken = await Promise.all(names.map((name) => modelNameTaken(database, name, but)))
  const failed = taken.find((each) => !each.ok)
  if (failed !== undefined) return failed
  return Ok(taken.some((each) => each.ok && each.value))
}

/** A model name as it is compared and held unique, or none for a machine without one. */
const comparableModelName = (modelName: string | undefined): string | null => (modelName === undefined ? null : comparableName(modelName))

/** Which name a machine written clashed on, by the index the table refused it by: its model name, or its name. */
const nameClashed = (detail: string): "model-name" | "machine-name" => (/comparable_model_name/.test(detail) ? "model-name" : "machine-name")

/**
 * A machine and its first formula, written as one batch: both or neither, so
 * the catalog never holds a machine without a formula. A name already taken
 * by a machine of the same game, as compared, is a conflict, and so is a
 * model name already taken by any machine.
 */
export const registerMachine = async (
  database: Database,
  effects: Effects,
  user: UserId,
  machine: MachineDescription & { readonly gameKind: GameKindDto; readonly releasedOn: string },
  formula: StoredFormula,
): Promise<Result<RegisteredDto, ApiError>> => {
  const taken = await modelNamesTaken(database, machine, undefined)
  if (!taken.ok) return taken
  if (taken.value) return Err({ type: "conflict", what: "model-name" })
  const machineId = effects.newId()
  const formulaId = effects.newId()
  const now = effects.now()
  const done = await executeAll(database, [
    database
      .prepare("INSERT INTO machines (id, game_kind, name, comparable_name, model_name, comparable_model_name, hit_chance, released_on, created_by, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)")
      .bind(machineId, machine.gameKind, machine.name, comparableName(machine.name), machine.modelName ?? null, comparableModelName(machine.modelName), machine.hitChance ?? null, machine.releasedOn, user, now),
    ...otherModelNameInserts(database, machineId, machine.otherModelNames, now),
    ...keywordInserts(database, machineId, machine.keywords, now),
    await insertFormula(database, effects, user, formulaId, machineId, formula),
  ])
  if (done.ok) return Ok({ machineId, formulaId })
  return Err(done.error.type === "unique" ? { type: "conflict", what: nameClashed(done.error.detail) } : unexpected(done.error))
}

/**
 * Describe a machine anew: its name, its model names, its 大当り確率 and
 * the words it is searched by, all at once, as an administrator sets them
 * right, and its release date where one is given — left as it is where
 * none is, since a machine always has one.
 * Its formulas are left as they are. A name another machine of its game
 * goes by is a conflict, and so is a model name another machine has, or
 * one given twice; a
 * hidden machine is described like any other.
 */
export const describeMachine = async (database: Database, effects: Effects, id: string, described: MachineDescription, releasedOn: string | undefined): Promise<Result<void, ApiError>> => {
  const found = await firstRow<{ id: string }>(database.prepare("SELECT id FROM machines WHERE id = ?1").bind(id))
  if (!found.ok) return Err(unexpected(found.error))
  if (found.value === undefined) return Err({ type: "not-found", what: "machine" })
  const taken = await modelNamesTaken(database, described, id)
  if (!taken.ok) return taken
  if (taken.value) return Err({ type: "conflict", what: "model-name" })
  const now = effects.now()
  const done = await executeAll(database, [
    database
      .prepare("UPDATE machines SET name = ?2, comparable_name = ?3, model_name = ?4, comparable_model_name = ?5, hit_chance = ?6, described_at = ?7, released_on = COALESCE(?8, released_on) WHERE id = ?1")
      .bind(id, described.name, comparableName(described.name), described.modelName ?? null, comparableModelName(described.modelName), described.hitChance ?? null, now, releasedOn ?? null),
    database.prepare("DELETE FROM machine_other_model_names WHERE machine_id = ?1").bind(id),
    ...otherModelNameInserts(database, id, described.otherModelNames, now),
    database.prepare("DELETE FROM machine_keywords WHERE machine_id = ?1").bind(id),
    ...keywordInserts(database, id, described.keywords, now),
  ])
  if (done.ok) return Ok(undefined)
  return Err(done.error.type === "unique" ? { type: "conflict", what: nameClashed(done.error.detail) } : unexpected(done.error))
}

/**
 * The handles a machine's formulas were signed with, each once, in the order
 * they were first signed; left out where none was. The rows come oldest
 * first, and are only of formulas shown.
 */
const contributorsOf = (formulas: readonly FormulaRow[]): { readonly contributors?: readonly string[] } => {
  const names = [...new Set(formulas.flatMap((row) => (row.contributor_name === null ? [] : [row.contributor_name])))]
  return names.length === 0 ? {} : { contributors: names }
}

/** A pachislot machine's shown formulas, its 仮説条件 apart from the rest and left out where it has none. */
const pachislotFormulasOf = (rows: readonly FormulaRow[]): Pick<Extract<MachineDetailDto, { readonly distributions: unknown }>, "formulas" | "hypotheses"> => {
  const served = rows.map((row) => formulaOf<PachislotContract.FormulaDto>(row))
  const hypotheses = served.filter((formula) => formula.hypothesis !== undefined)
  return { formulas: served.filter((formula) => formula.hypothesis === undefined), ...(hypotheses.length === 0 ? {} : { hypotheses }) }
}

/** A machine with its formulas, and a pachislot machine with its 設定配分: the game is the machine's, and decides the shape. */
const detailOf = (machine: MachineRow, formulas: readonly FormulaRow[], distributions: readonly DistributionRow[]): MachineDetailDto =>
  machine.game_kind === "pachinko"
    ? { machine: { ...summaryOf(machine), gameKind: "pachinko" }, formulas: formulas.map(pachinkoFormulaOf), ...contributorsOf(formulas) }
    : {
        machine: { ...summaryOf(machine), gameKind: "pachislot" },
        ...pachislotFormulasOf(formulas),
        distributions: distributions.map(distributionOf),
        ...contributorsOf(formulas),
      }

/** A machine, every formula of it and every 設定配分, each with what people have done with it. Ranking is the reader's. */
export const readMachine = async (database: Database, id: string): Promise<Result<MachineDetailDto, ApiError>> => {
  const machine = await firstRow<MachineRow>(database.prepare(`SELECT ${MACHINE} FROM machines m WHERE m.id = ?1 AND m.hidden_at IS NULL`).bind(id))
  if (!machine.ok) return Err(unexpected(machine.error))
  if (machine.value === undefined) return Err({ type: "not-found", what: "machine" })
  const formulas = await allRows<FormulaRow>(database.prepare(`SELECT f.*, ${FORMULA_STANDING} FROM formulas f WHERE f.machine_id = ?1 AND f.hidden_at IS NULL ORDER BY f.created_at`).bind(id))
  if (!formulas.ok) return Err(unexpected(formulas.error))
  const distributions = await allRows<DistributionRow>(
    database.prepare(`SELECT d.*, ${DISTRIBUTION_STANDING} FROM distributions d WHERE d.machine_id = ?1 AND d.hidden_at IS NULL ORDER BY d.created_at`).bind(id),
  )
  if (!distributions.ok) return Err(unexpected(distributions.error))
  return Ok(detailOf(machine.value, formulas.value, distributions.value))
}

/**
 * The version of the catalog, one row kept by the database's own triggers, so
 * a device that holds this version holds this catalog. Any machine, formula,
 * 設定配分 or mark written, changed or taken back gives a new one; a use, a
 * statistic never worth a delivery of its own, does not.
 */
export const catalogVersion = async (database: Database): Promise<Result<string, ApiError>> => {
  const found = await firstRow<{ version: string }>(database.prepare("SELECT version FROM catalog_version WHERE id = 1"))
  return found.ok ? Ok(found.value?.version ?? "") : Err(unexpected(found.error))
}

/** The whole catalog, every machine with all it has, newest release first; delivered whole to every device. */
export const readCatalog = async (database: Database): Promise<Result<readonly MachineDetailDto[], ApiError>> => {
  const machines = await allRows<MachineRow>(
    database.prepare(`SELECT ${MACHINE} FROM machines m WHERE m.hidden_at IS NULL ORDER BY m.released_on DESC, m.created_at DESC, m.id DESC`),
  )
  if (!machines.ok) return Err(unexpected(machines.error))
  const formulas = await allRows<FormulaRow>(database.prepare(`SELECT f.*, ${FORMULA_STANDING} FROM formulas f WHERE f.hidden_at IS NULL ORDER BY f.created_at`))
  if (!formulas.ok) return Err(unexpected(formulas.error))
  const distributions = await allRows<DistributionRow>(database.prepare(`SELECT d.*, ${DISTRIBUTION_STANDING} FROM distributions d WHERE d.hidden_at IS NULL ORDER BY d.created_at`))
  if (!distributions.ok) return Err(unexpected(distributions.error))
  const [formulasOf, distributionsOf] = [byMachine(formulas.value), byMachine(distributions.value)]
  return Ok(machines.value.map((machine) => detailOf(machine, formulasOf.get(machine.id) ?? [], distributionsOf.get(machine.id) ?? [])))
}

/** Rows by the machine they are of, each machine's in the order they came. */
const byMachine = <R extends { readonly machine_id: string }>(rows: readonly R[]): ReadonlyMap<string, readonly R[]> =>
  rows.reduce((grouped, row) => grouped.set(row.machine_id, [...(grouped.get(row.machine_id) ?? []), row]), new Map<string, R[]>())

export const favoriteMachine = async (database: Database, effects: Effects, user: UserId, machineId: string, on: boolean): Promise<Result<void, ApiError>> => {
  const done = await execute(
    on
      ? database
          .prepare("INSERT INTO machine_favorites (id, user_id, machine_id, created_at) VALUES (?1, ?2, ?3, ?4) ON CONFLICT (user_id, machine_id) DO NOTHING")
          .bind(effects.newId(), user, machineId, effects.now())
      : database.prepare("DELETE FROM machine_favorites WHERE user_id = ?1 AND machine_id = ?2").bind(user, machineId),
  )
  return done.ok ? Ok(undefined) : Err(unexpected(done.error))
}
