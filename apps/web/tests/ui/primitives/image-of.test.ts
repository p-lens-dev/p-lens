import { describe, expect, test } from "bun:test"

import { sharpnessOf } from "../../../src/ui/primitives/image-of"

const IPHONE_CANVAS = 16_777_216

describe("how sharp an image is drawn", () => {
  test("a short one is drawn as sharp as an image may be", () => {
    expect(sharpnessOf(375, 1_534)).toBe(3)
  })

  test("a long one is drawn within what an iPhone's canvas holds, however long", () => {
    for (const height of [5_000, 8_000, 16_000, 40_000]) {
      const sharpness = sharpnessOf(375, height)
      expect(375 * sharpness * height * sharpness).toBeLessThanOrEqual(IPHONE_CANVAS)
      expect(height * sharpness).toBeLessThanOrEqual(16_384)
    }
  })
})
