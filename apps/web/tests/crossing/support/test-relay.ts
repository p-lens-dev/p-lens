import type { ServerWebSocket } from "bun"
import type { NostrEvent } from "../../../src/crossing/core/event"

const ACCESS_LIST = 34742
const MAILBOX = 34743
const DELETION = 5

type Socket = ServerWebSocket<{ readonly id: number }>

const dOf = (event: NostrEvent): string => event.tags.find((tag) => tag[0] === "d")?.[1] ?? ""

type Filter = { readonly kinds?: number[]; readonly authors?: string[]; readonly "#v"?: string[]; readonly since?: number; readonly until?: number; readonly limit?: number }

/**
 * A relay for the tests: NIP-01 at its plainest (keeps every event but one
 * its author deleted, gives what a REQ's kinds, authors and `#v` match, an
 * addressable one's latest alone, passes new ones on), with what a test
 * needs to count what it handed out and was asked for, and to make it
 * misbehave: drop every socket, forget every event, refuse
 * with a reason, keep quiet, or hand on an event its author never signed;
 * and, as a capped relay does, refuse a mailbox no access list of its
 * author's holds.
 */
export const startTestRelay = () => {
  const held = {
    events: [] as NostrEvent[],
    sockets: new Set<Socket>(),
    subscriptions: new Map<Socket, Map<string, Filter[]>>(),
    refusal: undefined as string | undefined,
    silent: false,
    listedOnly: false,
    refusedKind: undefined as number | undefined,
    unanswered: false,
    next: 0,
    handedOut: 0,
    asked: [] as Filter[][],
  }
  const matches = (filters: readonly Filter[], event: NostrEvent): boolean =>
    filters.some(
      (filter) =>
        (filter.kinds === undefined || filter.kinds.includes(event.kind)) &&
        (filter.authors === undefined || filter.authors.includes(event.pubkey)) &&
        (filter["#v"] === undefined || event.tags.some((tag) => tag[0] === "v" && filter["#v"]?.includes(tag[1] ?? ""))) &&
        (filter.since === undefined || event.created_at >= filter.since) &&
        (filter.until === undefined || event.created_at <= filter.until),
    )
  /** Whether a later version of an addressable event is held, so that it is handed out no more. */
  const replaced = (event: NostrEvent): boolean =>
    event.kind >= 30_000 && event.kind < 40_000 && held.events.some((other) => other.kind === event.kind && other.pubkey === event.pubkey && dOf(other) === dOf(event) && other.created_at > event.created_at)
  /** What a REQ's filters match of what is held, the latest alone of each address: the newest first where a filter asks for so many. */
  const stored = (filters: readonly Filter[]): readonly NostrEvent[] => {
    const found = held.events.filter((event) => matches(filters, event) && !replaced(event))
    const limit = Math.min(...filters.map((filter) => filter.limit ?? Number.POSITIVE_INFINITY))
    return Number.isFinite(limit) ? found.toSorted((one, other) => other.created_at - one.created_at).slice(0, limit) : found
  }
  /** The latest of each access list its author keeps, by `d`. */
  const accessLists = (pubkey: string): readonly NostrEvent[] => {
    const lists = held.events.filter((event) => event.kind === ACCESS_LIST && event.pubkey === pubkey)
    return [...new Set(lists.map(dOf))].flatMap((d) => lists.filter((event) => dOf(event) === d).toSorted((one, other) => other.created_at - one.created_at).slice(0, 1))
  }
  /** A mailbox no access list of its author's holds, as the latest of each says. */
  const unlisted = (event: NostrEvent): boolean => {
    if (event.kind !== MAILBOX) return false
    const v = event.tags.find((tag) => tag[0] === "v")?.[1]
    return !accessLists(event.pubkey).some((list) => (JSON.parse(list.content) as { readonly members: readonly { readonly mailbox: string }[] }).members.some((member) => member.mailbox === v))
  }
  const server = Bun.serve<{ readonly id: number }>({
    port: 0,
    hostname: "127.0.0.1",
    fetch: (request, bun) => (bun.upgrade(request, { data: { id: held.next++ } }) ? undefined : new Response("relay")),
    websocket: {
      open: (socket) => {
        held.sockets.add(socket)
        held.subscriptions.set(socket, new Map())
      },
      close: (socket) => {
        held.sockets.delete(socket)
        held.subscriptions.delete(socket)
      },
      message: (socket, raw) => {
        const [verb, first, ...rest] = JSON.parse(String(raw)) as [string, unknown, ...unknown[]]
        if (verb === "EVENT") {
          const event = first as NostrEvent
          if (held.silent) return
          const refusal = held.refusal ?? (event.kind === held.refusedKind ? "blocked: for the test" : undefined) ?? (held.listedOnly && unlisted(event) ? "restricted: not on the access list" : undefined)
          if (refusal !== undefined) {
            socket.send(JSON.stringify(["OK", event.id, false, refusal]))
            return
          }
          if (event.kind === DELETION) held.events = held.events.filter((other) => other.pubkey !== event.pubkey || !event.tags.some((tag) => tag[0] === "e" && tag[1] === other.id))
          held.events.push(event)
          socket.send(JSON.stringify(["OK", event.id, true, ""]))
          held.subscriptions.forEach((subscriptions, other) =>
            subscriptions.forEach((filters, id) => (matches(filters, event) ? other.send(JSON.stringify(["EVENT", id, event])) : undefined)),
          )
        }
        if (verb === "REQ") {
          const filters = rest as Filter[]
          held.asked.push(filters)
          held.subscriptions.get(socket)?.set(String(first), filters)
          if (held.unanswered) return
          const found = stored(filters)
          held.handedOut += found.length
          found.forEach((event) => socket.send(JSON.stringify(["EVENT", first, event])))
          socket.send(JSON.stringify(["EOSE", first]))
        }
        if (verb === "CLOSE") held.subscriptions.get(socket)?.delete(String(first))
      },
    },
  })
  return {
    url: `ws://127.0.0.1:${server.port}`,
    events: () => held.events,
    /** How many kept events REQs have been answered with, live ones aside. */
    handedOut: () => held.handedOut,
    /** Every REQ's filters, in the order they came. */
    asked: () => held.asked,
    dropEverySocket: () => held.sockets.forEach((socket) => socket.close()),
    forgetEverything: () => {
      held.events = []
    },
    refuseWith: (reason: string | undefined) => {
      held.refusal = reason
    },
    keepQuiet: (silent: boolean) => {
      held.silent = silent
    },
    /** One kind of event refused, or none again. */
    refuseKind: (kind: number | undefined) => {
      held.refusedKind = kind
    },
    /** Every REQ left unanswered, its subscription kept. */
    leaveUnanswered: (on: boolean) => {
      held.unanswered = on
    },
    refuseUnlistedMailboxes: (on: boolean) => {
      held.listedOnly = on
    },
    sendToEvery: (message: unknown) => held.sockets.forEach((socket) => socket.send(JSON.stringify(message))),
    stop: () => server.stop(true),
  }
}
