import { describe, expect, test } from "bun:test"

import type { IsoDate } from "../../src/core/calendar/calendar"
import { renderEntry, type Entry } from "../../src/core/journal/entry"
import { madeAll, makingOf, nextDayOf, openingOf, type Making, type SampleOrder } from "../../src/sample-book/core/book"
import type { DayPlayed } from "../../src/sample-book/core/day"
import { drawsFrom, type Draws } from "../../src/sample-book/core/draws"
import * as Pachinko from "../../src/sample-book/core/pachinko"
import * as Pachislot from "../../src/sample-book/core/pachislot"
import { settingLevelOf } from "../../src/sample-book/core/pachislot/setting-level"
import { sampleParlorsOf } from "../../src/sample-book/core/parlors"
import { breaksOf, daysBetween, daysFrom, playDaysOf, threeYearsTo } from "../../src/sample-book/core/schedule"
import type { Sitting, SittingTerms } from "../../src/sample-book/core/sitting"
import { homewardOf, keepsSavings, playDaysFor, reachOf, takingsOf, type Stance } from "../../src/sample-book/core/stance"
import { sampleTitleOf } from "../../src/sample-book/core/title"
import { LINEUP, PACHINKO_SEAT, PACHISLOT_SEAT, PARLOR_LIST, playIdOn } from "./fixtures"

const FROM = "2024-01-01" as IsoDate

const THROUGH = "2024-06-30" as IsoDate

const TOKYO = { latitude: 35.6, longitude: 139.7 }

const orderOf = (seed: string, gameKind: SampleOrder["gameKind"] = "pachinko", stance: Stance = "pro"): SampleOrder => ({
  from: FROM,
  through: THROUGH,
  gameKind,
  stance,
  parlors: sampleParlorsOf(PARLOR_LIST, TOKYO, reachOf(stance), FROM, THROUGH, drawsFrom(seed))[0].parlors,
  lineup: LINEUP,
  seed,
  playIdOn,
})

const daysOf = (order: SampleOrder): readonly DayPlayed[] => {
  const walk = (making: Making, played: readonly DayPlayed[]): readonly DayPlayed[] => {
    if (madeAll(making)) return played
    const next = nextDayOf(order, making)
    if (!next.ok) throw new Error(JSON.stringify(next.error))
    return walk(next.value.making, next.value.day === undefined ? played : [...played, next.value.day])
  }
  return walk(makingOf(order), [])
}

const tagOf = (entry: Entry, tag: string): string | undefined => entry.tags.find(([name]) => name === tag)?.[1]

const replayedOf = (entry: Entry): number =>
  -entry.postings.flatMap((posting) => (posting.kind === "balancing" ? [] : [posting])).filter((posting) => posting.account.startsWith("資産:貯") && posting.amount.quantity.mantissa < 0n).reduce((sum, posting) => sum + Number(posting.amount.quantity.mantissa), 0) -
  Math.max(0, Number(tagOf(entry, "carried-in") ?? "0") - Number(tagOf(entry, "carried-out") ?? "0"))

const tallies = (days: readonly DayPlayed[]): readonly Entry[] => days.flatMap((day) => day.entries.filter((entry) => tagOf(entry, "play-id") !== undefined))

describe("the days a sample book is played on", () => {
  test("run three to five played and two to four rested, weekends among them", () => {
    const [days] = playDaysOf("2024-01-01" as IsoDate, "2026-12-31" as IsoDate, drawsFrom("days"))
    const gaps = days.slice(1).map((day, index) => daysBetween(days[index] as IsoDate, day))
    expect(gaps.every((gap) => gap === 1 || (gap >= 3 && gap <= 5))).toBe(true)
    const perWeek = (days.length / daysBetween("2024-01-01" as IsoDate, "2026-12-31" as IsoDate)) * 7
    expect(perWeek).toBeGreaterThan(3.8)
    expect(perWeek).toBeLessThan(5)
    expect(new Set(days.map((day) => new Date(`${day}T00:00:00Z`).getUTCDay())).size).toBe(7)
  })

  test("take lunch at noon for half an hour to three quarters, and a quarter of an hour's rest at three, on a whole day", () => {
    Array.from({ length: 50 }, (_, index) => breaksOf(drawsFrom(`breaks-${String(index)}`))[0]).forEach(([lunch, rest]) => {
      expect(lunch?.at).toBe(12 * 60)
      expect(lunch?.minutes).toBeGreaterThanOrEqual(30)
      expect(lunch?.minutes).toBeLessThanOrEqual(45)
      expect(rest).toEqual({ at: 15 * 60, minutes: 15 })
    })
  })

  test("are three years to the day", () => {
    expect(threeYearsTo("2026-10-17" as IsoDate)).toBe("2023-10-18" as IsoDate)
    expect(threeYearsTo("2028-02-29" as IsoDate)).toBe("2025-03-01" as IsoDate)
  })
})

