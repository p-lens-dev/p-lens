import type { ApplicationError, Outcome } from "../../application/errors"
import type { BookId } from "../../core/book/book"
import { ZERO, decimal, isZero, parseDecimal, type Decimal } from "../../core/decimal/decimal"
import { exchangeLessFee, exchangeOfStated, statedExchangeOf } from "../../core/parlor/terms"
import { savingsPoolOf, savingsTermsOf } from "../../core/tally/savings"
import type { Parlor, ParlorId } from "../../core/parlor/parlor"
import type { PlayId } from "../../core/play/play"
import { Err, Ok, type Result } from "../../core/result/result"
import type { SavingsChanges, TallyCorrection } from "../../core/tally/correction"
import type { TallySavings, YenTally } from "../../core/tally/tally"
import { toBase64Url } from "../core/bytes"
import type { NostrEvent } from "../core/event"
import { NAMES } from "../core/keyring"
import { KIND } from "../core/kinds"
import type { Refusal } from "../core/messages"
import { postboxAddressText, postboxLineOf } from "../core/postbox"
import { readCorrection, type Correction } from "../core/correction"
import { handoverJson, isClosing, isOnRelay, REPLY_BOX_KEPT_SECONDS, type ConnectionRequest } from "../core/connection"
import { readPosting, type PostedParlor, type Posting, type Said } from "../core/posting"
import { newAddressOn } from "../core/relay-address"
import type { Keys, SigningKey } from "../port/keys"
import type { LineStore, LineStoreError, Postbox } from "../port/line-store"
import type { Connection, Relays } from "../port/relay"
import type { RelayInformation } from "../port/relay-information"
import { secretOf } from "./book-sync"
import { findPostbox, postTo, type PostingProblem } from "./posting"

/** What a postbox reaches: the keys, the relays and what they say of themselves, what the device keeps, the books, and the clock. */
export interface PostboxPorts {
  readonly keys: Keys
  readonly relays: Relays
  readonly information: RelayInformation
  readonly lines: Pick<LineStore, "postboxes" | "putPostbox" | "dropPostbox" | "refusedCorrections" | "refuseCorrection">
  readonly relayUrl: string
  /** Milliseconds since the epoch. */
  readonly clock: () => number
  /** Which of some tallies, and corrections to them, a book has or has ever had, by their ids. */
  readonly everHad: (bookId: BookId, ids: readonly string[]) => Promise<Outcome<ReadonlySet<string>>>
  /** A tally written into a book, as one typed in by hand is, unless the book has it or ever had it (`tally-in-book`). */
  readonly record: (bookId: BookId, tally: YenTally) => Promise<Outcome<unknown>>
  /** A tally a program posted set right in a book, unless the correction was made already (`nothing-written`). */
  readonly correct: (bookId: BookId, correction: TallyCorrection) => Promise<Outcome<unknown>>
  /** One thing done at a time over every page of the app this device has open, so that two never record the same posting side by side. */
  readonly alone: <T>(work: () => Promise<T>) => Promise<T>
}

export type PostboxProblem = { readonly type: "unreachable" } | { readonly type: "refused"; readonly refusal: Refusal } | { readonly type: "not-kept"; readonly error: LineStoreError }

/** How long the relay is waited for, in milliseconds. */
const WAITED_MS = 8_000

/** How long after a postbox was last said to be open it is said again: so that a program is never told a tally is written in a postbox no device reads any more (PROTOCOL.md §13.1). */
const SAID_AGAIN_AFTER_SECONDS = 86_400

const seconds = (ports: Pick<PostboxPorts, "clock">): number => Math.floor(ports.clock() / 1000)

const keyOf = (ports: Pick<PostboxPorts, "keys">, postbox: Pick<Postbox, "secret">): Promise<SigningKey> => ports.keys.signingKey(secretOf(postbox.secret), NAMES.postbox)

const kept = <T>(result: Result<T, LineStoreError>): Result<T, PostboxProblem> => (result.ok ? result : Err({ type: "not-kept", error: result.error }))

