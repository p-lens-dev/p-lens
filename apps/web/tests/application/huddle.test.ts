import { describe, expect, test } from "bun:test"

import { huddleLeftOn, huddleNow, markHuddleLeft, renameInHuddle } from "../../src/application/huddle"
import type { IsoDate } from "../../src/core/calendar/calendar"
import { huddleText, type Huddle } from "../../src/core/huddle/huddle"

const DAY = "2026-10-20" as IsoDate

const HUDDLE: Huddle = { secret: "a".repeat(43), businessDay: DAY, relay: "wss://relay.example.com/3f", seed: "s".repeat(43), member: "e".repeat(64), name: "ルパン" }

/** What one device keeps of its huddle: its own, and nothing else. */
const device = (kept: Huddle | undefined = HUDDLE) => {
  const held: { huddle: string | undefined } = { huddle: kept === undefined ? undefined : huddleText(kept) }
  return { huddle: () => held.huddle, setHuddle: (written: string | undefined) => (held.huddle = written) }
}

describe("what the device keeps of its huddle, with no relay reached", () => {
  test("is the huddle it is in that business day, and none the next", () => {
    const preferences = device()
    expect(huddleNow(preferences, DAY)).toEqual(HUDDLE)
    expect(huddleNow(preferences, "2026-10-21" as IsoDate)).toBeUndefined()
  })

  test("goes by a new name in the same huddle, as the same member", () => {
    const preferences = device()
    renameInHuddle(preferences, HUDDLE, "すばやいおサル")
    expect(huddleNow(preferences, DAY)).toEqual({ ...HUDDLE, name: "すばやいおサル" })
  })

  test("is left at once, kept that day as left, under the name gone by", () => {
    const preferences = device()
    markHuddleLeft(preferences, HUDDLE)
    expect(huddleNow(preferences, DAY)).toBeUndefined()
    expect(huddleLeftOn(preferences, DAY)?.name).toBe("ルパン")
  })
})
