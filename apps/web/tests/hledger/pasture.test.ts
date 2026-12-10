import { describe, expect, test } from "bun:test"

import { firstBook } from "../../src/app/composition/first-book"
import { loadActivity } from "../../src/application/activity"
import { createBookSession } from "../../src/application/book-session"
import { loadPastureGround, pressWalkAway } from "../../src/application/pasture"
import { recordYenTally } from "../../src/application/record-tally"
import { ensureFirstBook } from "../../src/application/seed"
import type { BookId, MemberId } from "../../src/core/book/book"
import type { IsoDate } from "../../src/core/calendar/calendar"
import type { PlayId } from "../../src/core/play/play"
import type { YenTally } from "../../src/core/tally/tally"
import { WALK_AWAYS_LOG, type StampedOn } from "../../src/core/walk-away/walk-away"
import { createMemoryHistory } from "../../src/history/adapters/memory-history"
import { ME, inProcessHledger, memoryStorage } from "../support/in-process"
import { dec } from "../support/values"

const NOW = new Date("2026-10-08T20:00:00+09:00")
const BOOK = "mine" as BookId

const setUp = async () => {
  const storage = memoryStorage()
  const history = createMemoryHistory(() => crypto.randomUUID())
  const session = createBookSession({ hledger: await inProcessHledger(), storage, history, clock: () => NOW, newId: () => crypto.randomUUID(), member: ME })
  await ensureFirstBook(session, () => firstBook(BOOK, ME, "🐢マイ帳簿"))
  return { storage, history, session }
}

const PLAYED: YenTally = { id: "first" as PlayId, parlor: undefined, date: "2026-10-03" as IsoDate, gameKind: "pachinko", machine: "森物語", cabinetNumber: undefined, outlay: dec("2000"), takings: dec("500"), settlement: undefined, theoreticalValue: undefined, told: undefined }

const press = (id: string, day: string, stamp: StampedOn | undefined) => ({ id, day: day as IsoDate, stamp, by: ME as MemberId, at: `2026-10-08T10:00:0${id}.000Z` })

describe("a book's pasture, read and pressed through the book", () => {
  test("grows from the days its tallies were played on, begun on the first of them where the book was made later", async () => {
    const { session } = await setUp()
    expect((await recordYenTally(session, BOOK, PLAYED, "")).ok).toBe(true)
    const read = await loadPastureGround(session, BOOK, ME, NOW, 5, undefined)
    expect(read.ok && [[...read.value.ground.played].map(String), String(read.value.ground.began), String(read.value.ground.today), read.value.ground.todayGrown, read.value.access]).toEqual([["2026-10-03"], "2026-10-03", "2026-10-08", false, "write"])
  })

  test("begins on the day the person chose, before the book was made or after it", async () => {
    const { session } = await setUp()
    expect((await recordYenTally(session, BOOK, PLAYED, "")).ok).toBe(true)
    const earlier = await loadPastureGround(session, BOOK, ME, NOW, 5, "2026-09-01" as IsoDate)
    const later = await loadPastureGround(session, BOOK, ME, NOW, 5, "2026-12-01" as IsoDate)
    expect([earlier.ok && [String(earlier.value.ground.began), earlier.value.ground.beganChosen], later.ok && String(later.value.ground.began)]).toEqual([["2026-09-01", true], "2026-12-01"])
  })

  test("keeps each press as a line in the book's walk-aways, the last of a day saying what it is, and its activity says nothing of them", async () => {
    const { session, storage, history } = await setUp()
    expect((await pressWalkAway(session, BOOK, press("1", "2026-10-05", "unplayed"))).ok).toBe(true)
    expect((await pressWalkAway(session, BOOK, press("2", "2026-10-06", "unplayed"))).ok).toBe(true)
    expect((await pressWalkAway(session, BOOK, press("3", "2026-10-05", undefined))).ok).toBe(true)
    const read = await loadPastureGround(session, BOOK, ME, NOW, 5, undefined)
    expect(read.ok && [...read.value.ground.walkedAway].map(String)).toEqual(["2026-10-06"])
    expect(storage.peek(BOOK)?.files[WALK_AWAYS_LOG]?.trim().split("\n")).toHaveLength(3)
    const activity = await loadActivity(session, history, BOOK)
    expect(activity.ok && activity.value.lines.map((each) => each.did)).toEqual(["book-created"])
  })
})
