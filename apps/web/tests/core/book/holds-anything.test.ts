import { describe, expect, test } from "bun:test"

import type { MemberId } from "../../../src/core/book/book"
import { holdsAnything } from "../../../src/core/book/holds-anything"
import type { IsoDate } from "../../../src/core/calendar/calendar"
import { withWalkAwayLine, type WalkAwayLine } from "../../../src/core/walk-away/walk-away"

const press = (at: string, did: "walked-away" | "walk-away-taken-back"): WalkAwayLine =>
  did === "walked-away" ? { id: at, at: `2026-12-09T${at}:00.000Z`, by: "me" as MemberId, did, day: "2026-12-08" as IsoDate, on: "unplayed" } : { id: at, at: `2026-12-09T${at}:00.000Z`, by: "me" as MemberId, did, day: "2026-12-08" as IsoDate }

describe("whether a book holds anything", () => {
  test("is no for a book with nothing a person put in it", () => {
    expect(holdsAnything({ "main.journal": "include transactions/2026.journal\n", "transactions/2026.journal": "" })).toBe(false)
  })

  test("is yes for a book with an entry", () => {
    expect(holdsAnything({ "transactions/2026.journal": "2026-12-08 ホール | 稼働\n" })).toBe(true)
  })

  test("is yes for a book of walk-aways alone, and no once every one is taken back", () => {
    expect(holdsAnything(withWalkAwayLine({}, press("10:00", "walked-away")))).toBe(true)
    expect(holdsAnything(withWalkAwayLine(withWalkAwayLine({}, press("10:00", "walked-away")), press("10:01", "walk-away-taken-back")))).toBe(false)
  })

  test("is yes for a book of notes alone, and no once each is cleared", () => {
    const note = (at: string, text: string | undefined) => ({ id: at, at: `2026-12-09T${at}:00.000Z`, by: "me" as MemberId, did: "noted" as const, day: "2026-12-08" as IsoDate, note: text })
    expect(holdsAnything(withWalkAwayLine({}, note("10:00", "こらえた")))).toBe(true)
    expect(holdsAnything(withWalkAwayLine(withWalkAwayLine({}, note("10:00", "こらえた")), note("10:01", undefined)))).toBe(false)
  })

  test("is yes for a book of moods alone, and no once each is taken back", () => {
    const mood = (at: string, step: 3 | undefined) => ({ id: at, at: `2026-12-09T${at}:00.000Z`, by: "me" as MemberId, did: "mood-set" as const, day: "2026-12-08" as IsoDate, mood: step })
    expect(holdsAnything(withWalkAwayLine({}, mood("10:00", 3)))).toBe(true)
    expect(holdsAnything(withWalkAwayLine(withWalkAwayLine({}, mood("10:00", 3)), mood("10:01", undefined)))).toBe(false)
  })
})
