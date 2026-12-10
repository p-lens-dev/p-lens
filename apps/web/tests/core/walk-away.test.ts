import { describe, expect, test } from "bun:test"

import type { MemberId } from "../../src/core/book/book"
import type { IsoDate } from "../../src/core/calendar/calendar"
import type { BookFiles } from "../../src/core/journal/layout"
import { WALK_AWAYS_LOG, keptWalkAwayNote, saidDaysOf, unreadableWalkAwayLines, walkAwayStampsOf, walkAwayNotesOf, walkAwaysOf, walkAwayMoodsOf, withWalkAwayLine, type Mood, type StampedOn, type WalkAwayDeed, type WalkAwayLine } from "../../src/core/walk-away/walk-away"

const ME = "me" as MemberId

const press = (at: string, did: WalkAwayDeed, day: string, on?: StampedOn): WalkAwayLine =>
  did === "walked-away" ? { id: `${at}-${day}`, at: `2026-12-09T${at}:00.000Z`, by: ME, did, day: day as IsoDate, on } : { id: `${at}-${day}`, at: `2026-12-09T${at}:00.000Z`, by: ME, did, day: day as IsoDate }

const moodSet = (at: string, day: string, mood: Mood | undefined): WalkAwayLine => ({ id: `${at}-${day}-mood`, at: `2026-12-09T${at}:00.000Z`, by: ME, did: "mood-set", day: day as IsoDate, mood })

const noted = (at: string, day: string, note: string | undefined): WalkAwayLine => ({ id: `${at}-${day}-note`, at: `2026-12-09T${at}:00.000Z`, by: ME, did: "noted", day: day as IsoDate, note })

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

describe("a book's notes of its days", () => {
  test("are written a line a note, beside its presses", () => {
    expect(pressed(noted("10:00", "2026-12-08", "こらえた"))[WALK_AWAYS_LOG]).toBe('{"v":1,"id":"10:00-2026-12-08-note","at":"2026-12-09T10:00:00.000Z","by":"me","did":"noted","day":"2026-12-08","note":"こらえた"}\n')
  })

  test("say of a day what its last note said, one taken back noting nothing", () => {
    const files = pressed(noted("10:00", "2026-12-08", "一"), noted("10:02", "2026-12-08", "二"), noted("10:01", "2026-12-07", "七"), noted("10:03", "2026-12-07", undefined))
    expect([...walkAwayNotesOf(files)]).toEqual([["2026-12-08" as IsoDate, "二"]])
  })

  test("are taken back as null, and read a blank one, as an earlier version wrote it, as none", () => {
    expect(pressed(noted("10:00", "2026-12-08", undefined))[WALK_AWAYS_LOG]).toContain('"note":null')
    const files = { [WALK_AWAYS_LOG]: `${String(pressed(noted("10:00", "2026-12-08", "一"))[WALK_AWAYS_LOG])}{"v":1,"id":"y","at":"2026-12-09T10:01:00.000Z","by":"me","did":"noted","day":"2026-12-08","note":""}\n` }
    expect(walkAwayNotesOf(files).size).toBe(0)
    expect(unreadableWalkAwayLines(files)).toEqual([])
  })

  test("note any day, walked away on or not, and change nothing of what was walked away on", () => {
    const files = pressed(press("10:00", "walked-away", "2026-12-08"), noted("10:01", "2026-12-06", "打たず"), noted("10:02", "2026-12-08", "やめた"))
    expect([...walkAwaysOf(files)].map(String)).toEqual(["2026-12-08"])
    expect([...walkAwayNotesOf(files).keys()].map(String).toSorted()).toEqual(["2026-12-06", "2026-12-08"])
  })

  test("do not read a note line without its note", () => {
    const files = { [WALK_AWAYS_LOG]: '{"v":1,"id":"x","at":"2026-12-09T10:00:00.000Z","by":"me","did":"noted","day":"2026-12-08"}\n' }
    expect(unreadableWalkAwayLines(files)).toEqual([1])
    expect(walkAwayNotesOf(files).size).toBe(0)
  })

  test("are kept without their trailing blanks, so that blanks alone are no note", () => {
    expect(keptWalkAwayNote("やめた \n\n")).toBe("やめた")
    expect(keptWalkAwayNote("  \n")).toBe("")
  })
})

