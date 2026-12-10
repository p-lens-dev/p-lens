import { describe, expect, test } from "bun:test"

import type { MemberId } from "../../src/core/book/book"
import type { IsoDate } from "../../src/core/calendar/calendar"
import type { BookFiles } from "../../src/core/journal/layout"
import { WALK_AWAYS_LOG, unreadableWalkAwayLines, walkAwaysOf, withWalkAwayLine, type WalkAwayDeed, type WalkAwayLine } from "../../src/core/walk-away/walk-away"

const ME = "me" as MemberId

const press = (at: string, did: WalkAwayDeed, day: string): WalkAwayLine => ({ id: `${at}-${day}`, at: `2026-12-09T${at}:00.000Z`, by: ME, did, day: day as IsoDate })

const pressed = (...lines: readonly WalkAwayLine[]): BookFiles => lines.reduce<BookFiles>(withWalkAwayLine, {})

describe("a book's walk-aways", () => {
  test("are written a line a press, only ever added to", () => {
    const files = pressed(press("10:00", "walked-away", "2026-12-08"), press("10:05", "walk-away-taken-back", "2026-12-08"))
    expect(files[WALK_AWAYS_LOG]).toBe(
      '{"v":1,"id":"10:00-2026-12-08","at":"2026-12-09T10:00:00.000Z","by":"me","did":"walked-away","day":"2026-12-08"}\n' +
        '{"v":1,"id":"10:05-2026-12-08","at":"2026-12-09T10:05:00.000Z","by":"me","did":"walk-away-taken-back","day":"2026-12-08"}\n',
    )
  })

  test("are none in a book that never held any", () => {
    expect([...walkAwaysOf({})].map(String)).toEqual([])
  })

  test("say of a day what its last press said: given, taken back, given again", () => {
    expect([...walkAwaysOf(pressed(press("10:00", "walked-away", "2026-12-08")))].map(String)).toEqual(["2026-12-08"])
    expect([...walkAwaysOf(pressed(press("10:00", "walked-away", "2026-12-08"), press("10:01", "walk-away-taken-back", "2026-12-08")))].map(String)).toEqual([])
    expect([...walkAwaysOf(pressed(press("10:00", "walked-away", "2026-12-08"), press("10:01", "walk-away-taken-back", "2026-12-08"), press("10:02", "walked-away", "2026-12-08")))].map(String)).toEqual(["2026-12-08"])
  })

  test("go by when a press was made, not where its line sits, as two devices' lines come together", () => {
    const files = pressed(press("10:05", "walk-away-taken-back", "2026-12-08"), press("10:00", "walked-away", "2026-12-08"), press("10:03", "walked-away", "2026-12-07"))
    expect([...walkAwaysOf(files)].map(String)).toEqual(["2026-12-07"])
  })

  test("pass over a line that does not read, and say which it is", () => {
    const files = withWalkAwayLine({ [WALK_AWAYS_LOG]: 'not json\n{"v":1,"id":"x","at":"2026-12-09T10:00:00.000Z","by":"me","did":"walked-away","day":"2026-02-30"}\n{"v":2,"anything":true}' }, press("10:00", "walked-away", "2026-12-06"))
    expect([...walkAwaysOf(files)].map(String)).toEqual(["2026-12-06"])
    expect(unreadableWalkAwayLines(files)).toEqual([1, 2])
  })
})
