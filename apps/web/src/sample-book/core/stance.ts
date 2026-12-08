import type { IsoDate } from "../../core/calendar/calendar"
import type { PlayGameKind } from "../../core/play/play"
import { between, chance, wholeBetween, type Draws, type Drawn } from "./draws"
import type { Reach } from "./parlors"
import { breaksOf, closingOf, daysFrom, OPENING, playDaysOf, WORKING_RUNS, type Break, type Minutes, type Runs } from "./schedule"
import type { Leaving } from "./sitting"

/**
 * How the person a sample book is made for plays: a professional, who
 * plays out the machine won in the morning's draw and leaves it only once
 * it shows itself poor; a semi-professional, who sits mostly above the
 * border and plays out what is worth less too; a border player, who sits near the
 * border and never judges; one who plays for fun (エンジョイ), now and then
 * after work or at a weekend, under the border, who takes a run home and
 * never saves; and fodder (養分), who plays after work and at weekends at
 * machines well under it and chases a loss.
 */
export type Stance = "pro" | "semi-pro" | "border" | "enjoy" | "fodder"

export const STANCES: readonly Stance[] = ["pro", "semi-pro", "border", "enjoy", "fodder"]

export const DEFAULT_STANCE: Stance = "border"

/**
 * A stance's rank, as a book made in it is named and the menu offers it:
 * S to E from the likeliest to win, with no C — a border player sits at
 * machines over the cash border now and then, and with balls of their own
 * making up most of what they shoot over a long run, wins more often than
 * not, so is a B; one who plays for fun is a D.
 */
const RANKS: Readonly<Record<Stance, string>> = {
  pro: "S",
  "semi-pro": "A",
  border: "B",
  enjoy: "D",
  fodder: "E",
}

export const rankOf = (stance: Stance): string => RANKS[stance]

/** Machines played on a day at most: a professional goes to the machine won in the morning's draw and seldom needs a third, a semi-professional a few more. */
const MOST_SITTINGS: Readonly<Record<Stance, number>> = {
  pro: 3,
  "semi-pro": 5,
  border: 5,
  enjoy: 3,
  fodder: 5,
}

export const mostSittingsFor = (stance: Stance): number => MOST_SITTINGS[stance]

/** How far a stance goes to play: a professional about the region, to wherever the machine looked into is; a semi-professional only to the nearest parlors; everyone else about their own prefecture. */
export const reachOf = (stance: Stance): Reach => {
  if (stance === "pro") return "region"
  return stance === "semi-pro" ? "nearby" : "prefecture"
}

/** How many machines seen through in a row send a semi-professional home for the day: seldom, since a machine worth a little is still played, its theoretical value only piling up by playing. */
const SEEN_THROUGH_HOME = 5

/**
 * What one who plays for fun wins at one go that sends them home with it,
 * in tokens: 3,000 balls, and 600 medals beside them.
 */
const ENOUGH_WON: Readonly<Record<PlayGameKind, number>> = {
  pachinko: 3000,
  pachislot: 600,
}

/**
 * How a person plays out what a machine pays them: what won at one go
 * sends them home with it, if anything, and whether they mind their hand
 * of tokens running out at a machine — as one who plays for fun does,
 * playing on, moving to another machine or going home, each as likely.
 */
export interface Takings {
  readonly enoughWon: number | undefined
  readonly mindsHand: boolean
}

export const takingsOf = (stance: Stance, gameKind: PlayGameKind): Takings =>
  stance === "enjoy" ? { enoughWon: ENOUGH_WON[gameKind], mindsHand: true } : { enoughWon: undefined, mindsHand: false }

const PLAYING_ON_AS_HAND_GOES = 1 / 3

const HOMEWARD_AS_HAND_GOES = 1 / 2

/** Whether a person who minds their hand plays on at a machine as it runs out, at a third of such moments. */
export const playsOnAsHandGoes = (draws: Draws): Drawn<boolean> => chance(draws, PLAYING_ON_AS_HAND_GOES)

/**
 * Whether a person goes home after getting up from a machine: the day
 * over; a semi-professional after seeing through so many in a row; one
 * who plays for fun after giving up, after winning enough, and at half the
 * machines they leave as their hand ran out — the other third of such
 * moments, after the third played on.
 */
export const homewardOf = (stance: Stance, leaving: Leaving, seenThroughInARow: number, draws: Draws): Drawn<boolean> => {
  if (leaving === "closing") return [true, draws]
  if (stance === "semi-pro") return [seenThroughInARow >= SEEN_THROUGH_HOME, draws]
  if (stance !== "enjoy") return [false, draws]
  if (leaving === "hand-gone") return chance(draws, HOMEWARD_AS_HAND_GOES)
  return [leaving === "gave-up" || leaving === "won-enough", draws]
}

