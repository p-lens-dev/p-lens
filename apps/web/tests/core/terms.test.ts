import { describe, expect, test } from "bun:test"

import { boardExchangeOf, cornerOf, exchangeLessFee, exchangeOfStated, exchangeRateOf, poolOf, poolOfExchange, savingsDeductedFor, statedExchangeOf, tierOf, tokensRentedFor, UNKNOWN_TIER, type PlayTerms } from "../../src/core/parlor/terms"
import { dec } from "../support/values"

const terms = (rental: [number, number], exchange: [number, number], replay: [number, number] = [250, 275]): PlayTerms => ({
  rental: { yen: rental[0], tokens: rental[1] },
  exchange: { yen: exchange[0], tokens: exchange[1] },
  replay: { paidOut: replay[0], deducted: replay[1] },
})

describe("a corner's terms", () => {
  test("name the advertised rate however the board writes its numbers", () => {
    expect(tierOf("pachinko", terms([1000, 250], [1000, 280]))).toBe("4円")
    expect(tierOf("pachinko", terms([500, 125], [500, 140]))).toBe("4円")
    expect(tierOf("pachinko", terms([1000, 890], [1000, 1120]))).toBe("1円")
    expect(tierOf("pachinko", terms([200, 178], [200, 224]))).toBe("1円")
    expect(tierOf("pachinko", terms([1000, 1000], [1000, 1000]))).toBe("1円")
    expect(tierOf("pachislot", terms([1000, 46], [1000, 56]))).toBe("20円")
    expect(tierOf("pachislot", terms([1000, 100], [1000, 112]))).toBe("10円")
  })

  test("name an 8-yen pachislot corner 8円 only within its narrow band, 10円 keeping its wide one", () => {
    expect(tierOf("pachislot", terms([1000, 125], [1000, 125]))).toBe("8円")
    expect(tierOf("pachislot", terms([1000, 120], [1000, 140]))).toBe("8円")
    expect(poolOf("pachislot", terms([1000, 125], [1000, 130]))).toEqual({ kind: "medal", tier: "8円" })
    expect(cornerOf("pachislot", terms([1000, 125], [1000, 125]))).toBe("8円スロ")
    expect(tierOf("pachislot", terms([1000, 125], [1000, 150]))).toBe(UNKNOWN_TIER)
    expect(tierOf("pachislot", terms([1000, 100], [1000, 130]))).toBe("10円")
    expect(tierOf("pachislot", terms([1000, 100], [1000, 190]))).toBe("10円")
    expect(poolOfExchange("pachislot", { yen: 1000, tokens: 125 }).tier).toBe("10円")
  })

  test("name a 0.1-yen pachinko corner 0.1円", () => {
    expect(tierOf("pachinko", terms([1000, 10_000], [1000, 10_000]))).toBe("0.1円")
    expect(tierOf("pachinko", terms([1000, 10_000], [1000, 11_200]))).toBe("0.1円")
    expect(cornerOf("pachinko", terms([1000, 10_000], [1000, 10_000]))).toBe("0.1円パチ")
  })

  test("round the rental down and the exchange up, and call a board that disagrees a rate unknown", () => {
    expect(tierOf("pachinko", terms([1000, 250], [1000, 250]))).toBe("4円")
    expect(tierOf("pachinko", terms([1000, 1000], [1000, 280]))).toBe(UNKNOWN_TIER)
  })

  test("keep the exchange rate as a ratio to six places, and work out rentals and replays in the parlor's favour", () => {
    expect(exchangeRateOf(terms([1000, 250], [1000, 280]))).toEqual(dec("3.571429"))
    expect(tokensRentedFor(terms([1000, 250], [1000, 280]), 12000)).toBe(3000)
    expect(tokensRentedFor(terms([1000, 890], [1000, 1120]), 500)).toBe(445)
    expect(savingsDeductedFor(terms([1000, 250], [1000, 280], [250, 275]), 1000)).toBe(1100)
    expect(savingsDeductedFor(terms([1000, 250], [1000, 280], [250, 275]), 10)).toBe(11)
    expect(poolOf("pachislot", terms([1000, 46], [1000, 56]))).toEqual({ kind: "medal", tier: "20円" })
  })
})

