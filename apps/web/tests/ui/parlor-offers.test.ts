import { describe, expect, test } from "bun:test"

import type { Parlor } from "../../src/core/parlor/parlor"
import type { ParlorList, SharedParlor } from "../../src/core/parlor/shared"
import { offersByKey, parlorOffers } from "../../src/ui/features/parlor-offers/parlor-offers"

const shared = (id: string, name: string): SharedParlor => ({ id: id as never, name, reading: "よみ", keywords: [], prefecture: "大阪府", address: "見滝原市1-2-3", location: { latitude: 34.6, longitude: 135.5 }, approximate: undefined, submissions: [] })
const kept = (id: string, name: string): Parlor => ({ identity: { type: "listed", id: id as never }, name, pools: [{ kind: "ball", tier: "4円" }] })
const list = (parlors: readonly SharedParlor[], merged: ParlorList["merged"] = []): ParlorList => ({ parlors, rejections: [], merged })

describe("a parlor offered to choose", () => {
  test("is offered by the list's name and written by the book's, saying the book's where it is another, and found by either", () => {
    const own = kept("p-1", "古い名前店")
    const [offer, ...others] = parlorOffers([own], list([shared("p-1", "新しい名前店")]), [], undefined)
    expect([offer?.name, offer?.parlor, offer?.note, others]).toEqual(["新しい名前店", own, "大阪府・帳簿では古い名前店", []])
    expect(["古い", "新しい", "よみ", "別"].map((typed) => offer?.matches(typed))).toEqual([true, true, true, false])
  })

  test("says how far it is as a guess where only its address says where it is, still asks for its position, and comes first in a search only with no whereabouts", () => {
    const here = { latitude: 34.6, longitude: 135.5 }
    const unplaced = (id: string, approximate: SharedParlor["approximate"]): SharedParlor => ({ ...shared(id, id), location: undefined, approximate })
    const offers = parlorOffers([], list([unplaced("nowhere", undefined), unplaced("same", here), unplaced("near", { latitude: 34.6027, longitude: 135.5 }), unplaced("far", { latitude: 34.611, longitude: 135.5 }), shared("placed", "placed")]), [], here)
    expect(offers.map((offer) => [offer.name, offer.note, offer.unplaced !== undefined, offer.foundFirst])).toEqual([
      ["same", "推測100m", true, false],
      ["placed", "0m", false, false],
      ["near", "推測300m", true, false],
      ["far", "推測1.2km", true, false],
      ["nowhere", "大阪府・座標未確認", true, true],
    ])
  })

  test("says nothing of the book's name where it is the list's", () => {
    expect(parlorOffers([kept("p-1", "同じ名前店")], list([shared("p-1", "同じ名前店")]), [], undefined).map((offer) => offer.note)).toEqual(["大阪府"])
  })

  test("kept under an id merged since, is offered once, chosen by the book's id and known by the list's", () => {
    const own = kept("p-0", "古い名前店")
    const offers = parlorOffers([own], list([shared("p-1", "新しい名前店")], [{ id: "p-0" as never, into: "p-1" as never }]), [], undefined)
    expect(offers.map((offer) => [offer.name, offer.parlor, offer.listedId])).toEqual([["新しい名前店", own, "p-1"]] as never)
    expect([...offersByKey(offers).keys()]).toEqual(["listed:p-0"])
  })

  test("kept under both ids, is offered as each: the list's, and the book's other", () => {
    const [before, after] = [kept("p-0", "古い名前店"), kept("p-1", "新しい名前店")]
    const offers = parlorOffers([before, after], list([shared("p-1", "新しい名前店")], [{ id: "p-0" as never, into: "p-1" as never }]), [], undefined)
    expect(offers.map((offer) => [offer.parlor, offer.note])).toEqual([[after, "大阪府"], [before, "帳簿の店舗"]])
  })

  test("kept under two names, is offered once and found by either", () => {
    const list1 = list([shared("p-1", "新しい名前店")])
    const offers = parlorOffers([kept("p-1", "古い名前店"), kept("p-1", "新しい名前店")], list1, [], undefined)
    expect(offers.map((offer) => [offer.name, offer.parlor.name, offer.matches("古い"), offer.matches("新しい")])).toEqual([["新しい名前店", "新しい名前店", true, true]])
    expect(parlorOffers([kept("p-9", "古い名前店"), kept("p-9", "新しい名前店")], list([]), [], undefined).map((offer) => [offer.name, offer.matches("新しい")])).toEqual([["古い名前店", true]])
  })
})