/** Whether a person plays the day's last machine until the day is over, giving up on it at no loss: all but one who plays for fun, who goes home at their budget wherever they are. */
export const playsLastOut = (stance: Stance): boolean => stance !== "enjoy"

/** Whether a person keeps savings, replaying them and exchanging them now and then: all but one who plays for fun, who exchanges every day's tokens that day. */
export const keepsSavings = (stance: Stance): boolean => stance !== "enjoy"

/** What a machine was found to be worth: an hour of it in yen at the parlor's exchange, and whether its game gives it away at once — a pachislot's setting level 1, by its zones. */
export interface Worth {
  readonly yenPerHour: number
  readonly givenAway: boolean
}

/** How a person goes on at a machine once they can tell its worth: the yen shot into it, won back or not, after which they leave, if any, and how likely they are to get up as a run ends. */
export interface Judgement {
  readonly leavingAfterYen: number | undefined
  readonly leavingAfterRun: number
}

/**
 * How a stance reads a machine: one worth under `seenThroughBelow` an hour
 * in yen, or one its game gives away at once, is left once ¥5,000 to
 * ¥10,000 has gone into it — a spin performance or a setting level shows
 * no sooner — and any other is played out, never got up from as a run
 * ends. None, for one who never judges.
 */
interface Eye {
  readonly seenThroughBelow: number
}

const SEEN_THROUGH_YEN = { low: 5000, high: 10000 } as const

/**
 * A professional sits at a machine won in the morning's draw out of the
 * ten or so looked into beforehand, and plays it out, getting up only from
 * one that shows itself poor, about once a week. A pachislot hour is read
 * lower than a pachinko one, since a setting level 5 or 6 bought with cash
 * where medals exchange under their rental is still the machine they came
 * for. A semi-professional reads an hour less keenly, by `SEMI_PRO_LENIENCE`
 * at either game, bearing a pachinko machine worth ¥600 to ¥1,200.
 */
const PRO_EYES: Readonly<Record<PlayGameKind, Eye>> = {
  pachinko: { seenThroughBelow: 1500 },
  pachislot: { seenThroughBelow: 0 },
}

const SEMI_PRO_LENIENCE = 900

const lenientOf = (eye: Eye): Eye => ({ seenThroughBelow: eye.seenThroughBelow - SEMI_PRO_LENIENCE })

const EYES: Readonly<Record<"pro" | "semi-pro", Readonly<Record<PlayGameKind, Eye>>>> = {
  pro: PRO_EYES,
  "semi-pro": { pachinko: lenientOf(PRO_EYES.pachinko), pachislot: lenientOf(PRO_EYES.pachislot) },
}

const eyeOf = (stance: Stance, gameKind: PlayGameKind): Eye | undefined => (stance === "pro" || stance === "semi-pro" ? EYES[stance][gameKind] : undefined)

/** How likely one who never judges a machine is to get up once a run ends. */
const SETTLED_LEAVING = 0.05

const SETTLED: Judgement = { leavingAfterYen: undefined, leavingAfterRun: SETTLED_LEAVING }

const PLAYED_OUT: Judgement = { leavingAfterYen: undefined, leavingAfterRun: 0 }

const judgedBy = (eye: Eye | undefined, worth: Worth, draws: Draws): Drawn<Judgement> => {
  if (eye === undefined) return [SETTLED, draws]
  if (!worth.givenAway && worth.yenPerHour >= eye.seenThroughBelow) return [PLAYED_OUT, draws]
  const [yen, next] = between(draws, SEEN_THROUGH_YEN.low, SEEN_THROUGH_YEN.high)
  return [{ leavingAfterYen: yen, leavingAfterRun: 0 }, next]
}

/** How a person of a stance goes on at a machine of this worth, at a game: on the day's last machine they never get up as a run ends, though a poor one is left all the same; nor does one who plays for fun, whose takings decide it. */
export const judgementOf = (stance: Stance, gameKind: PlayGameKind, worth: Worth, last: boolean, draws: Draws): Drawn<Judgement> => {
  const [judgement, next] = judgedBy(eyeOf(stance, gameKind), worth, draws)
  return [last || stance === "enjoy" ? { ...judgement, leavingAfterRun: 0 } : judgement, next]
}

const dayOfMonth = (date: IsoDate): number => Number(date.slice(8, 10))

