import { memberCan, type BookId, type MemberId } from "../core/book/book"
import type { KeptInferenceTerms } from "../core/book/settings"
import { withEntryFiled } from "../core/journal/filing"
import { appendEntry, BOOK_FILES, type BookFiles } from "../core/journal/layout"
import { NOTHING_BY_HAND, renderEntryKeeping, type ByHand, type Entry } from "../core/journal/entry"
import { keptIn } from "../core/parlor/kept"
import { parlorDeclaration } from "../core/parlor/opening"
import { parlorsFromDeclarations, sameIdentity, type Parlor } from "../core/parlor/parlor"
import { composeTokenTallyEntry, composeYenTallyEntry, rateToWriteWith } from "../core/tally/compose"
import type { ParlorList } from "../core/parlor/shared"
import type { TallyError, TallyHead, TokenTally, YenTally } from "../core/tally/tally"
import { playLogPath } from "../core/play-log/checkpoint"
import { pricePointsOf } from "../core/report/holdings"
import type { RecordedTally } from "../core/report/recorded-tally"
import { Err, Ok, andThen, mapOk, type Result } from "../core/result/result"
import { savingsRateOf } from "../core/tally/savings"
import { openPool } from "./parlors"
import { withHandedDeclaredFor } from "../core/tally/handed"
import { withOffBookDeclaredFor } from "../core/savings/off-book"
import { withPrizesDeclaredFor } from "../core/savings/prize-exchange"
import { withPlayTimeDeclaredFor } from "../core/tally/play-time"
import { withInferredDeclaredFor } from "../core/theoretical/theoretical"
import { renderPricePoint, type PricePoint } from "../core/valuation/valuation"
import { accountsRequest, pricesRequest, savingsQuantityRequest } from "../hledger/query/requests"
import { accountTerm, combine, parlorKindSavingsTerm, rangeTerm, talliesAmongTerm, talliesTerm } from "../hledger/query/terms"
import type { IsoDate } from "../core/calendar/calendar"
import type { TokenKind } from "../core/commodity/commodity"
import { sum, type Decimal } from "../core/decimal/decimal"
import { offBookSavingsAccount } from "../core/journal/accounts"
import { tokenKindOf, type PlayId } from "../core/play/play"
import { decimalOfQuantity } from "../core/report/figures"
import type { JournalAccess } from "../hledger/client/client"
import type { CommitId } from "../history/port/history-port"
import type { StoredBook } from "../storage/port/book-storage"
import type { BookSession, ProposedChange } from "./book-session"
import type { Outcome } from "./errors"
import { keptInferenceTermsOf } from "./inference-terms"
import { fromHledger, fromTally } from "./lift"
import { askUserTags } from "./user-tags"

/** What recording a tally needs to know about the book before anything is typed. */
export interface RecordingContext {
  readonly parlors: readonly Parlor[]
  readonly prices: readonly PricePoint[]
  readonly canWrite: boolean
  /** The terms the book keeps for a tally typed in by hand of each game, which its form opens on. */
  readonly inferenceTerms: KeptInferenceTerms
  /** The words the book's tallies are tagged with, those used most first, offered to tag a tally with. */
  readonly userTags: readonly string[]
}

export const loadRecordingContext = (session: BookSession, bookId: BookId, member: MemberId): Promise<Outcome<RecordingContext>> =>
  session.read(bookId, async (journal, stored) => {
    const [accounts, prices, userTags] = await Promise.all([journal.ask(accountsRequest), journal.ask(pricesRequest("")), askUserTags(journal)])
    return andThen(fromHledger(accounts), (declared) =>
      andThen(fromHledger(prices), (directives) =>
        mapOk(userTags, (tags) => ({
          parlors: parlorsFromDeclarations(declared),
          prices: pricePointsOf(directives),
          canWrite: memberCan(stored.book, member, "write"),
          inferenceTerms: keptInferenceTermsOf(stored.files),
          userTags: tags,
        })),
      ),
    )
  })

/** What the form a tally is typed in on opens with: whether the member may write in the book, and the terms it keeps. */
export type TallyOpening = Pick<RecordingContext, "canWrite" | "inferenceTerms">