describe("the parlors a sample book plays at", () => {
  test("are eight or nine of the prefecture the device is in, nearest first", () => {
    const [{ area, parlors }] = sampleParlorsOf(PARLOR_LIST, TOKYO, "prefecture", FROM, THROUGH, drawsFrom("parlors"))
    expect(area).toEqual({ type: "prefecture", prefecture: "東京都" })
    expect(parlors.length).toBeGreaterThanOrEqual(8)
    expect(parlors.length).toBeLessThanOrEqual(9)
    expect(parlors.every((sample) => sample.parlor.name.startsWith("東京都"))).toBe(true)
    expect(parlors[0]?.parlor.name).toBe("東京都ホール0")
    expect(parlors.map((sample) => sample.pull).slice(0, 4)).toEqual([5, 3, 2, 1])
  })

  test("are, for one who travels, the four nearest and eight more about the region, 北海道 and 沖縄 each alone", () => {
    const [{ area, parlors }] = sampleParlorsOf(PARLOR_LIST, TOKYO, "region", FROM, THROUGH, drawsFrom("region"))
    expect(area).toEqual({ type: "region", region: "関東" })
    expect(parlors.length).toBe(12)
    expect(parlors.slice(0, 4).map((sample) => sample.parlor.name)).toEqual(["東京都ホール0", "東京都ホール1", "東京都ホール2", "東京都ホール3"])
    expect(parlors.map((sample) => sample.pull)).toEqual([5, 3, 2, 1, 1, 1, 1, 1, 1, 1, 1, 1])
    const across = Array.from({ length: 10 }, (_, index) => sampleParlorsOf(PARLOR_LIST, TOKYO, "region", FROM, THROUGH, drawsFrom(`region-${String(index)}`))[0].parlors).flat()
    expect(across.some((sample) => sample.parlor.name.startsWith("神奈川県"))).toBe(true)
    const northern = (prefecture: "北海道" | "青森県", index: number, latitude: number): (typeof PARLOR_LIST)[number] => ({ ...PARLOR_LIST[0], id: `${prefecture}-${String(index)}`, name: `${prefecture}ホール${String(index)}`, prefecture, location: { latitude, longitude: 141.3 } }) as (typeof PARLOR_LIST)[number]
    const sapporo = [...Array.from({ length: 14 }, (_, index) => northern("北海道", index, 43 + index * 0.01)), ...Array.from({ length: 5 }, (_, index) => northern("青森県", index, 40.8))]
    expect(sampleParlorsOf(sapporo, { latitude: 43, longitude: 141.3 }, "region", FROM, THROUGH, drawsFrom("north"))[0].parlors.every((sample) => sample.parlor.name.startsWith("北海道"))).toBe(true)
  })

  test("are, for one who stays near home, the five or six nearest, wherever the prefecture's border runs", () => {
    const [{ area, parlors }] = sampleParlorsOf(PARLOR_LIST, { latitude: 35.31, longitude: 139.7 }, "nearby", FROM, THROUGH, drawsFrom("nearby"))
    expect(area).toEqual({ type: "nearby" })
    expect(parlors.length).toBeGreaterThanOrEqual(5)
    expect(parlors.length).toBeLessThanOrEqual(6)
    expect(parlors.slice(0, 3).every((sample) => sample.parlor.name.startsWith("神奈川県"))).toBe(true)
    expect(parlors.slice(3).every((sample) => sample.parlor.name.startsWith("東京都"))).toBe(true)
  })

  test("are chosen from every parlor in the country in a moment, a name two parlors share kept once", () => {
    const many = Array.from({ length: 8000 }, (_, index) => ({ ...PARLOR_LIST[index % PARLOR_LIST.length], id: `many-${String(index)}`, name: `ホール${String(index % 7000)}`, prefecture: index % 2 === 0 ? "東京都" : "大阪府" }) as (typeof PARLOR_LIST)[number])
    const started = performance.now()
    const [{ parlors }] = sampleParlorsOf(many, TOKYO, "region", FROM, THROUGH, drawsFrom("many"))
    expect(performance.now() - started).toBeLessThan(500)
    expect(new Set(parlors.map((sample) => sample.parlor.name)).size).toBe(parlors.length)
  })

  test("exchange at 25 to 33 balls for ¥100, their pachislot corner at the same step in medals, 等価 and 28 the most in 関東", () => {
    const parlors = Array.from({ length: 40 }, (_, index) => sampleParlorsOf(PARLOR_LIST, TOKYO, "prefecture", FROM, THROUGH, drawsFrom(`exchange-${String(index)}`))[0].parlors).flat()
    const balls = parlors.map((sample) => sample.corners.pachinko.terms.exchange.tokens)
    expect(balls.every((tokens) => [250, 275, 280, 300, 330].includes(tokens))).toBe(true)
    expect(parlors.every((sample) => sample.corners.pachislot.terms.exchange.tokens === sample.corners.pachinko.terms.exchange.tokens * 2)).toBe(true)
    expect(balls.filter((tokens) => tokens === 250 || tokens === 280).length / balls.length).toBeGreaterThan(0.6)
  })

  test("are of a prefecture with enough of them where the device does not know where it is", () => {
    const [{ parlors }] = sampleParlorsOf(PARLOR_LIST, undefined, "prefecture", FROM, THROUGH, drawsFrom("anywhere"))
    expect(parlors.every((sample) => sample.parlor.name.startsWith("東京都"))).toBe(true)
  })
})

