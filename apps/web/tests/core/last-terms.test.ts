import { describe, expect, test } from "bun:test"

import { recalledTermsAt, rememberPlayTerms, rememberTallyTerms } from "../../src/application/last-terms"
import type { IsoDate } from "../../src/core/calendar/calendar"
import type { PlayVenue } from "../../src/core/live-play/draft"
import type { ParlorId, ParlorIdentity } from "../../src/core/parlor/parlor"
import { reportedTermsAt, reportMoved } from "../../src/core/parlor/last-terms"
import type { ReportedRates } from "../../src/core/parlor/reported-rates"
import type { SharedParlorId } from "../../src/core/parlor/shared"
import { exchangeOfStated } from "../../src/core/parlor/terms"
import { reportMovedText } from "../../src/ui/wording/parlor"

const HERE: ParlorIdentity = { type: "listed", id: "here" as ParlorId }
const THERE: ParlorIdentity = { type: "listed", id: "there" as ParlorId }
const day = (date: string): IsoDate => date as IsoDate
const TODAY = day("2026-12-20")

const FOUR_YEN = { rentedPerThousand: 250, exchangedPerHundred: 28.57143 }
const ONE_YEN = { rentedPerThousand: 1000, exchangedPerHundred: 114.285714 }

const device = (written?: string) => {
  const held: { written: string | undefined } = { written }
  return { lastTerms: () => held.written, setLastTerms: (now: string) => void (held.written = now) }
}

const typed = (kept: ReturnType<typeof device>, date: string, terms: typeof FOUR_YEN, gameKind: "pachinko" | "pachislot" = "pachinko", rates?: ReportedRates) => rememberTallyTerms(kept, rates, TODAY, { parlor: HERE, gameKind, date: day(date), terms })

const venueOf = (gameKind: "pachinko" | "pachislot", tokens: number, stated: string, replay: { paidOut: number; deducted: number }): PlayVenue => ({
  type: "parlor",
  parlor: { identity: HERE, name: "マレハン東京皇国第8支店", pools: [] },
  terms: { rental: { yen: 1000, tokens }, exchange: exchangeOfStated(gameKind, stated)!, replay },
})

const reporting = (tier: string, rentalTokens: number | undefined, exchange: string | undefined): ReportedRates =>
  new Map([["here" as SharedParlorId, { pachinko: new Map([[tier, { rentalTokens, exchange: exchange === undefined ? undefined : exchangeOfStated("pachinko", exchange), replay: undefined }]]) }]])

const movedIn = (kept: ReturnType<typeof device>, now: ReportedRates) => ((last) => (last === undefined ? undefined : reportMoved(last, reportedTermsAt(now, HERE, "pachinko", last.terms))))(recalledTermsAt(kept, HERE).pachinko)

describe("what players report otherwise than when a game was last on its terms", () => {
  test("is told where the report moved, and not of a broker's fee the terms had in them", () => {
    const kept = device()
    typed(kept, "2026-12-18", FOUR_YEN, "pachinko", reporting("4円", 250, "28"))
    expect(movedIn(kept, reporting("4円", 250, "28"))).toBeUndefined()
    const moved = movedIn(kept, reporting("4円", 250, "30"))
    expect(moved).toEqual({ rentedPerThousand: undefined, exchangedPerHundred: { from: 28, to: 30 } })
    expect(reportMovedText("pachinko", moved!)).toBe("報告レートが変わりました（28玉 → 30玉）")
    expect(reportMovedText("pachinko", movedIn(kept, reporting("4円", 200, "30"))!)).toBe("報告レートが変わりました（貸玉 250玉 → 200玉・交換 28玉 → 30玉）")
  })

  test("is nothing once used again, where the terms are the new ones already, or where either report is wanting", () => {
    const kept = device()
    typed(kept, "2026-12-18", FOUR_YEN, "pachinko", reporting("4円", 250, "28"))
    expect(movedIn(kept, reporting("4円", 250, undefined))).toBeUndefined()
    expect(movedIn(kept, reporting("1円", 1000, "120"))).toBeUndefined()
    typed(kept, "2026-12-19", FOUR_YEN, "pachinko", reporting("4円", 250, "30"))
    expect(movedIn(kept, reporting("4円", 250, "30"))).toBeUndefined()
    const before = device()
    typed(before, "2026-12-18", FOUR_YEN)
    expect(movedIn(before, reporting("4円", 250, "30"))).toBeUndefined()
    typed(before, "2026-12-19", { rentedPerThousand: 250, exchangedPerHundred: 30 }, "pachinko", reporting("4円", 250, "28"))
    expect(movedIn(before, reporting("4円", 250, "30"))).toBeUndefined()
  })

  test("stays to be told where the reports could not be read when it was used again", () => {
    const kept = device()
    typed(kept, "2026-12-18", FOUR_YEN, "pachinko", reporting("4円", 250, "28"))
    typed(kept, "2026-12-19", FOUR_YEN)
    expect(movedIn(kept, reporting("4円", 250, "30"))?.exchangedPerHundred).toEqual({ from: 28, to: 30 })
  })
})