const published = async (connection: Connection, event: NostrEvent): Promise<Result<void, PostboxProblem>> => {
  const answer = await connection.publish(event, WAITED_MS)
  if (!answer.ok) return Err({ type: "unreachable" })
  return answer.value.type === "kept" ? Ok(undefined) : Err({ type: "refused", refusal: answer.value.refusal })
}

/** A postbox said to be open, from now: the event a program finds it by. */
const saidOpen = async (ports: PostboxPorts, connection: Connection, postbox: Postbox): Promise<Result<Postbox, PostboxProblem>> => {
  const key = await keyOf(ports, postbox)
  const line = postboxLineOf(key.pubkey)
  const openedAt = seconds(ports)
  const said = await published(connection, ports.keys.sign(key, { created_at: openedAt, kind: KIND.postbox, tags: [["v", line], ["d", line]], content: "" }))
  if (!said.ok) return said
  const open = { ...postbox, openedAt }
  const put = kept(await ports.lines.putPostbox(open))
  return put.ok ? Ok(open) : put
}

/** Open a postbox for a book, on a key and a label of its own: the one it has already, where it has one. */
export const openPostbox = async (ports: PostboxPorts, bookId: BookId): Promise<Result<Postbox, PostboxProblem>> => {
  const open = kept(await ports.lines.postboxes())
  if (!open.ok) return open
  const already = open.value.find((postbox) => postbox.bookId === bookId)
  if (already !== undefined) return Ok(already)
  const labels = await ports.information.labelsOf(ports.relayUrl)
  if (!labels.ok) return Err({ type: "unreachable" })
  const relay = newAddressOn(ports.relayUrl, labels.value)
  const connection = ports.relays.connect(relay)
  const opened = await saidOpen(ports, connection, { bookId, secret: toBase64Url(ports.keys.newSecret()), relay, openedAt: 0 })
  connection.close()
  return opened
}

/** Every event that says a postbox is open, as its relay has them: none in time, and it was not reached. */
const openEvents = (connection: Connection, pubkey: string): Promise<Result<readonly NostrEvent[], PostboxProblem>> =>
  new Promise((resolve) => {
    const held: { events: readonly NostrEvent[] } = { events: [] }
    const answered = (result: Result<readonly NostrEvent[], PostboxProblem>): void => {
      clearTimeout(timer)
      asking.close()
      resolve(result)
    }
    const timer = setTimeout(() => answered(Err({ type: "unreachable" })), WAITED_MS)
    const asking = connection.subscribe(() => [{ kinds: [KIND.postbox], authors: [pubkey], "#v": [postboxLineOf(pubkey)] }], {
      onEvent: (event) => {
        if (event.kind === KIND.postbox && event.pubkey === pubkey) held.events = [...held.events, event]
      },
      onCaughtUp: () => answered(Ok(held.events)),
      onEnded: () => answered(Err({ type: "unreachable" })),
    })
  })

/**
 * Close a postbox: its relay told first, and the device's key let go of only
 * once it is, so that no program is told a tally is written in a postbox
 * nobody reads.
 */
export const closePostbox = async (ports: PostboxPorts, postbox: Postbox): Promise<Result<void, PostboxProblem>> => {
  const key = await keyOf(ports, postbox)
  const connection = ports.relays.connect(postbox.relay)
  const told = await unsaid(ports, connection, key)
  connection.close()
  return told.ok ? kept(await ports.lines.dropPostbox(postbox.bookId)) : told
}

/** Every event that says a postbox is open taken back (NIP-09), by the postbox's own key: where none is found, there is none to take back. */
export const unsaid = async (ports: Pick<PostboxPorts, "keys" | "clock">, connection: Connection, key: SigningKey): Promise<Result<void, PostboxProblem>> => {
  const found = await openEvents(connection, key.pubkey)
  if (!found.ok || found.value.length === 0) return found.ok ? Ok(undefined) : found
  return published(connection, ports.keys.sign(key, { created_at: seconds(ports), kind: KIND.deletion, tags: found.value.map((event) => ["e", event.id]), content: "" }))
}

/**
 * Why a postbox could not be handed to a program that asked for it
 * (PROTOCOL.md §13.6), beside why one could not be opened: its reply box is
 * on a relay this build does not use, is closed, or would take nothing.
 */
