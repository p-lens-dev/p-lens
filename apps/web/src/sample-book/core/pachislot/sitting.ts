import type { SettingLevelFigures } from "../../../core/pachislot/figures"
import { chance, exponential, triesToWin, type Draws, type Drawn } from "../draws"
import { firstLimitOf, tokensFor, worthPerHourOf, type Leaving, type Sitting, type SittingTerms, type Stretch } from "../sitting"
import { judgementOf, playsOnAsHandGoes } from "../stance"
import { settingLevelOf } from "./setting-level"

/** What a pachislot machine's sittings are drawn from: its formula's figures at each setting level. */
export interface Seat {
  readonly levels: readonly SettingLevelFigures[]
}

const MEDALS_A_GAME = 3

/** Regular games an hour: short of the 878 a 4.1-second wait allows, as a person who stops the reels a little late plays. */
const GAMES_PER_HOUR = 700

/** How fast a bonus or an AT pays its medals out, a minute's worth. */
const MEDALS_GAINED_PER_MINUTE = 35

/** What a game pays back between bonuses, small roles and replays together, on a machine whose bonuses' gain its formula does not say. */
const RETURN_BETWEEN_BONUSES = 1.8

/** The least a game between bonuses is taken to cost, so a machine paying out more than it takes still costs something to wait on. */
const LEAST_DRAIN = 0.05

/** A sitting as far as it has gone. */
interface Going {
  readonly minutesLeft: number
  readonly shot: number
  readonly shotSinceWin: number
  /** Tokens of the person's own still in hand: those carried in and those won, less those shot since. */
  readonly ownLeft: number
  readonly games: number
  readonly stretches: readonly Stretch[]
}

interface Gone extends Going {
  readonly leaving: Leaving
}

const withStretch = (stretches: readonly Stretch[], stretch: Stretch): readonly Stretch[] => (stretch.shot === 0 && stretch.won === 0 ? stretches : [...stretches, stretch])

/**
 * A sitting at a pachislot machine, game after game to each bonus: at a
 * setting level the person's stance sits at, each bonus one in its 合算 and
 * gaining what its AT gains on average or, where the formula does not say,
 * what makes up its 機械割 above what a game pays back between bonuses —
 * more or less by chance — so that a game comes, over many sittings, to
 * what its 機械割 says. The person gets up when the day is over, when they
 * have lost so much since a win, when they have lost enough to tell a
 * machine their stance leaves — at once at setting level 1, which its
 * zones give away — now and then as a run ends, as a win is enough to
 * take home, or as their hand runs out, where they mind it.
 */
export const sittingOf = (seat: Seat, terms: SittingTerms, draws: Draws): Drawn<Sitting> => {
  const [level, afterLevel] = settingLevelOf(terms.stance, seat.levels, draws)
  const payoutRate = level?.payoutRate ?? 1
  const valuePerGame = MEDALS_A_GAME * (payoutRate - 1) * terms.tokenValue
  const combinedOneIn = level?.combinedOneIn ?? Number.POSITIVE_INFINITY
  const gain = level?.at?.gain ?? Math.max(0, (MEDALS_A_GAME * payoutRate - RETURN_BETWEEN_BONUSES) * combinedOneIn)
  const drain = Math.max(LEAST_DRAIN, MEDALS_A_GAME - (MEDALS_A_GAME * payoutRate - gain / combinedOneIn))
  const yenPerHour = worthPerHourOf(terms, valuePerGame * GAMES_PER_HOUR, drain * GAMES_PER_HOUR)
  const [judgement, drawing] = judgementOf(terms.stance, "pachislot", { yenPerHour, givenAway: level?.settingLevel === 1 }, terms.last, afterLevel)
  const seeingAfter = judgement.leavingAfterYen === undefined ? undefined : tokensFor(judgement.leavingAfterYen, terms)
  const gamesPerMinute = GAMES_PER_HOUR / 60
  const playOn = (going: Going, run: Draws): Drawn<Gone> => {
    const [tries, afterTries] = triesToWin(run, combinedOneIn)
    const left = firstLimitOf([
      { count: Math.max(0, Math.floor(going.minutesLeft * gamesPerMinute)), leaving: "closing" },
      { count: terms.givingUpAfter === undefined ? Number.POSITIVE_INFINITY : Math.max(0, Math.floor((terms.givingUpAfter - going.shotSinceWin) / drain)), leaving: "gave-up" },
      { count: seeingAfter === undefined ? Number.POSITIVE_INFINITY : Math.max(0, Math.ceil((seeingAfter - going.shot) / drain)), leaving: "saw-through" },
      { count: terms.takings.mindsHand && going.ownLeft > 0 ? Math.ceil(going.ownLeft / drain) : Number.POSITIVE_INFINITY, leaving: "hand-gone" },
    ])
    if (!Number.isFinite(tries) || tries > left.count) {
      const played: Going = {
        minutesLeft: going.minutesLeft - left.count / gamesPerMinute,
        shot: going.shot + left.count * drain,
        shotSinceWin: going.shotSinceWin + left.count * drain,
        ownLeft: Math.max(0, going.ownLeft - left.count * drain),
        games: going.games + left.count,
        stretches: withStretch(going.stretches, {
          shot: Math.round(left.count * drain),
          won: 0,
        }),
      }
      if (left.leaving !== "hand-gone") return [{ ...played, leaving: left.leaving }, afterTries]
      const [playsOn, afterHand] = playsOnAsHandGoes(afterTries)
      return playsOn ? playOn(played, afterHand) : [{ ...played, leaving: left.leaving }, afterHand]
    }
    const [first, afterFirst] = exponential(afterTries, gain / 2)
    const [second, afterSecond] = exponential(afterFirst, gain / 2)
    const won = Math.round(first + second)
    const next: Going = {
      minutesLeft: going.minutesLeft - tries / gamesPerMinute - won / MEDALS_GAINED_PER_MINUTE,
      shot: going.shot + tries * drain,
      shotSinceWin: 0,
      ownLeft: Math.max(0, going.ownLeft - tries * drain) + won,
      games: going.games + tries,
      stretches: withStretch(going.stretches, {
        shot: Math.round(tries * drain),
        won,
      }),
    }
    const [leaves, afterLeaving] = chance(afterSecond, judgement.leavingAfterRun)
    if (next.minutesLeft <= 0) return [{ ...next, leaving: "closing" }, afterLeaving]
    if (terms.takings.enoughWon !== undefined && won >= terms.takings.enoughWon) return [{ ...next, leaving: "won-enough" }, afterLeaving]
    return leaves ? [{ ...next, leaving: "run-over" }, afterLeaving] : playOn(next, afterLeaving)
  }
  const [gone, after] = playOn({ minutesLeft: terms.minutes, shot: 0, shotSinceWin: 0, ownLeft: terms.ownAvailable, games: 0, stretches: [] }, drawing)
  return [
    {
      stretches: gone.stretches,
      minutes: terms.minutes - Math.max(0, gone.minutesLeft),
      valueAtExchange: valuePerGame * gone.games,
      spinPerformance: undefined,
      leaving: gone.leaving,
    },
    after,
  ]
}