/** What the form a tally is typed in on opens with, read from the book as it is stored: hledger, which may still have the book to parse or other questions before this one, is not waited for. */
export const loadTallyOpening = async (session: Pick<BookSession, "stored">, bookId: BookId, member: MemberId): Promise<Outcome<TallyOpening>> =>
  mapOk(await session.stored(bookId), (stored) => ({ canWrite: memberCan(stored.book, member, "write"), inferenceTerms: keptInferenceTermsOf(stored.files) }))

/** What a book offers a tally being typed in: the parlors it keeps, and the words its tallies are tagged with. */
export type TallyOffers = Pick<RecordingContext, "parlors" | "userTags">

/** What a book offers a tally being typed in, asked of hledger: it comes to a form already open. */
export const loadTallyOffers = (session: Pick<BookSession, "read">, bookId: BookId): Promise<Outcome<TallyOffers>> =>
  session.read(bookId, async (journal) => {
    const [accounts, userTags] = await Promise.all([journal.ask(accountsRequest), askUserTags(journal)])
    return andThen(fromHledger(accounts), (declared) => mapOk(userTags, (tags) => ({ parlors: parlorsFromDeclarations(declared), userTags: tags })))
  })

/** A tally's entry as composed from the book's prices at the moment of writing, and the rate to be written with it where the book has none for its day. */
export interface ComposedTally {
  readonly entry: Entry
  readonly price: PricePoint | undefined
}

export type Composer = (prices: readonly PricePoint[]) => Result<ComposedTally, TallyError>

/**
 * A tally in tokens composed on the book's rates: where the book has no rate
 * for the tally's day — a tally dated before its pool was opened — the pool's
 * first rate is taken for that day and written beside the entry, rather
 * than the tally refused for want of a rate the book can give itself.
 */
export const composedOnBookRates =
  (tally: TokenTally): Composer =>
  (prices) => {
    const price = rateToWriteWith(tally, prices)
    return mapOk(composeTokenTallyEntry(tally, price === undefined ? prices : [...prices, price]), (entry) => ({ entry, price }))
  }

/** A tally kept in yen alone composed: it has no tokens, so no rate is written with it. */
export const composedInYen =
  (tally: YenTally): Composer =>
  () =>
    mapOk(composeYenTallyEntry(tally), (entry) => ({ entry, price: undefined }))

/** A recorded tally composed as its kind is. */
export const composedAsRecorded = (recorded: RecordedTally): Composer => (recorded.type === "token" ? composedOnBookRates(recorded.tally) : composedInYen(recorded.tally))

/** The book's files with the accounts an entry posts to declared, where the book lacks them: a gain in yen is written to the prize accounts, a theoretical value nobody measured to an account of its own, savings the book does not keep and tokens handed between players to theirs, and a play's time to its account in seconds, and a book made before any was has none. */
export const withAccountsFor = (files: ProposedChange["files"], entry: Entry): ProposedChange["files"] => {
  const accounts = files[BOOK_FILES.accounts] ?? ""
  const declared = withPlayTimeDeclaredFor(withHandedDeclaredFor(withOffBookDeclaredFor(withInferredDeclaredFor(withPrizesDeclaredFor(accounts, entry), entry), entry), entry), entry)
  return declared === accounts ? files : { ...files, [BOOK_FILES.accounts]: declared }
}

/** The book's files with a rate added to its prices, where there is one to add. */
export const withPrice = (files: ProposedChange["files"], price: PricePoint | undefined): ProposedChange["files"] =>
  price === undefined ? files : { ...files, [BOOK_FILES.prices]: appendEntry(files[BOOK_FILES.prices] ?? "", renderPricePoint(price)) }

/**
 * The book's files with the parlor a tally was at declared, where the book
 * keeps none of it: a tally in yen that moved no savings opens no pool
 * there, and without the declaration the book would not know the parlor its
 * entry names (`parlorDeclaration`).
 */
export const withParlorDeclaredFor = (files: ProposedChange["files"], kept: readonly Parlor[], head: Pick<TallyHead, "gameKind">, parlor: Parlor | undefined): ProposedChange["files"] =>
  parlor === undefined || kept.some((each) => sameIdentity(each.identity, parlor.identity))
    ? files
    : { ...files, [BOOK_FILES.accounts]: appendEntry(files[BOOK_FILES.accounts] ?? "", parlorDeclaration(parlor, tokenKindOf(head.gameKind))) }

