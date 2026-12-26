import type { NormalizedSpecDto } from "@p-lens/contracts/pachislot"

import { atSeatOf, atToBonusWithoutMisses } from "../../../../core/pachislot/at-counter"
import { seatCheckpoint } from "../../../../core/pachislot/reading"
import { atSeatCheckpoint } from "../../../../core/pachislot/path"
import type { SettingChange } from "../../../../core/pachislot/setting-change"
import type { Checkpoint, Counts } from "../../../../core/play-log/checkpoint"
import { Err, Ok, type Result } from "../../../../core/result/result"
import { tidyTyped } from "../../../../core/text/tidy"

/** The data counter as it was found at the seat, read as counts. */
export interface Seat {
  readonly total: number
  readonly bonuses: Counts
  /** The games the counter shows: since the last bonus, or the last AT, or — where a bonus starts it again short of the AT — since whichever came last. */
  readonly sinceBonus: number
  /** None when left empty: no CZ since the last AT. */
  readonly sinceCz: number | undefined
  readonly misses: number
  /** What the 有利区間 held at the end of the last AT, where it still carries on; none when left empty. */
  readonly held: number | undefined
  /** The games from the last AT to the last bonus that started the counter again short of it; none when left empty: no such bonus since. */
  readonly atToBonus: number | undefined
  /** The mode play is in, by its id, where the person knows it; none where not. */
  readonly mode: string | undefined
}

/**
 * The seat's counter as typed: the day's games, each bonus by its id, the
 * games it shows since the last bonus — the last AT, on an AT machine — and
 * on one a CZ brings, the games since the last CZ and the CZs missed since
 * the AT; and on one where a bonus that misses the AT starts the counter
 * again, the games from the AT to the last such bonus, empty where none came;
 * and on one with modes, the mode play is in where known, empty where not.
 */
export interface SeatForm {
  readonly total: string
  readonly bonuses: Readonly<Record<string, string>>
  readonly sinceBonus: string
  readonly sinceCz: string
  readonly misses: string
  readonly held: string
  readonly atToBonus: string
  readonly mode: string
}

/**
 * A field of the seat's counter that cannot be read: not a whole count, a
 * bonus left empty on a counter that has played games — no bonus in two
 * thousand games is something a counter says, not something to assume —
 * or games from the AT to a bonus where no trigger was missed since that
 * AT, the bonus they end at being one.
 */
export interface SeatProblem {
  readonly field: "total" | "sinceBonus" | "sinceCz" | "misses" | "held" | "atToBonus" | { readonly bonus: string }
  readonly reason: "not-a-count" | "required" | "no-misses"
}

const COUNT = /^\d+$/

const plainOf = (text: string): string => tidyTyped(text).replaceAll(",", "")

/** A count as typed: empty is none, anything but a whole number is not one. */
export const seatCountOf = (text: string): number | undefined => {
  const plain = plainOf(text)
  return plain === "" ? 0 : COUNT.test(plain) ? Number(plain) : undefined
}

/**
 * A play's first line from the seat's counter: an AT machine's, from where
 * its counter says it stands and what was said of its settings having been changed; any
 * other's — or one with no machine chosen — from the day's games and bonuses.
 */
export const seatLineOf = (machine: NormalizedSpecDto | undefined, seat: Seat, settingChange: SettingChange, at: string): Checkpoint =>
  machine?.atRules === undefined
    ? seatCheckpoint(seat, at)
    : atSeatCheckpoint(atSeatOf(machine, { counter: seat.sinceBonus, atToBonus: seat.atToBonus, sinceCz: seat.sinceCz, misses: seat.misses, held: seat.held, mode: seat.mode }, settingChange), at)

/** The seat's counter read on the machine chosen, the bonuses being those the formula's counter shows; or every field that cannot be. */
export const readSeat = (form: SeatForm, bonusIds: readonly string[], machine: NormalizedSpecDto | undefined): Result<Seat, readonly SeatProblem[]> => {
  const total = seatCountOf(form.total)
  const sinceBonus = seatCountOf(form.sinceBonus)
  const sinceCz = plainOf(form.sinceCz) === "" ? undefined : seatCountOf(form.sinceCz)
  const misses = seatCountOf(form.misses)
  const held = plainOf(form.held) === "" ? undefined : seatCountOf(form.held)
  const atToBonus = plainOf(form.atToBonus) === "" ? undefined : seatCountOf(form.atToBonus)
  const bonuses = bonusIds.map((id) => ({ id, text: form.bonuses[id] ?? "", count: seatCountOf(form.bonuses[id] ?? "") }))
  const problems: readonly SeatProblem[] = [
    ...(total === undefined ? [{ field: "total", reason: "not-a-count" } as const] : []),
    ...(sinceBonus === undefined ? [{ field: "sinceBonus", reason: "not-a-count" } as const] : []),
    ...(plainOf(form.sinceCz) !== "" && sinceCz === undefined ? [{ field: "sinceCz", reason: "not-a-count" } as const] : []),
    ...(misses === undefined ? [{ field: "misses", reason: "not-a-count" } as const] : []),
    ...(plainOf(form.held) !== "" && held === undefined ? [{ field: "held", reason: "not-a-count" } as const] : []),
    ...(plainOf(form.atToBonus) !== "" && atToBonus === undefined ? [{ field: "atToBonus", reason: "not-a-count" } as const] : []),
    ...(machine !== undefined && misses !== undefined && atToBonusWithoutMisses(machine, atToBonus, misses) ? [{ field: "atToBonus", reason: "no-misses" } as const] : []),
    ...bonuses.flatMap((bonus): readonly SeatProblem[] =>
      bonus.count === undefined
        ? [{ field: { bonus: bonus.id }, reason: "not-a-count" }]
        : plainOf(bonus.text) === "" && (total ?? 0) > 0
          ? [{ field: { bonus: bonus.id }, reason: "required" }]
          : [],
    ),
  ]
  if (problems.length > 0 || total === undefined || sinceBonus === undefined || misses === undefined) return Err(problems)
  return Ok({ total, sinceBonus, sinceCz, misses, held, atToBonus, mode: form.mode === "" ? undefined : form.mode, bonuses: Object.fromEntries(bonuses.map((bonus) => [bonus.id, bonus.count ?? 0])) })
}
