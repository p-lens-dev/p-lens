import { describe, expect, test } from "bun:test"

import { loadActivity } from "../../src/application/activity"
import { createBookSession } from "../../src/application/book-session"
import { loadHoldings } from "../../src/application/holdings"
import { changeExchangeRate, recordPrizeExchange, registerOpeningBalance } from "../../src/application/savings"
import { undoRateChange } from "../../src/application/undo-rate-change"
import type { ActivityId } from "../../src/core/activity/activity"
import { undoableRateChanges } from "../../src/core/activity/recorded-rate-change"
import type { BookId } from "../../src/core/book/book"
import type { IsoDate } from "../../src/core/calendar/calendar"
import { toPlainString } from "../../src/core/decimal/decimal"
import { BOOK_FILES } from "../../src/core/journal/layout"
import type { ParlorId } from "../../src/core/parlor/parlor"
import { Ok } from "../../src/core/result/result"
import { createMemoryHistory } from "../../src/history/adapters/memory-history"
import { ME, fixtureBook, inProcessHledger, memoryStorage, transactionsOf } from "../support/in-process"
import { dec, saidIn } from "../support/values"

const BOOK = "undo-rate" as BookId
const POOL = { kind: "ball", tier: "4円" } as const
const IDENTITY = { type: "listed", id: "osm-9" as ParlorId } as const
const PARLOR = { identity: IDENTITY, name: "ダイナモなんかつ新館", pools: [POOL] }
const OPENING = { identity: IDENTITY, parlorName: PARLOR.name, pool: POOL, rate: dec("3.5"), date: "2026-10-01" as IsoDate }

const setUp = async () => {
  const storage = memoryStorage()
  const history = createMemoryHistory(() => crypto.randomUUID())
  await storage.createBook(await fixtureBook("basic-play", { id: BOOK, members: [{ id: ME, displayName: "me", role: "owner" }] }))
  const session = createBookSession({ hledger: await inProcessHledger(), storage, history, clock: () => new Date("2026-10-30T20:00:00+09:00"), newId: () => crypto.randomUUID(), member: ME })
  await registerOpeningBalance(session, BOOK, OPENING, dec("5000"))
  const rates = () => storage.peek(BOOK)?.files[BOOK_FILES.prices] ?? ""
  const lines = async () => {
    const found = await loadActivity(session, history, BOOK)
    if (!found.ok) throw new Error("the activity should load")
    return found.value.lines
  }
  /** Set the rate, and say which line of activity did. */
  const set = async (date: string, rate: string): Promise<ActivityId> => {
    expect(await changeExchangeRate(session, BOOK, { parlorName: PARLOR.name, pool: POOL, date: date as IsoDate, rate: dec(rate) })).toEqual({ ok: true, value: undefined })
    return (await lines())[0]?.id ?? ("" as ActivityId)
  }
  const worth = async () => {
    const found = await loadHoldings(session, BOOK, "", { by: "parlor", names: [PARLOR.name] })
    return found.ok ? toPlainString(found.value.total) : found
  }
  return { storage, session, rates, lines, set, worth }
}

describe("undoing a change of exchange rate", () => {
  test("takes its price line out, so the rate before is in force again, and tells of it once", async () => {
    const { session, rates, lines, set, worth } = await setUp()
    const before = [rates(), await worth()]
    const id = await set("2026-10-15", "3.4")
    expect([rates(), await worth()]).not.toEqual(before)
    expect([...undoableRateChanges(await lines())]).toEqual([id])
    expect((await undoRateChange(session, BOOK, id)).ok).toBe(true)
    expect([rates(), await worth()]).toEqual(before)
    const [line] = await lines()
    expect<unknown>([line?.did, saidIn(line?.parts ?? {})]).toEqual(["rate-change-undone", { pool: { parlor: PARLOR.name, tier: "4円" }, rate: { date: "2026-10-15", rate: dec("3.4") }, undone: { id } }])
    expect(undoableRateChanges(await lines()).size).toBe(0)
    expect(await undoRateChange(session, BOOK, id)).toEqual({ ok: false, error: { type: "undoing", problem: { type: "already-undone" } } })
  })

  test("undoes one of several, whichever comes after it", async () => {
    const { session, rates, set, worth } = await setUp()
    const before = rates()
    const first = await set("2026-10-10", "3.4")
    const second = await set("2026-10-20", "3.3")
    const atSecond = await worth()
    expect((await undoRateChange(session, BOOK, first)).ok).toBe(true)
    expect(await worth()).toEqual(atSecond)
    expect((await undoRateChange(session, BOOK, second)).ok).toBe(true)
    expect(rates()).toBe(before)
  })

  test("undoes the one meant of two that read the same, the later written being in force", async () => {
    const { session, set, worth } = await setUp()
    const first = await set("2026-10-15", "3.4")
    await set("2026-10-15", "3.3")
    const last = await set("2026-10-15", "3.4")
    const atLast = await worth()
    expect((await undoRateChange(session, BOOK, first)).ok).toBe(true)
    expect(await worth()).toEqual(atLast)
    expect((await undoRateChange(session, BOOK, last)).ok).toBe(true)
    expect(await worth()).not.toEqual(atLast)
  })

  test("leaves a prize exchange at the rate it went at", async () => {
    const { storage, session, set } = await setUp()
    const id = await set("2026-10-15", "3.4")
    expect((await recordPrizeExchange(session, BOOK, { parlor: PARLOR, pool: POOL, date: "2026-10-16" as IsoDate, tokens: dec("1000"), specialPrizes: dec("3000") })).ok).toBe(true)
    const written = transactionsOf(storage.peek(BOOK)?.files)
    expect((await undoRateChange(session, BOOK, id)).ok).toBe(true)
    expect(transactionsOf(storage.peek(BOOK)?.files)).toBe(written)
  })

  test("is refused where an entry would be left on a day with no rate, and nothing is written; not where none would be", async () => {
    const { storage, session, set } = await setUp()
    const unneeded = await set("2026-09-01", "3.4")
    expect((await undoRateChange(session, BOOK, unneeded)).ok).toBe(true)
    const needed = await set("2026-09-01", "3.4")
    const moved = await session.write(BOOK, async (_journal, stored) =>
      Ok({ files: Object.fromEntries(Object.entries(stored.files).map(([path, text]) => [path, text.replace("2026-10-01 ダイナモなんかつ新館", "2026-09-10 ダイナモなんかつ新館")])), intent: { type: "file-edited" as const, path: "transactions" } }),
    )
    expect(moved.ok).toBe(true)
    const before = storage.peek(BOOK)?.files
    expect(await undoRateChange(session, BOOK, needed)).toEqual({ ok: false, error: { type: "undoing", problem: { type: "rate-needed" } } })
    expect(storage.peek(BOOK)?.files).toEqual(before as never)
  })

  test("is refused where a hand changed the price line since", async () => {
    const { session, set } = await setUp()
    const id = await set("2026-10-15", "3.4")
    await session.write(BOOK, async (_journal, stored) => Ok({ files: { ...stored.files, [BOOK_FILES.prices]: (stored.files[BOOK_FILES.prices] ?? "").replace("3.400000", "3.41") }, intent: { type: "file-edited" as const, path: BOOK_FILES.prices } }))
    expect(await undoRateChange(session, BOOK, id)).toEqual({ ok: false, error: { type: "undoing", problem: { type: "entry-changed" } } })
  })
})