describe("a sample book's days", () => {
  const order = orderOf("seed")
  const days = daysOf(order)

  test("are the same from the same seed", () => {
    expect(daysOf(orderOf("seed")).flatMap((day) => day.entries.map(renderEntry))).toEqual(days.flatMap((day) => day.entries.map(renderEntry)))
    expect(daysOf(orderOf("other")).flatMap((day) => day.entries.map(renderEntry))).not.toEqual(days.flatMap((day) => day.entries.map(renderEntry)))
  })

  test("begin at ten, end between six and nine, and sit at one machine mostly, now and then more, none before it was out", () => {
    expect(days.length).toBeGreaterThan(80)
    days.forEach((day) => {
      const entries = day.entries.filter((entry) => tagOf(entry, "play-id") !== undefined)
      expect(entries.length).toBeGreaterThanOrEqual(1)
      expect(entries.length).toBeLessThanOrEqual(5)
      expect(tagOf(entries[0] as Entry, "started")).toBe("10:00")
      const finished = tagOf(entries.at(-1) as Entry, "finished") ?? ""
      expect(finished <= "21:00").toBe(true)
      expect(new Set(day.machines).size).toBe(day.machines.length)
      day.machines.forEach((name) =>
        expect(((LINEUP.pachinko.find((machine) => machine.name === name) ?? LINEUP.pachislot.find((machine) => machine.name === name))?.releasedOn ?? "9999") <= day.date).toBe(true),
      )
    })
    expect(days.some((day) => day.machines.length >= 2)).toBe(true)
    expect(days.filter((day) => day.machines.length === 1).length).toBeGreaterThan(days.length / 2)
  })

  test("replay no more than a day's cap, spend cash, carry tokens from machine to machine, and now and then exchange for prizes", () => {
    const replays = days.map((day) => day.entries.filter((entry) => tagOf(entry, "play-id") !== undefined).reduce((sum, entry) => sum + replayedOf(entry), 0))
    expect(replays.every((replayed) => replayed >= 0 && replayed <= 2000)).toBe(true)
    expect(replays.some((replayed) => replayed > 0)).toBe(true)
    const rendered = tallies(days).map(renderEntry).join("\n")
    expect(rendered).toContain("資産:現金")
    expect(rendered).toContain("carried-in:")
    expect(days.flatMap((day) => day.entries).some((entry) => entry.description.endsWith("景品交換"))).toBe(true)
  })

  test("never raise cash, and describe every tally by its parlor and machine", () => {
    days
      .flatMap((day) => day.entries)
      .forEach((entry) => {
        entry.postings.flatMap((posting) => (posting.kind === "balancing" ? [] : [posting])).filter((posting) => posting.account === "資産:現金").forEach((posting) => expect(posting.amount.quantity.mantissa < 0n).toBe(true))
      })
    tallies(days).forEach((entry) => expect(entry.description).toMatch(/^.+ホール\d+ \| .+ \d+番台$/))
  })
})

