/** Where figures stand along a line that always reaches ¥0, in hundredths of its length: its two ends, nothing's own place, and each figure's. */
export interface Places {
  readonly from: number
  readonly to: number
  readonly zero: number
  readonly points: readonly number[]
}

/** The line a few figures are drawn on; none for no figures, or for nothing but zeroes, which make no line. */
export const placesOf = (figures: readonly number[]): Places | undefined => {
  const from = Math.min(0, ...figures)
  const to = Math.max(0, ...figures)
  if (from === to) return undefined
  const placeOf = (figure: number): number => ((figure - from) / (to - from)) * 100
  return { from, to, zero: placeOf(0), points: figures.map(placeOf) }
}
