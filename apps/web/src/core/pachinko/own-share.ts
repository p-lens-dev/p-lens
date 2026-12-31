import type { SimulateRequest } from "@p-lens/contracts/pachinko"

import type { Figures } from "./figures"
import type { Basis } from "./formula"
import { ballsPerSpin } from "./theoretical-value"

/** The regular spins a machine is played for to see how much of them comes to be played with one's own balls. */
export const SPINS_MEASURED = 3000

/** The share gone by where none can be measured, of a formula typed in. */
export const UNMEASURED_SHARE = 0.65

/** The balls ¥1,000 rents as it is measured. The share is the same at any price of a ball. */
const RENTED = 250

const SITTINGS = 4000

/** The same seed always, so that a machine comes to the same share each time. */
const SEED = "3000"

/** A ball worth next to nothing, so that what a sitting comes to in yen is the cash that went in and no more. */
const WORTHLESS = 1e-9

const borderInBalls = (figures: Figures): number => RENTED / ballsPerSpin(figures)

/** A machine played from cash, the balls won played before any more is rented, at the spin rate its balls last at. */
export const shareOrderOf = (basis: Basis, figures: Figures): Omit<SimulateRequest, "chunk" | "progress"> => ({
  source: { type: "normalized", normalized: basis.normalized },
  conditions: basis.conditions,
  play: { spinPerformance: borderInBalls(figures), ballValue: WORTHLESS },
  playedWith: { type: "held", rentedPerThousand: RENTED },
  plan: { sessions: SITTINGS, spinsPerSession: SPINS_MEASURED },
  seed: SEED,
})

/** The share of the spins that cash did not pay for, to the hundredth it is shown to, from what the sittings came to on average. */
export const shareMeasuredOf = (figures: Figures, meanYen: number): number => {
  const inCash = (SPINS_MEASURED * 1000) / borderInBalls(figures)
  return Math.round(Math.min(1, Math.max(0, 1 + meanYen / inCash)) * 100) / 100
}
