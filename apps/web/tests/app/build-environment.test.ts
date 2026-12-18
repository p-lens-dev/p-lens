import { describe, expect, test } from "bun:test"

import { given, givenAddress } from "../../src/app/composition/build-environment"

describe("what a build was given", () => {
  test("is none where it is left out or left empty", () => {
    expect([undefined, "", "  "].map(given)).toEqual([undefined, undefined, undefined])
    expect(given(" /api ")).toBe("/api")
  })

  test("is an address only where one can be read", () => {
    expect(givenAddress("https://survey.example/")).toBe("https://survey.example/")
    expect([undefined, "", "survey.example", "/survey", "https://"].map(givenAddress)).toEqual([undefined, undefined, undefined, undefined, undefined])
  })
})
