import { describe, expect, test } from "bun:test"

import type { ApplicationError } from "../../src/application/errors"
import { EMPTY_PARLOR_LIST } from "../../src/core/parlor/shared"
import { Err, Ok } from "../../src/core/result/result"
import { type CatalogRefresh, catalogRefreshOf, waitOf, withinWait } from "../../src/ui/features/parlor-offers/catalog-refresh"

const ofParlors: ApplicationError = { type: "directory", error: { type: "unreachable", detail: "" } }
const ofMachines: ApplicationError = { type: "catalog", error: { type: "storage-unavailable" } }

describe("a press for the newest catalog", () => {
  test("is refreshed where both were looked at, or there is no shared catalog to", () => {
    expect(catalogRefreshOf(true, Ok(EMPTY_PARLOR_LIST), { type: "idle" })).toEqual({ type: "refreshed" })
    expect(catalogRefreshOf(true, Ok(EMPTY_PARLOR_LIST), undefined)).toEqual({ type: "refreshed" })
  })

  test("says which could not be, and why", () => {
    expect(catalogRefreshOf(true, Err(ofParlors), { type: "idle" })).toEqual({ type: "not-refreshed", what: "parlors", error: ofParlors })
    expect(catalogRefreshOf(true, Ok(EMPTY_PARLOR_LIST), { type: "failed", error: ofMachines })).toEqual({ type: "not-refreshed", what: "machines", error: ofMachines })
    expect(catalogRefreshOf(true, Err(ofParlors), { type: "failed", error: ofMachines })).toEqual({ type: "not-refreshed", what: "both", error: ofParlors })
  })

  test("is told timed out where it takes longer than a person waits, stopped where they stop it, and neither where it does not", async () => {
    const after = (ms: number): Promise<CatalogRefresh> => new Promise((settle) => setTimeout(() => settle({ type: "refreshed" }), ms))
    expect(await withinWait(after(80), waitOf(20).until)).toEqual({ type: "timed-out" })
    const stopped = waitOf(1_000)
    setTimeout(stopped.stop, 10)
    expect(await withinWait(after(80), stopped.until)).toEqual({ type: "stopped" })
    expect(stopped.until.aborted).toBe(true)
    stopped.over()
    const wait = waitOf(1_000)
    expect(await withinWait(after(5), wait.until)).toEqual({ type: "refreshed" })
    wait.over()
  })

  test("says a device is offline, and nothing else", () => {
    expect(catalogRefreshOf(false, Err(ofParlors), { type: "failed", error: ofMachines })).toEqual({ type: "offline" })
  })
})
