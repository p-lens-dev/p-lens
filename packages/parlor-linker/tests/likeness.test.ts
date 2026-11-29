import { describe, expect, test } from "bun:test"

import { fieldOf, linkedAmong, nearestPlaces, nearness, toHiragana } from "../src/likeness"
import { learn, measured, type Lesson } from "../train/learn"

describe("how alike two texts are", () => {
  test("is all where they are one, and more by a rare part than by one every text has", () => {
    const field = fieldOf(["まるはん梅田", "まるはん難波", "まるはん神戸", "ゆうび梅田"])
    const found = field("まるはん難波")
    expect(found.get(1)?.both).toBeCloseTo(1)
    expect(found.get(0)?.both ?? 0).toBeLessThan(1)
    expect(nearestPlaces(field("ゆび難波"), 1)).toEqual([1])
    expect(field("どこにもない").size).toBe(0)
  })

  test("is how near one is to the other by what is put in, left out and changed", () => {
    expect(nearness("梅田", "梅田")).toBe(1)
    expect(nearness("梅田", "海田")).toBe(0.5)
    expect(nearness("", "")).toBe(1)
    expect(nearness("梅", "")).toBe(0)
  })

  test("takes katakana for hiragana", () => {
    expect(toHiragana("キコーナ梅田")).toBe("きこーな梅田")
  })
})

describe("the likeliest of some candidates", () => {
  const learnt = { weights: [1, 2], least: 1 }

  test("is the one that comes to most, the first of those that come to the same, and none below the least put forward", () => {
    expect(linkedAmong(learnt, [{ of: "a", features: [0, 1] }, { of: "b", features: [1, 1] }, { of: "c", features: [1, 1] }]).likeliest).toBe("b")
    expect(linkedAmong(learnt, [{ of: "a", features: [0.5, 0] }]).likeliest).toBeUndefined()
    expect(linkedAmong(learnt, []).likeliest).toBeUndefined()
  })

  test("comes first of the nearest, which are so many at most and may come to less than is put forward", () => {
    expect(linkedAmong(learnt, [{ of: "a", features: [0, 1] }, { of: "b", features: [1, 1] }, { of: "c", features: [1, 1] }]).nearest).toEqual(["b", "c", "a"])
    expect(linkedAmong(learnt, [{ of: "a", features: [0.5, 0] }]).nearest).toEqual(["a"])
    expect(linkedAmong(learnt, Array.from({ length: 30 }, (_, of) => ({ of, features: [of, 0] }))).nearest).toEqual([29, 28, 27, 26, 25, 24, 23, 22, 21, 20])
  })

  test("is learnt from which was right", () => {
    const lessons: readonly Lesson[] = Array.from({ length: 40 }, (_, at) => ({ candidates: at % 2 === 0 ? [[1, 0], [0, 1]] : [[0, 1], [1, 0]], right: at % 2 === 0 ? 1 : 0 }))
    const weights = learn(lessons, 2)
    expect(measured(weights, lessons)).toEqual({ first: 40, third: 40, put: 40 })
    expect(weights.weights[1] ?? 0).toBeGreaterThan(weights.weights[0] ?? 0)
  })
})
