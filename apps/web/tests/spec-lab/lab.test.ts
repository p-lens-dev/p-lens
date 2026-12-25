import { describe, expect, test } from "bun:test"
import { readFile } from "node:fs/promises"

import type { ConditionsDto, Envelope, SpecDto } from "@p-lens/contracts/pachinko"
import { initSync, layOut, workBack } from "@p-lens/pachinko-lab/pachinko_lab.js"

import { mapErr, Ok, type Result } from "../../src/core/result/result"
import type { Basis } from "../../src/core/pachinko/formula"
import { chanceOfRate, openBench, workedBack } from "../../src/spec-lab/application/lab"
import { movedSpec, NOTHING_TYPED, questionOf, spanOf, type Bench, type Problem, type Question, type Typed } from "../../src/spec-lab/core/bench"
import type { SpecLab } from "../../src/spec-lab/port/spec-lab"

initSync({ module: await readFile(new URL("../../../../packages/pachinko-lab/pachinko_lab_bg.wasm", import.meta.url)) })

/** What came of something that ought not to fail; a failure fails the test that asked. */
const value = <T, E>(result: Result<T, E>): T => {
  if (!result.ok) throw new Error(JSON.stringify(result.error))
  return result.value
}

/** The lab's own wasm, asked in this process. */
const LAB: SpecLab = {
  ask: async (call, request) => {
    const envelope = JSON.parse({ layOut, workBack }[call](JSON.stringify(request))) as Envelope<never>
    return mapErr(envelope.ok ? Ok(envelope.value) : envelope, (error) => ({ type: "engine", error }) as const)
  },
}

const FROM_SPEC: ConditionsDto = { roundPayout: { type: "from-spec" } }
const oneIn = (denominatorHundredths: number) => ({ type: "ratio", numerator: 1, denominatorHundredths }) as const
const into = (mode: string) => [{ shareBasisPoints: 10000, rounds: 10, next: { type: "mode", mode } }] as const

/** A 1/100 into an ST of ten spins at 1/10, then an upper one at 1/5 with a leftover draw at 1/10 that a 1/4 fall ends. */
const SPEC: SpecDto = {
  v: 1,
  entities: ["regular", "st", "upper", "left"],
  components: {
    regularGame: { regular: { chance: oneIn(10000) } },
    label: { st: "ST", upper: "上位ST", left: "残保留" },
    specialTime: { st: { spins: 10, chance: oneIn(1000) }, upper: { spins: 10, chance: oneIn(500) }, left: { spins: 1, chance: oneIn(1000) } },
    queued: ["left"],
    earlyEnd: { left: { chance: oneIn(400), to: [{ shareBasisPoints: 10000, next: { type: "regular" } }] } },
    allotment: { regular: into("st"), st: into("upper"), upper: into("upper"), left: into("upper") },
    onMiss: { st: { type: "regular" }, upper: { type: "mode", mode: "left" }, left: { type: "regular" } },
  },
  resources: { payout: { prizeBalls: 15, count: 10 } },
}

const BASIS = { spec: SPEC, conditions: FROM_SPEC } as Basis
const bench: Bench = value(await openBench(LAB, BASIS))
const typed = (rates: Typed["rates"], oneIns: Typed["oneIns"] = {}): Typed => ({ rates, oneIns })
const asked = (each: Typed): Result<Question, Problem> => questionOf(bench, each)
const reached = async (each: Typed) => {
  const answer = value(await workedBack(LAB, BASIS, value(asked(each))))
  return answer.type === "reached" ? answer : Promise.reject(new Error(answer.type))
}

describe("a machine laid out", () => {
  test("goes by its modes' names, a chance shared by all it is written alike at, falls last", () => {
    expect(bench.chances.map(({ name, oneIn }) => [name, oneIn])).toEqual([["通常時の大当り", 100], ["ST・残保留", 10], ["上位ST", 5], ["残保留の途中終了", 4]])
  })

  test("says a 継続率 of its modes and none of a 残保留, each told by its chance", () => {
    expect(bench.modes.map(({ label, chance }) => [label, chance?.name])).toEqual([["ST", "ST・残保留"], ["上位ST", "上位ST"]])
  })
})

