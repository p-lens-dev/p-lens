import { describe, expect, test } from "bun:test"

import { guessedMapping, missingOf, readGeneral, sheetOf, withColumn, type Mapping, type Sheet } from "../../../src/other-apps/general/csv-import"
import { signedWorthOf, signedYenOf } from "../../../src/other-apps/core/cells"
import { dec } from "../../support/values"
import { csvOf } from "../../../src/other-apps/core/csv"
import { tallyTableOf } from "../../../src/other-apps/general/csv-export"
import { importedTallyEntry } from "../../../src/other-apps/core/source-tally"
import { renderEntry } from "../../../src/core/journal/entry"
import type { IsoDate } from "../../../src/core/calendar/calendar"
import type { PlayId } from "../../../src/core/play/play"
import type { ParlorId } from "../../../src/core/parlor/parlor"
import type { TallyNotes } from "../../../src/core/report/tally-notes"

const sheet = (text: string): Sheet => ((read) => (read.ok ? read.value : { header: [], rows: [], width: 0 }))(sheetOf(text))

const FILE = "日付,ホール,機種名,投資額,回収額,収支,種類,台番,稼働時間,総回転数,大当たり,備考,タグ,天気\n2026年11月8日,マレハン東京皇国第8支店,流星の剣,\"¥8,000\",7500円,-500,P,123,2:30,163,2,朝一,\"イベント,朝一\",晴れ\n2026/11/9,名もなき店,星の舞踏,0,0,+63000,スロ,,,,,,,\n"

describe("a person's own CSV", () => {
  test("is read as a sheet, its first row the columns' names, and is nothing to take in with no row under them", () => {
    const read = sheet(FILE)
    expect([read.header.length, read.rows.length, read.width]).toEqual([14, 2, 14])
    expect(sheetOf("日付,投資\n")).toEqual({ ok: false, error: { type: "empty" } })
  })

  test("is first offered its columns as the fields their names usually head, each field once, the rest left out", () => {
    expect(guessedMapping(sheet(FILE))).toEqual(["date", "parlor", "machine", "outlay", "takings", "result", "gameKind", "cabinetNumber", "hours", "spins", "jackpots", "memo", "labels", undefined])
    expect(guessedMapping(sheet("日付,日付,ＭＥＭＯ,\n1,2,3,4\n"))).toEqual(["date", undefined, undefined, undefined])
  })

  test("takes a field from any other column it was chosen for, and says what a tally still lacks", () => {
    const mapping: Mapping = ["date", "outlay", undefined]
    expect(withColumn(mapping, 2, "outlay")).toEqual(["date", undefined, "outlay"])
    expect(withColumn(mapping, 0, undefined)).toEqual([undefined, "outlay", undefined])
    expect(missingOf([undefined, "outlay"])).toEqual(["date", "sides"])
    expect(missingOf(["date", "outlay", "takings"])).toEqual([])
    expect(missingOf(["date", "result"])).toEqual([])
  })

  test("is read by its mapping: what went in and came back where both are chosen, and what it came to left aside", () => {
    const read = readGeneral(sheet(FILE), guessedMapping(sheet(FILE)))
    expect(read.ok && read.value[0]).toEqual({
      date: "2026-11-08",
      parlor: { name: "マレハン東京皇国第8支店", code: "" },
      machine: { name: "流星の剣", code: "", maker: "" },
      cabinetNumber: "123",
      outlay: dec("8000"),
      takings: dec("7500"),
      memo: "朝一",
      hours: dec("2.5"),
      gameKind: "pachinko",
      countedSpins: 163,
      countedJackpots: 2,
      sourceLabels: ["イベント", "朝一"],
    } as never)
  })

  test("takes a loss as what went in and a gain as what came back where only what it came to is chosen", () => {
    const read = readGeneral(sheet(FILE), ["date", undefined, undefined, undefined, undefined, "result"])
    expect(read.ok && read.value.map((tally) => [tally.date, tally.outlay, tally.takings, tally.parlor.name, tally.gameKind])).toEqual([
      ["2026-11-08", dec("500"), dec("0"), "", undefined],
      ["2026-11-09", dec("0"), dec("63000"), "", undefined],
    ] as never)
  })

  test("takes in a theoretical value, signed, where a column is chosen for it, and none where its cell is empty", () => {
    const worthy = sheet("営業日,収支,期待値\n2026-11-08,-500,\"1,234.5\"\n2026-11-09,300,\n2026-11-10,0,-¥800\n")
    expect(guessedMapping(worthy)).toEqual(["date", "result", "theoreticalValue"])
    expect(guessedMapping(sheet("日付,理論値\n1,2\n"))).toEqual(["date", "theoreticalValue"])
    const read = readGeneral(worthy, guessedMapping(worthy))
    expect(read.ok && read.value.map((tally) => tally.theoreticalValue)).toEqual([dec("1234.5"), undefined, dec("-800")] as never)
    expect(readGeneral(sheet("日付,収支,期待値\n2026-11-08,-500,高い\n"), ["date", "result", "theoreticalValue"])).toEqual({
      ok: false,
      error: { type: "rows-unreadable", rows: [{ line: 2, fields: ["theoreticalValue"] }] },
    })
  })

  test("is refused whole where its mapping lacks what a tally needs or a row does not read", () => {
    expect(readGeneral(sheet(FILE), ["date", undefined, undefined, "outlay"])).toEqual({ ok: false, error: { type: "unmapped", missing: ["sides"] } })
    expect(readGeneral(sheet("日,収支,種別,時間\n2026/13/1,勝ち,麻雀,長い\n"), ["date", "result", "gameKind", "hours"])).toEqual({
      ok: false,
      error: { type: "rows-unreadable", rows: [{ line: 2, fields: ["date", "result", "gameKind", "hours"] }] },
    })
  })
})

