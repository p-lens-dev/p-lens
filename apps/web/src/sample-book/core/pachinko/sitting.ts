import type { Figures } from "../../../core/pachinko/figures"
import { ballsPerSpin, borderOf } from "../../../core/pachinko/theoretical-value"
import { chance, exponential, triesToWin, type Draws, type Drawn } from "../draws"
import { firstLimitOf, tokensFor, worthPerHourOf, type Leaving, type Sitting, type SittingTerms, type Stretch } from "../sitting"
import { judgementOf, playsOnAsHandGoes } from "../stance"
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
  /** Tokens of the person's own still in hand: those carried in and those won, less those shot since. */
  readonly ownLeft: number
  readonly spins: number
  readonly stretches: readonly Stretch[]
}

interface Gone extends Going {
  readonly leaving: Leaving
}

const withStretch = (stretches: readonly Stretch[], stretch: Stretch): readonly Stretch[] => (stretch.shot === 0 && stretch.won === 0 ? stretches : [...stretches, stretch])

/**
 * A sitting at a pachinko machine, spin after spin to each jackpot: spins
 * at a share above or below the machine's border at the parlor's exchange,
 * as the person's stance sits, each jackpot one in its total chance and
 * paying its rounds — as many on average as the total chance holds of the
 * round chance, more or fewer by chance — so that the balls a spin wins
 * come, over many sittings, to what the formula says. The person gets up
 * when the day is over, when they have shot so much since a win, when
 * they have shot enough to tell a machine their stance leaves, now and
 * then as a run ends, as a win is enough to take home, or as their hand
 * runs out, where they mind it.
 */
export const sittingOf = (seat: Seat, terms: SittingTerms, draws: Draws): Drawn<Sitting> => {
  const [margin, afterMargin] = spinMarginOf(terms.stance, draws)
  const spinPerformance = Math.round(borderOf(seat.figures, terms.tokenValue) * (1 + margin) * 10) / 10
  const shotPerSpin = terms.tokensPerThousand / spinPerformance
  const valuePerSpin = (ballsPerSpin(seat.figures) - shotPerSpin) * terms.tokenValue
  const spinsPerHour = seat.figures.spinsPerHour ?? SPINS_PER_HOUR_UNSTATED
  const yenPerHour = worthPerHourOf(terms, valuePerSpin * spinsPerHour, shotPerSpin * spinsPerHour)
  const [judgement, drawing] = judgementOf(terms.stance, "pachinko", { yenPerHour, givenAway: false }, terms.last, afterMargin)
  const seeingAfter = judgement.leavingAfterYen === undefined ? undefined : tokensFor(judgement.leavingAfterYen, terms)
  const spinsPerMinute = spinsPerHour / 60
  const jackpotOneIn = seat.figures.totalChanceOneIn ?? seat.figures.roundChanceOneIn
  const roundsPerJackpot = Math.max(1, jackpotOneIn / seat.figures.roundChanceOneIn)
  const playOn = (going: Going, run: Draws): Drawn<Gone> => {
    const [tries, afterTries] = triesToWin(run, jackpotOneIn)
    const left = firstLimitOf([
      { count: Math.max(0, Math.floor(going.minutesLeft * spinsPerMinute)), leaving: "closing" },
      { count: terms.givingUpAfter === undefined ? Number.POSITIVE_INFINITY : Math.max(0, Math.floor((terms.givingUpAfter - going.shotSinceWin) / shotPerSpin)), leaving: "gave-up" },
      { count: seeingAfter === undefined ? Number.POSITIVE_INFINITY : Math.max(0, Math.ceil((seeingAfter - going.shot) / shotPerSpin)), leaving: "saw-through" },
      { count: terms.takings.mindsHand && going.ownLeft > 0 ? Math.ceil(going.ownLeft / shotPerSpin) : Number.POSITIVE_INFINITY, leaving: "hand-gone" },
    ])
    if (tries > left.count) {
      const played: Going = {
        minutesLeft: going.minutesLeft - left.count / spinsPerMinute,
        shot: going.shot + left.count * shotPerSpin,
        shotSinceWin: going.shotSinceWin + left.count * shotPerSpin,
        ownLeft: Math.max(0, going.ownLeft - left.count * shotPerSpin),
        spins: going.spins + left.count,
        stretches: withStretch(going.stretches, {
          shot: Math.round(left.count * shotPerSpin),
          won: 0,
        }),
      }
      if (left.leaving !== "hand-gone") return [{ ...played, leaving: left.leaving }, afterTries]
      const [playsOn, afterHand] = playsOnAsHandGoes(afterTries)
      return playsOn ? playOn(played, afterHand) : [{ ...played, leaving: left.leaving }, afterHand]
    }
    const [extraRounds, afterRounds] = exponential(afterTries, roundsPerJackpot - 1)
    const won = Math.round(seat.figures.payoutPerRound * (1 + extraRounds))
    const next: Going = {
      minutesLeft: going.minutesLeft - tries / spinsPerMinute - won / BALLS_PAID_PER_MINUTE,
      shot: going.shot + tries * shotPerSpin,
      shotSinceWin: 0,
      ownLeft: Math.max(0, going.ownLeft - tries * shotPerSpin) + won,
      spins: going.spins + tries,
      stretches: withStretch(going.stretches, {
        shot: Math.round(tries * shotPerSpin),
        won,
      }),
    }
    const [leaves, afterLeaving] = chance(afterRounds, judgement.leavingAfterRun)
    if (next.minutesLeft <= 0) return [{ ...next, leaving: "closing" }, afterLeaving]
    if (terms.takings.enoughWon !== undefined && won >= terms.takings.enoughWon) return [{ ...next, leaving: "won-enough" }, afterLeaving]
    return leaves ? [{ ...next, leaving: "run-over" }, afterLeaving] : playOn(next, afterLeaving)
  }
  const [gone, after] = playOn({ minutesLeft: terms.minutes, shot: 0, shotSinceWin: 0, ownLeft: terms.ownAvailable, spins: 0, stretches: [] }, drawing)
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