export type ConnectionProblem = PostboxProblem | { readonly type: "elsewhere" } | { readonly type: "gone" } | { readonly type: "turned-away" }

const handoverProblem = (problem: PostingProblem): ConnectionProblem => {
  switch (problem.type) {
    case "no-answer":
      return { type: "unreachable" }
    case "closed":
      return { type: "gone" }
    case "full":
    case "refused":
      return { type: "turned-away" }
  }
}

/** Whether a program's request may be answered still: its reply box on this build's relay and open, opened within the day its program waits, and not handed a postbox already, which closes it. */
export const answerable = async (ports: PostboxPorts, request: ConnectionRequest): Promise<Result<void, ConnectionProblem>> => {
  if (!isOnRelay(request.replyBox, ports.relayUrl)) return Err({ type: "elsewhere" })
  const open = await findPostbox(ports, request.replyBox, WAITED_MS, REPLY_BOX_KEPT_SECONDS)
  return open.ok ? open : Err(handoverProblem(open.error))
}

/**
 * A book's postbox handed to a program that asked for it (PROTOCOL.md
 * §13.6): opened where the book has none, its address posted to the
 * program's reply box, and kept with the name the program gave itself. One
 * opened for it and not handed is closed again.
 */
export const connectPostbox = async (ports: PostboxPorts, bookId: BookId, request: ConnectionRequest): Promise<Result<Postbox, ConnectionProblem>> => {
  if (!isOnRelay(request.replyBox, ports.relayUrl)) return Err({ type: "elsewhere" })
  const before = kept(await ports.lines.postboxes())
  if (!before.ok) return before
  const opened = await openPostbox(ports, bookId)
  if (!opened.ok) return opened
  const handed = await postTo(ports, request.replyBox, handoverJson(await postboxAddressOf(ports, opened.value)), WAITED_MS, REPLY_BOX_KEPT_SECONDS)
  if (!handed.ok) {
    if (!before.value.some((postbox) => postbox.bookId === bookId)) await closePostbox(ports, opened.value)
    return Err(handoverProblem(handed.error))
  }
  const connected = { ...opened.value, program: request.name, connectedAt: seconds(ports) }
  const put = kept(await ports.lines.putPostbox(connected))
  return put.ok ? Ok(connected) : put
}

/** A postbox read by nobody while the work of closing it is under way. */
type WhileClosing = <T>(bookId: BookId, work: () => Promise<T>) => Promise<T>

/**
 * Close every postbox the device has, as it is about to be emptied of their
 * keys: as many as their relays can be told of in the time a relay is
 * waited for, and no longer, since a device out of reach is emptied all the
 * same. One left open is closed to a program once it has not been heard
 * from for a month (PROTOCOL.md §13.1).
 */
export const closeEveryPostbox = async (ports: PostboxPorts, whileClosing: WhileClosing, waitedMs = WAITED_MS): Promise<void> => {
  const closeEach = async (): Promise<void> => {
    const open = await ports.lines.postboxes()
    if (open.ok) await Promise.all(open.value.map((postbox) => whileClosing(postbox.bookId, () => closePostbox(ports, postbox))))
  }
  await Promise.race([closeEach(), new Promise<void>((resolve) => setTimeout(resolve, waitedMs))])
}

/** What the person hands a program: where the postbox is, and no secret of it. */
export const postboxAddressOf = async (ports: Pick<PostboxPorts, "keys">, postbox: Postbox): Promise<string> => postboxAddressText({ pubkey: (await keyOf(ports, postbox)).pubkey, relay: postbox.relay })

const parlorOfPosted = ({ id, name }: PostedParlor): Parlor => ({ identity: { type: "listed", id: id as ParlorId }, name, pools: [] })

/** Minutes played as the hours a tally keeps them in, to the hundredth, as the hand's form keeps them. */
const hoursOf = (minutes: number): Decimal => decimal(BigInt(Math.round((minutes * 100) / 60)), 2)

/**
 * What was said of the terms savings moved on, as a tally keeps them: the
 * exchange as said, or less the broker's fee where one is, stated as the
 * form states it once its fee is allowed for. Both games state an exchange
 * for ¥100 and differ only in the fewest places they write, which a fee's
 * leaves behind, so it is stated as pachinko's whichever game it is. None
 * where it does not read.
 */
