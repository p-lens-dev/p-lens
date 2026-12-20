import { Err, Ok, type Result } from "../../core/result/result"
import type { NostrEvent } from "../core/event"
import { NAMES } from "../core/keyring"
import { KIND } from "../core/kinds"
import { postboxLineOf, type PostboxAddress } from "../core/postbox"
import type { Fields } from "../core/posting"
import type { Keys } from "../port/keys"
import type { Connection, Relays } from "../port/relay"

/** What posting reaches: the keys, the relays, and the clock, in milliseconds since the epoch. */
export interface PostingPorts {
  readonly keys: Keys
  readonly relays: Relays
  readonly clock: () => number
}

/**
 * Why a posting was not kept, or could not be.
 *
 * - `no-answer`: the relay did not answer in time: what was asked may be asked again.
 * - `closed`: no postbox is open at the address, or its device has not been heard from for a month.
 * - `full`: the postbox holds all it can, until the app is opened.
 * - `refused`: the relay would not keep it, or it could not be sealed.
 */
export type PostingProblem = { readonly type: "no-answer" } | { readonly type: "closed" } | { readonly type: "full" } | { readonly type: "refused" }

const DAY_SECONDS = 86_400

/** How many days after the day it was made a posting waits on the relay (PROTOCOL.md §13.2). */
const KEPT_DAYS = 31

const KEPT_SECONDS = KEPT_DAYS * DAY_SECONDS

/** Whether an event says a postbox is open still: its device says so again about once a day, and one not heard from for as long as a posting waits is read by nobody (PROTOCOL.md §13.1); a reply box is read for less (§13.6). */
const saysOpen = (event: NostrEvent, pubkey: string, seconds: number, keptSeconds: number): boolean => event.kind === KIND.postbox && event.pubkey === pubkey && event.created_at > seconds - keptSeconds

const expirationFrom = (seconds: number): number => (Math.floor(seconds / DAY_SECONDS) + KEPT_DAYS) * DAY_SECONDS

/** A posting, or a correction to one, sealed for its postbox alone, by a key made for it and forgotten with this: none where the address's pubkey is no key. */
const postingEvent = async (ports: PostingPorts, address: PostboxAddress, written: Fields): Promise<NostrEvent | undefined> => {
  const poster = await ports.keys.signingKey(ports.keys.newSecret(), NAMES.posting)
  const shared = ports.keys.shared(poster, address.pubkey)
  if (shared === undefined) return undefined
  const v = postboxLineOf(address.pubkey)
  const place = { kind: KIND.posting, v, d: undefined, pubkey: poster.pubkey }
  const content = await ports.keys.sealJson(await ports.keys.sealKey(shared, NAMES.posting), place, written)
  if (!content.ok) return undefined
  const createdAt = Math.floor(ports.clock() / 1000)
  return ports.keys.sign(poster, { created_at: createdAt, kind: KIND.posting, tags: [["v", v], ["expiration", String(expirationFrom(createdAt))]], content: content.value })
}

/** Whether a postbox is open at an address, as its relay says. */
const openAt = (ports: Pick<PostingPorts, "clock">, connection: Connection, address: PostboxAddress, timeoutMs: number, keptSeconds: number): Promise<Result<void, PostingProblem>> =>
  new Promise((resolve) => {
    const line = postboxLineOf(address.pubkey)
    const held: { found: boolean } = { found: false }
    const answered = (result: Result<void, PostingProblem>): void => {
      clearTimeout(timer)
      asking.close()
      resolve(result)
    }
    const timer = setTimeout(() => answered(Err({ type: "no-answer" })), timeoutMs)
    const asking = connection.subscribe(() => [{ kinds: [KIND.postbox], authors: [address.pubkey], "#v": [line] }], {
      onEvent: (event) => {
        held.found = held.found || saysOpen(event, address.pubkey, ports.clock() / 1000, keptSeconds)
      },
      onCaughtUp: () => answered(held.found ? Ok(undefined) : Err({ type: "closed" })),
      onEnded: () => answered(Err({ type: "refused" })),
    })
  })

const published = async (connection: Connection, event: NostrEvent, timeoutMs: number): Promise<Result<void, PostingProblem>> => {
  const answer = await connection.publish(event, timeoutMs)
  if (!answer.ok) return Err({ type: "no-answer" })
  if (answer.value.type === "kept") return Ok(undefined)
  const { refusal } = answer.value
  if (refusal.type === "blocked") return Err({ type: "closed" })
  return Err(refusal.type === "restricted" && refusal.reason === "full" ? { type: "full" } : { type: "refused" })
}

const connected = async <T>(ports: PostingPorts, address: PostboxAddress, work: (connection: Connection) => Promise<T>): Promise<T> => {
  const connection = ports.relays.connect(address.relay)
  const done = await work(connection)
  connection.close()
  return done
}

/** Whether a postbox is open, said to be so within the seconds it is kept for, asked and nothing written. */
export const findPostbox = (ports: PostingPorts, address: PostboxAddress, timeoutMs: number, keptSeconds = KEPT_SECONDS): Promise<Result<void, PostingProblem>> =>
  connected(ports, address, (connection) => openAt(ports, connection, address, timeoutMs, keptSeconds))

/** A tally, or a correction to one, posted to a postbox as it is written (PROTOCOL.md §13.4): the postbox asked for first, then the posting written and its answer waited for. */
export const postTo = (ports: PostingPorts, address: PostboxAddress, written: Fields, timeoutMs: number, keptSeconds = KEPT_SECONDS): Promise<Result<void, PostingProblem>> =>
  connected(ports, address, async (connection) => {
    const open = await openAt(ports, connection, address, timeoutMs, keptSeconds)
    if (!open.ok) return open
    const event = await postingEvent(ports, address, written)
    return event === undefined ? Err({ type: "refused" }) : published(connection, event, timeoutMs)
  })
