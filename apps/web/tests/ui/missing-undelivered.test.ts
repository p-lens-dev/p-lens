import { describe, expect, test } from "bun:test"
import type { Resource } from "solid-js"

import type { Outcome } from "../../src/application/errors"
import { Err, Ok } from "../../src/core/result/result"
import { missingUndelivered } from "../../src/ui/features/catalog/undelivered"

const read = (outcome: Outcome<string> | undefined, loading = false): Resource<Outcome<string>> => Object.assign(() => outcome, { loading }) as unknown as Resource<Outcome<string>>

const missing: Outcome<string> = Err({ type: "catalog", error: { type: "machine-missing", id: "m" } })

describe("a machine not found on the device", () => {
  test("is still loading while the catalog is being delivered, as on a new device's first visit", () => {
    expect(missingUndelivered(read(missing), { type: "refreshing" })).toBeUndefined()
  })

  test("is still loading while it is looked for again after a delivery", () => {
    expect(missingUndelivered(read(missing, true), { type: "idle" })).toBeUndefined()
  })

  test("is missing once the catalog has come and it is still not there", () => {
    expect(missingUndelivered(read(missing), { type: "idle" })).toEqual(missing)
  })

  test("is undelivered where the delivery found no connection", () => {
    expect(missingUndelivered(read(missing), { type: "failed", error: { type: "catalog", error: { type: "unavailable", detail: "" } } })).toEqual(Err({ type: "catalog", error: { type: "undelivered" } }))
  })

  test("leaves whatever was found, or failed otherwise, as it is", () => {
    const found: Outcome<string> = Ok("found")
    expect(missingUndelivered(read(found, true), { type: "refreshing" })).toEqual(found)
  })
})
