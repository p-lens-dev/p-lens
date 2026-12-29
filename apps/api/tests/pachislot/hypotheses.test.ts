import type { RegisterMachineDto } from "@p-lens/contracts"
import type { CarriedHypothesisDto, FormulaSettingLevelFiguresDto, NewFormulaDto } from "@p-lens/contracts/pachislot"
import { describe, expect, test } from "bun:test"

import { STANDARD_QUOTAS } from "../../src/domain/quota"
import { api, device, pachislotFixture } from "../support/harness"

const ALICE = device(1_759_000_000_001)
const BOB = device(1_759_000_000_002)

interface Expected {
  readonly settingLevels: readonly { readonly settingLevel: number; readonly bonuses: readonly { readonly id: string; readonly chance: number }[]; readonly combined: number }[]
}

/** The made-up machine typed in with these 機械割, so that two of them differ in nothing else. */
const typedIn = async (low: number, high: number): Promise<NewFormulaDto> => {
  const expected: Expected = await pachislotFixture("made-up", "expected.json")
  const figures: readonly FormulaSettingLevelFiguresDto[] = expected.settingLevels.map((each) => ({
    settingLevel: each.settingLevel,
    payoutRate: (each.settingLevel === 1 ? low : high) / 10_000,
    bonuses: each.bonuses.map((bonus) => ({ id: bonus.id, oneIn: 1 / bonus.chance })),
    combinedOneIn: 1 / each.combined,
  }))
  return {
    kind: "manual",
    figures,
    basis: {
      spec: await pachislotFixture("made-up", "spec.json"),
      conditions: {
        payoutRate: {
          type: "measured",
          bySettingLevel: [
            { settingLevel: 1, value: low },
            { settingLevel: 6, value: high },
          ],
        },
      },
    },
  }
}

const registered = async (name = "テスト説明機", setup: Parameters<typeof api>[0] = {}) => {
  const client = await api(setup)
  const machine = await client.call("POST", "/machines", {
    as: ALICE,
    body: { gameKind: "pachislot", modelName: "型式H1", name, releasedOn: "2026-09-01", formula: await typedIn(9_700, 11_000) } satisfies RegisterMachineDto,
  })
  const machineId = machine.body.machineId as string
  const post = async (formula: NewFormulaDto) => client.call("POST", `/machines/${machineId}/formulas`, { as: BOB, body: formula })
  return { client, machineId, formulaId: machine.body.formulaId as string, post }
}