const termsOfSaid = (rental: number, exchange: number, fee: number | undefined): Pick<TallySavings, "tokenRental" | "tokenExchange"> | undefined => {
  const feePercent = fee === undefined ? undefined : parseDecimal(String(fee))
  const board = exchangeOfStated("pachinko", String(exchange))
  const less = feePercent?.ok !== true || board === undefined ? undefined : exchangeLessFee(board, feePercent.value)
  const stated = fee === undefined ? String(exchange) : less === undefined ? undefined : statedExchangeOf("pachinko", less)
  return stated === undefined ? undefined : savingsTermsOf({ rentedPerThousand: rental, exchangedPerHundred: Number(stated) })
}

const tokensOf = (count: number | undefined): Decimal | undefined => (count === undefined ? undefined : decimal(BigInt(count), 0))

/** A field of an object where its value is said, and none where it is not. */
const withSaid = <K extends string, V>(key: K, value: V | undefined): { readonly [P in K]?: V } => (value === undefined ? {} : ({ [key]: value } as { readonly [P in K]?: V }))

/** The savings a correction says otherwise, on the terms it says them by: none where it says none of them. */
const savingsChangesOf = (said: Said): SavingsChanges | undefined => {
  const terms = said.rental === undefined || said.exchange === undefined ? undefined : termsOfSaid(said.rental, said.exchange, said.exchangeFee)
  return terms === undefined ? undefined : { ...terms, ...withSaid("drawn", tokensOf(said.savingsDrawn)), ...withSaid("deposited", tokensOf(said.savingsDeposited)), ...withSaid("redeemed", tokensOf(said.savingsRedeemed)) }
}

/** The savings a posting moved, as a tally keeps them: of the pool its terms name at its parlor, or savings the book does not keep at none; none where they move nothing any way. */
const savingsOfPosting = (posting: Posting, parlor: Parlor | undefined): TallySavings | undefined => {
  const said = savingsChangesOf(posting)
  if (said === undefined) return undefined
  const [drawn, deposited, redeemed] = [said.drawn ?? ZERO, said.deposited ?? ZERO, said.redeemed ?? ZERO]
  const terms = { tokenRental: said.tokenRental, tokenExchange: said.tokenExchange }
  return isZero(drawn) && isZero(deposited) && isZero(redeemed) ? undefined : { drawn, deposited, redeemed, ...terms, pool: parlor === undefined ? undefined : savingsPoolOf(posting.gameKind, terms) }
}

/** A posting as a tally kept in yen, settled as one typed in by hand is, and said to have been posted. */
export const tallyOfPosting = (posting: Posting): YenTally => {
  const parlor = posting.parlor === undefined ? undefined : parlorOfPosted(posting.parlor)
  const savings = savingsOfPosting(posting, parlor)
  return {
    id: posting.playId,
    date: posting.date,
    gameKind: posting.gameKind,
    machine: posting.machine ?? "",
    cabinetNumber: posting.cabinetNumber,
    theoreticalValue: undefined,
    parlor,
    outlay: decimal(BigInt(posting.outlay), 0),
    takings: decimal(BigInt(posting.takings), 0),
    settlement: { type: "cash-and-prizes" },
    told: posting.minutes === undefined ? undefined : { hours: hoursOf(posting.minutes), netJackpots: undefined, inferred: undefined },
    posted: true,
    ...(posting.memo === undefined ? {} : { userMemo: posting.memo }),
    ...(savings === undefined ? {} : { savings }),
  }
}

/** A correction as it is made to a tally of a book. */
const tallyCorrectionOf = (correction: Correction): TallyCorrection => {
  const { correctionId, corrects, date, gameKind, machine, parlor, cabinetNumber, outlay, takings, minutes, memo } = correction
  const savings = savingsChangesOf(correction)
  return {
    id: correctionId,
    playId: corrects,
    changes: {
      ...(date === undefined ? {} : { date }),
      ...(machine === undefined || gameKind === undefined ? {} : { machine: { name: machine, gameKind } }),
      ...(parlor === undefined ? {} : { parlor: parlorOfPosted(parlor) }),
      ...(cabinetNumber === undefined ? {} : { cabinetNumber }),
      ...(outlay === undefined ? {} : { outlay: decimal(BigInt(outlay), 0) }),
      ...(takings === undefined ? {} : { takings: decimal(BigInt(takings), 0) }),
      ...(minutes === undefined ? {} : { hours: hoursOf(minutes) }),
      ...(savings === undefined ? {} : { savings }),
      ...(memo === undefined ? {} : { userMemo: memo }),
    },
  }
}

