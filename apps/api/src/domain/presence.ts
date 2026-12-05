import { PRESENCE_BUCKETS } from "@p-lens/contracts"

const HOUR_MILLIS = 60 * 60 * 1000

const DAY_MILLIS = 24 * HOUR_MILLIS

/** Japan's offset from UTC, less the hour the app's business day turns over at by default (05:00): a day counted runs from 05:00 to 05:00 in Japan. */
const BUSINESS_DAY_OFFSET_HOURS = 9 - 5

/** The business day a moment falls in, as YYYY-MM-DD. */
export const presenceDayOf = (now: string): string => new Date(new Date(now).getTime() + BUSINESS_DAY_OFFSET_HOURS * HOUR_MILLIS).toISOString().slice(0, 10)

/** The day `days` before a YYYY-MM-DD day. */
export const daysBefore = (day: string, days: number): string => new Date(new Date(`${day}T00:00:00Z`).getTime() - days * DAY_MILLIS).toISOString().slice(0, 10)

/** How many registers hold each rank; a bucket nothing was sent to holds none. */
export type RankCounts = ReadonlyMap<number, number>

const ALPHA = 0.7213 / (1 + 1.079 / PRESENCE_BUCKETS)

/**
 * How many devices a sketch saw, by HyperLogLog's estimate, and by linear
 * counting over the empty buckets while it is small. The hash is 64 bits,
 * so no correction is needed at the top.
 */
export const devicesOf = (ranks: RankCounts): number => {
  const filled = [...ranks.values()].reduce((sum, count) => sum + count, 0)
  const empty = PRESENCE_BUCKETS - filled
  const harmonic = [...ranks.entries()].reduce((sum, [rank, count]) => sum + count * 2 ** -rank, empty)
  const raw = (ALPHA * PRESENCE_BUCKETS * PRESENCE_BUCKETS) / harmonic
  return Math.round(raw <= 2.5 * PRESENCE_BUCKETS && empty > 0 ? PRESENCE_BUCKETS * Math.log(PRESENCE_BUCKETS / empty) : raw)
}
