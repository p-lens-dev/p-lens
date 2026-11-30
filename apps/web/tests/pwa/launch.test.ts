import { describe, expect, test } from "bun:test"

import { takenOverBy, type Launch } from "../../src/pwa/launch"
import { isLater, versionSaid } from "../../src/pwa/version"

const launch = (changed: Partial<Launch> = {}): Launch => ({
  untouched: () => true,
  alone: async () => true,
  plainAddress: () => true,
  published: async () => "0.10.117",
  tried: () => undefined,
  trying: () => undefined,
  ...changed,
})

describe("a later version", () => {
  test("is later by its major, else its minor, else its patch, each counted as a number", () => {
    const later = [["0.10.116", "0.10.115"], ["0.10.100", "0.10.99"], ["0.11.0", "0.10.115"], ["1.0.0", "0.99.99"]] as const
    const not = [["0.10.115", "0.10.115"], ["0.10.9", "0.10.10"], ["0.9.200", "0.10.1"], ["0.10.5", "1.0.0"], ["0.10", "0.9.1"], ["v0.10.116", "0.10.115"]] as const
    expect(later.map(([published, own]) => isLater(published, own))).toEqual(later.map(() => true))
    expect(not.map(([published, own]) => isLater(published, own))).toEqual(not.map(() => false))
  })
})

describe("a version said", () => {
  test("is read off version.json, and none off a page in its place", () => {
    expect(['{"version":"0.10.116"}\n', "<!doctype html>", "{}", '{"version":1}', "null"].map(versionSaid)).toEqual(["0.10.116", undefined, undefined, undefined, undefined])
  })
})

describe("a page just launched", () => {
  test("is taken over by a later version, a minor or a major as a patch", async () => {
    for (const version of ["0.10.117", "0.11.0", "1.0.0"]) expect(await takenOverBy(launch({ published: async () => version }), "0.10.116")).toBe(version)
  })

  test("is left as it is by any other version, or none that can be told", async () => {
    for (const version of ["0.10.116", "0.9.200", "0.10.1", undefined]) expect(await takenOverBy(launch({ published: async () => version }), "0.10.116")).toBeUndefined()
  })

  test("is left as it is once touched, open elsewhere, come back to with something, or tried already", async () => {
    for (const changed of [{ untouched: () => false }, { alone: async () => false }, { plainAddress: () => false }, { tried: () => "0.10.117" }] satisfies readonly Partial<Launch>[]) expect(await takenOverBy(launch(changed), "0.10.116")).toBeUndefined()
  })

  test("is left as it is where it is touched while the version is asked for", async () => {
    const held = { touched: false }
    const published = async (): Promise<string> => {
      held.touched = true
      return "0.10.117"
    }
    expect(await takenOverBy(launch({ untouched: () => !held.touched, published }), "0.10.116")).toBeUndefined()
  })

  test("is taken over by a version later than the one last tried", async () => {
    expect(await takenOverBy(launch({ tried: () => "0.10.116" }), "0.10.116")).toBe("0.10.117")
  })
})