describe("a corner as a player calls it", () => {
  const renting = (yen: number, tokens: number) => ({ rental: { yen, tokens }, exchange: { yen: 1000, tokens: 280 }, replay: { paidOut: 125, deducted: 125 } })

  test("is the dearest rate it rents at or above, with its game, whatever it exchanges at", () => {
    expect(cornerOf("pachinko", renting(1000, 250))).toBe("4円パチ")
    expect(cornerOf("pachinko", renting(1000, 240))).toBe("4円パチ")
    expect(cornerOf("pachinko", renting(1000, 500))).toBe("2円パチ")
    expect(cornerOf("pachinko", renting(1000, 890))).toBe("1円パチ")
    expect(cornerOf("pachislot", renting(1000, 46))).toBe("20円スロ")
    expect(cornerOf("pachislot", renting(1000, 100))).toBe("10円スロ")
    expect(cornerOf("pachislot", renting(1000, 125))).toBe("8円スロ")
    expect(cornerOf("pachislot", renting(1000, 200))).toBe("5円スロ")
  })

  test("is at a rate unknown on no terms, or below every rate", () => {
    expect(cornerOf("pachinko", undefined)).toBe("レート不明パチ")
    expect(cornerOf("pachislot", renting(1000, 10000))).toBe("レート不明スロ")
  })
})

describe("a pool named by its exchange alone", () => {
  test("is the advertised rate the exchange belongs to, as savings registered with no rental are kept", () => {
    expect(poolOfExchange("pachinko", { yen: 1000, tokens: 280 })).toEqual({ kind: "ball", tier: "4円" })
    expect(poolOfExchange("pachinko", { yen: 1000, tokens: 1120 })).toEqual({ kind: "ball", tier: "1円" })
    expect(poolOfExchange("pachislot", { yen: 1000, tokens: 52 })).toEqual({ kind: "medal", tier: "20円" })
  })

  test("is a rate unknown where the exchange is dearer than every advertised rate", () => {
    expect(poolOfExchange("pachinko", { yen: 1000, tokens: 200 }).tier).toBe(UNKNOWN_TIER)
  })
})

describe("an exchange less a broker's fee", () => {
  test("keeps the board's tokens and what is left of its yen, in the smallest whole counts", () => {
    expect(exchangeLessFee({ yen: 1000, tokens: 280 }, dec("2"))).toEqual({ yen: 7, tokens: 2 })
    expect(exchangeLessFee({ yen: 1000, tokens: 250 }, dec("2"))).toEqual({ yen: 98, tokens: 25 })
    expect(exchangeLessFee({ yen: 1000, tokens: 280 }, dec("0"))).toEqual({ yen: 25, tokens: 7 })
    expect(exchangeLessFee({ yen: 10_000, tokens: 560 }, dec("1.5"))).toEqual({ yen: 985, tokens: 56 })
  })

  test("is none for a fee below nothing or of a hundred or more", () => {
    expect(exchangeLessFee({ yen: 1000, tokens: 280 }, dec("100"))).toBeUndefined()
    expect(exchangeLessFee({ yen: 1000, tokens: 280 }, dec("-1"))).toBeUndefined()
  })
})

describe("the board's exchange behind one with a fee taken off", () => {
  const read = (gameKind: "pachinko" | "pachislot", stated: string) => exchangeOfStated(gameKind, stated) ?? { yen: 0, tokens: 0 }
  const boardOf = (gameKind: "pachinko" | "pachislot", stated: string): string => statedExchangeOf(gameKind, boardExchangeOf(gameKind, read(gameKind, stated), dec("2")))

  test("is found where a board's less the fee is it", () => {
    expect(["28.57143", "25.510204", "28.061224"].map((stated) => boardOf("pachinko", stated))).toEqual(["28", "25", "27.5"])
    expect(boardOf("pachislot", "5.714286")).toBe("5.6")
  })

  test("is the exchange itself where it is a board's already, or no board's less the fee", () => {
    expect(["28", "27.5", "28.57", "28.4264"].map((stated) => boardOf("pachinko", stated))).toEqual(["28", "27.5", "28.57", "28.4264"])
    expect(boardOf("pachislot", "5.15")).toBe("5.15")
    expect(boardExchangeOf("pachinko", read("pachinko", "28.57143"), dec("0"))).toEqual(read("pachinko", "28.57143"))
  })

  test("is found for every board of a tenth of a ball, unless the fee leaves as short an exchange", () => {
    for (const board of Array.from({ length: 800 }, (_, step) => String((200 + step) / 10))) {
      const less = exchangeLessFee(read("pachinko", board), dec("2"))
      const stated = less === undefined ? "" : statedExchangeOf("pachinko", less)
      expect(boardOf("pachinko", stated)).toBe(/\.\d{4}/.test(stated) ? board : stated)
    }
  })
})
