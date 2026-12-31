import type { Basis } from "../../core/pachinko/formula"
import { ASKED_AT, carriesOf, sittingsOf, type Sittings } from "../../core/pachinko/sitting"
import { mapOk } from "../../core/result/result"
import type { EngineClient } from "../../pachinko-engine/client/client"
import type { Outcome } from "../errors"
import { hyenaHuntTable } from "./hyena-hunt"

/** What sitting down at a machine with a 遊タイム comes to from each of these counts, solved exactly by the engine; read at any spin rate and any corner. */
export const sittingsFrom = async (engine: EngineClient, basis: Basis, reliefDrive: number, counts: readonly number[]): Promise<Outcome<Sittings>> => {
  const carries = carriesOf(basis.normalized, reliefDrive)
  return mapOk(await hyenaHuntTable(engine, basis, ASKED_AT, [...new Set([...counts, ...carries.keys()])]), (answers) => sittingsOf(counts, carries, answers))
}
