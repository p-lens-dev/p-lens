import { describe, expect, test } from "bun:test"

import { createBookSession } from "../../src/application/book-session"
import { loadTally } from "../../src/application/tallies"
import type { BookId } from "../../src/core/book/book"
import type { IsoDate } from "../../src/core/calendar/calendar"
import { decimal } from "../../src/core/decimal/decimal"
import type { BookFiles } from "../../src/core/journal/layout"
import type { PlayTerms } from "../../src/core/parlor/terms"
import type { PlayId } from "../../src/core/play/play"
import { appendCheckpoint, playLogPath, type Checkpoint } from "../../src/core/play-log/checkpoint"
import { withHead, type PlayLogHead } from "../../src/core/play-log/head"
import { createMemoryHistory } from "../../src/history/adapters/memory-history"
import { ME, fixtureBook, inProcessHledger, memoryStorage, FIXTURE_TRANSACTIONS } from "../support/in-process"

const BOOK = "figures" as BookId

/** The fixture's first tally, told as a pachinko play followed live with a formula would be. */
const followed = (text: string): string =>
  text.replace("cabinet-number: 123\n", "cabinet-number: 123, net-regular-spins: 1100, net-jackpots: 3, spin-performance: 18.5, real-border: 17.2\n")

const opened = async (logs: BookFiles = {}) => {
  const session = createBookSession({ hledger: await inProcessHledger(), storage: memoryStorage(), history: createMemoryHistory(() => crypto.randomUUID()), clock: () => new Date("2026-10-09T12:00:00+09:00"), newId: () => crypto.randomUUID(), member: ME })
  const book = await fixtureBook("basic-play", { id: BOOK, members: [{ id: ME, displayName: "me", role: "owner" }] })
  await session.createBook({ ...book, files: { ...book.files, ...logs, [FIXTURE_TRANSACTIONS]: followed(book.files[FIXTURE_TRANSACTIONS] ?? "") } })
  return session
}

const TERMS: PlayTerms = { rental: { yen: 1000, tokens: 250 }, exchange: { yen: 1000, tokens: 280 }, replay: { paidOut: 125, deducted: 125 } }

/** ¥2,000 of balls played, then 750 drawn from savings. */
const READINGS: readonly Checkpoint[] = [{ spins: 0, outlay: 0 }, { spins: 40, outlay: 2000 }, { spins: 100, outlay: 2000, replay: 750 }]

/** The fixture's first tally with a log beside it, its head saying the terms given. */
const loadedWithLog = async (terms: PlayTerms | undefined) => {
  const id = "made-up-0905" as PlayId
  const head: PlayLogHead = { playId: id, gameKind: "pachinko", date: "2026-09-05" as IsoDate, startedAt: "2026-09-05T10:00:00+09:00", parlor: undefined, terms, machine: "流星", cabinetNumber: "123", formulaId: undefined, prior: undefined, diagnosedSettingLevel: undefined }
  const log = withHead(READINGS.reduce(appendCheckpoint, ""), head)
  const found = await loadTally(await opened({ [playLogPath("pachinko", id)]: log }), BOOK, id)
  if (!found.ok) throw new Error("the tally should load")
  return found.value
}

describe("a tally's own figures, asked of the real hledger module", () => {
  test("cash spent as hledger sums it, its log's counts, its spin performance and border, a spin's worth and its time", async () => {
    const found = await loadTally(await opened(), BOOK, "made-up-0905" as PlayId)
    if (!found.ok) throw new Error("the tally should load")
    expect(found.value.figures).toEqual({
      cash: decimal(12000n, 0),
      savingsDrawn: decimal(0n, 0),
      netCounts: { type: "pachinko", spins: undefined, regularSpins: 1100, jackpots: 3 },
      spinPerformance: decimal(185n, 1),
      realBorder: decimal(172n, 1),
      theoreticalPerSpin: decimal(5n, 0),
      playSeconds: decimal(10800n, 0),
    })
  })

  test("balls drawn from savings as hledger sums them, with no cash and nothing the log counted", async () => {
    const found = await loadTally(await opened(), BOOK, "made-up-1001" as PlayId)
    if (!found.ok) throw new Error("the tally should load")
    expect(found.value.figures.cash).toEqual(decimal(0n, 0))
    expect(found.value.figures.savingsDrawn).toEqual(decimal(4000n, 0))
    expect(found.value.figures.netCounts).toBeUndefined()
    expect(found.value.figures.theoreticalPerSpin).toBeUndefined()
  })

  test("the share of a pachinko play's balls that cost no cash by its log, and none where it has no log or the log's head no terms", async () => {
    expect((await loadedWithLog(TERMS)).cashlessShare).toBeCloseTo(0.6, 12)
    expect((await loadedWithLog(undefined)).cashlessShare).toBeUndefined()
    const typedIn = await loadTally(await opened(), BOOK, "made-up-1001" as PlayId)
    if (!typedIn.ok) throw new Error("the tally should load")
    expect(typedIn.value.cashlessShare).toBeUndefined()
  })
})