/** A tally as it is about to be written: its head, the parlor it was at, how its entry is composed, and its play's log where it has one. */
interface Writing {
  readonly head: TallyHead
  readonly parlor: Parlor | undefined
  readonly compose: Composer
  readonly log: string | undefined
  /** What a hand had written on its entry, where it had one before. */
  readonly byHand: ByHand
}

/** What writing a tally does to a book, as the book stands at the moment of writing; the tally is asked for once the parlors the book keeps are known. */
const changeWriting = async (journal: JournalAccess, stored: StoredBook, writingAmong: (kept: readonly Parlor[]) => Writing): Promise<Outcome<ProposedChange>> => {
  const [accounts, prices] = await Promise.all([journal.ask(accountsRequest), journal.ask(pricesRequest(""))])
  return andThen(fromHledger(accounts), (declared) =>
    andThen(fromHledger(prices), (directives) => {
      const kept = parlorsFromDeclarations(declared)
      const { head, parlor, compose, log, byHand } = writingAmong(kept)
      return mapOk(fromTally(compose(pricePointsOf(directives))), ({ entry, price }): ProposedChange => ({
        files: {
          ...withEntryFiled(withPrice(withAccountsFor(withParlorDeclaredFor(stored.files, kept, head, parlor), entry), price), entry.date, renderEntryKeeping(entry, byHand)),
          ...(log === undefined ? {} : { [playLogPath(head.gameKind, head.id)]: log }),
        },
        intent: { type: "play-recorded", playId: head.id, description: entry.description, theoreticalValue: head.theoreticalValue },
      }))
    }),
  )
}

const writeTally = (session: BookSession, bookId: BookId, head: TallyHead, parlor: Parlor | undefined, compose: Composer, log: string | undefined, byHand: ByHand): Promise<Outcome<CommitId>> =>
  session.write(bookId, (journal, stored) => changeWriting(journal, stored, () => ({ head, parlor, compose, log, byHand })))

/**
 * Write one tally in tokens into the book as one entry and one commit, with its play's log
 * beside it when there is one. The rate a rental is split at is read from the
 * book as it is at the moment of writing, not from whatever a form was showing;
 * a day the book has no rate for is given the pool's first, in the same commit.
 */
export const recordTokenTally = (session: BookSession, bookId: BookId, tally: TokenTally, log?: string): Promise<Outcome<CommitId>> =>
  writeTally(session, bookId, tally, tally.parlor, composedOnBookRates(tally), log, NOTHING_BY_HAND)

/**
 * A tally in yen made ready to be written: where it moves a parlor's
 * savings, their pool is opened there first on the terms the tally weighed
 * them by, with the rate of its day, as a play recorded at a parlor opens
 * its own; and the tally comes back at the parlor as the book keeps it.
 */
export const withSavingsPoolOpened = async (session: BookSession, bookId: BookId, tally: YenTally): Promise<Outcome<YenTally>> => {
  const savings = tally.savings
  if (savings?.pool === undefined || tally.parlor === undefined) return Ok(tally)
  const opened = await openPool(session, bookId, { identity: tally.parlor.identity, parlorName: tally.parlor.name, pool: savings.pool, rate: savingsRateOf(savings), date: tally.date })
  return mapOk(opened, (parlor) => ({ ...tally, parlor }))
}

/** Write one tally kept in yen into the book, as one entry and one commit, with its play's log when there is one; the savings it moves at a parlor are opened there first (`withSavingsPoolOpened`). */
export const recordYenTally = async (session: BookSession, bookId: BookId, tally: YenTally, log?: string): Promise<Outcome<CommitId>> => {
  const ready = await withSavingsPoolOpened(session, bookId, tally)
  return ready.ok ? writeTally(session, bookId, ready.value, ready.value.parlor, composedInYen(ready.value), log, NOTHING_BY_HAND) : ready
}

/** Write a tally another book had into this one, as `recordTokenTally` and `recordYenTally` write one, with what a hand had written on its entry there. */
export const recordMovedTally = async (session: BookSession, bookId: BookId, moved: RecordedTally, log: string | undefined, byHand: ByHand): Promise<Outcome<CommitId>> => {
  const ready = moved.type === "yen" ? mapOk(await withSavingsPoolOpened(session, bookId, moved.tally), (tally): RecordedTally => ({ type: "yen", tally })) : Ok(moved)
  return ready.ok ? writeTally(session, bookId, ready.value.tally, ready.value.tally.parlor, composedAsRecorded(ready.value), log, byHand) : ready
}

