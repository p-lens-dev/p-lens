import type { Figures } from "../../../core/pachinko/figures"
import { ballsPerSpin, borderOf } from "../../../core/pachinko/theoretical-value"
import { chance, exponential, triesToWin, type Draws, type Drawn } from "../draws"
import { tokensFor, worthPerHourOf, type Leaving, type Sitting, type SittingTerms, type Stretch } from "../sitting"
import { judgementOf } from "../stance"
import { spinMarginOf } from "./spin-margin"

/** What a pachinko machine's sittings are drawn from: its formula's figures. */
export interface Seat {
  readonly figures: Figures
}

/** Spins an hour where a formula does not say how fast its cabinet plays. */
const SPINS_PER_HOUR_UNSTATED = 200

/** How fast a jackpot pays its balls out, a minute's worth. */
const BALLS_PAID_PER_MINUTE = 300

/** A sitting as far as it has gone. */
interface Going {
  readonly minutesLeft: number
  readonly shot: number
  readonly shotSinceWin: number
  readonly spins: number
  readonly stretches: readonly Stretch[]
}

interface Gone extends Going {
  readonly leaving: Leaving
}

const withStretch = (stretches: readonly Stretch[], stretch: Stretch): readonly Stretch[] => (stretch.shot === 0 && stretch.won === 0 ? stretches : [...stretches, stretch])

/** Spins that may still be played before each reason to get up, and the one that comes first: the day's end before giving up, giving up before seeing through. */
const spinsLeftOf = (byTime: number, byGivingUp: number, bySeeing: number): { readonly spins: number; readonly leaving: Leaving } =>
  byTime <= byGivingUp && byTime <= bySeeing
    ? { spins: byTime, leaving: "closing" }
    : byGivingUp <= bySeeing
      ? { spins: byGivingUp, leaving: "gave-up" }
      : { spins: bySeeing, leaving: "saw-through" }

/**
 * A sitting at a pachinko machine, spin after spin to each jackpot: spins
 * at a share above or below the machine's border at the parlor's exchange,
 * as the person's stance sits, each jackpot one in its total chance and
 * paying its rounds — as many on average as the total chance holds of the
 * round chance, more or fewer by chance — so that the balls a spin wins
 * come, over many sittings, to what the formula says. The person gets up
 * when the day is over, when they have shot so much since a win, when
 * they have shot enough to tell a machine their stance leaves, or now and
 * then as a run ends.
 */
export const sittingOf = (seat: Seat, terms: SittingTerms, draws: Draws): Drawn<Sitting> => {
  const [margin, afterMargin] = spinMarginOf(terms.stance, draws)
  const spinPerformance = Math.round(borderOf(seat.figures, terms.tokenValue) * (1 + margin) * 10) / 10
  const shotPerSpin = terms.tokensPerThousand / spinPerformance
  const valuePerSpin = (ballsPerSpin(seat.figures) - shotPerSpin) * terms.tokenValue
  const spinsPerHour = seat.figures.spinsPerHour ?? SPINS_PER_HOUR_UNSTATED
  const yenPerHour = worthPerHourOf(terms, valuePerSpin * spinsPerHour, shotPerSpin * spinsPerHour)
  const [judgement, drawing] = judgementOf(terms.stance, { yenPerHour, givenAway: false }, terms.last, afterMargin)
  const seeingAfter = judgement.leavingAfterYen === undefined ? undefined : tokensFor(judgement.leavingAfterYen, terms)
  const spinsPerMinute = spinsPerHour / 60
  const jackpotOneIn = seat.figures.totalChanceOneIn ?? seat.figures.roundChanceOneIn
  const roundsPerJackpot = Math.max(1, jackpotOneIn / seat.figures.roundChanceOneIn)
  const playOn = (going: Going, run: Draws): Drawn<Gone> => {
    const [tries, afterTries] = triesToWin(run, jackpotOneIn)
    const left = spinsLeftOf(
      Math.max(0, Math.floor(going.minutesLeft * spinsPerMinute)),
      terms.givingUpAfter === undefined ? Number.POSITIVE_INFINITY : Math.max(0, Math.floor((terms.givingUpAfter - going.shotSinceWin) / shotPerSpin)),
      seeingAfter === undefined ? Number.POSITIVE_INFINITY : Math.max(0, Math.ceil((seeingAfter - going.shot) / shotPerSpin)),
    )
    if (tries > left.spins)
      return [
        {
          minutesLeft: going.minutesLeft - left.spins / spinsPerMinute,
          shot: going.shot + left.spins * shotPerSpin,
          shotSinceWin: going.shotSinceWin + left.spins * shotPerSpin,
          spins: going.spins + left.spins,
          stretches: withStretch(going.stretches, {
            shot: Math.round(left.spins * shotPerSpin),
            won: 0,
          }),
          leaving: left.leaving,
        },
        afterTries,
      ]
    const [extraRounds, afterRounds] = exponential(afterTries, roundsPerJackpot - 1)
    const won = Math.round(seat.figures.payoutPerRound * (1 + extraRounds))
    const next: Going = {
      minutesLeft: going.minutesLeft - tries / spinsPerMinute - won / BALLS_PAID_PER_MINUTE,
      shot: going.shot + tries * shotPerSpin,
      shotSinceWin: 0,
      spins: going.spins + tries,
      stretches: withStretch(going.stretches, {
        shot: Math.round(tries * shotPerSpin),
        won,
      }),
    }
    const [leaves, afterLeaving] = chance(afterRounds, judgement.leavingAfterRun)
    if (next.minutesLeft <= 0) return [{ ...next, leaving: "closing" }, afterLeaving]
    return leaves ? [{ ...next, leaving: "run-over" }, afterLeaving] : playOn(next, afterLeaving)
  }
  const [gone, after] = playOn({ minutesLeft: terms.minutes, shot: 0, shotSinceWin: 0, spins: 0, stretches: [] }, drawing)
  return [
    {
      stretches: gone.stretches,
      minutes: terms.minutes - Math.max(0, gone.minutesLeft),
      valueAtExchange: valuePerSpin * gone.spins,
      spinPerformance,
      leaving: gone.leaving,
    },
    after,
  ]
}