describe("a 仮説条件", () => {
  test("hangs on the formula it is of, by its name, and is served apart from the machine's formulas and not counted among them", async () => {
    const { client, machineId, formulaId, post } = await registered()
    const made = await post({ ...(await typedIn(9_800, 11_000)), hypothesis: { of: formulaId, name: "350Gで放出説" } })
    const unnamed = await post({ ...(await typedIn(9_900, 11_000)), hypothesis: { of: formulaId, name: "  " } })
    expect([made.status, unnamed.status]).toEqual([201, 201])
    const detail = (await client.call("GET", `/machines/${machineId}`)).body
    expect(detail.machine.formulaCount).toBe(1)
    expect(detail.formulas.map((formula: { id: string }) => formula.id)).toEqual([formulaId])
    expect(detail.hypotheses.map((formula: { id: string; hypothesis: unknown }) => [formula.id, formula.hypothesis])).toEqual([
      [made.body.id, { of: formulaId, name: "350Gで放出説" }],
      [unnamed.body.id, { of: formulaId }],
    ])
    expect((await client.call("GET", "/catalog")).body.machines[0].hypotheses).toHaveLength(2)
  })

  test("is left out where a machine has none", async () => {
    const { client, machineId } = await registered()
    expect("hypotheses" in (await client.call("GET", `/machines/${machineId}`)).body).toBe(false)
  })

  test("is refused of a hypothesis, of a formula hidden or another machine's, and as a machine's first formula", async () => {
    const { client, formulaId, post } = await registered()
    const made = await post({ ...(await typedIn(9_800, 11_000)), hypothesis: { of: formulaId } })
    const deeper = await post({ ...(await typedIn(9_900, 11_000)), hypothesis: { of: made.body.id } })
    expect([deeper.status, deeper.body.error]).toEqual([400, { type: "hypothesis-of-hypothesis" }])
    const other = await client.call("POST", "/machines", {
      as: BOB,
      body: { gameKind: "pachislot", modelName: "型式H2", name: "よその機種", releasedOn: "2026-09-01", formula: await typedIn(9_700, 11_000) } satisfies RegisterMachineDto,
    })
    const elsewhere = await post({ ...(await typedIn(9_900, 11_000)), hypothesis: { of: other.body.formulaId } })
    expect(elsewhere.body.error).toEqual({ type: "not-found", what: "formula" })
    const first = await client.call("POST", "/machines", {
      as: BOB,
      body: { gameKind: "pachislot", modelName: "型式H3", name: "説だけの機種", releasedOn: "2026-09-01", formula: { ...(await typedIn(9_700, 11_000)), hypothesis: { of: formulaId } } } satisfies RegisterMachineDto,
    })
    expect(first.body.error).toEqual({ type: "invalid-body", field: "formula.hypothesis", reason: "unknown-value" })
    client.sqlite.query("UPDATE formulas SET hidden_at = '2026-12-28T00:00:00Z' WHERE id = ?1").run(formulaId)
    expect((await post({ ...(await typedIn(9_900, 11_000)), hypothesis: { of: formulaId } })).body.error).toEqual({ type: "not-found", what: "formula" })
  })

  test("is refused where it supposes nothing otherwise, as the formula it is of", async () => {
    const { formulaId, post } = await registered()
    expect((await post({ ...(await typedIn(9_700, 11_000)), hypothesis: { of: formulaId, name: "何も変わらん説" } })).body.error).toEqual({ type: "same-formula", existing: formulaId })
  })

  test("is refused a name that does not end in one 説, says nothing before it, is too long or is indecent", async () => {
    const { formulaId, post } = await registered()
    const formula = await typedIn(9_800, 11_000)
    const refusal = async (name: string) => (await post({ ...formula, hypothesis: { of: formulaId, name } })).body.error
    const refused = (reason: string) => ({ type: "invalid-body", field: "hypothesis.name", reason })
    expect(await refusal("350G放出")).toEqual(refused("unknown-value"))
    expect(await refusal("350G放出説説")).toEqual(refused("unknown-value"))
    expect(await refusal("説")).toEqual(refused("unknown-value"))
    expect(await refusal("・・・説")).toEqual(refused("unknown-value"))
    expect(await refusal("https://x.jp説")).toEqual(refused("unknown-value"))
    expect(await refusal(`${"あ".repeat(20)}説`)).toEqual(refused("too-long"))
    expect(await refusal("ウンコ 説")).toEqual(refused("forbidden"))
  })

  test("is held one deep by the table itself, and never changed once stored", async () => {
    const { client, formulaId, post } = await registered()
    const made = await post({ ...(await typedIn(9_800, 11_000)), hypothesis: { of: formulaId, name: "変わらない説" } })
    const copied = () =>
      client.sqlite
        .query(
          `INSERT INTO formulas (id, machine_id, kind, figures_json, basis_json, normalized_spec_json, engine_schema_version, content_hash, created_by, created_at, checked, hypothesis_of)
           SELECT 'x', machine_id, kind, figures_json, basis_json, normalized_spec_json, engine_schema_version, 'x', created_by, created_at, checked, id FROM formulas WHERE id = ?1`,
        )
        .run(made.body.id)
    expect(copied).toThrow("a hypothesis is of a formula of its own machine that is none itself")
    expect(() => client.sqlite.query("UPDATE formulas SET hypothesis_name = '別の説' WHERE id = ?1").run(made.body.id)).toThrow("formulas are immutable")
  })
})

