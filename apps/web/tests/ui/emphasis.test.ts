import { describe, expect, test } from "bun:test"

import { DEFAULT_EMPHASIS, EMPHASES, lookUnder, readEmphasis } from "../../src/ui/theme/emphasis"

const PLAIN = { unmarked: "text-text-primary", neutral: "text-text-secondary" }

describe("which of a tally's two figures is drawn in colour", () => {
  test("is what it made, until a person says what it was worth, and a stored choice is kept as it was", () => {
    expect(DEFAULT_EMPHASIS).toBe("actual")
    expect([readEmphasis(undefined), readEmphasis("both"), readEmphasis("")]).toEqual(["actual", "actual", "actual"])
    expect(EMPHASES.map(readEmphasis)).toEqual([...EMPHASES])
  })

  test("is never both: the other is plain, whichever way it went", () => {
    expect(lookUnder("actual", "actual", "negative", PLAIN)).toBe("text-negative")
    expect(lookUnder("actual", "theoretical", "negative", PLAIN)).toBe(PLAIN.unmarked)
    expect(lookUnder("theoretical", "actual", "positive", PLAIN)).toBe(PLAIN.unmarked)
    expect(lookUnder("theoretical", "theoretical", "positive", PLAIN)).toBe("text-theoretical-positive")
    expect(lookUnder("theoretical", "theoretical", "negative", PLAIN)).toBe("text-theoretical-negative")
  })

  test("a figure that went neither way is in no colour", () => {
    expect(EMPHASES.map((each) => lookUnder(each, each, "neutral", PLAIN))).toEqual([PLAIN.neutral, PLAIN.neutral])
  })
})
