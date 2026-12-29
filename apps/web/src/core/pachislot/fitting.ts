import type { PathDto } from "@p-lens/contracts/pachislot"

/** How far each of several likelihoods of one play goes toward the best of them, a whole for that one; all nothing where the play could have gone so by none. */
export const fitsOf = (logEvidences: readonly number[]): readonly number[] => {
  const best = Math.max(...logEvidences)
  return logEvidences.map((each) => (Number.isFinite(best) ? Math.exp(each - best) : 0))
}

/** How near the best a fit is and still tells nothing apart. */
const AS_GOOD = 0.95

/** Whether a play tells nothing of which is right: every one as good as the best. */
export const tellsNothing = (fits: readonly number[]): boolean => fits.every((fit) => fit >= AS_GOOD)

/** What a play came to by the games since the last AT: one stretch won or left, or more than one. */
export type Stretch = { readonly type: "won" | "left"; readonly from: number; readonly to: number } | { readonly type: "several" }

export const stretchOf = (path: PathDto | undefined): Stretch => {
  const [only, ...others] = path?.legs ?? []
  if (path === undefined || only === undefined || others.length > 0 || only.end === "missed") return { type: "several" }
  return { type: only.end === "going" ? "left" : "won", from: path.start.sinceAt, to: path.start.sinceAt + only.games }
}
