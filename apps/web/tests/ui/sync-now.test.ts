import { describe, expect, test } from "bun:test"

import { syncNowOf } from "../../src/ui/features/sync/sync-now"

describe("a sync a person asked for", () => {
  test("is under way while any line is, whatever the others came to", () => {
    expect(syncNowOf([{ type: "synced" }, { type: "unreachable" }, { type: "sending", waiting: 1 }])).toEqual({ type: "under-way", standing: { type: "sending", waiting: 1 } })
    expect(syncNowOf([{ type: "opening" }]).type).toBe("under-way")
    expect(syncNowOf([{ type: "merging" }]).type).toBe("under-way")
  })

  test("ends with a line that could not be synced, or is done", () => {
    expect(syncNowOf([{ type: "synced" }, { type: "lacking" }])).toEqual({ type: "not-synced", standing: { type: "lacking" } })
    expect(syncNowOf([{ type: "synced" }, { type: "awaiting" }])).toEqual({ type: "done" })
    expect(syncNowOf([])).toEqual({ type: "done" })
  })
})
