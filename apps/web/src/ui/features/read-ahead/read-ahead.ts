import { loadDaysAndWhole, loadSenderNames } from "../../../application/breakdown"
import { loadHoldings, loadLastMoved } from "../../../application/holdings"
import { loadOtherGains } from "../../../application/other-gains"
import { loadOverall } from "../../../application/overall"
import { loadRecordingContext } from "../../../application/record-tally"
import type { Services } from "../../../application/services"
import { loadTallies } from "../../../application/tallies"
import { keepsTheoreticalValues } from "../../../application/theoretical"
import type { BookId } from "../../../core/book/book"
import { monthOf } from "../../../core/calendar/calendar"
import { valuedThroughTerm } from "../../../hledger/query/terms"
import { entranceOf } from "../../navigation/entrance"
import { openingQueryOn } from "../period/periods"
import { monthQuery } from "../result-calendar/month"

/** What reading ahead needs of the app. */
type ReadingAhead = Pick<Services, "session" | "member" | "businessDay">

/** One thing a screen asks, asked for its answer to be kept. */
type Ask = () => Promise<unknown>

/** What a book's screen asks as it is opened with nothing chosen on it: the same use cases with the same queries as its view, so that the view's own asking finds the answers kept. */
type AsksOf = (app: ReadingAhead, bookId: BookId) => readonly Ask[]

/** カレンダー, on this month. */
const calendarAsks: AsksOf = ({ session, businessDay }, bookId) => [
  () => loadDaysAndWhole(session, bookId, monthQuery(monthOf(businessDay())), { chosen: undefined, offered: [] }),
  () => loadSenderNames(session, bookId),
  () => keepsTheoreticalValues(session, bookId),
]

/** 貯玉・貯メダル, as of today. */
const holdingsAsks: AsksOf = ({ session, member, businessDay }, bookId) => [
  () => loadHoldings(session, bookId, valuedThroughTerm("", businessDay())),
  () => loadRecordingContext(session, bookId, member),
  () => loadLastMoved(session, bookId, ""),
]

/** 集計, on this year's 総合. */
const breakdownAsks: AsksOf = ({ session, businessDay }, bookId) => [
  () => loadOverall(session, bookId, openingQueryOn(businessDay())),
  () => loadOtherGains(session, bookId, openingQueryOn(businessDay())),
  () => keepsTheoreticalValues(session, bookId),
]

/** 最近の収支, its first page. */
const talliesAsks: AsksOf = ({ session }, bookId) => [() => loadTallies(session, bookId, "", 0)]

/** The screens read ahead, in the order they are: first those glanced at standing in a parlor, soon after the app is opened, then those looked at when there is time to. */
const READ_AHEAD: readonly AsksOf[] = [calendarAsks, holdingsAsks, breakdownAsks, talliesAsks]

/** Things asked one after another, each once the one before has its answer. */
const oneAfterAnother = (asks: readonly Ask[]): Promise<void> => asks.reduce<Promise<void>>((before, ask) => before.then(async () => void (await ask())), Promise.resolve())

/**
 * The screens of the book the app is entered at asked of hledger ahead,
 * for its worker to have the book parsed and the answers kept by the time
 * one is opened. One thing is asked at a time, so that a screen opened
 * meanwhile waits for the one under way and never for the rest. More
 * hledgers would each parse the book again: four at once were no faster
 * than one, and two hardly, for twice the memory.
 */
export const readAhead = async (app: ReadingAhead): Promise<void> => {
  const books = await app.session.books()
  const entrance = entranceOf(books.ok ? books.value : [], app.member)
  if (entrance.kind !== "book") return
  await oneAfterAnother(READ_AHEAD.flatMap((asksOf) => asksOf(app, entrance.bookId)))
}