export interface PostboxLineHandlers {
  /** So many tallies were written into the book just now. */
  readonly onRecorded: (count: number) => void
  /** So many could not be, and why the first: they are tried again the next time the postbox is read. */
  readonly onUnrecorded: (count: number, error: ApplicationError) => void
  /** So many tallies were set right in the book just now. */
  readonly onCorrected: (count: number) => void
  /** So many corrections could not be made, and why the first: tried again the next time the postbox is read, unless the book will never take them, which is said this once. */
  readonly onUncorrected: (count: number, error: ApplicationError) => void
  /** The program it was handed to asked for it to be closed, once what it posted before is in the book: told as it is read, and not waited for. */
  readonly onClosingAsked: () => void
}

/** A postbox kept open on the device that opened it. */
export interface PostboxLine {
  /** Reads no more, and waits for what is under way: a tally being written, and the postbox being said to be open. */
  readonly close: () => Promise<void>
}

/** What was posted, read: a tally, a correction to one, or asking for the postbox to be closed, and when. */
type Letter = { readonly at: number } & ({ readonly type: "posting"; readonly posting: Posting } | { readonly type: "correction"; readonly correction: Correction } | { readonly type: "closing" })

const letterOf = (value: unknown, at: number): readonly Letter[] => {
  if (isClosing(value)) return [{ type: "closing", at }]
  const posting = readPosting(value)
  if (posting.ok) return [{ type: "posting", posting: posting.value, at }]
  const correction = readCorrection(value)
  return correction.ok ? [{ type: "correction", correction: correction.value, at }] : []
}

/** The latest of what was posted under each id, the first posted first. */
const latestOfEach = <T>(posted: readonly T[], idOf: (each: T) => string): readonly T[] => [...posted.reduce((latest, each) => latest.set(idOf(each), each), new Map<string, T>()).values()]

/** Whether a book will never take a correction, however often it is tried: its tally is gone, or holds what a correction cannot set right. */
const neverTaken = ({ type }: ApplicationError): boolean => type === "tally-missing" || type === "tally-unreadable" || type === "tally-uncorrectable"

/**
 * A postbox read (PROTOCOL.md §13.5): everything on its line each time its
 * connection opens, and what is posted while it stays open. What does not
 * open, or is exactly none of a posting, a correction and asking to close,
 * is passed over; the rest is written into the book, each once, by its id,
 * the tallies before the corrections to them, and those in the order they
 * were posted; and a program's asking to close it since it was last handed
 * over is told last.
 */
