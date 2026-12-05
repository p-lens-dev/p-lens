import type { SettingLevelFigures } from "../../../core/pachislot/figures"
import { weighted, type Draws, type Drawn } from "../draws"
import type { Stance } from "../stance"

/** How likely each setting level is sat at, by stance: a professional mostly 5 or 6, a machine found the day before, and now and then 1 to 4, one misread; a semi-professional 1 to 6, a border player 2 to 5, each as likely; one who plays for fun mostly 1 to 3 and 4 hardly ever, 3 as far above 1 and 2 as a pachinko machine at −1 is above −5; fodder mostly 1 and 2, now and then 3 or 4. */
const WEIGHTS: Readonly<Record<Stance, ReadonlyMap<number, number>>> = {
  pro: new Map([
    [1, 5],
    [2, 5],
    [3, 5],
    [4, 5],
    [5, 40],
    [6, 40],
  ]),
  "semi-pro": new Map([1, 2, 3, 4, 5, 6].map((level) => [level, 1])),
  border: new Map([2, 3, 4, 5].map((level) => [level, 1])),
  enjoy: new Map([
    [1, 35],
    [2, 40],
    [3, 23],
    [4, 2],
  ]),
  fodder: new Map([
    [1, 45],
    [2, 45],
    [3, 7],
    [4, 3],
  ]),
}

/** The setting level a stance's weights centre on. */
const centreOf = (weights: ReadonlyMap<number, number>): number =>
  [...weights].reduce((sum, [level, weight]) => sum + level * weight, 0) / [...weights].reduce((sum, [, weight]) => sum + weight, 0)

/**
 * The setting level a sitting's machine was at: one of those the stance
 * sits at, each as likely as its weight — or, where the machine has none
 * of them, the one nearest what the stance centres on, the higher of two
 * as near.
 */
export const settingLevelOf = (stance: Stance, levels: readonly SettingLevelFigures[], draws: Draws): Drawn<SettingLevelFigures | undefined> => {
  const weights = WEIGHTS[stance]
  const centre = centreOf(weights)
  const nearest = levels.toSorted((left, right) => Math.abs(left.settingLevel - centre) - Math.abs(right.settingLevel - centre) || right.settingLevel - left.settingLevel)[0]
  const [drawn, next] = weighted(
    draws,
    levels.filter((figures) => weights.has(figures.settingLevel)),
    (figures) => weights.get(figures.settingLevel) ?? 0,
  )
  return [drawn ?? nearest, next]
}
