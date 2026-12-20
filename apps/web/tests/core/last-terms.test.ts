import { describe, expect, test } from "bun:test"

import { recalledTermsAt, rememberPlayTerms, rememberTallyTerms } from "../../src/application/last-terms"
import type { IsoDate } from "../../src/core/calendar/calendar"
import type { PlayVenue } from "../../src/core/live-play/draft"
import type { ParlorId, ParlorIdentity } from "../../src/core/parlor/parlor"
import { exchangeOfStated } from "../../src/core/parlor/terms"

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

const typed = (kept: ReturnType<typeof device>, date: string, terms: typeof FOUR_YEN, gameKind: "pachinko" | "pachislot" = "pachinko") => rememberTallyTerms(kept, TODAY, { parlor: HERE, gameKind, date: day(date), terms })

const venueOf = (gameKind: "pachinko" | "pachislot", tokens: number, stated: string, replay: { paidOut: number; deducted: number }): PlayVenue => ({
  type: "parlor",
  parlor: { identity: HERE, name: "マレハン東京皇国第8支店", pools: [] },
  terms: { rental: { yen: 1000, tokens }, exchange: exchangeOfStated(gameKind, stated)!, replay },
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
    rememberPlayTerms(kept, { gameKind: "pachislot", date: day("2026-12-18"), venue: venueOf("pachislot", 46, "5.6", replay) })
    expect(recalledTermsAt(kept, HERE).pachislot).toEqual({ on: day("2026-12-18"), terms: { rentedPerThousand: 46, exchangedPerHundred: 5.6 }, replay })
    typed(kept, "2026-12-19", { rentedPerThousand: 46, exchangedPerHundred: 5.8 }, "pachislot")
    expect(recalledTermsAt(kept, HERE).pachislot).toEqual({ on: day("2026-12-19"), terms: { rentedPerThousand: 46, exchangedPerHundred: 5.8 }, replay })
    typed(kept, "2026-12-20", { rentedPerThousand: 200, exchangedPerHundred: 25 }, "pachislot")
    expect(recalledTermsAt(kept, HERE).pachislot?.replay).toBeUndefined()
  })

  test("are none of a play at no parlor, nor where what is kept does not read", () => {
    const kept = device()
    rememberPlayTerms(kept, { gameKind: "pachislot", date: TODAY, venue: { type: "none", terms: undefined } })
    expect(kept.lastTerms()).toBeUndefined()
    expect(recalledTermsAt(device("{"), HERE)).toEqual({})
    expect(recalledTermsAt(device(JSON.stringify({ "listed:here": { pachinko: { on: "2026-12-18", rentedPerThousand: 0, exchangedPerHundred: 28 } } })), HERE)).toEqual({})
  })
})
