import { memberCan, type BookId, type MemberId } from "../core/book/book"
import type { Decimal } from "../core/decimal/decimal"
import type { Entry } from "../core/journal/entry"
import { parlorsFromDeclarations, type Parlor } from "../core/parlor/parlor"
import { withoutTallyFiled, withTallyFiled } from "../core/journal/filing"
import { isPosted } from "../core/tally/aside"
import type { TallyHead, TokenTally, YenTally } from "../core/tally/tally"
import type { PlayId } from "../core/play/play"
import { corrected, type TallyCorrection } from "../core/tally/correction"
import { keptIn } from "../core/parlor/kept"
import type { ParlorList } from "../core/parlor/shared"
import type { PlayTerms } from "../core/parlor/terms"
import { playLogPath } from "../core/play-log/checkpoint"
import { termsInHead, withParlorInHead } from "../core/play-log/head"
import { pricePointsOf } from "../core/report/holdings"
import { recordedTallyOf, type RecordedTally } from "../core/report/recorded-tally"
import { Err, Ok, andThen, mapOk } from "../core/result/result"
import { accountsRequest, talliesRequest, pricesRequest } from "../hledger/query/requests"
import type { JournalAccess } from "../hledger/client/client"
import { tallyTerm } from "../hledger/query/terms"
import type { PricePoint } from "../core/valuation/valuation"
import type { CommitId } from "../history/port/history-port"
import type { BookSession, ProposedChange } from "./book-session"
import type { Outcome } from "./errors"
import { fromHledger, fromTally } from "./lift"
import { keptInferenceTermsOf } from "./inference-terms"
import { openPool } from "./parlors"
import { composedAsRecorded, composedInYen, composedOnBookRates, hasEverHad, withAccountsFor, withPrice, withParlorDeclaredFor, withSavingsPoolOpened, type ComposedTally, type Composer, type RecordingContext } from "./record-tally"
import { askUserTags } from "./user-tags"

/** A recorded tally as it is set right: what the book knows before anything is typed, and the tally read back from its entry. */
export interface Revising {
  readonly context: RecordingContext
  readonly recorded: RecordedTally
  /** The corner's terms its play was on, as its log says: none for a tally with no log, or a log that says none. */
  readonly terms: PlayTerms | undefined
}

/** The terms a tally's log says in its head, where the book keeps one that says any. */
const termsLogged = (files: ProposedChange["files"], { tally }: RecordedTally): PlayTerms | undefined => {
  const log = files[playLogPath(tally.gameKind, tally.id)]
  const said = log === undefined ? undefined : termsInHead(log)
  return said?.type === "stated" ? said.terms : undefined
}

/**
 * A tally of a book, read back from its entry into what it was recorded
 * from. A tally whose entry no form wrote is refused as unreadable: it is
 * set right in the book's own file.
 */
export const loadRecordedTally = (session: BookSession, bookId: BookId, member: MemberId, id: PlayId): Promise<Outcome<Revising>> =>
  session.read(bookId, async (journal, stored) => {
    const [accounts, prices, entries, userTags] = await Promise.all([journal.ask(accountsRequest), journal.ask(pricesRequest("")), journal.ask(talliesRequest(tallyTerm(id), { limit: 1, offset: 0 })), askUserTags(journal)])
    return andThen(fromHledger(accounts), (declared) =>
      andThen(fromHledger(prices), (directives) =>
        andThen(andThen(fromHledger(entries), (page) => mapOk(userTags, (tags) => ({ page, tags }))), ({ page, tags }): Outcome<Revising> => {
          const transaction = page.items[0]
          if (transaction === undefined) return Err({ type: "tally-missing" })
          const parlors = parlorsFromDeclarations(declared)
          const recorded = recordedTallyOf(transaction, parlors)
          return recorded === undefined ? Err({ type: "tally-unreadable" }) : Ok({ context: { parlors, prices: pricePointsOf(directives), canWrite: memberCan(stored.book, member, "write"), inferenceTerms: keptInferenceTermsOf(stored.files), userTags: tags }, recorded, terms: termsLogged(stored.files, recorded) })
        }),
      ),
    )
  })

/** The log a revised tally leaves beside it: the one given, or the one it has with its head saying the tally's parlor; none where it has none. */
const logAfter = (files: ProposedChange["files"], head: TallyHead, parlor: Parlor | undefined, given: string | undefined): string | undefined => {
  if (given !== undefined) return given
  const kept = files[playLogPath(head.gameKind, head.id)]
  return kept === undefined ? undefined : withParlorInHead(kept, parlor === undefined ? undefined : { name: parlor.name, identity: parlor.identity })
}