describe("a sample book of one game", () => {
  test("declares and plays that game's pools alone", () => {
    const pachinko = orderOf("one", "pachinko")
    expect(openingOf(pachinko).declarations).toContain("資産:貯玉")
    expect(openingOf(pachinko).declarations).not.toContain("メダル")
    expect(daysOf(pachinko).flatMap((day) => day.entries.map(renderEntry)).join("\n")).not.toContain("メダル")
    const pachislot = orderOf("one", "pachislot")
    expect(openingOf(pachislot).declarations).not.toContain("資産:貯玉")
    expect(daysOf(pachislot).every((day) => day.machines.every((name) => name.startsWith("S")))).toBe(true)
  })
})

describe("a professional's days", () => {
  test("are about 252 days out a year, a tenth of them coming home with nothing played", () => {
    const perYear = playDaysFor("pro", "2024-01-01" as IsoDate, "2053-12-31" as IsoDate, drawsFrom("pro-days"))[0].length / 30
    expect(perYear).toBeGreaterThan(252 * 0.9 - 6)
    expect(perYear).toBeLessThan(252 * 0.9 + 6)
  })
})

describe("a semi-professional's days", () => {
  test("come about three a week: two or three played and three or four rested", () => {
    const [days] = playDaysFor("semi-pro", "2024-01-01" as IsoDate, "2053-12-31" as IsoDate, drawsFrom("semi-pro-days"))
    const gaps = days.slice(1).map((day, index) => daysBetween(days[index] as IsoDate, day))
    expect(gaps.every((gap) => gap === 1 || gap === 4 || gap === 5)).toBe(true)
    expect(days.length / 30).toBeGreaterThan(152 - 6)
    expect(days.length / 30).toBeLessThan(152 + 6)
  })
})

describe("a semi-professional's day", () => {
  test("ends after five machines seen through in a row, as no one else's does", () => {
    const draws = drawsFrom("home")
    expect(homewardOf("semi-pro", "saw-through", 4, draws)[0]).toBe(false)
    expect(homewardOf("semi-pro", "saw-through", 5, draws)[0]).toBe(true)
    expect(homewardOf("pro", "saw-through", 5, draws)[0]).toBe(false)
  })
})

describe("one who plays for fun", () => {
  const isWeekend = (date: IsoDate): boolean => [0, 6].includes(new Date(`${date}T00:00:00Z`).getUTCDay())

  test("plays one or two days a week, weekends far more often", () => {
    const [played] = playDaysFor("enjoy", "2024-01-01" as IsoDate, "2033-12-31" as IsoDate, drawsFrom("enjoy-days"))
    const perWeek = played.length / (daysBetween("2024-01-01" as IsoDate, "2033-12-31" as IsoDate) / 7)
    expect(perWeek).toBeGreaterThan(1.3)
    expect(perWeek).toBeLessThan(1.7)
    expect(played.filter(isWeekend).length).toBeGreaterThan(played.length / 2)
  })

  test("goes home after giving up and after winning enough, and keeps no savings", () => {
    const draws = drawsFrom("home")
    expect(homewardOf("enjoy", "gave-up", 0, draws)[0]).toBe(true)
    expect(homewardOf("enjoy", "won-enough", 0, draws)[0]).toBe(true)
    expect(homewardOf("border", "gave-up", 0, draws)[0]).toBe(false)
    expect(takingsOf("enjoy", "pachinko").enoughWon).toBe(3000)
    expect(takingsOf("enjoy", "pachislot").enoughWon).toBe(600)
    expect(takingsOf("pro", "pachinko")).toEqual({ enoughWon: undefined, mindsHand: false })
    expect(keepsSavings("enjoy")).toBe(false)
  })

  const days = daysOf(orderOf("enjoy", "pachinko", "enjoy"))

  test("plays weekday evenings and weekend afternoons, at three machines at most, exchanging every token the day it is won", () => {
    expect(days.length).toBeGreaterThan(20)
    days.forEach((day) => {
      const entries = day.entries.filter((entry) => tagOf(entry, "play-id") !== undefined)
      const started = tagOf(entries[0] as Entry, "started") ?? ""
      expect(started >= (isWeekend(day.date) ? "12:00" : "17:00")).toBe(true)
      expect(entries.length).toBeLessThanOrEqual(3)
      entries.forEach((entry) => expect(replayedOf(entry) === 0).toBe(true))
    })
    expect(days.filter((day) => day.entries.some((entry) => entry.description.endsWith("景品交換"))).length).toBeGreaterThan(days.length / 3)
  })
})

