import { memberCan, type BookId, type MemberId } from "../core/book/book"
import type { KeptInferenceTerms } from "../core/book/settings"
import { withEntryFiled } from "../core/journal/filing"
import { appendEntry, BOOK_FILES } from "../core/journal/layout"
import { renderEntry, type Entry } from "../core/journal/entry"
import { parlorDeclaration } from "../core/parlor/opening"
import { parlorsFromDeclarations, sameIdentity, type Parlor } from "../core/parlor/parlor"
import { composeTokenTallyEntry, composeYenTallyEntry, rateToWriteWith } from "../core/tally/compose"
import type { TallyError, TallyHead, TokenTally, YenTally } from "../core/tally/tally"
import { playLogPath } from "../core/play-log/checkpoint"
import { pricePointsOf } from "../core/report/holdings"
import { Ok, andThen, mapOk, type Result } from "../core/result/result"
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
import type { CommitId } from "../history/port/history-port"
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

const writeTally = (session: BookSession, bookId: BookId, head: TallyHead, parlor: Parlor | undefined, compose: Composer, log: string | undefined): Promise<Outcome<CommitId>> =>
  session.write(bookId, async (journal, stored) => {
    const [accounts, prices] = await Promise.all([journal.ask(accountsRequest), journal.ask(pricesRequest(""))])
    return andThen(fromHledger(accounts), (declared) =>
      andThen(fromHledger(prices), (directives) =>
        mapOk(fromTally(compose(pricePointsOf(directives))), ({ entry, price }): ProposedChange => ({
          files: {
            ...withEntryFiled(withPrice(withAccountsFor(withParlorDeclaredFor(stored.files, parlorsFromDeclarations(declared), head, parlor), entry), price), entry.date, renderEntry(entry)),
            ...(log === undefined ? {} : { [playLogPath(head.gameKind, head.id)]: log }),
          },
          intent: { type: "play-recorded", playId: head.id, description: entry.description, theoreticalValue: head.theoreticalValue },
        })),
      ),
    )
  })

/**
 * Write one tally in tokens into the book as one entry and one commit, with its play's log
 * beside it when there is one. The rate a rental is split at is read from the
 * book as it is at the moment of writing, not from whatever a form was showing;
 * a day the book has no rate for is given the pool's first, in the same commit.
 */
export const recordTokenTally = (session: BookSession, bookId: BookId, tally: TokenTally, log?: string): Promise<Outcome<CommitId>> =>
  writeTally(session, bookId, tally, tally.parlor, composedOnBookRates(tally), log)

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
  return ready.ok ? writeTally(session, bookId, ready.value, ready.value.parlor, composedInYen(ready.value), log) : ready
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
