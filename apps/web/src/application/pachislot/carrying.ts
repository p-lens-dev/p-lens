import type { PathStartDto } from "@p-lens/contracts/pachislot"

import type { World } from "../../core/pachislot/carrying"
import type { Basis } from "../../core/pachislot/formula"
import type { PlayTerms } from "../../core/parlor/terms"
import { mapOk } from "../../core/result/result"
import type { EngineClient } from "../../pachislot-engine/client/client"
import type { Outcome } from "../errors"
import { analyzeBasis, type Analyzed } from "./formulas"
import { huntTable } from "./hunt"

/** A hypothesis solved over a new formula: what the engine makes of it, and what playing on is worth by it, as it was and as it is there — in yen, none on a machine of bonuses or without terms. */
export interface Recalculated {
  readonly made: Analyzed
  readonly before: number | undefined
  readonly after: number | undefined
}

/** So many games since the last AT, no CZ missed and no setting change known. */
const seatAt = (games: number): PathStartDto => ({ sinceTrigger: games, sinceAt: games, misses: 0, afterReset: false })

const worthAt = async (engine: EngineClient, basis: Basis, games: number, terms: PlayTerms | undefined): Promise<number | undefined> => {
  if (terms === undefined) return undefined
  const rows = await huntTable(engine, basis, { type: "even" }, terms, [seatAt(games)])
  return rows.ok ? rows.value[0]?.hunt.yen : undefined
}

export const recalculated = async (engine: EngineClient, was: Basis, world: World, games: number, terms: PlayTerms | undefined): Promise<Outcome<Recalculated>> => {
  const made = await analyzeBasis(engine, world.spec, world.conditions)
  if (!made.ok) return made
  const before = await worthAt(engine, was, games, terms)
  const after = await worthAt(engine, made.value.basis, games, terms)
  return mapOk(made, (found) => ({ made: found, before, after }))
}
