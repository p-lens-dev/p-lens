import { describe, expect, test } from "bun:test"

import type { IsoDate } from "../../src/core/calendar/calendar"
import { daysSaidOf, daysUntilBegun, everSpan, grownOf, growthOn, unplayedGrownBy, unplayedGrowsAt, lastYearSpan, pastureOf, pastureYears, pressOn, stampable, yearSpan, type Ground } from "../../src/core/pasture/pasture"

const day = (text: string): IsoDate => text as IsoDate

const ground = (fields: Partial<Ground> = {}): Ground => ({ began: day("2026-12-01"), beganChosen: false, played: new Set(), walkedAway: new Set(), today: day("2026-12-09"), todayGrown: true, ...fields })

describe("what grew on a day", () => {
  test("is a play, or nothing, from the day the book began, and bare ground before it", () => {
    const grown = ground({ played: new Set([day("2026-12-03"), day("2026-11-20")]) })
    expect(growthOn(day("2026-12-03"), grown)).toBe("played")
    expect(growthOn(day("2026-12-04"), grown)).toBe("unplayed")
    expect(growthOn(day("2026-12-01"), grown)).toBe("unplayed")
    expect(growthOn(day("2026-11-30"), grown)).toBe("bare")
    expect(growthOn(day("2026-11-20"), grown)).toBe("played")
  })

  test("is a walk-away, told apart where the day was played too, and bare ground before the book began", () => {
    const grown = ground({ played: new Set([day("2026-12-03")]), walkedAway: new Set([day("2026-12-03"), day("2026-12-04"), day("2026-11-10")]) })
    expect(growthOn(day("2026-12-03"), grown)).toBe("played-and-walked-away")
    expect(growthOn(day("2026-12-04"), grown)).toBe("walked-away")
    expect(growthOn(day("2026-11-10"), grown)).toBe("bare")
  })
})

describe("today", () => {
  test("not played grows at its own time, and is still growing before, counted as nothing", () => {
    expect(growthOn(day("2026-12-09"), ground({ todayGrown: false }))).toBe("growing")
    expect(growthOn(day("2026-12-09"), ground({ todayGrown: true }))).toBe("unplayed")
    expect(grownOf(pastureOf({ from: day("2026-12-06"), through: day("2026-12-09") }, ground({ todayGrown: false }), 0).counts)).toBe(3)
  })

  test("played or walked away on is what it is, whatever the hour", () => {
    expect(growthOn(day("2026-12-09"), ground({ todayGrown: false, played: new Set([day("2026-12-09")]) }))).toBe("played")
    expect(growthOn(day("2026-12-09"), ground({ todayGrown: false, walkedAway: new Set([day("2026-12-09")]) }))).toBe("walked-away")
  })

  test("grows at a minute of its own between 21:15 and 21:55, most often about 21:20 and hardly ever at 21:55, the same each time it is asked", () => {
    const days = Array.from({ length: 60 }, (_, index) => day(`2026-${String(10 + Math.floor(index / 30)).padStart(2, "0")}-${String((index % 30) + 1).padStart(2, "0")}`))
    const minutes = days.map((each) => unplayedGrowsAt(each)).map((time) => time.hour * 60 + time.minute)
    expect(minutes.every((minute) => minute >= 21 * 60 + 15 && minute <= 21 * 60 + 55)).toBe(true)
    expect(new Set(minutes).size).toBeGreaterThan(10)
    expect(unplayedGrowsAt(day("2026-12-09"))).toEqual(unplayedGrowsAt(day("2026-12-09")))
  })

  test("has grown from its time on its own date through the small hours that are still that business day", () => {
    const at = unplayedGrowsAt(day("2026-12-09"))
    expect(unplayedGrownBy(day("2026-12-09"), new Date(2026, 11, 9, at.hour, at.minute - 1))).toBe(false)
    expect(unplayedGrownBy(day("2026-12-09"), new Date(2026, 11, 9, at.hour, at.minute))).toBe(true)
    expect(unplayedGrownBy(day("2026-12-09"), new Date(2026, 11, 9, 21, 14))).toBe(false)
    expect(unplayedGrownBy(day("2026-12-09"), new Date(2026, 11, 9, 21, 55))).toBe(true)
    expect(unplayedGrownBy(day("2026-12-09"), new Date(2026, 11, 10, 3, 0))).toBe(true)
  })
})

