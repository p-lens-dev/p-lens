import type { ConditionsDto, NormalizedSpecDto, SpecDto } from "@p-lens/contracts/pachislot"
import atSpec from "@p-lens/contracts/fixtures/pachislot/made-up-at/spec.json"
import { normalize } from "@p-lens/pachislot-engine/pachislot.js"
import { describe, expect, test } from "bun:test"

import { createMiddleFinder } from "../../../src/application/pachislot/middle"
import { evidenceBeside, huntBeside, weighPlay } from "../../../src/application/pachislot/weighing"
import type { PachislotMachineDetail } from "../../../src/core/catalog/catalog"
import type { FormulaListing, Standing } from "../../../src/core/formula/standing"
import type { Formula } from "../../../src/core/pachislot/formula"
import { fitsOf, tellsNothing } from "../../../src/core/pachislot/fitting"
import { besideOf, contendingIn } from "../../../src/core/pachislot/hanging"
import { atSeatCheckpoint } from "../../../src/core/pachislot/path"
import { selectFormula } from "../../../src/core/pachislot/selecting"
import { snapshotOf } from "../../../src/core/pachislot/snapshot"
import type { EngineClient } from "../../../src/pachislot-engine/client/client"
import type { Checkpoint } from "../../../src/core/play-log/checkpoint"
import { inProcessEngine } from "../../support/pachislot/engine"

const spec = atSpec as SpecDto
const conditions: ConditionsDto = {
  payoutRate: {
    type: "measured",
    bySettingLevel: [
      { settingLevel: 1, value: 9_710 },
      { settingLevel: 6, value: 11_280 },
    ],
  },
}

const normalizedOf = (own: SpecDto): NormalizedSpecDto => {
  const envelope = JSON.parse(normalize(JSON.stringify({ spec: own, conditions }))) as { readonly value?: NormalizedSpecDto & { readonly normalized?: NormalizedSpecDto } }
  return envelope.value?.normalized ?? envelope.value ?? expect.unreachable(JSON.stringify(envelope))
}

const listing = (id: string, share: number | undefined, standing: Partial<Standing> = {}): FormulaListing<Formula> => {
  const trigger = [1, 6].map((settingLevel) => ({ settingLevel, value: share ?? 0 }))
  const own = (share === undefined ? spec : { ...spec, components: { ...spec.components, gates: { at: [{ game: 350, trigger }] } } }) as SpecDto
  return {
    formula: {
      id,
      machineId: "m",
      kind: "simulated",
      figures: [],
      basis: { spec: own, conditions, normalized: normalizedOf(own), engineSchemaVersion: 1 },
      derivedFrom: undefined,
      hypothesis: share === undefined ? undefined : { of: "f", name: undefined },
      unchecked: false,
      createdAt: "2026-12-28T00:00:00.000Z",
    } as unknown as Formula,
    standing: { verifications: 0, refutations: 0, adoptions: 0, rejections: 0, favorites: 0, ...standing },
  }
}

const machine = (...hypotheses: readonly FormulaListing<Formula>[]): PachislotMachineDetail => ({ formulas: [listing("f", undefined)], hypotheses, distributions: [] }) as unknown as PachislotMachineDetail
const ten = listing("ten", 1_000)
const twentyFive = listing("twenty-five", 2_500)
const fifty = listing("fifty", 5_000)

const counted = (): { readonly engine: EngineClient; readonly calls: string[] } => {
  const calls: string[] = []
  return {
    calls,
    engine: {
      ...inProcessEngine,
      call: (name, request) => {
        calls.push(name)
        return inProcessEngine.call(name, request)
      },
    },
  }
}

describe("the middle of a machine's hypotheses", () => {
  test("is the one between the others, found by the engine, and each is worked out once", async () => {
    const { engine, calls } = counted()
    const find = createMiddleFinder(engine)
    expect(await find(machine(ten, fifty, twentyFive))).toEqual({ ok: true, value: twentyFive.formula.id })
    expect(await find(machine(fifty, twentyFive, ten))).toEqual({ ok: true, value: twentyFive.formula.id })
    expect(calls).toEqual(["hunt", "hunt", "hunt"])
  })

  test("is none of one or two, nor of three with one refuted, and asks the engine nothing", async () => {
    const { engine, calls } = counted()
    const refuted = { ...fifty, standing: { ...fifty.standing, refutations: 1 } }
    for (const few of [machine(), machine(ten), machine(ten, fifty), machine(ten, twentyFive, refuted)]) expect(await createMiddleFinder(engine)(few)).toEqual({ ok: true, value: undefined })
    expect(contendingIn(machine(ten, twentyFive, refuted))).toEqual([])
    expect(calls).toEqual([])
  })

  test("is what a play opens with where nobody chose, after a choice by hand and a favourite", () => {
    const detail = machine(ten, twentyFive, fifty)
    const chosen = (byHand: string | undefined, favorites: readonly string[]) => ((choice) => [choice?.by, choice?.listing.formula.id])(selectFormula(detail, byHand, new Set(favorites), twentyFive.formula.id))
    expect(chosen(undefined, [])).toEqual(["middle", "twenty-five"] as never)
    expect(chosen("f", [])).toEqual(["person", "f"] as never)
    expect(chosen(undefined, ["f"])).toEqual(["favorite", "f"] as never)
  })
})

