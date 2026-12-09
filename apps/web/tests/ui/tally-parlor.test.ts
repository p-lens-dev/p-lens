import { describe, expect, test } from "bun:test"

import type { IsoDate } from "../../src/core/calendar/calendar"
import { recalledTallyParlor, writtenTallyParlor } from "../../src/ui/features/record-tally/tally-parlor"

const DAY = "2026-12-09" as IsoDate

describe("the parlor a tally typed in by hand was last said to be at", () => {
  test("is recalled on the business day it was chosen on, none included, and not the day after or where it does not read", () => {
    expect(recalledTallyParlor(writtenTallyParlor(DAY, "listed:malehan-tokyokoukoku"), DAY)).toBe("listed:malehan-tokyokoukoku")
    expect(recalledTallyParlor(writtenTallyParlor(DAY, ""), DAY)).toBe("")
    expect(recalledTallyParlor(writtenTallyParlor(DAY, "listed:malehan-tokyokoukoku"), "2026-12-10" as IsoDate)).toBeUndefined()
    expect(recalledTallyParlor(undefined, DAY)).toBeUndefined()
    expect(recalledTallyParlor("{", DAY)).toBeUndefined()
    expect(recalledTallyParlor(JSON.stringify({ day: DAY, key: 3 }), DAY)).toBeUndefined()
  })
})
