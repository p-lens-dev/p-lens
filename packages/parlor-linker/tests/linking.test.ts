import { describe, expect, test } from "bun:test"
import { readFileSync } from "node:fs"

import { parlorLinker, readerFrom, UNREAD, type ListedParlor } from "../src"
import { romajiRead, spelledOut, spellingsOf } from "../src/spelling"

const parlor = (id: string, name: string, reading: string, keywords: readonly string[] = [], address = ""): ListedParlor => ({ id, name, reading, keywords, address })

const LIST = [
  parlor("1", "ルパン横浜店", "るぱんよこはまてん", [], "神奈川県横浜市"),
  parlor("2", "ルパン川崎店", "るぱんかわさきてん", [], "神奈川県川崎市"),
  parlor("3", "FUJIKO千歳店", "えふゆーじぇーあいけーおーちとせてん", ["フジコ千歳店"], "北海道千歳市"),
  parlor("4", "FUJIKO恵庭", "えふゆーじぇーあいけーおーえにわ", [], "北海道恵庭市"),
  parlor("5", "ZENIGATA黒磯", "ぜっとくろいそ", ["ゼニガタ黒磯"], "栃木県那須塩原市"),
  parlor("6", "次元会館 黒磯店", "じげんかいかんくろいそてん", [], "栃木県那須塩原市"),
  parlor("7", "五右衛門梅田本店", "ごえもんうめだほんてん", [], "大阪府大阪市北区"),
]

const reader = readerFrom(new Uint8Array(readFileSync(new URL("../model.bin", import.meta.url))))
const links = parlorLinker(LIST, reader.ok ? reader.value : UNREAD)
const link = (name: string): string | undefined => links(name).likeliest

describe("a parlor's name linked to a list's", () => {
  test("stands whatever width, space, mark or 店 it is written with, and a character put in, left out or wrong", () => {
    for (const name of ["ルパン横浜店", "ﾙﾊﾟﾝ横浜", "ルパン　横浜店", "パチンコルパン横浜店", "ルパソ横浜店", "ルパン横浜々店"]) expect(link(name)).toBe("1")
    expect(link("ルパン川崎")).toBe("2")
  })

  test("is found in kana, however its chain is spelled, learnt from the list's own names", () => {
    expect(link("ふじこちとせ")).toBe("3")
    expect(link("フジコ恵庭店")).toBe("4")
    expect(link("ゼニガタくろいそ")).toBe("5")
    expect(link("ごえもん梅田本店")).toBe("7")
  })

  test("is none where nothing listed is like it", () => {
    expect(link("まったく別の遊技場")).toBeUndefined()
    expect(link("")).toBeUndefined()
    expect(parlorLinker([], UNREAD)("ルパン横浜店")).toEqual({ likeliest: undefined, nearest: [] })
  })

  test("has the nearest beside it, the likeliest first", () => {
    expect(links("ルパン横浜").nearest.slice(0, 2)).toEqual(["1", "2"])
  })
})

describe("how letters are said", () => {
  test("is as romaji where they are romaji all through", () => {
    expect(romajiRead("tokiwa")).toBe("ときわ")
    expect(romajiRead("kyoraku")).toBe("きょらく")
    expect(romajiRead("nippon")).toBe("にっぽん")
    expect(romajiRead("club")).toBeUndefined()
  })

  test("is as two names of one parlor say, what they share set aside", () => {
    const spellings = spellingsOf([{ name: "FUJIKO千歳店", other: "フジコ千歳店" }, { name: "新宿CLUB", other: "新宿クラブ" }, { name: "京一本店", other: "KYO-ICHI" }])
    expect(Object.fromEntries(spellings)).toEqual({ fujiko: "フジコ", club: "クラブ" })
    expect(spelledOut(spellings, "Fujiko 恵庭 CLUB")).toBe("フジコ 恵庭 クラブ")
  })
})