describe("how well a machine's hypotheses fit a play", () => {
  const detail = machine(ten, twentyFive, fifty)
  const weighings = [detail.formulas[0], ...detail.hypotheses].flatMap((each) => (each === undefined ? [] : [{ formula: snapshotOf(each.formula), prior: { type: "even" } as const }]))
  const seat = atSeatCheckpoint({ sinceAt: 340, sinceCz: undefined, misses: 0, settingChange: "unknown", held: undefined, sinceAtAcrossBonuses: undefined, mode: undefined }, "2026-12-28T06:00:00.000Z")
  const playedOn = (games: number, won: boolean): readonly Checkpoint[] => [
    seat,
    { ...seat, spins: seat.spins + games, at: "2026-12-28T07:00:00.000Z", event: won ? { kind: "jackpot" } : { kind: "finished" }, jackpots: won ? 1 : 0 } as unknown as Checkpoint,
  ]
  const orderBy = async (log: readonly Checkpoint[]): Promise<readonly string[]> =>
    (await evidenceBeside(inProcessEngine, weighings, log, () => true)).toSorted((left, right) => right.logEvidence - left.logEvidence).map((each) => each.id as string)

  test("puts the likeliest zone first where the AT came on it, and last where play went past it with nothing", async () => {
    expect(await orderBy(playedOn(10, true))).toEqual(["fifty", "twenty-five", "ten", "f"])
    expect(await orderBy(playedOn(60, false))).toEqual(["f", "ten", "twenty-five", "fifty"])
  })

  test("goes by the chance each gives to getting past the zone — a little over, its other games being less likely by as much as the zone is likelier — and tells nothing before it", async () => {
    const past = await evidenceBeside(inProcessEngine, weighings, playedOn(60, false), () => true)
    const fits = fitsOf(past.map((each) => each.logEvidence))
    expect(fits[0]).toBe(1)
    for (const [at, share] of [0.9, 0.75, 0.5].entries()) {
      expect(fits[at + 1]).toBeGreaterThan(share)
      expect(fits[at + 1]).toBeLessThan(share * 1.05)
    }
    const short = await evidenceBeside(inProcessEngine, weighings, playedOn(5, false), () => true)
    expect(tellsNothing(fitsOf(short.map((each) => each.logEvidence)))).toBe(true)
  })

  test("is asked of no play that has played nothing, and stops once nobody waits", async () => {
    for (const nothing of [[], [seat]]) expect(await evidenceBeside(inProcessEngine, weighings, nothing, () => true)).toEqual([])
    expect(await evidenceBeside(inProcessEngine, weighings, playedOn(10, true), () => false)).toEqual([])
  })
})

describe("a play set beside a machine's hypotheses", () => {
  const detail = machine(ten, twentyFive, fifty)
  const seat = [atSeatCheckpoint({ sinceAt: 340, sinceCz: undefined, misses: 0, settingChange: "unknown", held: undefined, sinceAtAcrossBonuses: undefined, mode: undefined }, "2026-12-28T06:00:00.000Z")]
  const terms = { rental: { yen: 1000, tokens: 46 }, exchange: { tokens: 56, yen: 1000 }, replay: { paidOut: 1, deducted: 1 } }
  const weighings = [detail.formulas[0], ...detail.hypotheses].flatMap((each) => (each === undefined ? [] : [{ formula: snapshotOf(each.formula), prior: { type: "even" } as const }]))

  test("is told by each what the play's own figures say when it is weighed by it, more the likelier the zone ahead", async () => {
    const told = await huntBeside(inProcessEngine, weighings, seat, terms, () => true)
    expect(told.map((each) => each.id as string)).toEqual(["f", "ten", "twenty-five", "fifty"])
    const yens = told.map((each) => each.hunt.yen)
    expect(yens).toEqual(yens.toSorted((left, right) => left - right))
    for (const [at, weighing] of weighings.entries()) {
      const alone = await weighPlay(inProcessEngine, weighing, seat, terms)
      if (!alone.ok) throw new Error(JSON.stringify(alone.error))
      expect(alone.value.hunt).toEqual(told[at]?.hunt as never)
    }
  })

  test("goes no further once nobody waits", async () => {
    const { engine, calls } = counted()
    expect(await huntBeside(engine, weighings, seat, terms, () => calls.length < 2)).toHaveLength(1)
  })

  test("stands beside the formula all hang under, with one of its own not among those shown", () => {
    expect(besideOf(detail, "ten" as never)?.base.id as string).toBe("f")
    const many = machine(ten, twentyFive, fifty, listing("fourth", 3_000), listing("fifth", 4_000, { refutations: 1 }))
    expect(besideOf(many, "f" as never)?.hypotheses.map((formula) => formula.id as string)).toEqual(["ten", "twenty-five", "fifty", "fourth"].toSorted((a, b) => a.localeCompare(b)) as never)
    expect(besideOf(many, "fifth" as never)?.hypotheses.map((formula) => formula.id as string)).toContain("fifth")
    expect([besideOf(machine(), "f" as never), besideOf(detail, "gone" as never)]).toEqual([undefined, undefined])
  })
})
