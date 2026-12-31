import { describe, expect, test } from "bun:test"

import type { HyenaHuntRowDto, NormalizedSpecDto, OutcomeDto } from "@p-lens/contracts/pachinko"

import { ASKED_AT, carriesOf, figuresOfSitting, sittingsOf, sittingValueOf, untypedShareOf } from "../../../src/core/pachinko/sitting"
import { sheetBordersOf } from "../../../src/core/pachinko/theoretical-value"

const jackpot = (probability: number, next: OutcomeDto["next"]): OutcomeDto => ({ probability, rounds: 10, hits: 1, next })

const miss = (probability: number, next: OutcomeDto["next"]): OutcomeDto => ({ probability, rounds: 0, hits: 0, next })

const END = { type: "end" } as const

const support = { type: "state", index: 0 } as const

/** Half the jackpots go straight back; the rest to a 時短 of 50 that wins one time in four, and leads back to itself. */
const SPEC: NormalizedSpecDto = {
  schemaVersion: 5,
  hitChance: 0.01,
  entry: [jackpot(0.5, END), jackpot(0.5, support)],
  states: [{ outcomes: [jackpot(0.25, support), miss(0.75, END)], fillsGauge: 50 }],
  origins: [{ mode: "support", combo: 1 }],
  netBallsPerRound: 100,
  reliefDrive: { gauge: 200, target: support },
}

const row = (initialSpins: number, balls: number, spins: number, reliefDriveProbability: number): HyenaHuntRowDto => ({ initialSpins, yen: balls - (spins * 1000) / ASKED_AT.spinPerformance, spins, rounds: 0, reliefDriveProbability })

describe("where a win leaves the count", () => {
  test("is at nothing, or at the spins of the 時短 its combo ran out of", () => {
    const carries = carriesOf(SPEC, 200)
    expect(carries.get(0)).toBeCloseTo(0.5, 9)
    expect(carries.get(50)).toBeCloseTo(0.5, 9)
  })

  test("is never past the 遊タイム", () => {
    expect([...carriesOf(SPEC, 30).keys()].toSorted((a, b) => a - b)).toEqual([0, 30])
  })

  test("counts what was won off a c時短, and not what was not", () => {
    const early: NormalizedSpecDto = { ...SPEC, entry: [jackpot(1, END)], regularEarlyEnd: { chance: 0.04, outcomes: [miss(1, support)] } }
    const wonOff = 0.99 * 0.04 * 0.25
    expect(carriesOf(early, 200).get(50)).toBeCloseTo(wonOff / (wonOff + 0.01), 9)
  })
})

describe("a sitting", () => {
  const sittings = sittingsOf([0, 100], new Map([[0, 1]]), [row(0, 1000, 80, 0.2), row(100, 1200, 50, 0.4)])

  test("until the first win is the engine's", () => {
    expect(sittings["first-win"].map(({ initialSpins, spins }) => [initialSpins, spins])).toEqual([[0, 80], [100, 50]])
    expect(sittings["first-win"].map(({ balls }) => Math.round(balls))).toEqual([1000, 1200])
  })

  test("through to the 遊タイム goes on from nothing after each win that was not it", () => {
    expect(sittings["relief-drive"].map(({ spins }) => Math.round(spins * 1e6) / 1e6)).toEqual([400, 50 + 0.6 * 400])
    expect(sittings["relief-drive"].map(({ balls }) => Math.round(balls))).toEqual([5000, 1200 + 0.6 * 5000])
  })

  test("comes to nothing at its border, however much of it is played with one's own balls", () => {
    const sitting = { initialSpins: 0, balls: 1000, spins: 80 }
    const corner = { rentedPerThousand: 250, exchangedPerHundred: 28, ownShare: 0.65 }
    expect(sittingValueOf(sitting, corner, { spinPerformance: sheetBordersOf(figuresOfSitting(sitting), corner).mixed, spinsPerHour: 200 }).theoreticalValue).toBeCloseTo(0, 6)
  })

  test("left at the first win is played on cash until a share is typed, and one played on through wins at the share measured", () => {
    expect([untypedShareOf("first-win", 0.71), untypedShareOf("first-win", undefined), untypedShareOf("relief-drive", 0.71), untypedShareOf("relief-drive", undefined)]).toEqual([0, 0, 0.71, undefined])
  })

  test("left at the first win and played on cash is worth what the engine says of it", () => {
    const [ballValue, spinPerformance] = [100 / 28, ASKED_AT.spinPerformance]
    const [sitting] = sittings["first-win"]
    const value = sitting === undefined ? undefined : sittingValueOf(sitting, { rentedPerThousand: 250, exchangedPerHundred: 28, ownShare: 0 }, { spinPerformance, spinsPerHour: undefined })
    expect(value?.theoreticalValue).toBeCloseTo(1000 * ballValue - (80 * 1000) / spinPerformance, 6)
  })

  test("begun at the 遊タイム itself pays for no spin, and has no spin's worth", () => {
    const value = sittingValueOf({ initialSpins: 200, balls: 1000, spins: 0 }, { rentedPerThousand: 250, exchangedPerHundred: 25, ownShare: 0 }, { spinPerformance: 18, spinsPerHour: 200 })
    expect(value).toEqual({ theoreticalValue: 4000, yenPerSpin: undefined, ballsGained: 1000, yenPerHour: undefined })
  })
})
