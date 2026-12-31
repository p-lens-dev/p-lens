import { basisOf, type Formula } from "../../core/pachinko/formula"
import { shareMeasuredOf, shareOrderOf, UNMEASURED_SHARE } from "../../core/pachinko/own-share"
import type { EngineClient } from "../../pachinko-engine/client/client"

/** The share of a machine's spins played with one's own balls once it has been played for 3,000 from cash, measured by playing it on this device; the usual one where it cannot be. */
export const ownShareOf = (engine: EngineClient, formula: Formula): Promise<number> => {
  const basis = basisOf(formula)
  if (basis === undefined) return Promise.resolve(UNMEASURED_SHARE)
  return new Promise((settle) => {
    engine.simulate(shareOrderOf(basis, formula.figures), (event) => {
      if (event.type === "completed") settle(event.summary.meanYen === null ? UNMEASURED_SHARE : shareMeasuredOf(formula.figures, event.summary.meanYen))
      if (event.type === "failed" || event.type === "cancelled") settle(UNMEASURED_SHARE)
    })
  })
}
