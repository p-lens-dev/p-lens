import type { NormalizedSpecDto } from "@p-lens/contracts/pachislot"

import { czBringsBonus, triggerIsABonus } from "../../../core/pachislot/at-counter"
import type { Missed } from "../../../core/pachislot/path"

/** What brings an AT machine's AT, in the words its screens use: its name, and one that came without the AT. */
export interface TriggerWords {
  readonly name: string
  /** One counted as missed; none where the trigger is a bonus that starts play again, which is `bonusMissed` alone. */
  readonly missed: string | undefined
  /** A bonus that missed the AT, where the machine has one apart from a trigger counted as missed. */
  readonly bonusMissed: string | undefined
}

const CZ: TriggerWords = { name: "CZ", missed: "CZ失敗", bonusMissed: undefined }

const BONUS: TriggerWords = { name: "ボーナス", missed: "ATなしボーナス", bonusMissed: undefined }

const RESTARTING_BONUS: TriggerWords = { name: "ボーナス", missed: undefined, bonusMissed: "ATなしボーナス" }

const CZ_THEN_BONUS: TriggerWords = { name: "CZ", missed: "CZ失敗", bonusMissed: "ATなしボーナス" }

/** The words for a machine's trigger: a CZ whose success brings a bonus, a bonus where the formula says so — marked one, or given its medals, starting play again or not — else a CZ, as it is where no formula is at hand to say. */
export const triggerWordsOf = (normalized: NormalizedSpecDto | undefined): TriggerWords => {
  if (normalized === undefined) return CZ
  if (czBringsBonus(normalized)) return CZ_THEN_BONUS
  if (!triggerIsABonus(normalized)) return CZ
  return normalized.atRules?.bonusMiss === "restarts" ? RESTARTING_BONUS : BONUS
}

/** What a trigger that did not win the AT is called, as a log keeps it — also where the machine, as it is said now, has none of its kind. */
export const missedName = (missed: Missed, trigger: TriggerWords | undefined): string =>
  missed === "bonus-missed" ? (trigger?.bonusMissed ?? "ATなしボーナス") : (trigger?.missed ?? trigger?.bonusMissed ?? "CZ失敗")

/** The games a play counts as typed, by whether a bonus short of the AT starts them again (`startsOverAtBonus`): the field they are typed in and the log's lines, in few letters. */
export const typedSinceName = (startsOver: boolean): string => (startsOver ? "ボ・AT間" : "AT間")

/** What the games since the last AT are called: since the last ボーナス or AT, where a bonus that misses the AT starts them again. */
export const sinceAtName = (normalized: NormalizedSpecDto): string => (normalized.atRules?.bonusMiss === "restarts" ? "ボーナス・AT間" : "AT間")

/** What the AT間天井 is called: counted from the last ボーナス or AT where such a bonus starts it again, and from the AT where one is counted across those bonuses. */
export const atCeilingName = (normalized: NormalizedSpecDto): string =>
  normalized.atRules?.ceilingAcrossBonuses === undefined ? `${sinceAtName(normalized)}天井` : "AT間天井"
