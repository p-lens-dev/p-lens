import { describe, expect, test } from "bun:test"

import { loadActivity } from "../../src/application/activity"
import { createBookSession } from "../../src/application/book-session"
import { loadHoldings } from "../../src/application/holdings"
import { pruneEveryBookActivity } from "../../src/application/prune-activity"
import { adjustBalance, recordForfeiture, recordParlorForfeiture, recordPrizeExchange, registerOpeningBalance } from "../../src/application/savings"
import { undoSavings } from "../../src/application/undo-savings"
import type { ActivityId } from "../../src/core/activity/activity"
import { undoableSavings } from "../../src/core/activity/recorded-savings"
import type { BookId } from "../../src/core/book/book"
import type { IsoDate } from "../../src/core/calendar/calendar"
import type { ParlorId } from "../../src/core/parlor/parlor"
import { toPlainString } from "../../src/core/decimal/decimal"
import { Ok } from "../../src/core/result/result"
import { createMemoryHistory } from "../../src/history/adapters/memory-history"
import { ME, fixtureBook, inProcessHledger, memoryStorage, transactionsOf } from "../support/in-process"
import { MALEHAN, dec, saidIn } from "../support/values"

const BOOK = "undo" as BookId
const EXCHANGE = { parlor: MALEHAN, pool: { kind: "ball", tier: "4円" } as const, date: "2026-10-04" as IsoDate, tokens: dec("1000"), specialPrizes: dec("3000") }
const NEXT_YEAR = { ...EXCHANGE, date: "2027-01-04" as IsoDate }

const setUp = async () => {
  const storage = memoryStorage()
  const history = createMemoryHistory(() => crypto.randomUUID())
  const clock = { now: "2026-10-08T20:00:00+09:00" }
  await storage.createBook(await fixtureBook("basic-play", { id: BOOK, members: [{ id: ME, displayName: "me", role: "owner" }] }))
  const session = createBookSession({ hledger: await inProcessHledger(), storage, history, clock: () => new Date(clock.now), newId: () => crypto.randomUUID(), member: ME })
  const held = async () => {
    const found = await loadHoldings(session, BOOK, "")
    return found.ok ? found.value.parlors.flatMap((parlor) => parlor.tokens).filter((token) => token.kind === "ball" && token.tier === "4円").map((token) => toPlainString(token.quantity)) : found
  }
  const lines = async () => {
    const found = await loadActivity(session, history, BOOK)
    if (!found.ok) throw new Error("the activity should load")
    return found.value.lines
  }
  const exchange = async (): Promise<ActivityId> => {
    const line = (await lines()).find((each) => each.did === "savings-exchanged")
    if (line === undefined) throw new Error("the exchange should be told of")
    return line.id
  }
  /** Undo what was done last. */
  const undoLast = async () => undoSavings(session, BOOK, (await lines())[0]?.id ?? ("" as ActivityId))
  const transactions = () => transactionsOf(storage.peek(BOOK)?.files)
  const rewritten = (from: string, to: string) =>
    session.write(BOOK, async (_journal, stored) =>
      Ok({ files: Object.fromEntries(Object.entries(stored.files).map(([path, text]) => [path, path.startsWith("transactions/") ? text.replace(from, to) : text])), intent: { type: "file-edited" as const, path: "transactions" } }),
    )
  return { storage, session, clock, held, lines, exchange, rewritten, undoLast, transactions }
}

