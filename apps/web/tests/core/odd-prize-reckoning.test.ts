import { describe, expect, test } from "bun:test"

import { decimal, toPlainString, ZERO } from "../../src/core/decimal/decimal"
import { exchangedWorthOf, readStageStep, stagesLessFee, stagesOf, stepLessFee, type StageStep } from "../../src/core/savings/odd-prize-reckoning"

const BALLS_28 = { yen: 1000, tokens: 280 }
const BALLS_27_5 = { yen: 1000, tokens: 275 }
const MEDALS_5_15 = { yen: 10_000, tokens: 515 }
const MEDALS_5_1 = { yen: 10_000, tokens: 510 }
const BALLS_28_LESS_2 = { yen: 10_000_000, tokens: 2_857_143 }

/** Each stage as the tokens kept, the special prizes and the tokens to play first. */
const stages = (tokens: number, exchange: { readonly yen: number; readonly tokens: number }, step: StageStep, feePercent = ZERO) =>
  stagesLessFee(stagesOf(tokens, exchange, step), feePercent).map((stage) => [stage.kept, toPlainString(stage.specialPrizes), stage.toPlay])

describe("the odd-prize reckoning", () => {
  test("says what balls are worth exchanged, the part of a yen cut off", () => {
    expect(toPlainString(exchangedWorthOf(1405, BALLS_28, ZERO))).toBe("5017")
  })

  test("sets out every count to stop at, a step apart, the nearest first and none left last", () => {
    expect(stages(1405, BALLS_28, 1000)).toEqual([
      [1400, "5000", 5],
      [1120, "4000", 285],
      [840, "3000", 565],
      [560, "2000", 845],
      [280, "1000", 1125],
      [0, "0", 1405],
    ])
    expect(stages(1405, BALLS_28, 500).slice(0, 3)).toEqual([
      [1400, "5000", 5],
      [1260, "4500", 145],
      [1120, "4000", 285],
    ])
  })

  test("takes a fee off every sum of yen and leaves the tokens counted out by the board", () => {
    const fee = decimal(2n, 0)
    expect(([100, 500, 1000] as const).map((step) => toPlainString(stepLessFee(step, fee)))).toEqual(["98", "490", "980"])
    expect(toPlainString(exchangedWorthOf(1405, BALLS_28, fee))).toBe("4917")
    expect(stages(1405, BALLS_28, 1000, fee).slice(0, 3)).toEqual([
      [1400, "4900", 5],
      [1120, "3920", 285],
      [840, "2940", 565],
    ])
    expect(stages(523, MEDALS_5_15, 500, fee)[1]).toEqual([490, "9310", 33])
  })

  test("sets out twenty at most", () => {
    expect(stages(1405, BALLS_28, 100)).toHaveLength(20)
    expect(stages(1405, BALLS_28, 100).at(-1)).toEqual([868, "3100", 537])
  })

  test("leaves only playing them all where the tokens come short of a step", () => {
    expect(stages(600, BALLS_27_5, 1000)).toEqual([
      [550, "2000", 50],
      [275, "1000", 325],
      [0, "0", 600],
    ])
    expect(stages(274, BALLS_27_5, 1000)).toEqual([[0, "0", 274]])
  })

  test("keeps the fewest whole tokens a step that is not whole tokens takes", () => {
    expect(stages(523, MEDALS_5_15, 500).slice(0, 4)).toEqual([
      [515, "10000", 8],
      [490, "9500", 33],
      [464, "9000", 59],
      [438, "8500", 85],
    ])
    expect(stages(523, MEDALS_5_15, 500)).toHaveLength(20)
    expect(stages(523, MEDALS_5_15, 500).at(-1)).toEqual([26, "500", 497])
    expect(stages(300, BALLS_27_5, 100)[0]).toEqual([275, "1000", 25])
    expect(stages(300, BALLS_27_5, 100)[1]).toEqual([248, "900", 52])
  })

  test("counts by the board an exchange typed to six places was rounded from: 28.57143玉 is 140 balls to ¥490", () => {
    expect(stages(2800, BALLS_28_LESS_2, 100)[0]).toEqual([2800, "9800", 0])
    expect(stages(2800, BALLS_28_LESS_2, 100)[1]).toEqual([2772, "9700", 28])
  })

  test("gives tokens that come to a prize exactly that prize, at an exchange no rate writes exactly", () => {
    const MEDALS_5_2 = { yen: 10_000, tokens: 520 }
    expect(toPlainString(exchangedWorthOf(130, MEDALS_5_2, ZERO))).toBe("2500")
    expect(toPlainString(exchangedWorthOf(130, MEDALS_5_2, decimal(2n, 0)))).toBe("2450")
    expect(stages(130, MEDALS_5_2, 500)[0]).toEqual([130, "2500", 0])
    const short = [500, 510, 515, 520, 525, 550, 560, 600, 2500, 2750, 2800, 3000, 3030, 3300].flatMap((board) =>
      Array.from({ length: 1000 }, (_, below) => below + 1).flatMap((tokens) => (Number(toPlainString(exchangedWorthOf(tokens, { yen: 10_000, tokens: board }, ZERO))) === Math.floor((tokens * 10_000) / board) ? [] : [`${String(tokens)} at ${String(board)}`])),
    )
    expect(short).toEqual([])
  })

  test("steps by whole medals where they are", () => {
    expect(stages(120, MEDALS_5_1, 1000)).toEqual([
      [102, "2000", 18],
      [51, "1000", 69],
      [0, "0", 120],
    ])
  })

  test("starts at ¥500 until a step is chosen, and keeps no step it has no stages by", () => {
    expect([readStageStep(undefined), readStageStep("100"), readStageStep("1000"), readStageStep("250")]).toEqual([500, 100, 1000, 500])
  })
})
