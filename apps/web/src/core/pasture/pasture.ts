import type { StampedOn } from "../walk-away/walk-away"
import { daysAfter, monthOf, type IsoDate, type IsoMonth } from "../calendar/calendar"

/**
 * What grew on a day of a book's pasture: played, nothing (no play), a walk-away
 * where there was no play, a walk-away after a play, bare ground — a day
 * before the book began with no play on it, of which nothing is known — or
 * still growing: today, not played and not walked away on, before the time
 * a day not played grows at. No growth is worth more than another: the
 * pasture is no score.
 */
export type Growth = "played" | "unplayed" | "walked-away" | "played-and-walked-away" | "bare" | "growing"

/** The growths a legend says, in its order. */
export const GROWTHS: readonly Growth[] = ["unplayed", "walked-away", "played-and-walked-away", "played", "bare", "growing"]

/** A time of day by the clock. */
export interface ClockTime {
  readonly hour: number
  readonly minute: number
}

/**
 * The time of the evening a business day not played grows in, by the
 * clock: until it grows the person may still go, so the day is still
 * growing and counted as nothing. Each day grows at its own minute of it,
 * the same however often the pasture is opened, so that it is not always
 * the same minute: most days about the likeliest, fewer the later, and
 * hardly any at the last.
 */
export const UNPLAYED_GROWS_BETWEEN: { readonly from: ClockTime; readonly likeliest: ClockTime; readonly through: ClockTime } = {
  from: { hour: 21, minute: 15 },
  likeliest: { hour: 21, minute: 20 },
  through: { hour: 21, minute: 55 },
}

/** One day of the pasture and what grew on it. */
export interface Tuft {
  readonly day: IsoDate
  readonly growth: Growth
}

/** A week's place for a day: a tuft, or nothing for a day outside the days shown or yet to come. */
export type Spot = Tuft | undefined

/** The days a pasture shows, the first and the last alike. */
export interface PastureSpan {
  readonly from: IsoDate
  readonly through: IsoDate
}

/**
 * What a pasture grows from: when it began — the book's own beginning, or
 * a day the person chose, which may be yet to come — which days were
 * played, which were walked away on, which day it is, and whether it is
 * past the time a day not played grows at.
 */
export interface Ground {
  readonly began: IsoDate
  readonly beganChosen: boolean
  readonly played: ReadonlySet<IsoDate>
  readonly walkedAway: ReadonlySet<IsoDate>
  readonly today: IsoDate
  readonly todayGrown: boolean
}

const minuteOfDay = (time: ClockTime): number => time.hour * 60 + time.minute

/** Spreads a number's bits over all of it, so that days next to each other land far apart: MurmurHash3's finalizer. */
const mixed = (hash: number): number => {
  const first = Math.imul(hash ^ (hash >>> 16), 0x85ebca6b)
  const second = Math.imul(first ^ (first >>> 13), 0xc2b2ae35)
  return (second ^ (second >>> 16)) >>> 0
}

/** A day's own number, the same for the same day: FNV-1a over its date, mixed. */
const dayHash = (day: IsoDate): number => mixed([...day].reduce((hash, character) => Math.imul(hash ^ character.charCodeAt(0), 16777619) >>> 0, 2166136261))

/** Where a share of the way through falls on a triangle rising from nothing to its peak and falling back to nothing at its end: the inverse of its distribution. */
const triangular = (share: number, peak: number, end: number): number => (share < peak / end ? Math.sqrt(share * end * peak) : end - Math.sqrt((1 - share) * end * (end - peak)))

/** The time a business day not played grows at: a minute of the time it grows in, its own and the same each time it is asked, drawn on a triangle peaking at the likeliest minute. */
export const unplayedGrowsAt = (day: IsoDate): ClockTime => {
  const [from, likeliest, through] = [UNPLAYED_GROWS_BETWEEN.from, UNPLAYED_GROWS_BETWEEN.likeliest, UNPLAYED_GROWS_BETWEEN.through].map(minuteOfDay) as [number, number, number]
  const minute = from + Math.min(through - from, Math.floor(triangular(dayHash(day) / 2 ** 32, likeliest - from, through - from)))
  return { hour: Math.floor(minute / 60), minute: minute % 60 }
}

const clockText = (time: ClockTime): string => `${String(time.hour).padStart(2, "0")}:${String(time.minute).padStart(2, "0")}`

/** The moment a business day not played grows, on its own date by the local clock. */
export const unplayedGrowthMoment = (today: IsoDate): Date => new Date(`${today}T${clockText(unplayedGrowsAt(today))}:00`)

/** Whether a business day not played has grown by a moment: from the time it grows at on its own date, through the hours after midnight that are still that business day. */
export const unplayedGrownBy = (today: IsoDate, moment: Date): boolean => moment.getTime() >= unplayedGrowthMoment(today).getTime()

/** A month and the week it is named over: the first week holding its first day. */
export interface MonthMark {
  readonly month: IsoMonth
  readonly week: number
}

/** A pasture laid out as weeks of seven spots each, the months named over them, and how many days grew each growth. */
export interface Pasture {
  readonly weeks: readonly (readonly Spot[])[]
  readonly months: readonly MonthMark[]
  readonly counts: Readonly<Record<Growth, number>>
}

const DAYS_A_WEEK = 7

/** How many weeks a year's pasture runs to, as a week-by-week year is drawn: a year back from this week. */
const WEEKS_A_YEAR = 53

/** How many days after Sunday a week begins on. */
export type FirstWeekday = 0 | 1

const weekdayOf = (day: IsoDate): number => new Date(`${day}T00:00:00Z`).getUTCDay()