/** A tally's entry as the app writes what the book has of it now, which is what tells a hand's writing on it apart: none for a tally no form wrote, whose entry is a hand's to set right. */
const entryBefore = async (journal: JournalAccess, id: PlayId, parlors: readonly Parlor[], prices: readonly PricePoint[]): Promise<Outcome<Entry>> =>
  andThen(fromHledger(await journal.ask(talliesRequest(tallyTerm(id), { limit: 1, offset: 0 }))), ({ items: [transaction] }): Outcome<Entry> => {
    if (transaction === undefined) return Err({ type: "tally-missing" })
    const recorded = recordedTallyOf(transaction, parlors)
    return recorded === undefined ? Err({ type: "tally-unreadable" }) : mapOk(fromTally(composedAsRecorded(recorded)(prices)), ({ entry }) => entry)
  })

/** The book's files with a tally's entry put in place of the one it has, what a hand wrote on that kept, and the rate its day lacked beside it. */
const revised = (files: ProposedChange["files"], head: TallyHead, parlor: Parlor | undefined, was: Entry, { entry, price }: ComposedTally, given: string | undefined, correctionId?: string): Outcome<ProposedChange> => {
  const filed = withTallyFiled(withPrice(withAccountsFor(files, entry), price), head.id, { was, now: entry })
  const log = logAfter(files, head, parlor, given)
  return filed === undefined
    ? Err({ type: "tally-missing" })
    : Ok({ files: { ...filed, ...(log === undefined ? {} : { [playLogPath(head.gameKind, head.id)]: log }) }, intent: { type: "play-revised", playId: head.id, description: entry.description, theoreticalValue: head.theoreticalValue, ...(correctionId === undefined ? {} : { correctionId }) } })
}

const revise = (session: BookSession, bookId: BookId, head: TallyHead, parlor: Parlor | undefined, compose: Composer, log: string | undefined): Promise<Outcome<CommitId>> =>
  session.write(bookId, async (journal, stored) => {
    const [accounts, directives] = await Promise.all([journal.ask(accountsRequest), journal.ask(pricesRequest(""))])
    const kept = mapOk(fromHledger(accounts), parlorsFromDeclarations)
    if (!kept.ok) return kept
    const prices = mapOk(fromHledger(directives), pricePointsOf)
    if (!prices.ok) return prices
    return andThen(await entryBefore(journal, head.id, kept.value, prices.value), (was) =>
      andThen(fromTally(compose(prices.value)), (composed) => revised(withParlorDeclaredFor(stored.files, kept.value, head, parlor), head, parlor, was, composed, log)),
    )
  })

/**
 * Set a recorded tally right: its entry written anew where it stands, what a
 * hand wrote on it kept, as one commit. One no form wrote is refused. A rental is split at the book's rate for the day the tally now
 * says, as it is when a tally is recorded, and a day moved to before any rate
 * the book has is given the pool's first. Its log is left as it is unless
 * one is given: a play recorded again from its readings, set right since,
 * brings them, and they take the place of those the book has.
 */
export const reviseTokenTally = (session: BookSession, bookId: BookId, tally: TokenTally, log?: string): Promise<Outcome<CommitId>> => revise(session, bookId, tally, tally.parlor, composedOnBookRates(tally), log)

/**
 * Set a recorded tally right at the parlor it was played at, where it was
 * recorded at another: the pool it draws on is opened there, at the rate it
 * was counted at where that parlor has none for its day, and its entry written
 * anew, so that its savings and everything else it moved go with it. The tally
 * says the parlor it moves to; what it was recorded at keeps what it held
 * otherwise.
 */
export const moveTokenTally = async (session: BookSession, bookId: BookId, tally: TokenTally, rate: Decimal): Promise<Outcome<CommitId>> => {
  const opened = await openPool(session, bookId, { identity: tally.parlor.identity, parlorName: tally.parlor.name, pool: tally.pool, rate, date: tally.date })
  return opened.ok ? reviseTokenTally(session, bookId, { ...tally, parlor: opened.value }) : opened
}

/** Set right a tally kept in yen: its entry written anew where it stands, as one commit, its log replaced where one is given; the savings it moves at a parlor are opened there first (`withSavingsPoolOpened`). */
export const reviseYenTally = async (session: BookSession, bookId: BookId, tally: YenTally, log?: string): Promise<Outcome<CommitId>> => {
  const ready = await withSavingsPoolOpened(session, bookId, tally)
  return ready.ok ? revise(session, bookId, ready.value, ready.value.parlor, composedInYen(ready.value), log) : ready
}