describe("undoing a prize exchange", () => {
  test("takes its entry out of the book, so the pool holds what it did, and tells of it once, writing nothing against it", async () => {
    const { storage, session, held, lines, exchange } = await setUp()
    const before = [await held(), transactionsOf(storage.peek(BOOK)?.files)]
    expect((await recordPrizeExchange(session, BOOK, EXCHANGE)).ok).toBe(true)
    expect(await held()).not.toEqual(before[0])
    const id = await exchange()
    expect([...undoableSavings(await lines()).keys()]).toEqual([id])
    expect((await undoSavings(session, BOOK, id)).ok).toBe(true)
    expect([await held(), transactionsOf(storage.peek(BOOK)?.files)]).toEqual(before)
    const [line] = await lines()
    expect<unknown>([line?.did, saidIn(line?.parts ?? {})]).toEqual([
      "savings-exchange-undone",
      { pool: { parlor: MALEHAN.name, tier: "4円" }, savings: { date: EXCHANGE.date, kind: "ball", tokens: EXCHANGE.tokens }, prizes: { specialPrizes: EXCHANGE.specialPrizes }, undone: { id } },
    ])
    expect(undoableSavings(await lines()).size).toBe(0)
    expect(await undoSavings(session, BOOK, id)).toEqual({ ok: false, error: { type: "undoing", problem: { type: "already-undone" } } })
  })

  test("takes one of two that read the same, and the other can still be undone", async () => {
    const { session, held, lines, exchange } = await setUp()
    const before = await held()
    await recordPrizeExchange(session, BOOK, EXCHANGE)
    const first = await exchange()
    await recordPrizeExchange(session, BOOK, EXCHANGE)
    expect((await undoSavings(session, BOOK, first)).ok).toBe(true)
    const [second] = [...undoableSavings(await lines()).keys()]
    expect(second).not.toBe(first)
    expect((await undoSavings(session, BOOK, second ?? first)).ok).toBe(true)
    expect(await held()).toEqual(before)
  })

  test("takes out one that began its year's file, and one with another entry after it", async () => {
    const { session, held, exchange } = await setUp()
    const before = await held()
    await recordPrizeExchange(session, BOOK, NEXT_YEAR)
    const first = await exchange()
    await recordPrizeExchange(session, BOOK, { ...NEXT_YEAR, tokens: dec("500"), specialPrizes: dec("1500") })
    const second = await exchange()
    expect((await undoSavings(session, BOOK, first)).ok).toBe(true)
    expect((await undoSavings(session, BOOK, second)).ok).toBe(true)
    expect(await held()).toEqual(before)
  })

  test("still finds an entry a tag was added to, as linking its parlor does", async () => {
    const { session, held, exchange, rewritten } = await setUp()
    const before = await held()
    await recordPrizeExchange(session, BOOK, EXCHANGE)
    expect((await rewritten("savings: prize-exchange", "parlor-id: linked, savings: prize-exchange")).ok).toBe(true)
    expect((await undoSavings(session, BOOK, await exchange())).ok).toBe(true)
    expect(await held()).toEqual(before)
  })

  test("is refused where a hand changed the entry since, and nothing is written", async () => {
    const { storage, session, exchange, rewritten } = await setUp()
    await recordPrizeExchange(session, BOOK, EXCHANGE)
    expect((await rewritten("景品交換", "景品")).ok).toBe(true)
    const before = storage.peek(BOOK)?.files
    expect(await undoSavings(session, BOOK, await exchange())).toEqual({ ok: false, error: { type: "undoing", problem: { type: "entry-changed" } } })
    expect(storage.peek(BOOK)?.files).toEqual(before as never)
  })

  test("is refused once its line is older than its changes are kept", async () => {
    const { session, clock, lines, exchange } = await setUp()
    await recordPrizeExchange(session, BOOK, EXCHANGE)
    clock.now = "2027-02-01T00:00:00+09:00"
    expect((await pruneEveryBookActivity({ session, member: ME, now: () => clock.now })).ok).toBe(true)
    expect(undoableSavings(await lines()).size).toBe(0)
    expect(await undoSavings(session, BOOK, await exchange())).toEqual({ ok: false, error: { type: "undoing", problem: { type: "entry-unreadable" } } })
  })
})

