import type { NormalizedSpecDto } from "@p-lens/contracts/pachislot"
import { createSignal, type Accessor } from "solid-js"

import { counterShiftOf } from "../../../../core/pachislot/at-counter"
import type { Basis } from "../../../../core/pachislot/formula"
import { huntSeatsOf, type AtStanding } from "../../../../core/pachislot/path"
import { isAfterReset, type SettingChange } from "../../../../core/pachislot/setting-change"
import { seatCountOf } from "../start/seat-form"

/**
 * What a 天井狙い table is asked under: whether the settings were changed,
 * the CZs missed since the AT, how the last AT ended and the mode play is
 * in, none of either where not said, and as typed, the games since the last
 * side bonus and those from the AT to the last bonus that started the
 * counter again.
 */
export interface HuntConditions {
  readonly settingChange: Accessor<SettingChange>
  readonly setSettingChange: (settingChange: SettingChange) => void
  readonly misses: Accessor<number>
  readonly setMisses: (misses: number) => void
  readonly ending: Accessor<string | undefined>
  readonly setEnding: (ending: string | undefined) => void
  readonly sinceSide: Accessor<string>
  readonly setSinceSide: (sinceSide: string) => void
  readonly mode: Accessor<string | undefined>
  readonly setMode: (mode: string | undefined) => void
  readonly atToBonus: Accessor<string>
  readonly setAtToBonus: (atToBonus: string) => void
}

/** Conditions nothing is said of yet, held by whichever screen makes them. */
export const createHuntConditions = (): HuntConditions => {
  const [settingChange, setSettingChange] = createSignal<SettingChange>("unknown")
  const [misses, setMisses] = createSignal(0)
  const [ending, setEnding] = createSignal<string | undefined>(undefined)
  const [sinceSide, setSinceSide] = createSignal("")
  const [mode, setMode] = createSignal<string | undefined>(undefined)
  const [atToBonus, setAtToBonus] = createSignal("")
  return { settingChange, setSettingChange, misses, setMisses, ending, setEnding, sinceSide, setSinceSide, mode, setMode, atToBonus, setAtToBonus }
}

/** Games as typed: none where empty or not a whole number. */
export const typedSince = (text: string): number | undefined => (text.trim() === "" ? undefined : seatCountOf(text))

/** What the machine's side bonus is called; none where it has none. */
export const sideBonusLabel = (basis: Basis): string | undefined =>
  ((rules) => (rules?.sideBonus === undefined ? undefined : basis.spec.components.label?.[rules.sideBonus.id] || "別枠ボーナス"))(basis.normalized.atRules)

/** The seats a table under these conditions has, over its whole ground (`huntSeatsOf`). */
export const huntSeatsUnder = (normalized: NormalizedSpecDto, conditions: HuntConditions): readonly AtStanding[] =>
  huntSeatsOf(normalized, isAfterReset(conditions.settingChange()), conditions.misses(), conditions.ending(), typedSince(conditions.sinceSide()), conditions.mode(), typedSince(conditions.atToBonus()))

/** The games the data counter does not show under these conditions (`counterShiftOf`). */
export const huntShiftUnder = (normalized: NormalizedSpecDto, conditions: HuntConditions): number => counterShiftOf(normalized, typedSince(conditions.atToBonus()))
