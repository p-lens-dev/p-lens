import { loadEntry } from "../../application/catalog"
import type { Outcome } from "../../application/errors"
import { fromCatalog } from "../../application/lift"
import type { Catalog } from "../../catalog/port/catalog"
import type { IsoDate } from "../../core/calendar/calendar"
import { bookNameOf, type MachineSummary } from "../../core/catalog/catalog"
import type { PlayGameKind } from "../../core/play/play"
import { Ok } from "../../core/result/result"
import type { Lineup } from "../core/day"
import type { OnSale } from "../core/lineup"
import * as Pachinko from "../core/pachinko"
import type * as Pachislot from "../core/pachislot"
import { daysBetween } from "../core/schedule"

/** How long before the first day a machine may have come out and still be played: older ones are not read from the catalog. */
const OLDEST_MACHINE_DAYS = 365

/** Machines read from the catalog at once. */
const READ_AT_ONCE = 6

/** Who is told how many machines have been read, and the signal the person stops the reading by. */
export interface ReadingWatch {
  readonly onRead: (done: number, of: number) => void
  readonly stopped: AbortSignal
}

/** The catalog's machines of the game with a formula, out by the last day and not long before the first. */
export const summariesOf = async (catalog: Catalog, gameKind: PlayGameKind, from: IsoDate, through: IsoDate): Promise<Outcome<readonly MachineSummary[]>> => {
  const found = fromCatalog(await catalog.search("", gameKind))
  if (!found.ok) return found
  return Ok(found.value.filter((machine) => machine.formulaCount > 0 && machine.releasedOn <= through && daysBetween(machine.releasedOn, from) <= OLDEST_MACHINE_DAYS))
}

type Seated = { readonly gameKind: "pachinko"; readonly onSale: OnSale<Pachinko.Seat> } | { readonly gameKind: "pachislot"; readonly onSale: OnSale<Pachislot.Seat> }

/** A machine as a sample book sits at it: its first formula. None where it cannot be read or has no formula, or where a pachinko machine's border is under 16 (`seatsAt`). */
const seatedOf = async (catalog: Catalog, machine: MachineSummary): Promise<Seated | undefined> => {
  const onSale = {
    id: machine.id,
    name: bookNameOf(machine),
    releasedOn: machine.releasedOn,
  }
  if (machine.gameKind === "pachinko") {
    const entry = await loadEntry(catalog, machine.id, "pachinko")
    const figures = entry.ok ? entry.value.formulas[0]?.formula.figures : undefined
    return figures === undefined || !Pachinko.seatsAt(figures) ? undefined : { gameKind: "pachinko", onSale: { ...onSale, seat: { figures } } }
  }
  const entry = await loadEntry(catalog, machine.id, "pachislot")
  const levels = entry.ok ? entry.value.formulas[0]?.formula.figures : undefined
  return levels === undefined || !entry.ok
    ? undefined
    : {
        gameKind: "pachislot",
        onSale: {
          ...onSale,
          seat: { levels },
        },
      }
}

/** Every machine read, a few at a time, each read told. */
export const lineupOf = async (catalog: Catalog, machines: readonly MachineSummary[], watch: ReadingWatch): Promise<Lineup> => {
  const read = async (from: number, seated: readonly Seated[]): Promise<readonly Seated[]> => {
    if (from >= machines.length || watch.stopped.aborted) return seated
    const batch = await Promise.all(machines.slice(from, from + READ_AT_ONCE).map((machine) => seatedOf(catalog, machine)))
    watch.onRead(Math.min(machines.length, from + READ_AT_ONCE), machines.length)
    return read(from + READ_AT_ONCE, [...seated, ...batch.filter((found) => found !== undefined)])
  }
  const seated = await read(0, [])
  return {
    pachinko: seated.flatMap((found) => (found.gameKind === "pachinko" ? [found.onSale] : [])),
    pachislot: seated.flatMap((found) => (found.gameKind === "pachislot" ? [found.onSale] : [])),
  }
}
