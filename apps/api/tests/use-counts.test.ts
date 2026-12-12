import { Database as Sqlite } from "bun:sqlite"
import type * as PachinkoContract from "@p-lens/contracts/pachinko"
import { describe, expect, test } from "bun:test"
import { readdir, readFile } from "node:fs/promises"

import { api, countOf, device } from "./support/harness"

const MIGRATIONS = new URL("../../../db/migrations/", import.meta.url).pathname

const ALICE = device(1_759_000_000_001)

const manual = (): PachinkoContract.NewFormulaDto => ({ kind: "manual", figures: { roundChanceOneIn: 319.7, payoutPerRound: 140 }, bonuses: [{ name: "10R", payout: 1500, spent: 100 }] })

describe("a formula's uses", () => {
  test("are one count in the statistics, raised by each play started with it, with no device named, nothing kept of who or when, and never served", async () => {
    const client = await api()
    const { machineId, formulaId } = (await client.call("POST", "/machines", { as: ALICE, body: { gameKind: "pachinko", modelName: "型式森", name: "森物語", releasedOn: "2025-09-01", formula: manual() } })).body
    const users = countOf(client, "users")
    for (const _ of [1, 2, 3]) expect((await client.call("POST", `/formulas/${formulaId}/uses`)).status).toBe(204)
    expect(client.statistics.query("SELECT formula_id, uses FROM formula_use_counts").all()).toEqual([{ formula_id: formulaId, uses: 3 }])
    expect(countOf(client, "users")).toBe(users)
    expect((await client.call("GET", `/machines/${machineId}`)).body.formulas[0].standing).not.toHaveProperty("uses")
  })

  test("of a formula there is none of are refused", async () => {
    const client = await api()
    expect((await client.call("POST", "/formulas/0199c3a0-0000-7000-8000-000000000000/uses")).body.error).toEqual({ type: "not-found", what: "formula" })
    expect(client.statistics.query("SELECT COUNT(*) AS n FROM formula_use_counts").get()).toEqual({ n: 0 })
  })
})

describe("the catalog's database", () => {
  test("keeps no statistics: devices present and uses counted are the statistics' own", async () => {
    const client = await api()
    const named = (sqlite: Sqlite) => (sqlite.query("SELECT name FROM sqlite_master WHERE type = 'table' AND name IN ('presence', 'formula_use_counts', 'distribution_use_counts') ORDER BY name").all() as { name: string }[]).map((each) => each.name)
    expect(named(client.sqlite)).toEqual([])
    expect(named(client.statistics)).toEqual(["distribution_use_counts", "formula_use_counts", "presence"])
  })
})

describe("the migration to counts", () => {
  test("folds the rows a use kept into one count a formula and a 設定配分", async () => {
    const sqlite = new Sqlite(":memory:")
    const migrations = (await readdir(MIGRATIONS)).filter((name) => name.endsWith(".sql")).toSorted()
    const before = migrations.filter((name) => name < "0024")
    for (const migration of before) sqlite.exec(await readFile(`${MIGRATIONS}${migration}`, "utf8"))
    sqlite.exec(`
      INSERT INTO formula_uses (id, user_id, formula_id, used_at) VALUES ('u1', 'a', 'f1', 't'), ('u2', 'b', 'f1', 't'), ('u3', 'a', 'f2', 't');
      INSERT INTO distribution_uses (id, user_id, distribution_id, used_at) VALUES ('u4', 'a', 'd1', 't');
    `)
    for (const migration of migrations.filter((name) => name.startsWith("0024"))) sqlite.exec(await readFile(`${MIGRATIONS}${migration}`, "utf8"))
    expect(sqlite.query("SELECT formula_id, uses FROM formula_use_counts ORDER BY formula_id").all()).toEqual([
      { formula_id: "f1", uses: 2 },
      { formula_id: "f2", uses: 1 },
    ])
    expect(sqlite.query("SELECT distribution_id, uses FROM distribution_use_counts").all()).toEqual([{ distribution_id: "d1", uses: 1 }])
    expect(sqlite.query("SELECT name FROM sqlite_master WHERE name IN ('formula_uses', 'distribution_uses')").all()).toEqual([])
  })
})