const isWeekend = (date: IsoDate): boolean => ((weekday) => weekday === 0 || weekday === 6)(new Date(`${date}T00:00:00Z`).getUTCDay())

/** A day parlors make much of: one whose number has a 7 or an 8 in it (7, 8, 17, 18, 27, 28), alike at every parlor. */
const isSpecialDay = (date: IsoDate): boolean => /[78]/.test(String(dayOfMonth(date)))

/** How likely fodder is to play on a weekday and at a weekend, and how much likelier on a special day, in the days after payday (25th to 27th) and in those before it (18th to 24th); never more than certain. */
const FODDER_GOING = { weekday: 0.2, weekend: 0.7 } as const

const SPECIAL_PULL = 3

const PAYDAY_PULL = { after: 1.5, before: 0.5 } as const

const paydayPullOn = (date: IsoDate): number => ((day) => (day >= 25 && day <= 27 ? PAYDAY_PULL.after : day >= 18 && day <= 24 ? PAYDAY_PULL.before : 1))(dayOfMonth(date))

const fodderGoingOn = (date: IsoDate): number =>
  Math.min(1, (isWeekend(date) ? FODDER_GOING.weekend : FODDER_GOING.weekday) * (isSpecialDay(date) ? SPECIAL_PULL : 1) * paydayPullOn(date))

/** How likely one who plays for fun is to play on a weekday and at a weekend: one or two days a week, the weekend first. */
const ENJOY_GOING = { weekday: 0.12, weekend: 0.45 } as const

const enjoyGoingOn = (date: IsoDate): number => (isWeekend(date) ? ENJOY_GOING.weekend : ENJOY_GOING.weekday)

const daysByChanceOf = (from: IsoDate, through: IsoDate, draws: Draws, goingOn: (date: IsoDate) => number): Drawn<readonly IsoDate[]> =>
  daysFrom(from, through).reduce<Drawn<readonly IsoDate[]>>(
    ([played, run], date) => {
      const [goes, next] = chance(run, goingOn(date))
      return [goes ? [...played, date] : played, next]
    },
    [[], draws],
  )

/**
 * How many days in a row a professional rests between days out, one to
 * three as likely — about 252 days out a year — and how likely a day out is to find nothing worth playing and end
 * with none: a day that leaves nothing in the book.
 */
const PRO_RUNS: Runs = {
  ...WORKING_RUNS,
  rested: [
    { days: 1, weight: 1 },
    { days: 2, weight: 1 },
    { days: 3, weight: 1 },
  ],
}

const PRO_EMPTY_HANDED = 0.1

const proDaysOf = (from: IsoDate, through: IsoDate, draws: Draws): Drawn<readonly IsoDate[]> => {
  const [out, afterOut] = playDaysOf(from, through, draws, PRO_RUNS)
  return out.reduce<Drawn<readonly IsoDate[]>>(
    ([played, run], date) => {
      const [emptyHanded, next] = chance(run, PRO_EMPTY_HANDED)
      return [emptyHanded ? played : [...played, date], next]
    },
    [[], afterOut],
  )
}

/**
 * How many days in a row a semi-professional plays and rests, two or three
 * played and three or four rested, each as likely: about three days a
 * week, around the work they do besides.
 */
const SEMI_PRO_RUNS: Runs = {
  played: [
    { days: 2, weight: 1 },
    { days: 3, weight: 1 },
  ],
  rested: [
    { days: 3, weight: 1 },
    { days: 4, weight: 1 },
  ],
}

/** The days a person of a stance plays between two days: fodder by the weekday and the date, one who plays for fun by the weekday, a professional now and then coming home with nothing played, a semi-professional about three days a week, and a border player as one who plays like work. */
export const playDaysFor = (stance: Stance, from: IsoDate, through: IsoDate, draws: Draws): Drawn<readonly IsoDate[]> => {
  if (stance === "fodder") return daysByChanceOf(from, through, draws, fodderGoingOn)
  if (stance === "enjoy") return daysByChanceOf(from, through, draws, enjoyGoingOn)
  if (stance === "semi-pro") return playDaysOf(from, through, draws, SEMI_PRO_RUNS)
  return stance === "pro" ? proDaysOf(from, through, draws) : playDaysOf(from, through, draws)
}

/** When a day's play begins and ends, and the breaks it takes, if any. */
export interface Hours {
  readonly opening: Minutes
  readonly closing: Minutes
  readonly breaks: readonly Break[]
}

/** A weekday after work: two to five hours for fodder and two to four for one who plays for fun, a quarter at a time, begun at five or later and over by a quarter to eleven, when parlors close. */
const AFTER_WORK: Minutes = 17 * 60