/** Whether a book has a tally, or ever had it, or had a correction made: its activity names every tally recorded in it for good, one since taken out included, and every correction a program posted. */
export const hasEverHad = (files: BookFiles, id: string): boolean => Object.values(files).some((text) => text.includes(id))

/** Which of some tallies, and corrections to them, a book has or has ever had, by their ids. */
export const everHad = async (session: Pick<BookSession, "stored">, bookId: BookId, ids: readonly string[]): Promise<Outcome<ReadonlySet<string>>> =>
  mapOk(await session.stored(bookId), (stored) => new Set(ids.filter((id) => hasEverHad(stored.files, id))))

/**
 * Write a tally a program posted, as one typed in by hand is written, unless
 * the book has it or has ever had it: looked for as the book stands at the
 * moment of writing, so that no tally is written twice. It is at the parlor
 * as the book keeps it, under whatever name that is (`keptIn`).
 */
export const recordPostedTally = async (session: BookSession, bookId: BookId, posted: YenTally, list: Pick<ParlorList, "parlors" | "merged">): Promise<Outcome<CommitId>> => {
  const ready = await withPostedPoolOpened(session, bookId, posted, list)
  if (!ready.ok) return ready
  const tally = ready.value
  return session.write(bookId, async (journal, stored) =>
    hasEverHad(stored.files, tally.id)
      ? Err({ type: "tally-in-book" })
      : changeWriting(journal, stored, (kept) => {
          const parlor = tally.parlor === undefined ? undefined : keptIn(kept, list)(tally.parlor, tally.savings?.pool)
          return { head: tally, parlor, compose: composedInYen({ ...tally, parlor }), log: undefined, byHand: NOTHING_BY_HAND }
        }),
  )
}

/**
 * A posted tally made ready to be written: where it moves a parlor's
 * savings, their pool is opened first at the parlor as the book keeps it,
 * as a tally typed in by hand opens its own — unless the book has the tally
 * or ever had it, which the writing is left to say.
 */
const withPostedPoolOpened = async (session: BookSession, bookId: BookId, tally: YenTally, list: Pick<ParlorList, "parlors" | "merged">): Promise<Outcome<YenTally>> => {
  const [pool, parlor] = [tally.savings?.pool, tally.parlor]
  if (pool === undefined || parlor === undefined) return Ok(tally)
  const kept = await session.read(bookId, async (journal, stored) =>
    hasEverHad(stored.files, tally.id) ? Ok(undefined) : mapOk(fromHledger(await journal.ask(accountsRequest)), (declared) => keptIn(parlorsFromDeclarations(declared), list)(parlor, pool)),
  )
  if (!kept.ok) return kept
  return kept.value === undefined ? Ok(tally) : withSavingsPoolOpened(session, bookId, { ...tally, parlor: kept.value })
}

/** The savings a day's tallies are asked about: the day, the kind of tokens, the parlor whose savings they are — none for savings the book does not keep — and the tally left out, the one being typed. */
export interface SavingsDay {
  readonly date: IsoDate
  readonly kind: TokenKind
  readonly parlorName: string | undefined
  readonly excluding: PlayId
}

/**
 * What a day's tallies left in savings, less what they drew and redeemed
 * from them, the tally being typed left out: at a parlor, its savings of
 * the kind, every pool summed, in tokens; at none, savings the book does
 * not keep, in yen. What tells a person typing one machine of a day after
 * another that tokens carried on to this one are in savings still.
 */
export const loadSavingsLeftOn = (session: BookSession, bookId: BookId, day: SavingsDay): Promise<Outcome<Decimal>> =>
  session.read(bookId, async (journal) => {
    const accounts = day.parlorName === undefined ? accountTerm(offBookSavingsAccount(day.kind)) : parlorKindSavingsTerm(day.kind, day.parlorName)
    const query = combine(talliesTerm, rangeTerm(day.date, day.date), `not:${talliesAmongTerm([day.excluding])}`)
    return mapOk(fromHledger(await journal.ask(savingsQuantityRequest(query, accounts))), (report) => sum(report.prTotals.prrTotal.map((amount) => decimalOfQuantity(amount.aquantity))))
  })
