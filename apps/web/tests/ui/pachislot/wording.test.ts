import { describe, expect, test } from "bun:test"

import type { Formula, SettingDistributionId } from "../../../src/core/pachislot/formula"
import {
  averageSettingLevelText,
  bonusTitle,
  EVEN_PRIOR_NAME,
  formulaChoiceAmong,
  formulaDifferenceText,
  medalsPerGameText,
  observedOneInText,
  oddsText,
  payoutRateText,
  priorName,
  shareText,
} from "../../../src/ui/wording/pachislot/formula"

describe("pachislot wording", () => {
  test("a payout rate and a share read as percentages to one place", () => {
    expect(payoutRateText(1.055)).toBe("105.5%")
    expect(payoutRateText(0.98033)).toBe("98.0%")
    expect(shareText(0.3724)).toBe("37.2%")
  })

  test("odds read to one place, and to two below 1/10 so a 小役 is not rounded away", () => {
    expect(oddsText(273.14)).toBe("1/273.1")
    expect(oddsText(6.25)).toBe("1/6.25")
    expect(oddsText(Number.POSITIVE_INFINITY)).toBe("--")
  })

  test("an average setting level reads to two places", () => {
    expect(averageSettingLevelText(3.2249)).toBe("設定3.22")
  })

  test("theoretical medals a game are always signed", () => {
    expect(medalsPerGameText(0.0704)).toBe("+0.070枚")
    expect(medalsPerGameText(-0.059)).toBe("-0.059枚")
  })

  test("a prior is named by its 設定配分, or as even", () => {
    expect(priorName({ type: "even" })).toBe(EVEN_PRIOR_NAME)
    expect(priorName({ type: "distribution", id: "d" as SettingDistributionId, label: "平日", shares: [] })).toBe("平日")
  })

  test("what came up reads as one in so many games, or not yet", () => {
    expect(observedOneInText(600, 101)).toBe("1/5.94")
    expect(observedOneInText(3000, 12)).toBe("1/250.0")
    expect(observedOneInText(300, 0)).toBe("1/--")
  })
})

describe("a bonus in a list of bonuses", () => {
  test("goes by its name, and until it has one by its place among the bonuses", () => {
    expect(bonusTitle(" BIG ", 1)).toBe("BIG")
    expect(bonusTitle("", 2)).toBe("ボーナス2")
  })
})


describe("a pachislot formula in a box to choose one", () => {
  const smallWin = (chance: number) => ({ events: [{ id: "bell", kind: { type: "role" as const }, chance }] })
  const formula = (id: string, high: number, rates: readonly [number, number]): Formula =>
    ({
      id,
      figures: [1, 6].map((settingLevel, index) => ({ settingLevel, payoutRate: rates[index] ?? 1, bonuses: [], combinedOneIn: 300 })),
      basis: { normalized: { schemaVersion: 3, bet: 3, tables: [{ settingLevel: 1, ...smallWin(1 / 7) }, { settingLevel: 6, ...smallWin(high) }] } },
    }) as unknown as Formula

  test("says its 判別力 grade, then its 機械割", () => {
    const told = formula("01a18b48-0000-7000-8000-000000000000", 1 / 6, [0.978, 1.143])
    expect(formulaChoiceAmong(told, [told])).toBe("判別力S・機械割97.8%〜114.3%")
  })

  test("adds its id where another of the machine says the same", () => {
    const one = formula("01a18b48-0000-7000-8000-000000000000", 1 / 7, [0.97, 1.094])
    const two = formula("02b29c59-0000-7000-8000-000000000000", 1 / 7, [0.97, 1.094])
    expect(formulaChoiceAmong(one, [one, two])).toBe("判別力E・機械割97.0%〜109.4%（ID:01a18b48）")
  })
})

describe("what tells a formula from its machine's others", () => {
  const naming = (...labels: readonly string[]): Formula => ({ basis: { spec: { components: { label: Object.fromEntries(labels.map((label, at) => [`e${at}`, label])) } } } }) as unknown as Formula

  test("is what it names that some of them do not, and is said to be nothing where they name it all", () => {
    const plain = naming("SJ", "ボーナス")
    const counted = naming("SJ", "スルー6回", "ボーナス", "CZ")
    expect(formulaDifferenceText(counted, [plain, counted])).toBe("違い：スルー6回・CZ")
    expect(formulaDifferenceText(plain, [plain, counted])).toBe("違い：なし（どれにもある項目だけ）")
  })
})