const PARLOR_CLOSING: Minutes = 22 * 60 + 45

const QUARTER: Minutes = 15

const EVENING_QUARTERS = { low: 8, high: 20 } as const

const ENJOY_EVENING_QUARTERS = { low: 8, high: 16 } as const

const eveningOf = (draws: Draws, lengths: { readonly low: number; readonly high: number }): Drawn<Hours> => {
  const [quarters, afterLength] = wholeBetween(draws, lengths.low, lengths.high)
  const length = quarters * QUARTER
  const [late, afterStart] = wholeBetween(afterLength, 0, Math.floor((PARLOR_CLOSING - AFTER_WORK - length) / QUARTER))
  const opening = AFTER_WORK + late * QUARTER
  return [{ opening, closing: opening + length, breaks: [] }, afterStart]
}

const wholeDayOf = (draws: Draws): Drawn<Hours> => {
  const [closing, afterClosing] = closingOf(draws)
  const [breaks, afterBreaks] = breaksOf(afterClosing)
  return [{ opening: OPENING, closing, breaks }, afterBreaks]
}

/** A weekend afternoon for one who plays for fun: begun between noon and two and over between five and seven, a quarter at a time, lunch had before. */
const AFTERNOON_OPENING_QUARTERS = { from: 12 * 60, quarters: 8 } as const

const AFTERNOON_CLOSING_QUARTERS = { from: 17 * 60, quarters: 8 } as const

const afternoonOf = (draws: Draws): Drawn<Hours> => {
  const [opening, afterOpening] = wholeBetween(draws, 0, AFTERNOON_OPENING_QUARTERS.quarters)
  const [closing, afterClosing] = wholeBetween(afterOpening, 0, AFTERNOON_CLOSING_QUARTERS.quarters)
  return [{ opening: AFTERNOON_OPENING_QUARTERS.from + opening * QUARTER, closing: AFTERNOON_CLOSING_QUARTERS.from + closing * QUARTER, breaks: [] }, afterClosing]
}

/** A day's hours: from opening to the evening, but fodder's weekdays, played after work, and one who plays for fun's, after work or a weekend afternoon. */
export const hoursFor = (stance: Stance, date: IsoDate, draws: Draws): Drawn<Hours> => {
  if (stance === "enjoy") return isWeekend(date) ? afternoonOf(draws) : eveningOf(draws, ENJOY_EVENING_QUARTERS)
  return stance === "fodder" && !isWeekend(date) ? eveningOf(draws, EVENING_QUARTERS) : wholeDayOf(draws)
}

/**
 * How much a person loses at a machine with no win before giving it up, in
 * yen: a professional goes on at a machine worth it up to ¥80,000 and no
 * further; a semi-professional
 * gives up somewhere between ¥40,000 and ¥80,000, a border player between
 * ¥15,000 and ¥40,000, one who plays for fun between ¥10,000 and ¥30,000,
 * and goes home; fodder chases further, and further still at weekends, on
 * special days and now and then besides.
 */
const PRO_GIVING_UP_YEN = 80000

const SEMI_PRO_GIVING_UP_YEN = { low: 40000, high: 80000 } as const

const GIVING_UP_YEN = { low: 15000, high: 40000 } as const

const ENJOY_GIVING_UP_YEN = { low: 10000, high: 30000 } as const

const FODDER_GIVING_UP_YEN = { low: 30000, high: 60000 } as const

const FODDER_CHASING_YEN = { low: 30000, high: 150000 } as const

const FODDER_CHASING = 0.1

/** How much a person of a stance loses at a machine with no win before giving it up on a day, in yen. */
export const givingUpYenFor = (stance: Stance, date: IsoDate, draws: Draws): Drawn<number> => {
  if (stance === "pro") return [PRO_GIVING_UP_YEN, draws]
  if (stance === "semi-pro") return between(draws, SEMI_PRO_GIVING_UP_YEN.low, SEMI_PRO_GIVING_UP_YEN.high)
  if (stance === "border") return between(draws, GIVING_UP_YEN.low, GIVING_UP_YEN.high)
  if (stance === "enjoy") return between(draws, ENJOY_GIVING_UP_YEN.low, ENJOY_GIVING_UP_YEN.high)
  const [chases, next] = chance(draws, FODDER_CHASING)
  const yen = chases || isWeekend(date) || isSpecialDay(date) ? FODDER_CHASING_YEN : FODDER_GIVING_UP_YEN
  return between(next, yen.low, yen.high)
}
