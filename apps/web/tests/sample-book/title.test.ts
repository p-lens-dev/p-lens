import { describe, expect, test } from "bun:test"

import { TITLE_PICTURES } from "../../src/core/book/unnamed-title"
import { isSampleTitle, sampleTitleOf } from "../../src/sample-book/core/title"

describe("a sample book's title", () => {
  test("is told as it was made, by a rank from S and A to F", () => {
    expect(isSampleTitle(sampleTitleOf("pro"))).toBe(true)
    expect(isSampleTitle(sampleTitleOf("fodder"))).toBe(true)
    expect(isSampleTitle("Cサンプル帳簿")).toBe(true)
    expect(isSampleTitle("Fサンプル帳簿")).toBe(true)
  })

  test("is not told once renamed, of a picture before it as sample books were once named, or of a title that only ends as one does", () => {
    expect(isSampleTitle(`${TITLE_PICTURES[0] ?? ""}サンプル帳簿`)).toBe(false)
    expect(isSampleTitle("Gサンプル帳簿")).toBe(false)
    expect(isSampleTitle("自分のサンプル帳簿")).toBe(false)
    expect(isSampleTitle("サンプル帳簿")).toBe(false)
    expect(isSampleTitle(`${TITLE_PICTURES[0] ?? ""}マイ帳簿`)).toBe(false)
    expect(isSampleTitle(undefined)).toBe(false)
  })
})
