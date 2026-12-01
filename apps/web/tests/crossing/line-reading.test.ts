import { describe, expect, test } from "bun:test"

import { readSince } from "../../src/crossing/application/line-reading"
import type { NostrEvent } from "../../src/crossing/core/event"
import type { Connection, SubscriptionHandlers } from "../../src/crossing/port/relay"

const WAIT = 120

const eventAt = (second: number): NostrEvent => ({ id: String(second), pubkey: "", created_at: second, kind: 4738, tags: [], content: "", sig: "" })

/** A connection whose relay does with each REQ what it is given to do. */
const answering = (answer: (handlers: SubscriptionHandlers, heard: () => void) => void): Connection => {
  const held = { at: 0 }
  return {
    state: () => ({ type: "open" }),
    onState: () => () => undefined,
    subscribe: (_asked, handlers) => {
      answer(handlers, () => {
        held.at = Date.now()
      })
      return { close: () => undefined }
    },
    publish: async () => ({ ok: false, error: { type: "closed" } }),
    heardAt: () => held.at,
    reopen: () => undefined,
    pause: () => undefined,
    close: () => undefined,
  }
}

const after = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))

describe("reading a line", () => {
  test("a page that keeps coming is waited for, however long it takes whole", async () => {
    const connection = answering((handlers, heard) => {
      void (async () => {
        for (const second of [1, 2, 3, 4, 5]) {
          await after(WAIT * 0.7)
          heard()
          handlers.onEvent(eventAt(second))
        }
        handlers.onCaughtUp?.()
      })()
    })
    const read = await readSince(connection, { kinds: [4738] }, WAIT)
    expect(read.ok && read.value.length).toBe(5)
  })

  test("a page waits behind whatever else the same socket is still bringing", async () => {
    const connection = answering((handlers, heard) => {
      void (async () => {
        for (const _ of [1, 2, 3, 4]) {
          await after(WAIT * 0.7)
          heard()
        }
        handlers.onEvent(eventAt(1))
        handlers.onCaughtUp?.()
      })()
    })
    expect((await readSince(connection, { kinds: [4738] }, WAIT)).ok).toBe(true)
  })

  test("a relay gone quiet is not waited for", async () => {
    const connection = answering((handlers, heard) => {
      heard()
      handlers.onEvent(eventAt(1))
    })
    expect(await readSince(connection, { kinds: [4738] }, WAIT)).toEqual({ ok: false, error: "unanswered" })
  })
})