describe("fodder's days", () => {
  const isWeekend = (date: IsoDate): boolean => [0, 6].includes(new Date(`${date}T00:00:00Z`).getUTCDay())
  const days = daysOf(orderOf("fodder", "pachinko", "fodder"))

  test("are weekday evenings from five, over by a quarter to eleven, and weekends from ten", () => {
    expect(days.length).toBeGreaterThan(30)
    days.forEach((day) => {
      const entries = day.entries.filter((entry) => tagOf(entry, "play-id") !== undefined)
      const started = tagOf(entries[0] as Entry, "started") ?? ""
      if (isWeekend(day.date)) expect(started).toBe("10:00")
      else expect(started >= "17:00").toBe(true)
      expect((tagOf(entries.at(-1) as Entry, "finished") ?? "") <= "22:45").toBe(true)
    })
  })

  test("fall on the days with a 7 or an 8 and after payday more often than on others, and before payday less", () => {
    const [played] = playDaysFor("fodder", "2024-01-01" as IsoDate, "2029-12-31" as IsoDate, drawsFrom("fodder-days"))
    const weekdays = daysFrom("2024-01-01" as IsoDate, "2029-12-31" as IsoDate).filter((date) => !isWeekend(date))
    const rateOn = (days: readonly number[]): number => ((all) => all.filter((date) => played.includes(date)).length / all.length)(weekdays.filter((date) => days.includes(Number(date.slice(8, 10)))))
    const plain = rateOn([1, 2, 3, 4, 5, 6, 9, 10, 11, 12, 13, 14, 15, 16])
    expect(plain).toBeGreaterThan(0.15)
    expect(plain).toBeLessThan(0.25)
    expect(rateOn([7, 8])).toBeGreaterThan(plain * 2.4)
    expect(rateOn([25, 26])).toBeGreaterThan(plain * 1.2)
    expect(rateOn([19, 20, 21, 22, 23, 24])).toBeLessThan(plain * 0.75)
  })
})

describe("a pachislot machine's setting level", () => {
  const level = (settingLevel: number) => ({ settingLevel, payoutRate: 1, bonuses: [], combinedOneIn: 100 })
  const drawnOf = (stance: Stance): readonly number[] =>
    Array.from({ length: 1000 }).reduce<readonly [readonly number[], Draws]>(
      ([seen, draws]) => {
        const [figures, next] = settingLevelOf(stance, [1, 2, 3, 4, 5, 6].map(level), draws)
        return [[...seen, figures?.settingLevel ?? 0], next]
      },
      [[], drawsFrom(`levels:${stance}`)],
    )[0]

  test("is one of those the stance sits at: a professional 1 to 6, a semi-professional 1 to 6, a border player 1 to 4, fodder 1 to 4", () => {
    expect([...new Set(drawnOf("pro"))].toSorted()).toEqual([1, 2, 3, 4, 5, 6])
    expect(drawnOf("pro").filter((settingLevel) => settingLevel >= 5).length).toBeGreaterThan(720)
    expect([...new Set(drawnOf("semi-pro"))].toSorted()).toEqual([1, 2, 3, 4, 5, 6])
    expect([...new Set(drawnOf("border"))].toSorted()).toEqual([1, 2, 3, 4])
    expect([...new Set(drawnOf("fodder"))].toSorted()).toEqual([1, 2, 3, 4])
    expect([...new Set(drawnOf("enjoy"))].toSorted()).toEqual([1, 2, 3, 4])
    expect(drawnOf("enjoy").filter((settingLevel) => settingLevel === 4).length).toBeLessThan(45)
  })

  test("is mostly 1 or 2 for fodder, and 3 or 4 now and then", () => {
    const high = drawnOf("fodder").filter((settingLevel) => settingLevel >= 3).length
    expect(high).toBeGreaterThan(50)
    expect(high).toBeLessThan(160)
  })

  test("is the nearest the stance centres on where the machine has none it sits at", () => {
    expect(settingLevelOf("border", [1, 6].map(level), drawsFrom("none"))[0]?.settingLevel).toBe(1)
    expect(settingLevelOf("fodder", [5, 6].map(level), drawsFrom("none"))[0]?.settingLevel).toBe(5)
  })
})

