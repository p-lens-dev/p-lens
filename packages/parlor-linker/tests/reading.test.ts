import { describe, expect, test } from "bun:test"
import { readFileSync } from "node:fs"

import { readerFrom, UNREAD } from "../src/reading"

const reader = readerFrom(new Uint8Array(readFileSync(new URL("../model.bin", import.meta.url))))

describe("a parlor's name read", () => {
  test("is in hiragana, its kanji as a chain and a place are read, its kana and digits as they are said", () => {
    expect(reader.ok).toBe(true)
    if (!reader.ok) return
    expect(reader.value("マルハン梅田店")).toBe("まるはんうめだてん")
    expect(reader.value("キコーナ 尼崎本店")).toBe("きこーなあまがさきほんてん")
    expect(reader.value("ZENT名古屋北店")).toBe("ぜんとなごやきたてん")
  })

  test("is nothing a model that is none can be made to say", () => {
    expect(readerFrom(new Uint8Array([1, 2, 3])).ok).toBe(false)
    expect(UNREAD("マルハン梅田店")).toBe("マルハン梅田店")
  })
})