describe("undoing an adjustment", () => {
  test("takes it out, whether it put in or took away", async () => {
    const { session, held, transactions, undoLast, lines } = await setUp()
    const before = [await held(), transactions()]
    for (const count of ["100", "9000"]) {
      expect((await adjustBalance(session, BOOK, MALEHAN, EXCHANGE.pool, EXCHANGE.date, dec(count))).ok).toBe(true)
      expect(await held()).toContain(count)
      expect((await undoLast()).ok).toBe(true)
      expect([await held(), transactions()]).toEqual(before)
      expect((await lines())[0]?.did).toBe("savings-adjustment-undone")
    }
  })
})

describe("undoing a forfeiture", () => {
  test("takes it out, and leaves what was forfeited of another pool", async () => {
    const { session, held, transactions, undoLast, lines } = await setUp()
    const before = [await held(), transactions()]
    expect((await recordForfeiture(session, BOOK, { parlor: MALEHAN, pool: EXCHANGE.pool, date: EXCHANGE.date, tokens: dec("300") })).ok).toBe(true)
    expect((await undoLast()).ok).toBe(true)
    expect([await held(), transactions()]).toEqual(before)
    const forfeited = await recordParlorForfeiture(session, BOOK, MALEHAN, EXCHANGE.date)
    expect((await undoLast()).ok).toBe(true)
    expect((await lines())[0]?.did).toBe("savings-forfeiture-undone")
    expect(forfeited.ok && [...undoableSavings(await lines()).values()].length).toBe(forfeited.ok && forfeited.value.length - 1)
  })
})

describe("undoing an opening balance", () => {
  const OPENING = { identity: { type: "listed", id: "osm-9" as ParlorId }, parlorName: "ダイナモなんかつ新館", pool: { kind: "ball", tier: "4円" }, rate: dec("3.571429"), date: "2026-10-01" as IsoDate } as const
  const MEDALS = { ...OPENING, pool: { kind: "medal", tier: "20円" }, rate: dec("17.857143") } as const

  test("takes it out, and the pool's may be registered anew", async () => {
    const { session, transactions, undoLast, lines } = await setUp()
    const before = transactions()
    expect((await registerOpeningBalance(session, BOOK, OPENING, dec("5000"))).ok).toBe(true)
    expect((await undoLast()).ok).toBe(true)
    expect(transactions()).toBe(before)
    expect((await lines())[0]?.did).toBe("savings-opening-undone")
    expect((await registerOpeningBalance(session, BOOK, OPENING, dec("500"))).ok).toBe(true)
    expect(transactions()).toContain("500")
  })

  test("takes out the one meant of two that open with the same header", async () => {
    const { session, transactions, lines, undoLast } = await setUp()
    const before = transactions()
    await registerOpeningBalance(session, BOOK, OPENING, dec("5000"))
    const balls = transactions()
    await registerOpeningBalance(session, BOOK, MEDALS, dec("300"))
    expect(undoableSavings(await lines()).size).toBe(2)
    expect((await undoLast()).ok).toBe(true)
    expect(transactions()).toBe(balls)
    const [first] = [...undoableSavings(await lines()).keys()]
    expect((await undoSavings(session, BOOK, first ?? ("" as ActivityId))).ok).toBe(true)
    expect(transactions()).toBe(before)
  })

  test("leaves a pool exchanged from since below nothing", async () => {
    const { session, held, lines } = await setUp()
    await registerOpeningBalance(session, BOOK, OPENING, dec("5000"))
    await recordPrizeExchange(session, BOOK, { parlor: { identity: OPENING.identity, name: OPENING.parlorName, pools: [OPENING.pool] }, pool: OPENING.pool, date: "2026-10-05" as IsoDate, tokens: dec("1000"), specialPrizes: dec("3500") })
    const opened = (await lines()).find((line) => line.did === "savings-opened")
    expect((await undoSavings(session, BOOK, opened?.id ?? ("" as ActivityId))).ok).toBe(true)
    expect(await held()).toContain("-1000")
  })
})
