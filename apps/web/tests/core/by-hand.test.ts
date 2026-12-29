import { describe, expect, test } from "bun:test"

import type { IsoDate } from "../../src/core/calendar/calendar"
import { byHandElsewhere, byHandIn } from "../../src/core/journal/by-hand"
import { NOTHING_BY_HAND, renderEntry, renderEntryKeeping, type Entry } from "../../src/core/journal/entry"
import { dec } from "../support/values"

const yen = (account: string, amount: string) => ({ account, amount: { quantity: dec(amount), commodity: "JPY" }, kind: "real" as const })

const WAS: Entry = {
  date: "2026-10-04" as IsoDate,
  description: "マレハン | 流星 7番台",
  tags: [["play-id", "x"], ["machine", "流星"], ["cabinet-number", "7"]],
  postings: [yen("費用:遊技", "15000"), { account: "資産:貯玉:マレハン:4円", amount: { quantity: dec("-50"), commodity: "玉(4円;マレハン=)" }, kind: "real", tags: ["redeemed"] }, yen("資産:現金", "-15000"), { account: "純資産:換算調整勘定", kind: "balancing" }],
}

/** The app's entry with things written on its lines, counted from its header, and lines put after its last. */
const written = (changes: Readonly<Record<number, (line: string) => string>>, ...after: readonly string[]): string =>
  [...renderEntry(WAS).trimEnd().split("\n").map((line, at) => changes[at]?.(line) ?? line), ...after].join("\n") + "\n"

const kept = (text: string, now: Entry = WAS): string => renderEntryKeeping(now, byHandIn(text, WAS))

describe("what a hand wrote on an entry", () => {
  test("is nothing on the app's own, written since descriptions had a bar or before", () => {
    expect(byHandIn(written({}), WAS)).toEqual(NOTHING_BY_HAND)
    expect(kept(written({ 0: (line) => line.replace(" | ", " ") }))).toBe(written({}))
    const bracketed = { ...WAS, description: "(株)マレハン | 流星" }
    expect(byHandIn(renderEntry(bracketed), bracketed)).toEqual(NOTHING_BY_HAND)
  })

  test("is written back as it was, whatever it is and whether the app knows it or not", () => {
    const text = written(
      {
        0: (line) => `${line.replace("2026-10-04 マレハン | 流星 7番台", "2026-10-04=2026-10-05 * (A12) 友達と並び打ち")}, 覚え書き, sender: 誰か\n    ; 朝から雨, 寒い\n    ; mood: 最高`,
        1: (line) => `${line}  ; 朝イチの分, receipt: 123`,
        2: (line) => `${line}, 端数`,
        3: (line) => `${line.replace("    資産:現金  ", "    ! 資産:現金")} = -20000 JPY\n    ; 財布`,
        4: (line) => `${line}  ; 自動`,
      },
      "    ; 隣の人が,親切やった",
      "    ; at: 出口",
    )
    expect(kept(text)).toBe(text)
  })

  test("stays as the app writes other figures and tags, a tag of the app's own being the app's to say", () => {
    const text = written({ 0: (line) => `${line}\n    ; メモ machine: 流星`, 1: (line) => `${line}  ; 昼まで` }, "    ; 隣の人が親切やった")
    const now = { ...WAS, description: "マレハン | 剣豪", tags: [["play-id", "x"], ["machine", "剣豪"]] as const, postings: [yen("費用:遊技", "9000"), yen("資産:現金", "-9000")] }
    expect(kept(text, now)).toBe(renderEntry(now).replace("剣豪\n", "剣豪\n    ; メモ\n").replace("9000 JPY\n", "9000 JPY  ; 昼まで\n").replace(/$/, "    ; 隣の人が親切やった\n"))
  })

  test("goes under the entry where what it was written on is there no longer: a posting's comment, and a description written over a machine that is another now", () => {
    const text = written({ 0: (line) => line.replace("流星 7番台", "時間: 潰し"), 2: (line) => `${line}, 端数` })
    const now = { ...WAS, description: "マレハン | 剣豪", postings: [yen("費用:遊技", "9000"), yen("資産:現金", "-9000")] }
    expect(kept(text, now)).toBe(`${renderEntry(now)}    ; 端数\n    ; マレハン | 時間： 潰し\n`)
    expect(kept(text, { ...now, description: WAS.description })).toBe(`${renderEntry({ ...now, description: "マレハン | 時間: 潰し" })}    ; 端数\n`)
  })

  test("goes into another book but for the balances it asserted, which were that book's", () => {
    const byHand = byHandIn(written({ 3: (line) => `${line} = -20000 JPY  ; 財布` }), WAS)
    expect(renderEntryKeeping(WAS, byHandElsewhere(byHand))).toBe(written({ 3: (line) => `${line}  ; 財布` }))
  })
})