/** The first day of the week a day falls in. */
const weekBeginning = (day: IsoDate, first: FirstWeekday): IsoDate => daysAfter(day, -((weekdayOf(day) - first + DAYS_A_WEEK) % DAYS_A_WEEK))

/** The days of a year back from today, as weeks run: from the start of the week a year of weeks ago through today. */
export const lastYearSpan = (today: IsoDate, first: FirstWeekday): PastureSpan => ({ from: daysAfter(weekBeginning(today, first), -(WEEKS_A_YEAR - 1) * DAYS_A_WEEK), through: today })

/** Every day of a book's pasture so far: from the day it began through today, or today alone where it begins later. */
export const everSpan = (ground: Pick<Ground, "began" | "today">): PastureSpan => ({ from: ground.began < ground.today ? ground.began : ground.today, through: ground.today })

/** The days of one calendar year. */
export const yearSpan = (year: number): PastureSpan => ({ from: `${String(year).padStart(4, "0")}-01-01` as IsoDate, through: `${String(year).padStart(4, "0")}-12-31` as IsoDate })

/** The years a book's pasture has, oldest first: from the year it began, or of its first play where that is earlier, to this year. */
export const pastureYears = (ground: Pick<Ground, "began" | "played" | "today">): readonly number[] => {
  const earliest = [ground.began, ...ground.played].reduce((sofar, day) => (day < sofar ? day : sofar), ground.today)
  const [first, last] = [Number(earliest.slice(0, 4)), Number(ground.today.slice(0, 4))]
  return Array.from({ length: last - first + 1 }, (_, index) => first + index)
}

/** Whether a day is one a walk-away can be said of: from the day the pasture began. Before it, only plays are shown, as they happened. */
export const growsOn = (day: IsoDate, ground: Pick<Ground, "began">): boolean => day >= ground.began

/** What grew on a day: before the pasture began, a play or bare ground, whatever walk-away was said of it, which stays in the book and shows again once the pasture begins earlier. */
export const growthOn = (day: IsoDate, ground: Ground): Growth => {
  const walked = ground.walkedAway.has(day) && growsOn(day, ground)
  if (ground.played.has(day)) return walked ? "played-and-walked-away" : "played"
  if (!growsOn(day, ground)) return "bare"
  if (walked) return "walked-away"
  return day === ground.today && !ground.todayGrown ? "growing" : "unplayed"
}

/** Whether a day can be stamped walked away on, or have its stamp taken back: once the pasture has begun on it, and not while it is still growing, since a day not yet over may still be played and would be stamped as what it is not. */
export const stampable = (day: IsoDate, ground: Ground): boolean => growsOn(day, ground) && growthOn(day, ground) !== "growing"

/** What a press on a day does: takes its stamp back where it has one, or stamps it as what it is, played or not. */
export const pressOn = (day: IsoDate, ground: Ground): StampedOn | undefined => (ground.walkedAway.has(day) ? undefined : ground.played.has(day) ? "played" : "unplayed")

/** How many days are left until a pasture begins, where the person chose a day yet to come; none once it has begun. */
export const daysUntilBegun = (ground: Pick<Ground, "began" | "today">): number => (ground.began > ground.today ? Math.round((Date.parse(ground.began) - Date.parse(ground.today)) / 86_400_000) : 0)

const spotOn = (day: IsoDate, span: PastureSpan, ground: Ground): Spot => (day < span.from || day > span.through || day > ground.today ? undefined : { day, growth: growthOn(day, ground) })

const monthMarksOf = (weeks: readonly (readonly Spot[])[]): readonly MonthMark[] =>
  weeks.flatMap((week, index) => week.flatMap((spot) => (spot !== undefined && spot.day.endsWith("-01") ? [{ month: monthOf(spot.day), week: index }] : [])))

const NO_COUNTS: Readonly<Record<Growth, number>> = { played: 0, unplayed: 0, "walked-away": 0, "played-and-walked-away": 0, bare: 0, growing: 0 }

const countsOf = (weeks: readonly (readonly Spot[])[]): Readonly<Record<Growth, number>> =>
  weeks.flat().reduce((counts, spot) => (spot === undefined ? counts : { ...counts, [spot.growth]: counts[spot.growth] + 1 }), NO_COUNTS)

/**
 * A book's pasture over some days: each day a spot in the week it falls in,
 * the weeks beginning on the day given, a day outside the days shown or
 * yet to come left empty; the months named over the week their first day
 * is in, and the days of each growth counted.
 */
export const pastureOf = (span: PastureSpan, ground: Ground, first: FirstWeekday): Pasture => {
  const start = weekBeginning(span.from, first)
  const length = Math.floor((Date.parse(span.through) - Date.parse(start)) / 86_400_000 / DAYS_A_WEEK) + 1
  const weeks = Array.from({ length }, (_, week) => Array.from({ length: DAYS_A_WEEK }, (_, weekday) => spotOn(daysAfter(start, week * DAYS_A_WEEK + weekday), span, ground)))
  return { weeks, months: monthMarksOf(weeks), counts: countsOf(weeks) }
}

/** How many days of a pasture grew anything other than a play, bare ground or a day still growing: what the pasture has grown. */
export const grownOf = (counts: Readonly<Record<Growth, number>>): number => counts.unplayed + counts["walked-away"] + counts["played-and-walked-away"]

/** How many days are said beside a growth: its own, but for days not played, which a day walked away on is one of too, so that saying so of a day never lessens them. */
export const daysSaidOf = (growth: Growth, counts: Readonly<Record<Growth, number>>): number => (growth === "unplayed" ? counts.unplayed + counts["walked-away"] : counts[growth])
