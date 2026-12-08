/**
 * A play's work (仕事量): what it will be worth if it is played on until
 * nine in the evening, the hour the app plays every play until whatever the
 * parlor's own closing, which differs from region to region. The minutes
 * left are played at the formula's spins an hour, with ten minutes' rest
 * in every two hours — 110 minutes played, then 10 rested — counted from
 * now; the spins they come to are worth what a spin is worth now, and are
 * added to what the play is worth so far.
 *
 * Its range is that of the cabinet's own spin performance
 * (`SpinRange`): the spins still to come worth what a spin would be at
 * either end of it, the play so far being worth what it is whatever the
 * cabinet's own is.
 */

import type { BusinessDayTurn } from "../calendar/calendar"
import type { Figures } from "./figures"
import { PACE_BY_DEFAULT } from "./inference"
import type { SpinRange } from "./spin-spread/spin-spread"
import { yenPerSpinAt, type PlayTheoreticalValue } from "./theoretical-value"

/** The hour every play is taken to be played until. */
export const PLAYED_UNTIL_HOUR = 21

/** Minutes played in each stretch of play and rest. */
const PLAYED_A_STRETCH = 110

/** Minutes a stretch lasts, its rest included. */
const STRETCH = 120

const DAY_MINUTES = 24 * 60

/** The minutes from a moment to nine in the evening of its business day, none once it is past. */
export const minutesUntilPlayedUntil = (moment: Date, turnsAt: BusinessDayTurn): number => {
  const sinceTurn = (moment.getHours() * 60 + moment.getMinutes() - turnsAt * 60 + DAY_MINUTES) % DAY_MINUTES
  return Math.max(0, (PLAYED_UNTIL_HOUR - turnsAt) * 60 - sinceTurn)
}

/** The minutes played of so many to come, ten of every 120 rested. */
export const minutesPlayedOf = (minutes: number): number =>
  Math.floor(minutes / STRETCH) * PLAYED_A_STRETCH + Math.min(minutes % STRETCH, PLAYED_A_STRETCH)

/** The spins an hour a play is taken to be played at: its formula's, or 200 where it says none, as the border marks take every cabinet to play. */
export const paceOf = (figures: Figures): number => figures.spinsPerHour ?? PACE_BY_DEFAULT

/** What a play comes to if played on, and the range it is likely in with the chance that it is. */
export interface Work {
  readonly value: number
  readonly range: { readonly coveragePercent: number; readonly low: number; readonly high: number } | undefined
}

/** A play's work, from what it is worth now, how fast its cabinet plays, the minutes left to nine and its cabinet's likely spin performance; no range where that cannot be said. */
export const workOf = (value: PlayTheoreticalValue, spinsPerHour: number, minutesLeft: number, spinRange: SpinRange | undefined): Work => {
  const spinsLeft = (minutesPlayedOf(minutesLeft) * spinsPerHour) / 60
  const at = (yenPerSpin: number): number => value.theoreticalValue + yenPerSpin * spinsLeft
  return {
    value: at(value.yenPerSpin),
    range:
      spinRange === undefined || spinRange.low <= 0
        ? undefined
        : { coveragePercent: spinRange.coveragePercent, low: at(yenPerSpinAt(value, spinRange.low)), high: at(yenPerSpinAt(value, spinRange.high)) },
  }
}