describe("what is typed", () => {
  test("left empty, or of spaces alone, asks for the machine as the formula has it", async () => {
    expect(asked(NOTHING_TYPED)).toEqual({ ok: true, value: { oneIns: [100, 10, 5, 4], goals: [] } })
    expect(asked(typed({ 0: "  " }))).toEqual(asked(NOTHING_TYPED))
    expect((await reached(NOTHING_TYPED)).landing.figures.roundChanceOneIn).toBeCloseTo(bench.landing.figures.roundChanceOneIn, 5)
  })

  test("a whole percent reaches half of one either way, a decimal half of its own last step, and neither past none nor all", () => {
    const [whole, tenths, least, most] = ["80", "79.4", "0.4", "99.8"].map((text) => value(asked(typed({ 1: text }))).goals[0])
    expect([whole?.low, whole?.high]).toEqual([0.795, 0.805])
    expect(tenths?.low).toBeCloseTo(0.7935, 10)
    expect(tenths?.high).toBeCloseTo(0.7945, 10)
    expect(least?.low).toBeGreaterThan(0)
    expect(most?.high).toBeLessThan(1)
  })

  test("a 継続率 is worked back to its chance, with the span its last digit leaves", async () => {
    const answer = await reached(typed({ 0: "70" }))
    expect(1 - (1 - 1 / (answer.landing.oneIns[1] ?? 0)) ** 10).toBeCloseTo(0.7, 6)
    const span = spanOf(answer, 1, (figures) => figures.roundChanceOneIn)
    expect(span?.low).toBeLessThan(answer.landing.figures.roundChanceOneIn)
    expect(span?.high).toBeGreaterThan(answer.landing.figures.roundChanceOneIn)
    expect(spanOf(await reached(NOTHING_TYPED), 0, (figures) => figures.roundChanceOneIn)).toBeUndefined()
  })

  test("a chance is set as typed", async () => {
    expect((await reached(typed({}, { 2: "4.5" }))).landing.oneIns).toEqual([100, 10, 4.5, 4])
  })

  test("a rate or a chance that is none is told by where it was typed", () => {
    const none = (at: number) => ({ ok: false, error: { type: "no-rate", mode: at } }) as const
    expect(["0", "100", "七割", "-5"].map((text) => asked(typed({ 1: text })))).toEqual([none(1), none(1), none(1), none(1)])
    expect(asked(typed({}, { 2: "0.5" }))).toEqual({ ok: false, error: { type: "no-chance", chance: 2 } })
  })

  test("a chance told by a 継続率 and typed as well is told twice", () => {
    expect(asked(typed({ 0: "70" }, { 1: "8" }))).toEqual({ ok: false, error: { type: "told-twice", name: "ST・残保留" } })
    expect(asked(typed({ 0: "70" }, { 2: "4" })).ok).toBe(true)
  })
})

describe("what is made of it", () => {
  test("a spec has the chances that moved written in it, and comes to what the lab said", async () => {
    const { landing, written } = await reached(typed({ 0: "70" }, { 0: "99.5" }))
    const made = movedSpec(SPEC, written)
    expect(made.components.regularGame).toEqual({ regular: { chance: { type: "ratio", numerator: 1, denominatorHundredths: 9950 } } })
    expect(made.components.specialTime?.["upper"]).toEqual(SPEC.components.specialTime?.["upper"])
    expect(made.components.specialTime?.["left"]?.chance).toEqual(made.components.specialTime?.["st"]?.chance)
    expect(value(await openBench(LAB, { ...BASIS, spec: made })).landing.figures.roundChanceOneIn).toBeCloseTo(landing.figures.roundChanceOneIn, 3)
  })

  test("a mode's chance is found from its 継続率 alone, and a rate no chance makes or that is none is told", async () => {
    const found = (mode: string, percent: string) => chanceOfRate(LAB, BASIS, mode, percent, (figures) => figures.roundChanceOneIn).then(value)
    const seventy = await found("st", "70")
    expect(seventy).toMatchObject({ type: "found", chance: { type: "ratio" } })
    expect(await found("st", "100")).toEqual({ type: "wrong", problem: { type: "no-rate", mode: 0 } })
    expect(await found("upper", "5")).toEqual({ type: "unreachable" })
    expect(await found("left", "50")).toEqual({ type: "unreachable" })
  })
})