/**
 * Set right a tally a program posted, as the program corrects it: the
 * entry read back as the book has it at the moment of writing, what the
 * correction says put in place and the rest left as it is, and written anew
 * as one commit that names the correction, so that it is made once and
 * never again over what a person set right since. A tally no program posted
 * is not a program's to set right, and is not found.
 */
export const correctPostedTally = async (session: BookSession, bookId: BookId, correction: TallyCorrection, list: Pick<ParlorList, "parlors" | "merged">): Promise<Outcome<CommitId>> => {
  const opened = await withCorrectedPoolOpened(session, bookId, correction, list)
  if (!opened.ok) return opened
  return session.write(bookId, async (journal, stored): Promise<Outcome<ProposedChange>> => {
    if (hasEverHad(stored.files, correction.id)) return Err({ type: "nothing-written" })
    const [accounts, prices, after] = await Promise.all([journal.ask(accountsRequest), journal.ask(pricesRequest("")), correctedIn(journal, correction, list)])
    return andThen(fromHledger(accounts), (declared) =>
      andThen(fromHledger(prices), (directives) =>
        andThen(after, ({ was, tally }) =>
          andThen(fromTally(composedInYen(tally)(pricePointsOf(directives))), (composed) =>
            revised(withParlorDeclaredFor(stored.files, parlorsFromDeclarations(declared), tally, tally.parlor), tally, tally.parlor, was, composed, undefined, correction.id),
          ),
        ),
      ),
    )
  })
}

/** A posted tally's entry as the app writes what the book has, and the tally as a correction leaves it, read back from its entry as the book has it now: not found where no program posted it, and none a correction can make where it holds what one cannot set right. */
const correctedIn = async (journal: JournalAccess, { playId, changes }: TallyCorrection, list: Pick<ParlorList, "parlors" | "merged">): Promise<Outcome<{ readonly was: Entry; readonly tally: YenTally }>> => {
  const [accounts, entries] = await Promise.all([journal.ask(accountsRequest), journal.ask(talliesRequest(tallyTerm(playId), { limit: 1, offset: 0 }))])
  return andThen(fromHledger(accounts), (declared) =>
    andThen(fromHledger(entries), ({ items: [transaction] }): Outcome<{ readonly was: Entry; readonly tally: YenTally }> => {
      if (transaction === undefined || !isPosted(transaction.ttags)) return Err({ type: "tally-missing" })
      const parlors = parlorsFromDeclarations(declared)
      const recorded = recordedTallyOf(transaction, parlors)
      if (recorded === undefined) return Err({ type: "tally-unreadable" })
      const tally = recorded.type === "yen" ? corrected(recorded.tally, { ...changes, ...(changes.parlor === undefined ? {} : { parlor: keptIn(parlors, list)(changes.parlor) }) }) : undefined
      return tally === undefined ? Err({ type: "tally-uncorrectable" }) : mapOk(fromTally(composedAsRecorded(recorded)([])), ({ entry }) => ({ was: entry, tally }))
    }),
  )
}

/** Where a correction leaves a tally moving a parlor's savings, their pool opened there first, as setting a tally right by hand opens it; what else stands in its way, or that it was made already, is the writing's to say. */
const withCorrectedPoolOpened = async (session: BookSession, bookId: BookId, correction: TallyCorrection, list: Pick<ParlorList, "parlors" | "merged">): Promise<Outcome<void>> => {
  const after = await session.read(bookId, async (journal, stored) => (hasEverHad(stored.files, correction.id) ? Ok(undefined) : correctedIn(journal, correction, list)))
  if (!after.ok || after.value === undefined) return Ok(undefined)
  const opened = await withSavingsPoolOpened(session, bookId, after.value.tally)
  return opened.ok ? Ok(undefined) : opened
}

/**
 * Take a recorded tally out of a book, as one commit: its entry leaves the
 * journal, and with it everything the tally moved. Its log, where it has
 * one, stays among the book's files — what was read at the cabinet is not
 * unread — and the history keeps the entry that was there.
 */
export const removeTally = (session: BookSession, bookId: BookId, id: PlayId): Promise<Outcome<CommitId>> =>
  session.write(bookId, async (journal, stored) =>
    andThen(fromHledger(await journal.ask(talliesRequest(tallyTerm(id), { limit: 1, offset: 0 }))), (page): Outcome<ProposedChange> => {
      const files = withoutTallyFiled(stored.files, id)
      const transaction = page.items[0]
      return files === undefined || transaction === undefined
        ? Err({ type: "tally-missing" })
        : Ok({ files, intent: { type: "play-removed", playId: id, description: transaction.tdescription } })
    }),
  )