describe("the terms a game was last on at a parlor", () => {
  test("are the last tally's of a day, then the next day's, a broker's fee in them", () => {
    const kept = device()
    typed(kept, "2026-12-18", FOUR_YEN)
    typed(kept, "2026-12-18", ONE_YEN)
    expect(recalledTermsAt(kept, HERE).pachinko?.terms).toEqual(ONE_YEN)
    typed(kept, "2026-12-19", FOUR_YEN)
    expect(recalledTermsAt(kept, HERE).pachinko?.terms).toEqual(FOUR_YEN)
    expect(recalledTermsAt(kept, HERE).pachislot).toBeUndefined()
    expect(recalledTermsAt(kept, THERE)).toEqual({})
  })

  test("are not an earlier day's typed in afterwards, and a day to come counts as today", () => {
    const kept = device()
    typed(kept, "2026-12-19", FOUR_YEN)
    typed(kept, "2026-12-01", ONE_YEN)
    expect(recalledTermsAt(kept, HERE).pachinko?.terms).toEqual(FOUR_YEN)
    typed(kept, "2027-12-19", ONE_YEN)
    typed(kept, "2026-12-20", FOUR_YEN)
    expect(recalledTermsAt(kept, HERE).pachinko?.terms).toEqual(FOUR_YEN)
  })

  test("go from a play followed live to a tally typed in and back, the replay's counts kept while the rental is the same", () => {
    const kept = device()
    const replay = { paidOut: 46, deducted: 50 }
    rememberPlayTerms(kept, undefined, { gameKind: "pachislot", date: day("2026-12-18"), venue: venueOf("pachislot", 46, "5.6", replay) })
    expect(recalledTermsAt(kept, HERE).pachislot).toEqual({ on: day("2026-12-18"), terms: { rentedPerThousand: 46, exchangedPerHundred: 5.6 }, replay, reported: undefined })
    typed(kept, "2026-12-19", { rentedPerThousand: 46, exchangedPerHundred: 5.8 }, "pachislot")
    expect(recalledTermsAt(kept, HERE).pachislot).toEqual({ on: day("2026-12-19"), terms: { rentedPerThousand: 46, exchangedPerHundred: 5.8 }, replay, reported: undefined })
    typed(kept, "2026-12-20", { rentedPerThousand: 200, exchangedPerHundred: 25 }, "pachislot")
    expect(recalledTermsAt(kept, HERE).pachislot?.replay).toBeUndefined()
  })

  test("are none of a play at no parlor, nor where what is kept does not read", () => {
    const kept = device()
    rememberPlayTerms(kept, undefined, { gameKind: "pachislot", date: TODAY, venue: { type: "none", terms: undefined } })
    expect(kept.lastTerms()).toBeUndefined()
    expect(recalledTermsAt(device("{"), HERE)).toEqual({})
    expect(recalledTermsAt(device(JSON.stringify({ "listed:here": { pachinko: { on: "2026-12-18", rentedPerThousand: 0, exchangedPerHundred: 28 } } })), HERE)).toEqual({})
  })
})
