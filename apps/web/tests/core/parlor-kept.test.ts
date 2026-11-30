import { describe, expect, test } from "bun:test"

import { keptIn, listedIdIn, listedNameIn } from "../../src/core/parlor/kept"
import type { Parlor, ParlorIdentity } from "../../src/core/parlor/parlor"
import { EMPTY_PARLOR_LIST, type ParlorList } from "../../src/core/parlor/shared"

const listed = (id: string): ParlorIdentity => ({ type: "listed", id: id as never })
const submitted = (submission: string): ParlorIdentity => ({ type: "submitted", submission: submission as never })
const parlor = (identity: ParlorIdentity, name: string): Parlor => ({ identity, name, pools: [] })

const LIST = {
  parlors: [{ id: "now", name: "新しい名前店", submissions: ["sub_01"] }],
  rejections: [],
  merged: [
    { id: "older", into: "old" },
    { id: "old", into: "now" },
    { id: "round", into: "about" },
    { id: "about", into: "round" },
  ],
} as unknown as ParlorList

describe("a parlor as a book keeps it", () => {
  test("at a pool, is the one that has it, under whichever name or id, and the one of the same identity and name where none or several have", () => {
    const pool = (tier: string) => ({ kind: "ball", tier }) as const
    const [old, now, merged] = [{ ...parlor(listed("now"), "古い名前店"), pools: [pool("4円")] }, { ...parlor(listed("now"), "新しい名前店"), pools: [pool("1円")] }, { ...parlor(listed("old"), "統合前の店"), pools: [pool("2円"), pool("4円")] }]
    const at = (tier: string) => keptIn([merged, old, now], LIST)(parlor(listed("now"), "新しい名前店"), pool(tier))
    expect([at("4円"), at("1円"), at("2円"), at("0.5円")]).toEqual([old, now, merged, now])
  })

  test("is the book's own of the same identity, under the name the book has, whatever it is called now", () => {
    const own = parlor(listed("now"), "古い名前店")
    expect(keptIn([own], EMPTY_PARLOR_LIST)(parlor(listed("now"), "新しい名前店"))).toBe(own)
  })

  test("is the book's own under an id merged since, however many times over, or a submission taken since", () => {
    for (const identity of [listed("old"), listed("older"), submitted("sub_01")]) {
      const own = parlor(identity, "古い名前店")
      expect(keptIn([own], LIST)(parlor(listed("now"), "新しい名前店"))).toBe(own)
    }
    const own = parlor(listed("now"), "古い名前店")
    expect(keptIn([own], LIST)(parlor(listed("older"), "もっと古い名前店"))).toBe(own)
    expect(keptIn([own], LIST)(parlor(submitted("sub_01"), "申請した店"))).toBe(own)
  })

  test("is the one of the same identity where the book keeps both, and the first declared of two others", () => {
    const [before, after] = [parlor(listed("old"), "古い名前店"), parlor(listed("now"), "新しい名前店")]
    expect(keptIn([before, after], LIST)(parlor(listed("now"), "一覧の名前店"))).toBe(after)
    expect(keptIn([before, parlor(listed("older"), "もっと古い名前店")], LIST)(parlor(listed("now"), "一覧の名前店"))).toBe(before)
  })

  test("is the parlor as given where the book keeps none of it, though it keeps one of the same name", () => {
    const given = parlor(listed("other"), "同じ名前店")
    expect(keptIn([parlor(listed("now"), "同じ名前店"), parlor(submitted("sub_02"), "待っている店")], LIST)(given)).toBe(given)
  })

  test("is listed under one id now: followed through merges, none while waiting, and ids going round end", () => {
    const idOf = listedIdIn(LIST)
    expect([idOf(listed("older")), idOf(listed("now")), idOf(listed("unheard")), idOf(submitted("sub_01")), idOf(submitted("sub_02"))]).toEqual(["now", "now", "unheard", "now", undefined] as never)
    expect(typeof idOf(listed("round"))).toBe("string")
  })

  test("is called what the list calls it now, where the list has it", () => {
    expect(["older", "now", "unheard"].map((id) => listedNameIn(LIST, listed(id)))).toEqual(["新しい名前店", "新しい名前店", undefined])
  })
})