describe("a sitting, played out many times", () => {
  const sittingsOf = (sit: (draws: Draws) => readonly [Sitting, Draws], count: number): readonly Sitting[] =>
    Array.from({ length: count }).reduce<readonly [readonly Sitting[], Draws]>(
      ([made, draws]) => {
        const [sitting, next] = sit(draws)
        return [[...made, sitting], next]
      },
      [[], drawsFrom("sittings")],
    )[0]
  const netOf = (sittings: readonly Sitting[]): number => sittings.flatMap((sitting) => sitting.stretches).reduce((sum, stretch) => sum + stretch.won - stretch.shot, 0)
  const worthOf = (sittings: readonly Sitting[]): number => sittings.reduce((sum, sitting) => sum + sitting.valueAtExchange, 0)

  const pachinkoTerms = (stance: Stance): SittingTerms => ({ minutes: 480, tokensPerThousand: 250, tokenValue: 4, ownAvailable: 0, givingUpAfter: 7000, stance, takings: takingsOf(stance, "pachinko"), last: false })
  const pachislotTerms = (stance: Stance): SittingTerms => ({ minutes: 480, tokensPerThousand: 50, tokenValue: 20, ownAvailable: 0, givingUpAfter: undefined, stance, takings: takingsOf(stance, "pachislot"), last: false })

  test("at pachinko comes to its theoretical value at 等価", () => {
    const sittings = sittingsOf((draws) => Pachinko.sittingOf(PACHINKO_SEAT, pachinkoTerms("semi-pro"), draws), 2000)
    expect(netOf(sittings) * 4).toBeGreaterThan(worthOf(sittings) * 0.7)
    expect(netOf(sittings) * 4).toBeLessThan(worthOf(sittings) * 1.3)
  })

  test("at pachinko spins as far from the border as the stance sits", () => {
    const spinsOf = (stance: Stance): readonly number[] => sittingsOf((draws) => Pachinko.sittingOf(PACHINKO_SEAT, pachinkoTerms(stance), draws), 300).map((sitting) => sitting.spinPerformance ?? 0)
    expect(spinsOf("pro").every((spins) => spins >= 14.9 && spins <= 24.1)).toBe(true)
    expect(spinsOf("border").every((spins) => spins >= 15.9 && spins <= 19.1)).toBe(true)
    expect(spinsOf("enjoy").every((spins) => spins >= 12.9 && spins <= 17.1)).toBe(true)
    const fodder = spinsOf("fodder")
    expect(fodder.every((spins) => spins >= 11.9 && spins <= 19.1)).toBe(true)
    expect(fodder.filter((spins) => spins > 16.1).length).toBeGreaterThan(10)
    expect(fodder.filter((spins) => spins > 16.1).length).toBeLessThan(60)
  })

  test("at pachinko a professional leaves a machine under its border once ¥5,000 to ¥10,000 has gone into it, gets up from no other, and fodder never sees through one", () => {
    const pro = sittingsOf((draws) => Pachinko.sittingOf(PACHINKO_SEAT, pachinkoTerms("pro"), draws), 500)
    const poor = pro.filter((sitting) => (sitting.spinPerformance ?? 0) < 18)
    expect(poor.length).toBeGreaterThan(15)
    poor.forEach((sitting) => {
      expect(sitting.leaving).toBe("saw-through")
      expect(sitting.stretches.reduce((sum, stretch) => sum + stretch.shot, 0)).toBeGreaterThanOrEqual(1250 - 20)
      expect(sitting.stretches.reduce((sum, stretch) => sum + stretch.shot, 0)).toBeLessThanOrEqual(2500 + 20)
    })
    expect(pro.filter((sitting) => (sitting.spinPerformance ?? 0) >= 23).every((sitting) => sitting.leaving === "closing")).toBe(true)
    const fodder = sittingsOf((draws) => Pachinko.sittingOf(PACHINKO_SEAT, pachinkoTerms("fodder"), draws), 500)
    expect(fodder.some((sitting) => sitting.leaving === "saw-through")).toBe(false)
  })

  test("at pachinko reads a machine more kindly with a hand of balls, whose border is lower where renting costs more than exchanging pays", () => {
    const cornered = (ownAvailable: number): SittingTerms => ({ ...pachinkoTerms("semi-pro"), tokenValue: 1000 / 280, ownAvailable })
    const poorOf = (ownAvailable: number): number =>
      sittingsOf((draws) => Pachinko.sittingOf(PACHINKO_SEAT, cornered(ownAvailable), draws), 500).filter((sitting) => sitting.leaving === "saw-through" && sitting.stretches.reduce((sum, stretch) => sum + stretch.shot, 0) <= 2520).length
    expect(poorOf(0)).toBeGreaterThan(poorOf(10000) + 30)
  })

  test("at pachislot a semi-professional plays setting level 1, which its zones give away, for ¥5,000 to ¥10,000 before leaving it", () => {
    const sittings = sittingsOf((draws) => Pachislot.sittingOf(PACHISLOT_SEAT, pachislotTerms("semi-pro"), draws), 500)
    const lowest = sittings.filter((sitting) => sitting.valueAtExchange < 0 && sitting.leaving === "saw-through")
    expect(lowest.length).toBeGreaterThan(10)
    lowest.forEach((sitting) => {
      expect(sitting.stretches.reduce((sum, stretch) => sum + stretch.shot, 0)).toBeGreaterThanOrEqual(250 - 5)
      expect(sitting.stretches.reduce((sum, stretch) => sum + stretch.shot, 0)).toBeLessThanOrEqual(500 + 5)
    })
    expect(sittings.some((sitting) => sitting.leaving === "run-over")).toBe(false)
  })

  test("at pachislot a professional plays setting level 1 for ¥5,000 to ¥10,000 before leaving it, and gets up from setting level 6 only as the day ends", () => {
    const sittings = sittingsOf((draws) => Pachislot.sittingOf(PACHISLOT_SEAT, pachislotTerms("pro"), draws), 1000)
    const lowest = sittings.filter((sitting) => sitting.valueAtExchange < 0 && sitting.leaving === "saw-through")
    expect(lowest.length).toBeGreaterThan(5)
    lowest.forEach((sitting) => {
      expect(sitting.stretches.reduce((sum, stretch) => sum + stretch.shot, 0)).toBeGreaterThanOrEqual(250 - 5)
      expect(sitting.stretches.reduce((sum, stretch) => sum + stretch.shot, 0)).toBeLessThanOrEqual(500 + 5)
    })
    expect(sittings.some((sitting) => sitting.leaving === "run-over")).toBe(false)
  })

  test("at pachislot comes to its theoretical value", () => {
    const sittings = sittingsOf((draws) => Pachislot.sittingOf(PACHISLOT_SEAT, { ...pachislotTerms("fodder"), last: true }, draws), 2000)
    const net = netOf(sittings) * 20
    const worth = worthOf(sittings)
    expect(Math.abs(net - worth)).toBeLessThan(Math.abs(worth) * 0.3)
  })
})

describe("a sample book's title", () => {
  test("is its stance's rank and サンプル帳簿, with no picture before it", () => {
    expect(sampleTitleOf("pro")).toBe("Sサンプル帳簿")
    expect(sampleTitleOf("border")).toBe("Bサンプル帳簿")
    expect(sampleTitleOf("enjoy")).toBe("Dサンプル帳簿")
    expect(sampleTitleOf("fodder")).toBe("Eサンプル帳簿")
  })
})
