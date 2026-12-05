import { between, weighted, type Draws, type Drawn } from "../draws"
import type { Stance } from "../stance"

/**
 * How far above or below a machine's border a sitting's spins come, as a
 * share of the border: told as spins over a border of 18 a ¥1,000 and kept
 * as their share of 18, so a machine of any border is played as far from
 * it. A stance sits at machines in bands, each as likely as its weight.
 */
const BORDER_TOLD = 18

interface Band {
  readonly low: number
  readonly high: number
  readonly weight: number
}

/** Spins over the border a stance sits at: a professional mostly at +3 to +6, a machine found the day before, and now and then at −2 to +3, one misread; a semi-professional at −3 to +4, a border player at −2 to +1, a little under the cash border since balls of their own lower it, one who plays for fun at −5 to −1, never above it, and fodder mostly at −6 to −2, now and then at −1 to +1. */
const BANDS: Readonly<Record<Stance, readonly Band[]>> = {
  pro: [
    { low: 3, high: 6, weight: 8 },
    { low: -2, high: 3, weight: 2 },
  ],
  "semi-pro": [{ low: -3, high: 4, weight: 1 }],
  border: [{ low: -2, high: 1, weight: 1 }],
  enjoy: [{ low: -5, high: -1, weight: 1 }],
  fodder: [
    { low: -6, high: -2, weight: 9 },
    { low: -1, high: 1, weight: 1 },
  ],
}

/** A sitting's share above its machine's border, below it where it is less than nothing. */
export const spinMarginOf = (stance: Stance, draws: Draws): Drawn<number> => {
  const [band, next] = weighted(draws, BANDS[stance], (choice) => choice.weight)
  return between(next, (band?.low ?? 0) / BORDER_TOLD, (band?.high ?? 0) / BORDER_TOLD)
}
