import { describe, expect, test } from "bun:test"

import type { SpecDto } from "@p-lens/contracts/pachislot"
import atSpec from "@p-lens/contracts/fixtures/pachislot/made-up-at/spec.json"

import type { BookSession } from "../../../src/application/book-session"
import { loadRecordedValue } from "../../../src/application/pachislot/recorded-value"
import { weighTheoreticalValue } from "../../../src/application/pachislot/weighing"
import type { Catalog } from "../../../src/catalog/port/catalog"
import type { BookId } from "../../../src/core/book/book"
import type { MachineId } from "../../../src/core/machine/machine"
import type { FormulaId } from "../../../src/core/pachislot/formula"
import { atSeatCheckpoint } from "../../../src/core/pachislot/path"
import type { Weighing } from "../../../src/core/pachislot/weighing"
import type { PlayTerms } from "../../../src/core/parlor/terms"
import type { PlayId } from "../../../src/core/play/play"
import { appendCheckpoint, parsePlayLog, playLogPath, type Checkpoint } from "../../../src/core/play-log/checkpoint"
import { withFinish, type Finish, type Spent } from "../../../src/core/play-log/finish"
import { withHead } from "../../../src/core/play-log/head"
import { inPlayOrder } from "../../../src/core/play-log/performance"
import { Err, Ok } from "../../../src/core/result/result"
import { theoreticalDecimalOf } from "../../../src/core/theoretical/theoretical"
import { inProcessEngine } from "../../support/pachislot/engine"

const TERMS: PlayTerms = { rental: { yen: 1000, tokens: 46 }, exchange: { tokens: 56, yen: 1000 }, replay: { paidOut: 1, deducted: 1 } }
const ID = "0190-play" as PlayId
const at = "2026-12-29T10:00:00.000Z"
const LEFT_AS_LOGGED: Finish = { at, counter: undefined }
const conditions = { payoutRate: { type: "measured" as const, bySettingLevel: [{ settingLevel: 1, value: 9_700 }, { settingLevel: 6, value: 11_000 }] } }

const setUp = async () => {
  const analysed = await inProcessEngine.call("analyze", { source: { type: "spec", spec: atSpec as SpecDto }, conditions })
  if (!analysed.ok) throw new Error(JSON.stringify(analysed.error))
  const spec = atSpec as SpecDto
  const formula = { id: "f" as FormulaId, machineId: "m" as MachineId, kind: "simulated", figures: [], basis: { spec, normalized: analysed.value.normalized, conditions } }
  const weighing: Weighing = { formula: { id: formula.id, machineId: formula.machineId, kind: "simulated", figures: [], normalized: analysed.value.normalized, conditions, labels: spec.components.label ?? {} }, prior: { type: "even" } }
  const seat = atSeatCheckpoint({ sinceAt: 0, sinceCz: undefined, misses: 0, settingChange: "unknown", held: undefined, sinceAtAcrossBonuses: undefined, mode: undefined }, at)
  const lines: readonly Checkpoint[] = [seat, { spins: 300, at, counter: { spins: 300 } }]
  const played = lines.reduce(appendCheckpoint, "")
  const recordedAs = (finish: Finish & Spent, formulaId = "f"): string =>
    withHead(withFinish(played, finish, "pachislot", 0), { playId: ID, gameKind: "pachislot", date: "2026-12-29" as never, startedAt: at, parlor: undefined, terms: TERMS, machine: "試し型式", cabinetNumber: undefined, formulaId, prior: { type: "even" }, diagnosedSettingLevel: undefined })
  const valueOf = async (finish: Finish & Spent): Promise<number> => {
    const parsed = parsePlayLog(withFinish(played, finish, "pachislot", 0))
    const value = parsed.ok ? await weighTheoreticalValue(inProcessEngine, weighing, inPlayOrder(parsed.value), TERMS) : parsed
    if (!value.ok || value.value === undefined) throw new Error("weighs")
    return value.value
  }
  const summary = { id: "m" as MachineId, name: "試しの機種", modelName: "試し型式", gameKind: "pachislot" }
  const catalog = {
    search: async () => Ok([summary]),
    read: async (id: string) => (id === "m" ? Ok({ gameKind: "pachislot", machine: summary, formulas: [{ formula, standing: {} }], hypotheses: [], distributions: [], contributors: [] }) : Err({ type: "machine-missing", id })),
  } as unknown as Catalog
  const loaded = (log: string, theoreticalValue: number | undefined, spent: Spent = { outlay: 0, replay: 0 }) =>
    loadRecordedValue(
      { read: async (_book: BookId, work: (journal: never, stored: never) => unknown) => work(undefined as never, { files: { [playLogPath("pachislot", ID)]: log } } as never) } as unknown as BookSession,
      catalog,
      inProcessEngine,
      "b" as BookId,
      { id: ID, theoreticalValue: theoreticalValue === undefined ? undefined : theoreticalDecimalOf(theoreticalValue), spent },
    )
  return { recordedAs, valueOf, loaded }
}

describe("a recorded pachislot play's theoretical value, as what was spent is set right", () => {
  test("is told from its games while nobody said the outlay, and falls with the cash once it is said", async () => {
    const { recordedAs, valueOf, loaded } = await setUp()
    const recorded = await loaded(recordedAs(LEFT_AS_LOGGED), await valueOf(LEFT_AS_LOGGED))
    expect(recorded?.outlayLikely).toBe(true)
    const [free, some, more] = [await recorded?.valueAt({ outlay: 0 }), await recorded?.valueAt({ outlay: 2000 }), await recorded?.valueAt({ outlay: 5000 })]
    expect(some).toBeCloseTo(await valueOf({ ...LEFT_AS_LOGGED, outlay: 2000 }), 9)
    expect(some ?? Number.NaN).toBeLessThan(free ?? Number.NaN)
    expect(more ?? Number.NaN).toBeLessThan(some ?? Number.NaN)
    expect(await recorded?.valueAt({})).toBeLessThan(free ?? Number.NaN)
  })

  test("is worked out again after it was once set right, its log saying nothing of that", async () => {
    const { recordedAs, valueOf, loaded } = await setUp()
    const setRight = await valueOf({ ...LEFT_AS_LOGGED, outlay: 2000, replay: 0 })
    const again = await loaded(recordedAs(LEFT_AS_LOGGED), setRight, { outlay: 2000, replay: 0 })
    expect(again?.outlayLikely).toBe(false)
    expect(await again?.valueAt({ outlay: 5000 })).toBeCloseTo(await valueOf({ ...LEFT_AS_LOGGED, outlay: 5000 }), 9)
  })

  test("is left alone where the person typed it, where there is none, and where the catalog has its formula no longer", async () => {
    const { recordedAs, valueOf, loaded } = await setUp()
    const value = await valueOf(LEFT_AS_LOGGED)
    expect(await loaded(recordedAs(LEFT_AS_LOGGED), 1234)).toBeUndefined()
    expect(await loaded(recordedAs(LEFT_AS_LOGGED), undefined)).toBeUndefined()
    expect(await loaded(recordedAs(LEFT_AS_LOGGED, "gone"), value)).toBeUndefined()
  })
})
