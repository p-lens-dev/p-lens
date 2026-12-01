import { ACTIVITY_LOG, activityOfText, type ActivityId, type ActivityLine } from "../core/activity/activity"
import { recordedRateChangeOf, writtenAgainSince, type RecordedRateChange } from "../core/activity/recorded-rate-change"
import { undoneIn } from "../core/activity/undone"
import type { BookId } from "../core/book/book"
import { previousDay, type IsoDate } from "../core/calendar/calendar"
import { tokenCommodity } from "../core/commodity/commodity"
import { BOOK_FILES } from "../core/journal/layout"
import { pricePointsOf } from "../core/report/holdings"
import { Err, Ok, andThen } from "../core/result/result"
import { withoutRateLine, type RateChange } from "../core/savings/rate-change"
import { firstRateDay } from "../core/valuation/valuation"
import type { CommitId } from "../history/port/history-port"
import type { JournalAccess } from "../hledger/client/client"
import { newestEntryRequest, pricesRequest } from "../hledger/query/requests"
import { combine, commodityTerm, rangeTerm } from "../hledger/query/terms"
import type { BookSession } from "./book-session"
import type { Outcome } from "./errors"
import { fromHledger } from "./lift"

/** The rate change a line of a book's activity made, read back from it; refused where there is no such line, it cannot be read back, or it was undone already. */
const recordedIn = (lines: readonly ActivityLine[], line: ActivityId): Outcome<RecordedRateChange> => {
  const found = lines.find((each) => each.id === line)
  const recorded = found === undefined ? undefined : recordedRateChangeOf(found)
  if (recorded === undefined) return Err({ type: "undoing", problem: { type: "entry-unreadable" } })
  return undoneIn(lines).has(line) ? Err({ type: "undoing", problem: { type: "already-undone" } }) : Ok(recorded)
}

/** The days a rate would leave with none, from its own to the day before the pool's first rate of those left; none where those left begin no later. */
const daysLeftBare = (from: IsoDate, first: IsoDate | undefined): string | undefined => {
  if (first === undefined) return rangeTerm(from, undefined)
  return first <= from ? undefined : rangeTerm(from, previousDay(first))
}

/**
 * That the journal, as it would be without a rate, has no entry in the
 * pool's tokens on a day left with no rate at all: hledger could not say
 * what those came to in yen.
 */
const rateStillKnown =
  (change: RateChange) =>
  async (journal: JournalAccess): Promise<Outcome<void>> => {
    const commodity = tokenCommodity(change.pool.kind, change.parlorName, change.pool.tier)
    const prices = fromHledger(await journal.ask(pricesRequest("")))
    if (!prices.ok) return prices
    const bare = daysLeftBare(change.date, firstRateDay(pricePointsOf(prices.value), commodity))
    if (bare === undefined) return Ok(undefined)
    const entries = fromHledger(await journal.ask(newestEntryRequest(combine(commodityTerm(commodity), bare))))
    return andThen(entries, (page): Outcome<void> => (page.total > 0 ? Err({ type: "undoing", problem: { type: "rate-needed" } }) : Ok(undefined)))
  }

/**
 * Undo a change of a pool's exchange rate, as one commit: its price line
 * taken out of the book, so that the rate in force before it is again, for
 * every figure hledger values at the day's rate. An entry that wrote the
 * rate in itself keeps it: a prize exchange went at the rate it went at.
 * Only while the line of activity that recorded it still holds what it put
 * in, and once, and not where an entry would be left on a day with no rate.
 */
export const undoRateChange = (session: BookSession, bookId: BookId, line: ActivityId): Promise<Outcome<CommitId>> =>
  session.write(bookId, async (_journal, { files }) => {
    const lines = activityOfText(files[ACTIVITY_LOG] ?? "")
    return andThen(recordedIn(lines, line), ({ change, priceLine }) => {
      const text = withoutRateLine(files[BOOK_FILES.prices] ?? "", priceLine, writtenAgainSince(lines, line, priceLine))
      return text === undefined
        ? Err({ type: "undoing", problem: { type: "entry-changed" } })
        : Ok({
            files: { ...files, [BOOK_FILES.prices]: text },
            intent: { type: "rate-change-undone" as const, line, parlor: change.parlorName, tier: change.pool.tier, date: change.date, rate: change.rate },
            accept: rateStillKnown(change),
          })
    })
  })