export const openPostboxLine = async (ports: PostboxPorts, postbox: Postbox, connection: Connection, handlers: PostboxLineHandlers): Promise<PostboxLine> => {
  const key = await keyOf(ports, postbox)
  const line = postboxLineOf(key.pubkey)
  const held: { arrived: readonly NostrEvent[]; caughtUp: boolean; settled: ReadonlySet<string>; unrecorded: ReadonlySet<string>; working: Promise<void>; closed: boolean } = { arrived: [], caughtUp: false, settled: new Set(), unrecorded: new Set(), working: Promise.resolve(), closed: false }

  const settle = (ids: Iterable<string>): void => {
    held.settled = new Set([...held.settled, ...ids])
  }

  const opened = async (event: NostrEvent): Promise<readonly Letter[]> => {
    const shared = ports.keys.shared(key, event.pubkey)
    if (shared === undefined) return []
    const content = await ports.keys.openJson(await ports.keys.sealKey(shared, NAMES.posting), { kind: KIND.posting, v: line, d: undefined, pubkey: event.pubkey }, event.content)
    return content.ok ? letterOf(content.value, event.created_at) : []
  }

  const recordEach = async (postings: readonly Posting[]): Promise<void> => {
    if (postings.length === 0) return
    held.unrecorded = new Set([...held.unrecorded, ...postings.map(({ playId }) => playId)])
    const had = await ports.everHad(postbox.bookId, postings.map(({ playId }) => playId))
    if (!had.ok) return handlers.onUnrecorded(postings.length, had.error)
    settle(had.value)
    const written: PlayId[] = []
    const failures: ApplicationError[] = []
    for (const posting of postings.filter(({ playId }) => !had.value.has(playId))) {
      if (held.closed) break
      const recorded = await ports.record(postbox.bookId, tallyOfPosting(posting))
      if (recorded.ok) written.push(posting.playId)
      if (recorded.ok || recorded.error.type === "tally-in-book") settle([posting.playId])
      else failures.push(recorded.error)
    }
    held.unrecorded = new Set([...held.unrecorded].filter((id) => !held.settled.has(id)))
    if (written.length > 0) handlers.onRecorded(written.length)
    const [failure] = failures
    if (failure !== undefined) handlers.onUnrecorded(failures.length, failure)
  }

  const correctEach = async (corrections: readonly Correction[]): Promise<void> => {
    const ready = corrections.filter(({ corrects }) => !held.unrecorded.has(corrects))
    if (ready.length === 0) return
    const [had, refused] = await Promise.all([ports.everHad(postbox.bookId, ready.map(({ correctionId }) => correctionId)), ports.lines.refusedCorrections()])
    if (!had.ok) return handlers.onUncorrected(ready.length, had.error)
    settle([...had.value, ...(refused.ok ? refused.value : [])])
    const made: string[] = []
    const failures: ApplicationError[] = []
    for (const correction of ready.filter(({ correctionId }) => !held.settled.has(correctionId))) {
      if (held.closed) break
      const corrected = await ports.correct(postbox.bookId, tallyCorrectionOf(correction))
      if (corrected.ok) made.push(correction.correctionId)
      if (corrected.ok || corrected.error.type === "nothing-written") settle([correction.correctionId])
      else failures.push(corrected.error)
      if (!corrected.ok && neverTaken(corrected.error)) {
        settle([correction.correctionId])
        await ports.lines.refuseCorrection(correction.correctionId)
      }
    }
    if (made.length > 0) handlers.onCorrected(made.length)
    const [failure] = failures
    if (failure !== undefined) handlers.onUncorrected(failures.length, failure)
  }

  const takeIn = async (): Promise<void> => {
    const arrived = held.arrived
    held.arrived = []
    const letters = (await Promise.all(arrived.map(opened))).flat().toSorted((one, other) => one.at - other.at)
    const postings = latestOfEach(letters.flatMap((letter) => (letter.type === "posting" ? [letter.posting] : [])), ({ playId }) => playId).filter(({ playId }) => !held.settled.has(playId))
    const corrections = latestOfEach(letters.flatMap((letter) => (letter.type === "correction" ? [letter.correction] : [])), ({ correctionId }) => correctionId).filter(({ correctionId }) => !held.settled.has(correctionId))
    const closing = letters.some((letter) => letter.type === "closing" && letter.at >= (postbox.connectedAt ?? 0))
    if (postings.length + corrections.length > 0 && !held.closed)
      await ports.alone(async () => {
        await recordEach(postings)
        await correctEach(corrections)
      })
    if (closing && !held.closed) handlers.onClosingAsked()
  }

  const due = (): void => {
    if (held.caughtUp && held.arrived.length > 0) held.working = held.working.then(takeIn)
  }

  const reading = connection.subscribe(
    () => {
      held.caughtUp = false
      return [{ kinds: [KIND.posting], "#v": [line] }]
    },
    {
      onEvent: (event) => {
        held.arrived = [...held.arrived, event]
        due()
      },
      onCaughtUp: () => {
        held.caughtUp = true
        due()
      },
    },
  )
  const saying = seconds(ports) - postbox.openedAt > SAID_AGAIN_AFTER_SECONDS ? saidOpen(ports, connection, postbox) : undefined
  return {
    close: async () => {
      held.closed = true
      reading.close()
      await Promise.all([saying, held.working])
    },
  }
}