describe("hypotheses coming over to a new formula", () => {
  const carriedAs = async (low: number, derivedFrom: string, name?: string): Promise<CarriedHypothesisDto> => ({ ...(await typedIn(low, 11_000)), derivedFrom, ...(name === undefined ? {} : { name }) })
  const withTwo = async (setup: Parameters<typeof api>[0] = {}) => {
    const catalog = await registered(undefined, setup)
    const named = (await catalog.post({ ...(await typedIn(9_800, 11_000)), hypothesis: { of: catalog.formulaId, name: "350Gで放出説" } })).body.id as string
    const unnamed = (await catalog.post({ ...(await typedIn(9_900, 11_000)), hypothesis: { of: catalog.formulaId } })).body.id as string
    return { ...catalog, named, unnamed }
  }

  test("hang on it from the start, each saying which it was, begin with no mark, and leave the ones they were where they hang", async () => {
    const { client, machineId, formulaId, post, named, unnamed } = await withTwo()
    await client.call("PUT", `/formulas/${named}/marks/verification`, { as: ALICE })
    const made = await post({ ...(await typedIn(9_600, 11_000)), derivedFrom: formulaId, carried: [await carriedAs(9_800, named, "350Gで放出説"), await carriedAs(9_900, unnamed)] })
    expect(made.status).toBe(201)
    const detail = (await client.call("GET", `/machines/${machineId}`)).body
    expect(detail.machine.formulaCount).toBe(2)
    const hung = (of: string) => detail.hypotheses.filter((each: { hypothesis: { of: string } }) => each.hypothesis.of === of)
    expect(hung(formulaId).map((each: { id: string }) => each.id)).toEqual([named, unnamed])
    expect(hung(made.body.id).map((each: { derivedFrom: string; hypothesis: { name?: string }; standing: { verifications: number } }) => [each.derivedFrom, each.hypothesis.name, each.standing.verifications])).toEqual([
      [named, "350Gで放出説", 0],
      [unnamed, undefined, 0],
    ])
  })

  test("count with it as one registration", async () => {
    const { client, formulaId, post, named } = await withTwo({ quotas: { ...STANDARD_QUOTAS, addition: { ...STANDARD_QUOTAS.addition, intervalSeconds: 0 } } })
    const entered = () => (client.sqlite.query("SELECT COUNT(*) AS count FROM registrations WHERE kind = 'addition'").get() as { count: number }).count
    const before = entered()
    expect((await post({ ...(await typedIn(9_600, 11_000)), derivedFrom: formulaId, carried: [await carriedAs(9_800, named)] })).status).toBe(201)
    expect(entered()).toBe(before + 1)
  })

  test("may come to what hangs on the earlier formula, and the new formula to what a hypothesis said before the analysis did", async () => {
    const { formulaId, post, named, unnamed } = await withTwo()
    const proven = await post({ ...(await typedIn(9_900, 11_000)), derivedFrom: formulaId, carried: [await carriedAs(9_800, named)] })
    expect(proven.status).toBe(201)
    expect((await post(await typedIn(9_900, 11_000))).body.error).toEqual({ type: "same-formula", existing: proven.body.id })
    expect((await post({ ...(await typedIn(9_900, 11_000)), hypothesis: { of: formulaId } })).body.error).toMatchObject({ type: "same-formula" })
    expect(unnamed).not.toBe(proven.body.id)
  })

  test("are taken all or none, with the formula they come with", async () => {
    const { client, machineId, formulaId, post, named } = await withTwo()
    const count = async (): Promise<number> => ((detail) => detail.formulas.length + detail.hypotheses.length)((await client.call("GET", `/machines/${machineId}`)).body)
    const before = await count()
    const refusal = async (carried: readonly unknown[], over: object = {}) => (await post({ ...(await typedIn(9_600, 11_000)), ...over, carried } as NewFormulaDto)).body.error
    const good = await carriedAs(9_800, named)
    const refused = (field: string, reason = "unknown-value") => ({ type: "invalid-body", field, reason })
    expect(await refusal([good, { ...(await carriedAs(9_850, named)), figures: good.figures }])).toMatchObject({ type: "figures-disagree-with-basis" })
    expect(await refusal([await carriedAs(9_850, formulaId)])).toEqual({ type: "not-found", what: "formula" })
    expect(await refusal([await carriedAs(9_600, named)])).toEqual(refused("carried[0]"))
    expect(await refusal([good, good])).toEqual(refused("carried[1]"))
    expect(await refusal([{ ...good, name: "説でない名前" }])).toEqual(refused("carried[0].name"))
    expect(await refusal([good, good, good, good, good])).toEqual(refused("carried", "too-many"))
    expect(await refusal([good], { hypothesis: { of: formulaId } })).toEqual(refused("carried"))
    expect(await count()).toBe(before)
  })
})