describe("a person's mood on a day", () => {
  test("is written a line a tap, and taken back as null", () => {
    expect(pressed(moodSet("10:00", "2026-12-08", 4))[WALK_AWAYS_LOG]).toBe('{"v":1,"id":"10:00-2026-12-08-mood","at":"2026-12-09T10:00:00.000Z","by":"me","did":"mood-set","day":"2026-12-08","mood":4}\n')
    expect(pressed(moodSet("10:00", "2026-12-08", undefined))[WALK_AWAYS_LOG]).toContain('"mood":null')
  })

  test("is what a day's last tap said, a day never said of or taken back having none, never a step standing in for none", () => {
    const files = pressed(moodSet("10:00", "2026-12-08", 2), moodSet("10:02", "2026-12-08", 5), moodSet("10:01", "2026-12-07", 3), moodSet("10:03", "2026-12-07", undefined), noted("10:04", "2026-12-06", "一"))
    expect([...walkAwayMoodsOf(files)]).toEqual([["2026-12-08" as IsoDate, 5]])
    expect(walkAwayMoodsOf(files).has("2026-12-06" as IsoDate)).toBe(false)
  })

  test("changes nothing of what was walked away on or noted", () => {
    const files = pressed(press("10:00", "walked-away", "2026-12-08"), noted("10:01", "2026-12-08", "やめた"), moodSet("10:02", "2026-12-08", 1))
    expect([...walkAwaysOf(files)].map(String)).toEqual(["2026-12-08"])
    expect(walkAwayNotesOf(files).get("2026-12-08" as IsoDate)).toBe("やめた")
  })

  test("does not read a step outside the five", () => {
    const files = { [WALK_AWAYS_LOG]: '{"v":1,"id":"x","at":"2026-12-09T10:00:00.000Z","by":"me","did":"mood-set","day":"2026-12-08","mood":0}\n{"v":1,"id":"y","at":"2026-12-09T10:00:00.000Z","by":"me","did":"mood-set","day":"2026-12-08","mood":"3"}\n' }
    expect(unreadableWalkAwayLines(files)).toEqual([1, 2])
    expect(walkAwayMoodsOf(files).size).toBe(0)
  })
})

describe("the days a book says something of", () => {
  test("are those walked away on, or with a mood or a note, newest first", () => {
    const files = pressed(press("10:00", "walked-away", "2026-12-01", "played"), moodSet("10:01", "2026-12-05", 2), noted("10:02", "2026-12-03", "一"), moodSet("10:03", "2026-12-03", 5), press("10:04", "walked-away", "2026-11-30"))
    expect(saidDaysOf(files)).toEqual([
      { day: "2026-12-05" as IsoDate, stamp: undefined, mood: 2, note: undefined },
      { day: "2026-12-03" as IsoDate, stamp: undefined, mood: 5, note: "一" },
      { day: "2026-12-01" as IsoDate, stamp: { on: "played" }, mood: undefined, note: undefined },
      { day: "2026-11-30" as IsoDate, stamp: { on: undefined }, mood: undefined, note: undefined },
    ])
  })

  test("leave out a day whose press, mood and note were all taken back, which is all there is to removing it", () => {
    const files = pressed(press("10:00", "walked-away", "2026-12-08"), moodSet("10:01", "2026-12-08", 3), noted("10:02", "2026-12-08", "一"), press("10:03", "walk-away-taken-back", "2026-12-08"), moodSet("10:04", "2026-12-08", undefined))
    expect(saidDaysOf(files).map((said) => said.day)).toEqual(["2026-12-08" as IsoDate])
    expect(saidDaysOf(withWalkAwayLine(files, noted("10:05", "2026-12-08", undefined)))).toEqual([])
  })
})

describe("a stamp", () => {
  test("says what its day was, played or not, and a stamp that does not, or says a word this version does not know, is still a stamp", () => {
    expect(pressed(press("10:00", "walked-away", "2026-12-08", "unplayed"))[WALK_AWAYS_LOG]).toBe('{"v":1,"id":"10:00-2026-12-08","at":"2026-12-09T10:00:00.000Z","by":"me","did":"walked-away","day":"2026-12-08","on":"unplayed"}\n')
    const files = { [WALK_AWAYS_LOG]: '{"v":1,"id":"x","at":"2026-12-09T10:00:00.000Z","by":"me","did":"walked-away","day":"2026-12-08"}\n{"v":1,"id":"y","at":"2026-12-09T10:00:00.000Z","by":"me","did":"walked-away","day":"2026-12-07","on":"someday"}\n' }
    expect([...walkAwayStampsOf(files)]).toEqual([["2026-12-08" as IsoDate, { on: undefined }], ["2026-12-07" as IsoDate, { on: undefined }]])
    expect(unreadableWalkAwayLines(files)).toEqual([])
  })

  test("taken back says nothing of what its day was", () => {
    expect(pressed(press("10:00", "walk-away-taken-back", "2026-12-08"))[WALK_AWAYS_LOG]).not.toContain('"on"')
  })
})

