import { describe, expect, test } from "bun:test"

import { decimal, ZERO } from "../../src/core/decimal/decimal"
import { exchangeFeeReckoned, exchangeFeeText, readExchangeFee } from "../../src/ui/features/huddle/exchange-fee"

describe("a room's exchange fee", () => {
  test("is read to two places below 100, none where the field is empty", () => {
    expect([readExchangeFee("２"), readExchangeFee("1.25"), readExchangeFee("")]).toEqual([decimal(2n, 0), decimal(125n, 2), ZERO])
    expect(["100", "-2", "2.125", "二"].map(readExchangeFee)).toEqual([undefined, undefined, undefined, undefined])
  })

  test("is none where it does not read, and said only where there is one", () => {
    expect(exchangeFeeReckoned("100")).toEqual(ZERO)
    expect([exchangeFeeText(ZERO), exchangeFeeText(decimal(2n, 0))]).toEqual(["", "（交換手数料2%を引いた額）"])
  })
})
