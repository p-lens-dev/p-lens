import { describe, expect, test } from "bun:test"

import type { IsoDate } from "../../src/core/calendar/calendar"
import { decimal, ZERO } from "../../src/core/decimal/decimal"
import type { PlayId } from "../../src/core/play/play"
import { corrected } from "../../src/core/tally/correction"
import type { YenTally } from "../../src/core/tally/tally"

const yen = (amount: number) => decimal(BigInt(amount), 0)

const INFERRED = { value: yen(-2000), formulaId: "f", tokenRental: yen(4), tokenExchange: yen(25), spinPerformance: undefined }

const TALLY: YenTally = {
  id: "019a4e5c-7b10-7000-8000-000000000001" as PlayId,
  date: "2026-12-17" as IsoDate,
  gameKind: "pachinko",
  machine: "eテスト機",
  cabinetNumber: "12",
  theoreticalValue: undefined,
  parlor: undefined,
  outlay: yen(20000),
  takings: ZERO,
  settlement: { type: "cash-and-prizes" },
  told: { hours: yen(3), netJackpots: 2, inferred: INFERRED },
  posted: true,
  userMemo: "メモ",
}

const PARLOR = { identity: { type: "listed", id: "osm:way/1" }, name: "パーラー聖域", pools: [] } as unknown as NonNullable<YenTally["parlor"]>

const SAVINGS = { pool: undefined, drawn: yen(100), deposited: ZERO, redeemed: ZERO, tokenRental: yen(4), tokenExchange: yen(25) } as NonNullable<YenTally["savings"]>

describe("a tally corrected", () => {
  test("keeps everything the correction does not say", () => {
    expect(corrected(TALLY, { cabinetNumber: "13" })).toEqual({ ...TALLY, cabinetNumber: "13" })
  })

  test("loses what it was inferred to be worth with the machine or the sides that was weighed from, and nothing else told", () => {
    expect(corrected(TALLY, { outlay: yen(1) })?.told).toEqual({ hours: yen(3), netJackpots: 2, inferred: undefined })
    expect(corrected(TALLY, { machine: { name: "Lテスト機", gameKind: "pachislot" } })).toMatchObject({ machine: "Lテスト機", gameKind: "pachislot", told: { hours: yen(3), netJackpots: undefined, inferred: undefined } })
    expect(corrected({ ...TALLY, told: { hours: undefined, netJackpots: undefined, inferred: INFERRED } }, { takings: yen(1) })?.told).toBeUndefined()
  })

  test("keeps what it was inferred to be worth where the correction says again what the book has", () => {
    expect(corrected(TALLY, { outlay: yen(20000), hours: yen(3), cabinetNumber: "13" })?.told).toEqual(TALLY.told as NonNullable<YenTally["told"]>)
  })

  test("is refused where it holds tokens a correction cannot set right", () => {
    expect(corrected({ ...TALLY, handed: yen(100) }, { outlay: yen(1) })).toBeUndefined()
    expect(corrected({ ...TALLY, settlement: { type: "off-book-savings", cash: yen(100) } }, { outlay: yen(1) })).toBeUndefined()
  })

  test("with savings may have its sides set right, and not its day, its parlor or its game", () => {
    const tally = { ...TALLY, savings: SAVINGS }
    expect(corrected(tally, { outlay: yen(1), machine: { name: "eほか", gameKind: "pachinko" } })).toMatchObject({ outlay: yen(1), machine: "eほか", savings: SAVINGS })
    expect([corrected(tally, { date: "2026-12-16" as IsoDate }), corrected(tally, { parlor: PARLOR }), corrected(tally, { machine: { name: "L", gameKind: "pachislot" } })]).toEqual([undefined, undefined, undefined])
  })
})
