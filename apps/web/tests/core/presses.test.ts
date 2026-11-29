import { describe, expect, test } from "bun:test"

import { pressesOf, withPress } from "../../src/core/live-play/presses"

describe("what a press adds at a corner", () => {
  test("is kept corner by corner, one written without touching another", () => {
    const first = withPress(undefined, "4円パチ", { rental: 500, draw: 125 })
    const second = withPress(first, "1円パチ", { rental: 1000 })
    expect(pressesOf(withPress(second, "4円パチ", { rental: 2000, draw: 125 }))).toEqual({ "4円パチ": { rental: 2000, draw: 125 }, "1円パチ": { rental: 1000 } })
  })

  test("is none where nothing is kept, or what is does not read as an amount", () => {
    expect(pressesOf(undefined)).toEqual({})
    expect(pressesOf("{{")).toEqual({})
    expect(pressesOf("[1]")).toEqual({})
    expect(pressesOf('{"4円パチ":{"rental":"500","draw":125},"1円パチ":{"rental":100000},"20円スロ":1}')).toEqual({ "4円パチ": { draw: 125 }, "1円パチ": {}, "20円スロ": {} })
  })
})
