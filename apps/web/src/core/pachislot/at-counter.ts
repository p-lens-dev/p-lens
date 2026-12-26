import type { NormalizedSpecDto } from "@p-lens/contracts/pachislot"

import type { Checkpoint } from "../play-log/checkpoint"
import type { AtSeat } from "./path"
import type { SettingChange } from "./setting-change"

/** Whether a CZ's success brings a bonus before the AT: some setting pays the trigger's medals on only some CZs. */
export const czBringsBonus = (normalized: NormalizedSpecDto): boolean => normalized.atRules?.triggerIsBonus !== true && normalized.tables.some((table) => table.at?.paid !== undefined)

/** Whether what brings the AT is itself a bonus, rather than a CZ: the formula marks it one, or gives its medals. */
export const triggerIsABonus = (normalized: NormalizedSpecDto): boolean =>
  !czBringsBonus(normalized) && (normalized.atRules?.triggerIsBonus === true || normalized.atRules?.triggerPayout !== undefined)

/**
 * How the games from the last AT to the last bonus that missed it — a
 * bonus the data counter starts again at, short of the AT — bear on where
 * play stands: added to the counter, the games since the AT (`since-at`);
 * or, where such a bonus starts play again, only to the count across those
 * bonuses an AT間天井 goes by (`across`). None where no bonus but the AT
 * starts the counter again, or nothing counts through one.
 */
export type AtToBonus = "since-at" | "across"

export const atToBonusOf = (normalized: NormalizedSpecDto): AtToBonus | undefined => {
  const rules = normalized.atRules
  if (rules?.trigger === undefined) return undefined
  if (rules.bonusMiss === "restarts") return rules.ceilingAcrossBonuses === undefined ? undefined : "across"
  return czBringsBonus(normalized) || triggerIsABonus(normalized) ? "since-at" : undefined
}

/** Whether the data counter's games are the games since the last trigger, where a bonus brings the AT: then nothing apart from the counter says them. */
export const counterIsSinceTrigger = (normalized: NormalizedSpecDto): boolean => atToBonusOf(normalized) === "since-at" && triggerIsABonus(normalized)

/**
 * What the seat's data counter says, as typed: the games it shows, the
 * games from the last AT to the last bonus that started it again where
 * given, the games since the last CZ where given, the triggers missed since
 * the AT, what the 有利区間 held, and the mode where known.
 */
export interface AtCounterSeen {
  readonly counter: number
  readonly atToBonus: number | undefined
  readonly sinceCz: number | undefined
  readonly misses: number
  readonly held: number | undefined
  readonly mode: string | undefined
}

/**
 * Where an AT machine stands from its counter as seen. Where the games
 * from the AT to the last bonus count toward the games since the AT, those
 * are both together, and the counter is the games since the last trigger
 * where nothing else gives them; where they count only across bonuses
 * that start play again, the counter is the games since the AT as the
 * machine counts it, and across those bonuses it is both together. Left
 * out, no such bonus came since the AT.
 */
export const atSeatOf = (normalized: NormalizedSpecDto, seen: AtCounterSeen, settingChange: SettingChange): AtSeat => {
  const shared = { misses: seen.misses, settingChange, held: seen.held, mode: seen.mode }
  const before = seen.atToBonus ?? 0
  switch (atToBonusOf(normalized)) {
    case undefined:
      return { ...shared, sinceAt: seen.counter, sinceCz: seen.sinceCz, sinceAtAcrossBonuses: undefined }
    case "across":
      return { ...shared, sinceAt: seen.counter, sinceCz: seen.sinceCz, sinceAtAcrossBonuses: seen.atToBonus === undefined ? undefined : before + seen.counter }
    case "since-at":
      return {
        ...shared,
        sinceAt: before + seen.counter,
        sinceCz: counterIsSinceTrigger(normalized) ? (before > 0 ? seen.counter : undefined) : (seen.sinceCz ?? (before > 0 ? seen.counter : undefined)),
        sinceAtAcrossBonuses: undefined,
      }
  }
}

/** Whether games from the AT to the last bonus are given where they count toward the games since the AT, with no trigger missed since that AT: the bonus they end at would be one. */
export const atToBonusWithoutMisses = (normalized: NormalizedSpecDto, atToBonus: number | undefined, misses: number): boolean =>
  atToBonusOf(normalized) === "since-at" && (atToBonus ?? 0) > 0 && misses === 0

/** The games since the AT a seat's data counter does not show: those from the AT to the last bonus, where they count toward the games since the AT; none otherwise. */
export const counterShiftOf = (normalized: NormalizedSpecDto, atToBonus: number | undefined): number => (atToBonusOf(normalized) === "since-at" ? (atToBonus ?? 0) : 0)

/**
 * Whether the games typed at a play are counted from its last bonus as from
 * its last AT. A play that has such a bonus goes on as it was counted at
 * it, whatever its machine says since; one that has none goes by its
 * machine, where a bonus that misses the AT starts play again.
 */
export const startsOverAtBonus = (normalized: NormalizedSpecDto | undefined, ordered: readonly Checkpoint[]): boolean => {
  const bonuses = ordered.flatMap((checkpoint) => (checkpoint.event?.kind === "bonus-missed" ? [checkpoint.event] : []))
  return bonuses.length > 0 ? bonuses.every((bonus) => bonus.restarted === true) : normalized?.atRules?.bonusMiss === "restarts"
}