const NOTES: TallyNotes = {
  aside: { clock: undefined, spinPerformance: undefined, realBorder: undefined, sender: undefined, netCounts: undefined, posted: undefined },
  playSeconds: undefined,
  netJackpots: undefined,
  netSpins: undefined,
  netRegularSpins: undefined,
  netGames: undefined,
  netAts: undefined,
  netBonuses: undefined,
  userMemo: undefined,
  carriedIn: undefined,
  inferredFormula: undefined,
  tokenRental: undefined,
  tokenExchange: undefined,
  inferredSpinPerformance: undefined,
}

describe("a CSV 汎用形式's export wrote", () => {
  const exported = csvOf(
    tallyTableOf(
      [
        {
          tally: { id: "one" as PlayId, date: "2026-11-08" as IsoDate, description: "", parlorId: "p-1" as ParlorId, gameKind: "pachinko", machine: "流星の剣", cabinetNumber: "123", importedFrom: undefined, userMemo: undefined, theoreticalValue: undefined, inferredValue: undefined },
          parlorName: "マレハン東京皇国第8支店",
          machineName: "流星の剣",
          maker: undefined,
          labels: ["イベント", "朝一"],
          tokenCommodity: undefined,
          notes: { ...NOTES, netSpins: 800, netRegularSpins: 650, netJackpots: 4 },
          sides: { spent: dec("8000"), won: dec("7500") },
          actual: dec("-500"),
        },
        {
          tally: { id: "two" as PlayId, date: "2026-11-09" as IsoDate, description: "", parlorId: undefined, gameKind: "pachislot", machine: undefined, cabinetNumber: undefined, importedFrom: undefined, userMemo: undefined, theoreticalValue: undefined, inferredValue: undefined },
          parlorName: "名もなき店",
          machineName: "星の舞踏",
          maker: undefined,
          labels: [],
          tokenCommodity: undefined,
          notes: { ...NOTES, netGames: 1200, netAts: 2, netBonuses: 1 },
          sides: { spent: dec("20000"), won: dec("0") },
          actual: dec("-20000"),
        },
      ],
      {},
      [],
      new Map([["one" as PlayId, "据え置き"]]),
    ),
  )

  test("is read back as it was written, each column taken in as the field it names", () => {
    const read = readGeneral(sheet(exported), guessedMapping(sheet(exported)))
    expect(
      read.ok &&
        read.value.map((tally) => [tally.parlor.name, tally.parlorId, tally.gameKind, tally.countedSpins, tally.countedRegularSpins, tally.countedJackpots, tally.countedBonuses, tally.sourceLabels, tally.memo]),
    ).toEqual([
      ["マレハン東京皇国第8支店", "p-1", "pachinko", 800, 650, 4, undefined, ["イベント", "朝一"], "据え置き"],
      ["名もなき店", undefined, "pachislot", 1200, undefined, 2, 1, [], ""],
    ] as never)
  })

  test("writes its counts as the tags they were read from, and its parlor's id only where the book has that parlor", () => {
    const read = readGeneral(sheet(exported), guessedMapping(sheet(exported)))
    const [first, second] = read.ok ? read.value : []
    const parlor = { identity: { type: "listed", id: "p-1" as ParlorId }, name: "マレハン東京皇国第8支店", pools: [] } as const
    const tied = renderEntry(importedTallyEntry({ id: "x" as PlayId, from: "csv", source: first as never, machine: undefined, parlor, inferred: undefined }))
    expect(tied).toContain("parlor-id: p-1")
    expect(tied).toContain("net-spins: 800, net-regular-spins: 650, net-jackpots: 4")
    expect(renderEntry(importedTallyEntry({ id: "x" as PlayId, from: "csv", source: first as never, machine: undefined, parlor: undefined, inferred: undefined }))).not.toContain("parlor-id")
    expect(renderEntry(importedTallyEntry({ id: "y" as PlayId, from: "csv", source: second as never, machine: undefined, parlor: undefined, inferred: undefined }))).toContain("net-games: 1200, net-ats: 2, net-bonuses: 1")
  })
})

describe("a theoretical value in yen as typed into a cell", () => {
  test("is signed as a result is, and may have a fraction", () => {
    expect([signedWorthOf("1,234.5"), signedWorthOf("-¥800"), signedWorthOf("−0.25円"), signedWorthOf("+63")]).toEqual([dec("1234.5"), dec("-800"), dec("-0.25"), dec("63")])
    expect([signedWorthOf(""), signedWorthOf("高い"), signedWorthOf("1."), signedWorthOf(".5")]).toEqual([undefined, undefined, undefined, undefined])
  })
})

describe("a result in yen as typed into a cell", () => {
  test("is signed, with its commas, its yen sign or 円 and a typeset minus allowed", () => {
    expect([signedYenOf("-500"), signedYenOf("+63,000"), signedYenOf("−1200"), signedYenOf("-¥1,000"), signedYenOf("¥-1,000"), signedYenOf("300円"), signedYenOf("0")]).toEqual([dec("-500"), dec("63000"), dec("-1200"), dec("-1000"), dec("-1000"), dec("300"), dec("0")])
    expect([signedYenOf(""), signedYenOf("勝ち"), signedYenOf("1.5")]).toEqual([undefined, undefined, undefined])
  })
})
