import { expect, test } from "bun:test"

import type { Formula } from "../../../src/core/pachinko/formula"
import { remadeIn } from "../../../src/ui/features/pachinko/formulas/remaking"

test("a formula is made again in the tab it was made in", () => {
  expect((["manual", "simulated", "sampled"] as const).map((kind) => remadeIn({ kind } as Formula))).toEqual(["manual", "basis", "basis"])
})