describe("a pasture", () => {
  test("is weeks of seven days, beginning on the day given, nothing after today or outside the days shown", () => {
    const pasture = pastureOf({ from: day("2026-12-01"), through: day("2026-12-31") }, ground(), 0)
    expect(pasture.weeks.length).toBe(5)
    expect(pasture.weeks[0]?.map((spot): string | undefined => spot?.day)).toEqual([undefined, undefined, "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05"])
    expect(pasture.weeks[1]?.map((spot): string | undefined => spot?.day)).toEqual(["2026-12-06", "2026-12-07", "2026-12-08", "2026-12-09", undefined, undefined, undefined])
    expect(pasture.weeks.slice(2).flat().every((spot) => spot === undefined)).toBe(true)
  })

  test("begins its weeks on Monday where asked", () => {
    const pasture = pastureOf({ from: day("2026-12-01"), through: day("2026-12-09") }, ground(), 1)
    expect(pasture.weeks[0]?.map((spot): string | undefined => spot?.day)).toEqual([undefined, "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05", "2026-12-06"])
  })

  test("names a month over the week its first day is in", () => {
    const pasture = pastureOf({ from: day("2026-11-01"), through: day("2026-12-09") }, ground(), 0)
    expect(pasture.months.map((mark) => ({ month: String(mark.month), week: mark.week }))).toEqual([
      { month: "2026-11", week: 0 },
      { month: "2026-12", week: 4 },
    ])
  })

  test("counts the days of each growth, and has grown all but plays and bare ground", () => {
    const pasture = pastureOf({ from: day("2026-11-29"), through: day("2026-12-09") }, ground({ played: new Set([day("2026-12-02"), day("2026-12-05")]), walkedAway: new Set([day("2026-12-05"), day("2026-12-07")]) }), 0)
    expect(pasture.counts).toEqual({ bare: 2, played: 1, "played-and-walked-away": 1, "walked-away": 1, unplayed: 6, growing: 0 })
    expect(grownOf(pasture.counts)).toBe(8)
  })

  test("says a day walked away on among the days not played, which saying so of a day never lessens", () => {
    const counts = { bare: 0, played: 1, "played-and-walked-away": 1, "walked-away": 0, unplayed: 7, growing: 0 }
    const stamped = { ...counts, "walked-away": 1, unplayed: 6 }
    expect([counts, stamped].map((each) => daysSaidOf("unplayed", each))).toEqual([7, 7])
    expect([counts, stamped].map((each) => daysSaidOf("walked-away", each))).toEqual([0, 1])
  })
})

describe("the days a pasture shows", () => {
  test("a year back run from the start of the week fifty-two weeks before this one through today", () => {
    expect(lastYearSpan(day("2026-12-09"), 0)).toEqual({ from: day("2025-12-07"), through: day("2026-12-09") })
    expect(pastureOf(lastYearSpan(day("2026-12-09"), 0), ground(), 0).weeks.length).toBe(53)
  })

  test("so far run from the day the book began through today", () => {
    expect(everSpan(ground({ began: day("2024-05-01") }))).toEqual({ from: day("2024-05-01"), through: day("2026-12-09") })
  })

  test("a calendar year runs from its first day to its last", () => {
    expect(yearSpan(2025)).toEqual({ from: day("2025-01-01"), through: day("2025-12-31") })
  })

  test("the years offered run from the book's beginning, or an earlier play, to this year", () => {
    expect(pastureYears(ground())).toEqual([2026])
    expect(pastureYears(ground({ played: new Set([day("2024-05-01")]) }))).toEqual([2024, 2025, 2026])
  })
})

describe("a pasture begun on a day the person chose", () => {
  test("yet to come leaves every day bare but a play or a walk-away, today too, and nothing has grown", () => {
    const waiting = ground({ began: day("2026-12-15"), beganChosen: true, todayGrown: false, played: new Set([day("2026-12-05")]) })
    expect(growthOn(day("2026-12-09"), waiting)).toBe("bare")
    expect(growthOn(day("2026-12-05"), waiting)).toBe("played")
    expect(grownOf(pastureOf(everSpan(waiting), waiting, 0).counts)).toBe(0)
    expect(everSpan(waiting)).toEqual({ from: day("2026-12-09"), through: day("2026-12-09") })
  })

  test("shows only plays before it, whatever walk-away was said of a day, and keeps them for when it begins earlier", () => {
    const waiting = ground({ began: day("2026-12-05"), walkedAway: new Set([day("2026-12-02"), day("2026-12-03"), day("2026-12-06")]), played: new Set([day("2026-12-03")]) })
    expect([day("2026-12-02"), day("2026-12-03"), day("2026-12-06")].map((each) => growthOn(each, waiting))).toEqual(["bare", "played", "walked-away"])
    expect(growthOn(day("2026-12-02"), { ...waiting, began: day("2026-12-01") })).toBe("walked-away")
  })

  test("says how many days are left until it begins, and none once it has", () => {
    expect(daysUntilBegun(ground({ began: day("2026-12-15") }))).toBe(6)
    expect(daysUntilBegun(ground({ began: day("2026-12-10") }))).toBe(1)
    expect(daysUntilBegun(ground({ began: day("2026-12-09") }))).toBe(0)
    expect(daysUntilBegun(ground({ began: day("2026-11-01") }))).toBe(0)
  })
})

describe("a stamp", () => {
  test("cannot be pressed on a day still growing, which may yet be played, but can once it is played or grown, or to be taken back", () => {
    expect(stampable(day("2026-12-09"), ground({ todayGrown: false }))).toBe(false)
    expect(stampable(day("2026-12-09"), ground({ todayGrown: true }))).toBe(true)
    expect(stampable(day("2026-12-09"), ground({ todayGrown: false, played: new Set([day("2026-12-09")]) }))).toBe(true)
    expect(stampable(day("2026-12-09"), ground({ todayGrown: false, walkedAway: new Set([day("2026-12-09")]) }))).toBe(true)
    expect(stampable(day("2026-11-30"), ground())).toBe(false)
  })

  test("is pressed as what its day is, played or not, and a second press takes it back", () => {
    expect(pressOn(day("2026-12-05"), ground())).toBe("unplayed")
    expect(pressOn(day("2026-12-05"), ground({ played: new Set([day("2026-12-05")]) }))).toBe("played")
    expect(pressOn(day("2026-12-05"), ground({ walkedAway: new Set([day("2026-12-05")]) }))).toBeUndefined()
  })
})

