import type { Result } from "../../core/result/result"
import { findPostbox, postTo, type PostingProblem } from "../application/posting"
import { correctionJson } from "../core/correction"
import { postboxAddressText } from "../core/postbox"
import { isRecord, postingJson, type Fields, type Posting } from "../core/posting"
import { connect, connectionIn, disconnect, type Connecting, type ConnectingPorts } from "./connecting"
import { beforeTurnInJapan, businessDayInJapan, filledIn, type Ask, type Fault, type Filled, type Lists, type Moment } from "./form"
import { notedIn, noteOf, type Notebook, type NotedTally, type Posted } from "./notebook"
import { askText, faultText, NEXT, type Sources } from "./wording"

/**
 * What a program is answered (PROTOCOL.md §13.4), as JSON: what came of the
 * form, what it is to do next, and whatever it needs to do it.
 */
export type Answer =
  | { readonly answer: "ready" | "written"; readonly next: string; readonly tally: Fields }
  | { readonly answer: "ready" | "written"; readonly next: string; readonly correction: Fields; readonly was?: Fields }
  | { readonly answer: "posted"; readonly next: string; readonly tallies: readonly Fields[] }
  | { readonly answer: "correct"; readonly next: string; readonly faults: readonly Fields[] }
  | { readonly answer: "ask"; readonly next: string; readonly asks: readonly Fields[] }
  | { readonly answer: "again"; readonly next: string; readonly playId: string }
  | { readonly answer: "again"; readonly next: string; readonly correctionId: string }
  | { readonly answer: "link" | "waiting"; readonly next: string; readonly link: string }
  | { readonly answer: "connected" | "disconnected" | "again"; readonly next: string }

/** What the poster reaches: what posting does, the lists it was given, where they come from, where it notes what it posted, and a fresh id for a tally of a day. */
export interface PosterPorts extends ConnectingPorts {
  readonly lists: Lists
  readonly sources: Sources
  readonly notebook: Notebook
  readonly newIdOn: Moment["newIdOn"]
}

/** How long the relay is waited for at each of the two things asked of it: both together end well inside the minute a program waits. */
export const WAITED_MS = 20_000

/** How many of the tallies posted before a look back gives at most. */
const LOOKED_BACK_AT = 20

const asking = (asks: readonly Ask[]): Answer => ({ answer: "ask", next: NEXT.ask, asks: asks.map((ask) => ({ ...ask, how: askText(ask) })) })

const faulted = (faults: readonly Fault[], sources: Sources): Answer => ({ answer: "correct", next: NEXT.correct, faults: faults.map((fault) => ({ ...fault, how: faultText(fault, sources) })) })

const goneThrough = (posted: Posted, done: "ready" | "written", was: Posting | undefined): Answer =>
  posted.type === "posting"
    ? { answer: done, next: NEXT[done], tally: postingJson(posted.posting) }
    : { answer: done, next: done === "ready" ? NEXT.readyToCorrect : NEXT.corrected, correction: correctionJson(posted.correction), ...(was === undefined ? {} : { was: postingJson(was) }) }

const notGoneThrough = (posted: Posted, problem: PostingProblem): Answer => {
  switch (problem.type) {
    case "closed":
    case "full":
      return asking([{ about: "postbox", why: problem.type }])
    case "no-answer":
    case "refused":
      return { answer: "again", next: NEXT.again, ...(posted.type === "posting" ? { playId: posted.posting.playId } : { correctionId: posted.correction.correctionId }) }
  }
}

const answerTo = (posted: Posted, done: "ready" | "written", was: Posting | undefined, result: Result<void, PostingProblem>): Answer => (result.ok ? goneThrough(posted, done, was) : notGoneThrough(posted, result.error))

const lookedBack = (noted: readonly NotedTally[], on: Extract<Filled, { type: "looking-back" }>["on"]): Answer => {
  const tallies = noted.filter(({ posting }) => on === "latest" || posting.date === on).slice(-LOOKED_BACK_AT)
  return { answer: "posted", next: tallies.length === 0 ? NEXT.nonePosted : NEXT.posted, tallies: tallies.map(({ postbox, posting }) => ({ postbox, ...postingJson(posting) })) }
}

const sameFields = (one: Fields, other: Fields): boolean => {
  const inOrder = (fields: Fields): string => JSON.stringify(Object.entries(fields).toSorted(([left], [right]) => (left < right ? -1 : 1)))
  return inOrder(one) === inOrder(other)
}

/** Whether a tally is posted again under the id of one posted before, saying something else: the book takes the first, so this would come to nothing. */
const postedOtherwise = (posted: Posted, before: Posting | undefined): boolean => posted.type === "posting" && before !== undefined && !sameFields(postingJson(posted.posting), postingJson(before))

const connectingAnswer = (connecting: Connecting, sources: Sources): Answer => {
  switch (connecting.type) {
    case "link":
      return { answer: "link", next: NEXT.link, link: connecting.link }
    case "waiting":
      return { answer: "waiting", next: NEXT.waiting, link: connecting.link }
    case "connected":
      return { answer: "connected", next: NEXT.connected }
    case "disconnected":
      return { answer: "disconnected", next: NEXT.disconnected }
    case "not-connected":
      return { answer: "disconnected", next: NEXT.notConnected }
    case "again":
      return { answer: "again", next: NEXT.againConnecting }
    case "unnamed":
      return faulted([{ field: "connect", reason: "not-a-name" }], sources)
  }
}

/** A form with the postbox the program was handed, where it names none. */
const addressedIn = async (ports: PosterPorts, typed: unknown): Promise<unknown> => {
  if (!isRecord(typed) || typed["postbox"] !== undefined) return typed
  const connection = connectionIn(await ports.connection.read())
  return connection === undefined ? typed : { ...typed, postbox: connection.address }
}

/**
 * A form posted, or why not. A form without the id it is to be posted under
 * is checked through, the postbox asked for with it, and nothing is
 * written: it is given back one, so that a program cut off while posting
 * posts the same again and never a second. What is written is noted, so
 * that it can be found again to be set right.
 */
export const posted = async (ports: PosterPorts, typed: unknown, waitedMs: number = WAITED_MS): Promise<Answer> => {
  if (isRecord(typed) && typed["connect"] !== undefined) return connectingAnswer(await connect(ports, typed["connect"], waitedMs), ports.sources)
  if (isRecord(typed) && typed["disconnect"] !== undefined) return connectingAnswer(await disconnect(ports, waitedMs), ports.sources)
  const filled = filledIn(await addressedIn(ports, typed), ports.lists, { businessDay: businessDayInJapan(ports.clock()), beforeTurn: beforeTurnInJapan(ports.clock()), newIdOn: ports.newIdOn })
  if (filled.type === "faulty") return faulted(filled.faults, ports.sources)
  if (filled.type === "wanting") return asking(filled.asks)
  const noted = notedIn(await ports.notebook.read())
  if (filled.type === "looking-back") return lookedBack(noted, filled.on)
  const { address, posted: said, numbered } = filled
  const id = said.type === "posting" ? said.posting.playId : said.correction.corrects
  const before = noted.find(({ posting }) => posting.playId === id)?.posting
  if (postedOtherwise(said, before)) return faulted([{ field: "playId", reason: "posted-otherwise" }], ports.sources)
  if (!numbered) return answerTo(said, "ready", before, await findPostbox(ports, address, waitedMs))
  const written = await postTo(ports, address, said.type === "posting" ? postingJson(said.posting) : correctionJson(said.correction), waitedMs)
  if (written.ok) await ports.notebook.note(noteOf(postboxAddressText(address), said))
  return answerTo(said, "written", before, written)
}
