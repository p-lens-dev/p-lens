import { PRESENCE_HIGHEST_RANK, presenceOf, type PresenceDto } from "@p-lens/contracts"
import { describe, expect, test } from "bun:test"

import { devicesOf, presenceDayOf } from "../src/domain/presence"
import type { Effects } from "../src/infrastructure/effects"
import { api, countingEffects } from "./support/harness"

const TOKEN = "admin-secret"
const AS_ADMIN = { Authorization: `Bearer ${TOKEN}` }

const hashOf = async (id: string): Promise<Uint8Array> => new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(id)))

const presencesOf = (ids: readonly string[]): Promise<readonly PresenceDto[]> => Promise.all(ids.map(async (id) => presenceOf(await hashOf(id))))

const ranksOf = (presences: readonly PresenceDto[]): ReadonlyMap<number, number> => {
  const highest = new Map<number, number>()
  for (const { bucket, rank } of presences) highest.set(bucket, Math.max(highest.get(bucket) ?? 0, rank))
  const counts = new Map<number, number>()
  for (const rank of highest.values()) counts.set(rank, (counts.get(rank) ?? 0) + 1)
  return counts
}

const ids = (prefix: string, count: number): readonly string[] => Array.from({ length: count }, (_, index) => `${prefix}-${index}`)

/** Effects whose clock is set by the test. */
const clockedAt = (held: { now: string }): Effects => ({ ...countingEffects(), now: () => held.now })

describe("a device's presence", () => {
  test("is its hash's first 12 bits as the bucket, and the place of the first one bit after them as the rank", () => {
    expect(presenceOf(new Uint8Array([0xab, 0xc8, 0, 0, 0, 0, 0, 0]))).toEqual({ bucket: 0xabc, rank: 1 })
    expect(presenceOf(new Uint8Array([0xff, 0xf0, 0x10, 0, 0, 0, 0, 0]))).toEqual({ bucket: 0xfff, rank: 8 })
    expect(presenceOf(new Uint8Array([0, 0, 0, 0, 0, 0, 0, 0]))).toEqual({ bucket: 0, rank: PRESENCE_HIGHEST_RANK })
  })

  test("falls on the business day, turning over at 05:00 in Japan", () => {
    expect(presenceDayOf("2026-12-05T19:59:59.000Z")).toBe("2026-12-05")
    expect(presenceDayOf("2026-12-05T20:00:00.000Z")).toBe("2026-12-06")
  })
})

describe("how many devices a sketch saw", () => {
  test("is none for an empty one, and near the truth for few and for many", async () => {
    expect(devicesOf(new Map())).toBe(0)
    expect(Math.abs(devicesOf(ranksOf(await presencesOf(ids("few", 30)))) - 30)).toBeLessThanOrEqual(1)
    expect(Math.abs(devicesOf(ranksOf(await presencesOf(ids("many", 20_000)))) / 20_000 - 1)).toBeLessThan(0.05)
  })
})

describe("the presence route", () => {
  test("keeps the highest rank a bucket was sent, with no device named and no check of a person asked", async () => {
    const client = await api({ humanCheck: async () => false })
    expect((await client.call("POST", "/presence", { body: { bucket: 7, rank: 3 } })).status).toBe(204)
    expect((await client.call("POST", "/presence", { body: { bucket: 7, rank: 2 } })).status).toBe(204)
    expect(client.statistics.query("SELECT bucket, rank FROM presence").all()).toEqual([{ bucket: 7, rank: 3 }])
    await client.call("POST", "/presence", { body: { bucket: 7, rank: 5 } })
    expect(client.statistics.query("SELECT bucket, rank FROM presence").all()).toEqual([{ bucket: 7, rank: 5 }])
  })

  test("refuses a register the sketch cannot hold", async () => {
    const client = await api()
    for (const body of [{ rank: 1 }, { bucket: 1 }, { bucket: 4096, rank: 1 }, { bucket: 1, rank: 0 }, { bucket: 1, rank: PRESENCE_HIGHEST_RANK + 1 }, { bucket: 1.5, rank: 1 }, { bucket: "1", rank: 1 }]) {
      expect((await client.call("POST", "/presence", { body })).status).toBe(400)
    }
  })
})

describe("the administrator's count", () => {
  test("gives each day's devices, and the span's with each device counted once", async () => {
    const held = { now: "2026-12-04T03:00:00.000Z" }
    const client = await api({ adminToken: TOKEN, effects: clockedAt(held) })
    const send = async (presences: readonly PresenceDto[]) => {
      for (const presence of presences) await client.call("POST", "/presence", { body: presence })
    }
    await send(await presencesOf(ids("regular", 40)))
    held.now = "2026-12-05T03:00:00.000Z"
    await send(await presencesOf([...ids("regular", 40), ...ids("newcomer", 20)]))
    const count = (await client.call("GET", "/admin/presence?from=2026-12-04&to=2026-12-05", { headers: AS_ADMIN })).body
    expect(count.days.map((each: { day: string }) => each.day)).toEqual(["2026-12-04", "2026-12-05"])
    expect(Math.abs(count.days[0].devices - 40)).toBeLessThanOrEqual(1)
    expect(Math.abs(count.days[1].devices - 60)).toBeLessThanOrEqual(1)
    expect(Math.abs(count.devices - 60)).toBeLessThanOrEqual(1)
  })

  test("is of the last 30 days by default, and refuses a span backwards or too long", async () => {
    const client = await api({ adminToken: TOKEN, effects: clockedAt({ now: "2026-12-05T03:00:00.000Z" }) })
    expect((await client.call("GET", "/admin/presence", { headers: AS_ADMIN })).body).toMatchObject({ from: "2026-11-06", to: "2026-12-05", days: [], devices: 0 })
    expect((await client.call("GET", "/admin/presence?from=2026-12-06&to=2026-12-05", { headers: AS_ADMIN })).status).toBe(400)
    expect((await client.call("GET", "/admin/presence?from=2025-01-01&to=2026-12-05", { headers: AS_ADMIN })).status).toBe(400)
    expect((await client.call("GET", "/admin/presence?to=2026-02-30", { headers: AS_ADMIN })).status).toBe(400)
  })
})
